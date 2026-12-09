import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import {
  generateSmartBasketForHousehold,
  getMonthlyLedgerSummary,
  recomputeBasketTotals,
} from '@/lib/household-server';
import { computeDeliveryFeePaise, formatPaiseToInr, optimizeBasketBudget } from '@/domain/budget-optimizer';
import type { CatalogProduct, DraftBasketItem, MerchantRules } from '@/domain/types';

const BasketActionSchema = z.object({
  action: z.enum(['generate', 'optimize', 'modify', 'approve', 'skip']),
  basket_id: z.string().uuid().optional(),
  lookahead_days: z.number().int().min(0).max(30).optional(),
  target_budget_inr: z.number().positive().optional(),
  ignore_vacation: z.boolean().optional(),
  modify_action: z.enum(['set_qty', 'add_item', 'remove_item', 'swap_product', 'skip_item']).optional(),
  product_id: z.string().uuid().optional(),
  qty: z.number().int().min(1).max(50).optional(),
  replacement_product_id: z.string().uuid().optional(),
  allow_budget_override: z.boolean().optional(),
});

export async function POST(request: NextRequest) {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: { code: 'ERR_UNAUTHORIZED', message: 'Not authenticated' } }, { status: 401 });
  }

  const parsed = BasketActionSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: { code: 'ERR_VALIDATION', message: parsed.error.message } }, { status: 400 });
  }
  const body = parsed.data;

  const { data: household } = await supabase
    .from('households')
    .select('*')
    .eq('owner_id', user.id)
    .limit(1)
    .maybeSingle();

  if (!household) {
    return NextResponse.json({ error: { code: 'ERR_NOT_FOUND', message: 'Household not configured' } }, { status: 404 });
  }

  if (body.action === 'generate') {
    const res = await generateSmartBasketForHousehold({
      supabase,
      household,
      lookaheadDays: body.lookahead_days ?? 3,
      cycleBudgetOverridePaise: body.target_budget_inr ? Math.round(body.target_budget_inr * 100) : undefined,
      ignoreVacation: body.ignore_vacation,
    });
    if ('errorCode' in res && res.errorCode) {
      return NextResponse.json({ error: { code: res.errorCode, message: res.errorMessage } }, { status: 400 });
    }
    return NextResponse.json(res);
  }

  if (!body.basket_id) {
    return NextResponse.json({ error: { code: 'ERR_VALIDATION', message: 'basket_id required' } }, { status: 400 });
  }

  const { data: basket } = await supabase
    .from('smart_baskets')
    .select('*')
    .eq('id', body.basket_id)
    .eq('household_id', household.id)
    .maybeSingle();

  if (!basket) {
    return NextResponse.json({ error: { code: 'ERR_NOT_FOUND', message: 'Smart basket not found' } }, { status: 404 });
  }

  if (body.action === 'skip') {
    await supabase.from('smart_baskets').update({ status: 'skipped' }).eq('id', basket.id);
    return NextResponse.json({ skipped: true, basket_id: basket.id });
  }

  const { data: merchant } = await supabase
    .from('merchants')
    .select('id, store_name, delivery_fee_paise, free_delivery_above_paise, min_order_paise')
    .eq('id', basket.merchant_id)
    .single();

  if (body.action === 'optimize') {
    const { data: catalogRows } = await supabase
      .from('merchant_products')
      .select('*')
      .eq('merchant_id', basket.merchant_id)
      .eq('is_available', true)
      .gt('stock_qty', 0);

    const catalog = (catalogRows ?? []) as CatalogProduct[];
    const byId = new Map(catalog.map((c) => [c.id, c]));
    const { data: currentItems } = await supabase.from('smart_basket_items').select('*').eq('basket_id', basket.id);

    const draftItems: DraftBasketItem[] = [];
    for (const row of currentItems ?? []) {
      const prod = byId.get(row.product_id);
      if (!prod) continue;
      draftItems.push({
        essential_id: row.essential_id,
        product: prod,
        qty: row.qty,
        priority: row.priority,
        reason: row.reason,
      });
    }

    const ledger = await getMonthlyLedgerSummary(supabase, household);
    const optimized = optimizeBasketBudget({
      items: draftItems,
      catalog,
      merchant: merchant as MerchantRules,
      cycleBudgetPaise: body.target_budget_inr
        ? Math.round(body.target_budget_inr * 100)
        : Number(basket.budget_cap_paise),
      remainingMonthlyBudgetPaise: ledger.remainingMonthlyPaise,
      dietaryPreferences: household.dietary_preferences ?? [],
    });

    await supabase.from('smart_basket_items').delete().eq('basket_id', basket.id);
    if (optimized.items.length > 0) {
      await supabase.from('smart_basket_items').insert(
        optimized.items.map((i) => ({
          basket_id: basket.id,
          essential_id: i.essential_id,
          product_id: i.product.id,
          qty: i.qty,
          unit_price_paise: i.product.selling_price_paise,
          line_total_paise: i.lineTotalPaise,
          priority: i.priority,
          reason: i.reason,
          was_substituted: i.wasSubstituted,
          original_product_id: i.originalProductId,
        }))
      );
    }

    const { data: updatedBasket } = await supabase
      .from('smart_baskets')
      .update({
        status: 'awaiting_approval',
        subtotal_paise: optimized.subtotalPaise,
        delivery_fee_paise: optimized.deliveryFeePaise,
        total_paise: optimized.totalPaise,
        budget_cap_paise: optimized.effectiveCapPaise,
        estimated_savings_paise: optimized.estimatedSavingsPaise,
        optimization_notes: optimized.notes,
        approved_at: null,
      })
      .eq('id', basket.id)
      .select('*')
      .single();

    return NextResponse.json({ basket: updatedBasket, optimized });
  }

  if (body.action === 'modify') {
    if (!body.modify_action || !body.product_id) {
      return NextResponse.json({ error: { code: 'ERR_VALIDATION', message: 'modify_action and product_id required' } }, { status: 400 });
    }
    if (!['draft', 'awaiting_approval'].includes(basket.status)) {
      return NextResponse.json({ error: { code: 'ERR_BASKET_ALREADY_ORDERED', message: 'Basket is already approved/ordered' } }, { status: 409 });
    }

    if (body.modify_action === 'remove_item' || body.modify_action === 'skip_item') {
      await supabase.from('smart_basket_items').delete().eq('basket_id', basket.id).eq('product_id', body.product_id);
    } else if (body.modify_action === 'set_qty' || body.modify_action === 'add_item') {
      const qty = body.qty ?? 1;
      const { data: prod } = await supabase
        .from('merchant_products')
        .select('*')
        .eq('id', body.product_id)
        .eq('merchant_id', basket.merchant_id)
        .eq('is_available', true)
        .maybeSingle();

      if (!prod || prod.stock_qty < qty) {
        return NextResponse.json(
          { error: { code: 'ERR_STOCK_INSUFFICIENT', message: 'Requested quantity unavailable in stock' } },
          { status: 409 }
        );
      }

      await supabase.from('smart_basket_items').upsert(
        {
          basket_id: basket.id,
          product_id: prod.id,
          qty,
          unit_price_paise: prod.selling_price_paise,
          line_total_paise: qty * prod.selling_price_paise,
          priority: 'flexible',
          reason: body.modify_action === 'add_item' ? 'Added manually' : 'Quantity updated',
        },
        { onConflict: 'basket_id,product_id' }
      );
    } else if (body.modify_action === 'swap_product' && body.replacement_product_id) {
      const { data: oldItem } = await supabase
        .from('smart_basket_items')
        .select('*')
        .eq('basket_id', basket.id)
        .eq('product_id', body.product_id)
        .maybeSingle();
      const qty = body.qty ?? oldItem?.qty ?? 1;
      const { data: rep } = await supabase
        .from('merchant_products')
        .select('*')
        .eq('id', body.replacement_product_id)
        .eq('merchant_id', basket.merchant_id)
        .eq('is_available', true)
        .maybeSingle();
      if (!rep || rep.stock_qty < qty) {
        return NextResponse.json(
          { error: { code: 'ERR_STOCK_INSUFFICIENT', message: 'Replacement SKU unavailable' } },
          { status: 409 }
        );
      }
      await supabase.from('smart_basket_items').delete().eq('basket_id', basket.id).eq('product_id', body.product_id);
      await supabase.from('smart_basket_items').insert({
        basket_id: basket.id,
        essential_id: oldItem?.essential_id ?? null,
        product_id: rep.id,
        qty,
        unit_price_paise: rep.selling_price_paise,
        line_total_paise: qty * rep.selling_price_paise,
        priority: oldItem?.priority ?? 'flexible',
        reason: 'Manual swap by household',
        was_substituted: true,
        original_product_id: body.product_id,
      });
    }

    const recomputed = await recomputeBasketTotals(supabase, basket.id, merchant as MerchantRules);
    return NextResponse.json({ basket: recomputed.updated });
  }

  if (body.action === 'approve') {
    const { data: items } = await supabase.from('smart_basket_items').select('*').eq('basket_id', basket.id);
    if (!items || items.length === 0) {
      return NextResponse.json({ error: { code: 'ERR_VALIDATION', message: 'Basket is empty' } }, { status: 400 });
    }

    let liveSubtotal = 0;
    let priceChanged = false;
    for (const item of items) {
      const { data: prod } = await supabase
        .from('merchant_products')
        .select('id, name, selling_price_paise, stock_qty, is_available')
        .eq('id', item.product_id)
        .single();
      if (!prod || !prod.is_available || prod.stock_qty < item.qty) {
        return NextResponse.json(
          { error: { code: 'ERR_STOCK_INSUFFICIENT', message: `Insufficient stock for ${prod?.name ?? 'item'}` } },
          { status: 409 }
        );
      }
      if (prod.selling_price_paise !== item.unit_price_paise) {
        priceChanged = true;
        await supabase
          .from('smart_basket_items')
          .update({
            unit_price_paise: prod.selling_price_paise,
            line_total_paise: prod.selling_price_paise * item.qty,
          })
          .eq('id', item.id);
      }
      liveSubtotal += prod.selling_price_paise * item.qty;
    }

    const liveDelivery = computeDeliveryFeePaise(liveSubtotal, merchant as MerchantRules);
    const liveTotal = liveSubtotal + liveDelivery;

    if (priceChanged) {
      await supabase
        .from('smart_baskets')
        .update({
          status: 'awaiting_approval',
          subtotal_paise: liveSubtotal,
          delivery_fee_paise: liveDelivery,
          total_paise: liveTotal,
          approved_at: null,
        })
        .eq('id', basket.id);
      return NextResponse.json(
        {
          error: {
            code: 'ERR_PRICE_CHANGED',
            message: `Merchant price changed (new total ${formatPaiseToInr(liveTotal)}). Review and approve again.`,
          },
        },
        { status: 409 }
      );
    }

    if (liveSubtotal < Number(merchant?.min_order_paise ?? 0)) {
      return NextResponse.json(
        {
          error: {
            code: 'ERR_MIN_ORDER_NOT_MET',
            message: `Subtotal ${formatPaiseToInr(liveSubtotal)} is below minimum order ${formatPaiseToInr(Number(merchant?.min_order_paise ?? 0))}`,
          },
        },
        { status: 400 }
      );
    }

    const ledger = await getMonthlyLedgerSummary(supabase, household);
    const cap = Math.min(Number(basket.budget_cap_paise), ledger.remainingMonthlyPaise);
    if (!body.allow_budget_override && liveTotal > cap) {
      return NextResponse.json(
        {
          error: {
            code: 'ERR_BUDGET_EXCEEDED',
            message: `Total ${formatPaiseToInr(liveTotal)} exceeds cap ${formatPaiseToInr(cap)}. Optimize basket or confirm override.`,
          },
        },
        { status: 400 }
      );
    }

    const approvedAt = new Date().toISOString();
    const { data: approvedBasket } = await supabase
      .from('smart_baskets')
      .update({
        status: 'approved',
        approved_at: approvedAt,
        subtotal_paise: liveSubtotal,
        delivery_fee_paise: liveDelivery,
        total_paise: liveTotal,
        budget_override_approved: Boolean(body.allow_budget_override),
      })
      .eq('id', basket.id)
      .select('*')
      .single();

    return NextResponse.json({
      basket: approvedBasket,
      idempotency_key: `order:${basket.id}:${approvedAt}`,
    });
  }

  return NextResponse.json({ error: { code: 'ERR_VALIDATION', message: 'Invalid action' } }, { status: 400 });
}
