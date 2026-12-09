import crypto from 'node:crypto';
import {
  ToolDecorator as Tool,
  Widget,
  UseGuards,
  UseInterceptors,
  ExecutionContext,
  z,
} from '@nitrostack/core';
import { HouseholdAuthGuard } from '../../common/auth.guard.js';
import { AuditLoggingInterceptor } from '../../common/logging.interceptor.js';
import {
  getMonthlyBudgetSummary,
  resolveOwnedHousehold,
} from '../../common/household-context.js';
import { DomainError } from '../../common/errors.js';
import { estimateEssentialNeeds, isDateInVacation } from '../../domain/consumption.js';
import {
  computeDeliveryFeePaise,
  formatPaiseToInr,
  optimizeBasketBudget,
} from '../../domain/budget-optimizer.js';
import type {
  CatalogProduct,
  DraftBasketItem,
  EssentialRecord,
  MerchantRules,
} from '../../domain/types.js';

const generateBasketSchema = z.object({
  household_id: z.string().uuid().optional(),
  merchant_id: z.string().uuid().optional(),
  lookahead_days: z.number().int().min(0).max(30).default(3),
  cycle_budget_inr: z.number().positive().optional(),
  ignore_vacation: z.boolean().default(false),
});

const optimizeBasketSchema = z.object({
  basket_id: z.string().uuid(),
  target_budget_inr: z.number().positive().optional(),
});

const modifyBasketSchema = z.object({
  basket_id: z.string().uuid(),
  action: z.enum(['set_qty', 'add_item', 'remove_item', 'swap_product', 'skip_item']),
  product_id: z.string().uuid(),
  qty: z.number().int().min(1).max(50).optional(),
  replacement_product_id: z.string().uuid().optional(),
});

const approveBasketSchema = z.object({
  basket_id: z.string().uuid(),
  allow_budget_override: z.boolean().default(false),
});

function formatBasketWidgetResponse(
  basket: Record<string, unknown>,
  items: Array<Record<string, unknown>>,
  extras: Record<string, unknown> = {}
) {
  const subtotalPaise = Number(basket.subtotal_paise ?? 0);
  const deliveryFeePaise = Number(basket.delivery_fee_paise ?? 0);
  const totalPaise = Number(basket.total_paise ?? 0);
  const capPaise = Number(basket.budget_cap_paise ?? 0);
  const remainingCyclePaise = Math.max(0, capPaise - totalPaise);
  const notes = Array.isArray(basket.optimization_notes) ? basket.optimization_notes : [];

  const compactItems = items.map((item) => {
    const prod = (item.merchant_products ?? {}) as Record<string, unknown>;
    return {
      id: item.id,
      product_id: item.product_id,
      qty: item.qty,
      unit_price_inr: formatPaiseToInr(Number(item.unit_price_paise ?? 0)),
      line_total_inr: formatPaiseToInr(Number(item.line_total_paise ?? 0)),
      priority: item.priority,
      reason: item.reason,
      was_substituted: Boolean(item.was_substituted),
      merchant_products: {
        name: prod.name,
        brand: prod.brand,
        unit_label: prod.unit_label,
        category: prod.category,
      },
    };
  });

  const protectedMustHaves = compactItems
    .filter((i) => i.priority === 'must_have')
    .map((i) => `${String(i.merchant_products.name ?? i.product_id)} x${String(i.qty)}`);

  return {
    basket: {
      id: basket.id,
      status: basket.status,
      subtotal_paise: subtotalPaise,
      subtotal_inr: formatPaiseToInr(subtotalPaise),
      delivery_fee_paise: deliveryFeePaise,
      delivery_fee_inr: formatPaiseToInr(deliveryFeePaise),
      total_paise: totalPaise,
      total_inr: formatPaiseToInr(totalPaise),
      budget_cap_paise: capPaise,
      budget_cap_inr: formatPaiseToInr(capPaise),
      remaining_budget_paise: remainingCyclePaise,
      remaining_budget_inr: formatPaiseToInr(remainingCyclePaise),
      estimated_savings_paise: Number(basket.estimated_savings_paise ?? 0),
      estimated_savings_inr: formatPaiseToInr(Number(basket.estimated_savings_paise ?? 0)),
      approved_at: basket.approved_at ?? null,
      optimization_notes: notes,
    },
    items: compactItems,
    protected_must_haves: protectedMustHaves,
    ...extras,
  };
}

