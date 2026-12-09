import {
  ToolDecorator as Tool,
  Widget,
  UseGuards,
  UseInterceptors,
  ExecutionContext,
  z,
} from '@nitrostack/core';
import { HouseholdAuthGuard, MerchantAuthGuard, getRequestAuth, getScopedSupabase } from '../../common/auth.guard.js';
import { AuditLoggingInterceptor } from '../../common/logging.interceptor.js';
import { resolveOwnedHousehold } from '../../common/household-context.js';
import { DomainError, mapPgError } from '../../common/errors.js';
import { formatPaiseToInr } from '../../domain/budget-optimizer.js';

const placeOrderSchema = z.object({
  basket_id: z.string().uuid(),
  idempotency_key: z.string().min(8).max(120).describe('Unique idempotency key preventing duplicate orders'),
  authorization_mode: z.enum(['manual_approval', 'authorized_autopilot']).default('manual_approval'),
});

const trackOrderSchema = z.object({
  order_id: z.string().uuid().optional(),
  order_number: z.string().optional(),
  cancel_order: z.boolean().default(false),
  cancel_reason: z.string().max(200).optional(),
});

const merchantUpdateOrderSchema = z.object({
  order_id: z.string().uuid(),
  action: z.enum(['confirm', 'partial_adjust', 'reject', 'pack', 'out_for_delivery', 'deliver']),
  unavailable_product_ids: z.array(z.string().uuid()).default([]),
  merchant_note: z.string().max(300).optional(),
});

export class OrdersTools {
  @Tool({
    name: 'place_approved_order',
    description:
      'Atomically place an order with the participating kirana merchant from an approved smart basket using an idempotency key. Enforces spending limits for authorized autopilot and prevents duplicate orders.',
    inputSchema: placeOrderSchema,
  })
  @Widget('order-tracker')
  @UseGuards(HouseholdAuthGuard)
  @UseInterceptors(AuditLoggingInterceptor)
  async placeApprovedOrder(input: z.infer<typeof placeOrderSchema>, ctx: ExecutionContext) {
    const { supabase, household } = await resolveOwnedHousehold(ctx);

    if (input.authorization_mode === 'authorized_autopilot') {
      const { data: schedule } = await supabase
        .from('replenishment_schedules')
        .select('auto_place_enabled, auto_place_max_paise, auto_authorized_at')
        .eq('household_id', household.id)
        .eq('is_active', true)
        .limit(1)
        .maybeSingle();

      if (!schedule?.auto_place_enabled || !schedule.auto_authorized_at || schedule.auto_place_max_paise <= 0) {
        throw new DomainError(
          'ERR_AUTOPILOT_NOT_AUTHORIZED',
          'Automatic ordering is not explicitly authorized for this household'
        );
      }

      const { data: basket } = await supabase
        .from('smart_baskets')
        .select('total_paise')
        .eq('id', input.basket_id)
        .eq('household_id', household.id)
        .maybeSingle();

      if (basket && Number(basket.total_paise) > Number(schedule.auto_place_max_paise)) {
        throw new DomainError(
          'ERR_BUDGET_EXCEEDED',
          `Basket total ${formatPaiseToInr(Number(basket.total_paise))} exceeds authorized autopilot cap ${formatPaiseToInr(Number(schedule.auto_place_max_paise))}`
        );
      }
    }

    const { data, error } = await supabase.rpc('place_approved_order', {
      p_basket_id: input.basket_id,
      p_idempotency_key: input.idempotency_key,
      p_authorization_mode: input.authorization_mode,
    });

    if (error) {
      throw mapPgError(error);
    }

    const result = data as Record<string, unknown>;
    return {
      ...result,
      total_inr: formatPaiseToInr(Number(result.total_paise ?? 0)),
      payment_mode: 'pay_on_delivery_demo',
      disclaimer: 'Simulated local kirana order persisted in gharpilot-ai; no real financial payment executed.',
    };
  }

  @Tool({
    name: 'track_order',
    description:
      'Track real-time kirana order status and itemized fulfillment, or cancel an eligible pending_merchant/confirmed order with full budget refund.',
    inputSchema: trackOrderSchema,
  })
  @Widget('order-tracker')
  @UseGuards(HouseholdAuthGuard)
  @UseInterceptors(AuditLoggingInterceptor)
  async trackOrder(input: z.infer<typeof trackOrderSchema>, ctx: ExecutionContext) {
    const { supabase, household } = await resolveOwnedHousehold(ctx);

    let query = supabase
      .from('orders')
      .select(
        '*, merchants(store_name, locality, city), order_items(id, product_id, product_name_snapshot, unit_snapshot, qty, unit_price_paise, line_total_paise, fulfillment_status)'
      )
      .eq('household_id', household.id);

    if (input.order_id) {
      query = query.eq('id', input.order_id);
    } else if (input.order_number) {
      query = query.eq('order_number', input.order_number);
    } else {
      query = query.order('created_at', { ascending: false }).limit(1);
    }

    const { data: order, error } = await query.maybeSingle();
    if (error || !order) {
      throw new DomainError('ERR_NOT_FOUND', 'Order not found for household');
    }

    if (input.cancel_order) {
      const { data: cancelRes, error: cErr } = await supabase.rpc('cancel_order', {
        p_order_id: order.id,
        p_reason: input.cancel_reason ?? 'Cancelled by household',
      });
      if (cErr) {
        throw mapPgError(cErr);
      }
      return {
        cancelled: true,
        result: cancelRes,
      };
    }

    return {
      order: {
        ...order,
        subtotal_inr: formatPaiseToInr(Number(order.subtotal_paise)),
        delivery_fee_inr: formatPaiseToInr(Number(order.delivery_fee_paise)),
        total_inr: formatPaiseToInr(Number(order.total_paise)),
      },
    };
  }

  @Tool({
    name: 'merchant_update_order',
    description:
      'Merchant-authorized action to confirm, partially adjust unavailable items (restoring stock & refunding budget ledger), reject, or advance delivery status.',
    inputSchema: merchantUpdateOrderSchema,
  })
  @Widget('order-tracker')
  @UseGuards(MerchantAuthGuard)
  @UseInterceptors(AuditLoggingInterceptor)
  async merchantUpdateOrder(
    input: z.infer<typeof merchantUpdateOrderSchema>,
    ctx: ExecutionContext
  ) {
    getRequestAuth(ctx);
    const supabase = getScopedSupabase(ctx);

    const { data, error } = await supabase.rpc('merchant_update_order', {
      p_order_id: input.order_id,
      p_action: input.action,
      p_unavailable_product_ids: input.unavailable_product_ids,
      p_merchant_note: input.merchant_note ?? null,
    });

    if (error) {
      throw mapPgError(error);
    }

    return data;
  }
}