export class BasketTools {
  @Tool({
    name: 'generate_smart_basket',
    description:
      'Generate a personalized, budget-optimized smart basket from household essentials due soon, mapped to real in-stock kirana SKUs.',
    inputSchema: generateBasketSchema,
    taskSupport: 'optional',
  })
  @Widget('smart-basket')
  @UseGuards(HouseholdAuthGuard)
  @UseInterceptors(AuditLoggingInterceptor)
  async generateSmartBasket(input: z.infer<typeof generateBasketSchema>, ctx: ExecutionContext) {
    const { supabase, household } = await resolveOwnedHousehold(ctx, input.household_id);

    if (
      !input.ignore_vacation &&
      isDateInVacation(new Date(), household.vacation_start, household.vacation_end)
    ) {
      throw new DomainError(
        'ERR_VACATION_ACTIVE',
        `Replenishment is paused for vacation (${household.vacation_start} to ${household.vacation_end}). Pass ignore_vacation=true to override.`
      );
    }

    const merchantId =
      input.merchant_id ??
      household.default_merchant_id ??
      '11111111-1111-4111-8111-111111111111';

    const { data: merchant, error: mErr } = await supabase
      .from('merchants')
      .select('id, store_name, locality, delivery_fee_paise, free_delivery_above_paise, min_order_paise')
      .eq('id', merchantId)
      .eq('is_active', true)
      .maybeSingle();

    if (mErr || !merchant) {
      throw new DomainError('ERR_NOT_FOUND', 'Participating merchant not found or inactive');
    }

    const { data: catalogRows, error: cErr } = await supabase
      .from('merchant_products')
      .select('*')
      .eq('merchant_id', merchantId)
      .eq('is_available', true)
      .gt('stock_qty', 0);

    if (cErr) {
      throw new DomainError('ERR_INTERNAL', `Catalogue lookup failed: ${cErr.message}`);
    }

    const catalog = (catalogRows ?? []) as CatalogProduct[];
    const catalogById = new Map(catalog.map((p) => [p.id, p]));

    const { data: essentials } = await supabase
      .from('household_essentials')
      .select('*')
      .eq('household_id', household.id);

    const estimates = estimateEssentialNeeds((essentials ?? []) as EssentialRecord[], {
      lookaheadDays: input.lookahead_days,
    });

    const draftItems: DraftBasketItem[] = [];
    const unavailableNotices: string[] = [];
    const seenProductIds = new Set<string>();

    for (const est of estimates) {
      let chosen = est.preferredProductId ? catalogById.get(est.preferredProductId) : undefined;
      let stockNote = est.reason;

      if (!chosen && est.substituteGroup) {
        const dietary = household.dietary_preferences ?? [];
        const fallback = catalog
          .filter(
            (p) =>
              p.substitute_group === est.substituteGroup &&
              !seenProductIds.has(p.id) &&
              p.stock_qty >= est.recommendedQty &&
              dietary.every((d) => p.dietary_tags.map((t) => t.toLowerCase()).includes(d.toLowerCase()))
          )
          .sort((a, b) => a.selling_price_paise - b.selling_price_paise)[0];
        if (fallback) {
          chosen = fallback;
          stockNote = `${est.reason} (auto-matched in-stock alternative)`;
        }
      }

      if (!chosen || seenProductIds.has(chosen.id)) {
        unavailableNotices.push(`${est.canonicalName} is currently out of stock at ${merchant.store_name}`);
        continue;
      }

      const qty = Math.min(est.recommendedQty, chosen.stock_qty);
      seenProductIds.add(chosen.id);
      draftItems.push({
        essential_id: est.essentialId,
        product: chosen,
        qty,
        priority: est.priority,
        reason: stockNote,
      });
    }

    if (draftItems.length === 0) {
      return {
        basket: null,
        items: [],
        message: 'No essentials are currently due within the lookahead window or available in stock.',
        unavailable_notices: unavailableNotices,
      };
    }

    const budget = await getMonthlyBudgetSummary(supabase, household);
    const cycleCap =
      input.cycle_budget_inr !== undefined
        ? Math.round(input.cycle_budget_inr * 100)
        : budget.cycleCapPaise;

    const optimized = optimizeBasketBudget({
      items: draftItems,
      catalog,
      merchant: merchant as MerchantRules,
      cycleBudgetPaise: cycleCap,
      remainingMonthlyBudgetPaise: budget.remainingMonthlyPaise,
      dietaryPreferences: household.dietary_preferences ?? [],
    });

    const cycleKey = `adhoc:${crypto.randomUUID()}`;
    const { data: basketRow, error: bErr } = await supabase
      .from('smart_baskets')
      .insert({
        household_id: household.id,
        merchant_id: merchant.id,
        cycle_key: cycleKey,
        status: 'awaiting_approval',
        subtotal_paise: optimized.subtotalPaise,
        delivery_fee_paise: optimized.deliveryFeePaise,
        total_paise: optimized.totalPaise,
        budget_cap_paise: optimized.effectiveCapPaise,
        estimated_savings_paise: optimized.estimatedSavingsPaise,
        optimization_notes: optimized.notes,
        budget_override_approved: false,
      })
      .select('*')
      .single();

    if (bErr || !basketRow) {
      throw new DomainError('ERR_INTERNAL', `Failed to persist smart basket: ${bErr?.message}`);
    }

    const itemPayloads = optimized.items.map((item) => ({
      basket_id: basketRow.id,
      essential_id: item.essential_id,
      product_id: item.product.id,
      qty: item.qty,
      unit_price_paise: item.product.selling_price_paise,
      line_total_paise: item.lineTotalPaise,
      priority: item.priority,
      reason: item.reason,
      was_substituted: item.wasSubstituted,
      original_product_id: item.originalProductId,
    }));

    const { data: insertedItems, error: iErr } = await supabase
      .from('smart_basket_items')
      .insert(itemPayloads)
      .select('*, merchant_products!smart_basket_items_product_id_fkey(name, brand, unit_label, sku, category)');

    if (iErr) {
      throw new DomainError('ERR_INTERNAL', `Failed to persist basket items: ${iErr.message}`);
    }

    return formatBasketWidgetResponse(basketRow, insertedItems ?? [], {
      merchant_name: merchant.store_name,
      optimization_status: optimized.status,
      swap_savings_inr: formatPaiseToInr(optimized.swapSavingsPaise),
      deferred_total_inr: formatPaiseToInr(optimized.deferredTotalPaise),
      budget_reduction_inr: formatPaiseToInr(optimized.budgetReductionPaise),
      deferred_items: optimized.deferredItems.map((d) => ({
        name: d.name,
        priority: d.priority,
        saved_inr: formatPaiseToInr(d.savedPaise),
      })),
      meets_min_order: optimized.meetsMinOrder,
      requires_budget_override: optimized.requiresBudgetOverride,
      shortfall_inr: formatPaiseToInr(optimized.shortfallPaise),
      unavailable_notices: unavailableNotices,
      monthly_remaining_inr: formatPaiseToInr(budget.remainingMonthlyPaise),
    });
  }

  @Tool({
    name: 'optimize_basket_budget',
    description:
      'Run the 3-phase deterministic budget optimizer (value swaps, pack downsizes, optional/flexible deferral while protecting must-have items) on an existing smart basket.',
    inputSchema: optimizeBasketSchema,
    taskSupport: 'optional',
  })
  @Widget('budget-meter')
  @UseGuards(HouseholdAuthGuard)
  @UseInterceptors(AuditLoggingInterceptor)
  async optimizeBasketBudgetTool(
    input: z.infer<typeof optimizeBasketSchema>,
    ctx: ExecutionContext
  ) {
    const { supabase, household } = await resolveOwnedHousehold(ctx);

    const { data: basket, error: bErr } = await supabase
      .from('smart_baskets')
      .select('*')
      .eq('id', input.basket_id)
      .eq('household_id', household.id)
      .maybeSingle();

    if (bErr || !basket) {
      throw new DomainError('ERR_NOT_FOUND', 'Smart basket not found');
    }
    if (!['draft', 'awaiting_approval'].includes(basket.status)) {
      throw new DomainError('ERR_BASKET_ALREADY_ORDERED', `Cannot optimize basket in status ${basket.status}`);
    }

    const { data: merchant } = await supabase
      .from('merchants')
      .select('id, delivery_fee_paise, free_delivery_above_paise, min_order_paise')
      .eq('id', basket.merchant_id)
      .single();

    const { data: catalogRows } = await supabase
      .from('merchant_products')
      .select('*')
      .eq('merchant_id', basket.merchant_id)
      .eq('is_available', true)
      .gt('stock_qty', 0);

    const catalog = (catalogRows ?? []) as CatalogProduct[];
    const catalogById = new Map(catalog.map((p) => [p.id, p]));

    const { data: currentItems } = await supabase
      .from('smart_basket_items')
      .select('*')
      .eq('basket_id', basket.id);

    const draftItems: DraftBasketItem[] = [];
    for (const row of currentItems ?? []) {
      const prod = catalogById.get(row.product_id);
      if (!prod) continue;
      draftItems.push({
        essential_id: row.essential_id,
        product: prod,
        qty: row.qty,
        priority: row.priority,
        reason: row.reason,
      });
    }

    const budget = await getMonthlyBudgetSummary(supabase, household);
    const targetCap =
      input.target_budget_inr !== undefined
        ? Math.round(input.target_budget_inr * 100)
        : Number(basket.budget_cap_paise);

    const optimized = optimizeBasketBudget({
      items: draftItems,
      catalog,
      merchant: merchant as MerchantRules,
      cycleBudgetPaise: targetCap,
      remainingMonthlyBudgetPaise: budget.remainingMonthlyPaise,
      dietaryPreferences: household.dietary_preferences ?? [],
    });

    await supabase.from('smart_basket_items').delete().eq('basket_id', basket.id);
    if (optimized.items.length > 0) {
      await supabase.from('smart_basket_items').insert(
        optimized.items.map((item) => ({
          basket_id: basket.id,
          essential_id: item.essential_id,
          product_id: item.product.id,
          qty: item.qty,
          unit_price_paise: item.product.selling_price_paise,
          line_total_paise: item.lineTotalPaise,
          priority: item.priority,
          reason: item.reason,
          was_substituted: item.wasSubstituted,
          original_product_id: item.originalProductId,
        }))
      );
    }

    await supabase
      .from('smart_baskets')
      .update({
        subtotal_paise: optimized.subtotalPaise,
        delivery_fee_paise: optimized.deliveryFeePaise,
        total_paise: optimized.totalPaise,
        budget_cap_paise: optimized.effectiveCapPaise,
        estimated_savings_paise: optimized.estimatedSavingsPaise,
        optimization_notes: optimized.notes,
      })
      .eq('id', basket.id);

    return {
      basket_id: basket.id,
      status: optimized.status,
      monthly_cap_inr: formatPaiseToInr(budget.monthlyCapPaise),
      net_spent_inr: formatPaiseToInr(budget.netSpentPaise),
      remaining_monthly_inr: formatPaiseToInr(budget.remainingMonthlyPaise),
      utilization_percent:
        budget.monthlyCapPaise > 0
          ? Math.min(100, Math.round((budget.netSpentPaise / budget.monthlyCapPaise) * 100))
          : 0,
      basket_total_inr: formatPaiseToInr(optimized.totalPaise),
      effective_cap_inr: formatPaiseToInr(optimized.effectiveCapPaise),
      estimated_savings_inr: formatPaiseToInr(optimized.estimatedSavingsPaise),
      swap_savings_inr: formatPaiseToInr(optimized.swapSavingsPaise),
      deferred_total_inr: formatPaiseToInr(optimized.deferredTotalPaise),
      deferred_items: optimized.deferredItems.map((d) => ({
        name: d.name,
        priority: d.priority,
        saved_inr: formatPaiseToInr(d.savedPaise),
      })),
      requires_budget_override: optimized.requiresBudgetOverride,
      shortfall_inr: formatPaiseToInr(optimized.shortfallPaise),
      notes: optimized.notes,
    };
  }

  @Tool({
    name: 'modify_basket',
    description:
      'Modify a draft or awaiting_approval smart basket (set quantity, add item, remove/skip item, or swap product) and deterministically recalculate totals.',
    inputSchema: modifyBasketSchema,
  })
  @Widget('smart-basket')
  @UseGuards(HouseholdAuthGuard)
  @UseInterceptors(AuditLoggingInterceptor)
  async modifyBasket(input: z.infer<typeof modifyBasketSchema>, ctx: ExecutionContext) {
    const { supabase, household } = await resolveOwnedHousehold(ctx);

    const { data: basket, error: bErr } = await supabase
      .from('smart_baskets')
      .select('*')
      .eq('id', input.basket_id)
      .eq('household_id', household.id)
      .maybeSingle();

    if (bErr || !basket) {
      throw new DomainError('ERR_NOT_FOUND', 'Smart basket not found');
    }
    if (!['draft', 'awaiting_approval'].includes(basket.status)) {
      throw new DomainError('ERR_BASKET_ALREADY_ORDERED', `Cannot modify basket in status ${basket.status}`);
    }

    if (input.action === 'remove_item' || input.action === 'skip_item') {
      await supabase
        .from('smart_basket_items')
        .delete()
        .eq('basket_id', basket.id)
        .eq('product_id', input.product_id);
    } else if (input.action === 'set_qty' || input.action === 'add_item') {
      const qty = input.qty ?? 1;
      const { data: prod } = await supabase
        .from('merchant_products')
        .select('*')
        .eq('id', input.product_id)
        .eq('merchant_id', basket.merchant_id)
        .eq('is_available', true)
        .maybeSingle();

      if (!prod || prod.stock_qty < qty) {
        throw new DomainError('ERR_STOCK_INSUFFICIENT', 'Requested product unavailable or insufficient stock');
      }

      await supabase.from('smart_basket_items').upsert(
        {
          basket_id: basket.id,
          product_id: prod.id,
          qty,
          unit_price_paise: prod.selling_price_paise,
          line_total_paise: qty * prod.selling_price_paise,
          priority: 'flexible',
          reason: input.action === 'add_item' ? 'Manually added by household' : 'Quantity updated by household',
        },
        { onConflict: 'basket_id,product_id' }
      );
    } else if (input.action === 'swap_product') {
      if (!input.replacement_product_id) {
        throw new DomainError('ERR_VALIDATION', 'replacement_product_id required for swap_product');
      }
      const { data: existingItem } = await supabase
        .from('smart_basket_items')
        .select('*')
        .eq('basket_id', basket.id)
        .eq('product_id', input.product_id)
        .maybeSingle();

      const qty = input.qty ?? existingItem?.qty ?? 1;
      const { data: rep } = await supabase
        .from('merchant_products')
        .select('*')
        .eq('id', input.replacement_product_id)
        .eq('merchant_id', basket.merchant_id)
        .eq('is_available', true)
        .maybeSingle();

      if (!rep || rep.stock_qty < qty) {
        throw new DomainError('ERR_STOCK_INSUFFICIENT', 'Replacement product unavailable or insufficient stock');
      }

      await supabase
        .from('smart_basket_items')
        .delete()
        .eq('basket_id', basket.id)
        .eq('product_id', input.product_id);

      await supabase.from('smart_basket_items').insert({
        basket_id: basket.id,
        essential_id: existingItem?.essential_id ?? null,
        product_id: rep.id,
        qty,
        unit_price_paise: rep.selling_price_paise,
        line_total_paise: qty * rep.selling_price_paise,
        priority: existingItem?.priority ?? 'flexible',
        reason: 'Swapped by household',
        was_substituted: true,
        original_product_id: input.product_id,
      });
    }

    const { data: items } = await supabase
      .from('smart_basket_items')
      .select('*, merchant_products!smart_basket_items_product_id_fkey(name, brand, unit_label, sku, category)')
      .eq('basket_id', basket.id);

    const { data: merchant } = await supabase
      .from('merchants')
      .select('id, store_name, delivery_fee_paise, free_delivery_above_paise, min_order_paise')
      .eq('id', basket.merchant_id)
      .single();

    const subtotal = (items ?? []).reduce((sum, i) => sum + Number(i.line_total_paise), 0);
    const deliveryFee = computeDeliveryFeePaise(subtotal, merchant as MerchantRules);
    const total = subtotal + deliveryFee;

    const { data: updatedBasket } = await supabase
      .from('smart_baskets')
      .update({
        subtotal_paise: subtotal,
        delivery_fee_paise: deliveryFee,
        total_paise: total,
      })
      .eq('id', basket.id)
      .select('*')
      .single();

    return formatBasketWidgetResponse(updatedBasket!, items ?? [], {
      merchant_name: merchant?.store_name,
      within_budget: total <= Number(updatedBasket!.budget_cap_paise),
      meets_min_order: subtotal >= Number(merchant?.min_order_paise ?? 0),
    });
  }

  @Tool({
    name: 'approve_basket',
    description:
      'Validate live kirana stock, live prices, merchant minimum order, and budget limits before marking a basket approved for order placement.',
    inputSchema: approveBasketSchema,
  })
  @Widget('smart-basket')
  @UseGuards(HouseholdAuthGuard)
  @UseInterceptors(AuditLoggingInterceptor)
  async approveBasket(input: z.infer<typeof approveBasketSchema>, ctx: ExecutionContext) {
    const { supabase, household } = await resolveOwnedHousehold(ctx);

    const { data: basket } = await supabase
      .from('smart_baskets')
      .select('*')
      .eq('id', input.basket_id)
      .eq('household_id', household.id)
      .maybeSingle();

    if (!basket) {
      throw new DomainError('ERR_NOT_FOUND', 'Smart basket not found');
    }
    if (basket.status === 'converted_to_order') {
      throw new DomainError('ERR_BASKET_ALREADY_ORDERED', 'Basket is already converted to an order');
    }

    const { data: items } = await supabase
      .from('smart_basket_items')
      .select('*')
      .eq('basket_id', basket.id);

    if (!items || items.length === 0) {
      throw new DomainError('ERR_VALIDATION', 'Cannot approve an empty basket');
    }

    const { data: merchant } = await supabase
      .from('merchants')
      .select('id, store_name, delivery_fee_paise, free_delivery_above_paise, min_order_paise')
      .eq('id', basket.merchant_id)
      .single();

    let liveSubtotal = 0;
    let priceChanged = false;

    for (const item of items) {
      const { data: prod } = await supabase
        .from('merchant_products')
        .select('id, name, selling_price_paise, stock_qty, is_available')
        .eq('id', item.product_id)
        .single();

      if (!prod || !prod.is_available || prod.stock_qty < item.qty) {
        throw new DomainError(
          'ERR_STOCK_INSUFFICIENT',
          `Insufficient stock for ${prod?.name ?? item.product_id}`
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
      throw new DomainError(
        'ERR_PRICE_CHANGED',
        `Live merchant prices changed (updated total ${formatPaiseToInr(liveTotal)}). Please review and approve again.`
      );
    }

    if (liveSubtotal < Number(merchant?.min_order_paise ?? 0)) {
      throw new DomainError(
        'ERR_MIN_ORDER_NOT_MET',
        `Subtotal ${formatPaiseToInr(liveSubtotal)} is below minimum order ${formatPaiseToInr(Number(merchant?.min_order_paise ?? 0))}`
      );
    }

    const budget = await getMonthlyBudgetSummary(supabase, household);
    const effectiveCap = Math.min(Number(basket.budget_cap_paise), budget.remainingMonthlyPaise);

    if (!input.allow_budget_override && liveTotal > effectiveCap) {
      throw new DomainError(
        'ERR_BUDGET_EXCEEDED',
        `Basket total ${formatPaiseToInr(liveTotal)} exceeds cap ${formatPaiseToInr(effectiveCap)}. Run optimize_basket_budget or pass allow_budget_override=true.`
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
        budget_override_approved: input.allow_budget_override,
      })
      .eq('id', basket.id)
      .select('*')
      .single();

    const { data: refreshedItems } = await supabase
      .from('smart_basket_items')
      .select('*, merchant_products!smart_basket_items_product_id_fkey(name, brand, unit_label, sku, category)')
      .eq('basket_id', basket.id);

    return formatBasketWidgetResponse(approvedBasket!, refreshedItems ?? [], {
      merchant_name: merchant?.store_name,
      ready_for_order: true,
      suggested_idempotency_key: `order:${basket.id}:${approvedAt}`,
    });
  }
}
