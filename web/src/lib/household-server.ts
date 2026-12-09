import crypto from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { estimateEssentialNeeds, isDateInVacation } from '@/domain/consumption';
import {
  computeDeliveryFeePaise,
  formatPaiseToInr,
  optimizeBasketBudget,
} from '@/domain/budget-optimizer';
import type {
  CatalogProduct,
  DraftBasketItem,
  EssentialRecord,
  MerchantRules,
} from '@/domain/types';

export function getMonthKey(timezone: string = 'Asia/Kolkata', now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(now);
  const year = parts.find((p) => p.type === 'year')?.value ?? String(now.getUTCFullYear());
  const month = parts.find((p) => p.type === 'month')?.value ?? String(now.getUTCMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export async function getMonthlyLedgerSummary(
  supabase: SupabaseClient,
  household: { id: string; monthly_budget_paise: number; cycle_budget_paise: number; timezone: string }
) {
  const monthKey = getMonthKey(household.timezone);
  const { data: rows } = await supabase
    .from('budget_ledger')
    .select('entry_type, amount_paise, description, created_at')
    .eq('household_id', household.id)
    .eq('month_key', monthKey)
    .order('created_at', { ascending: false });

  let debits = 0;
  let refunds = 0;
  for (const r of rows ?? []) {
    if (r.entry_type === 'order_debit' || r.entry_type === 'manual_adjustment') {
      debits += Number(r.amount_paise);
    } else if (r.entry_type === 'order_refund') {
      refunds += Number(r.amount_paise);
    }
  }

  const netSpentPaise = Math.max(0, debits - refunds);
  const monthlyCapPaise = Number(household.monthly_budget_paise);
  const remainingMonthlyPaise = Math.max(0, monthlyCapPaise - netSpentPaise);
  const cycleCapPaise = Number(household.cycle_budget_paise);

  return {
    monthKey,
    monthlyCapPaise,
    cycleCapPaise,
    netSpentPaise,
    refundsPaise: refunds,
    remainingMonthlyPaise,
    effectiveCycleCapPaise: Math.min(cycleCapPaise, remainingMonthlyPaise),
    entries: rows ?? [],
  };
}

export async function generateSmartBasketForHousehold(params: {
  supabase: SupabaseClient;
  household: {
    id: string;
    member_count: number;
    dietary_preferences: string[];
    monthly_budget_paise: number;
    cycle_budget_paise: number;
    timezone: string;
    default_merchant_id: string | null;
    vacation_start: string | null;
    vacation_end: string | null;
  };
  scheduleId?: string | null;
  cycleKey?: string;
  cycleBudgetOverridePaise?: number;
  ignoreVacation?: boolean;
  lookaheadDays?: number;
}) {
  const { supabase, household } = params;

  if (!params.ignoreVacation && isDateInVacation(new Date(), household.vacation_start, household.vacation_end)) {
    return {
      errorCode: 'ERR_VACATION_ACTIVE' as const,
      errorMessage: `Vacation mode active (${household.vacation_start} to ${household.vacation_end})`,
    };
  }

  const merchantId = household.default_merchant_id ?? '11111111-1111-4111-8111-111111111111';
  const { data: merchant } = await supabase
    .from('merchants')
    .select('id, store_name, delivery_fee_paise, free_delivery_above_paise, min_order_paise')
    .eq('id', merchantId)
    .eq('is_active', true)
    .maybeSingle();

  if (!merchant) {
    return { errorCode: 'ERR_NOT_FOUND' as const, errorMessage: 'No active kirana merchant configured' };
  }

  const { data: catalogRows } = await supabase
    .from('merchant_products')
    .select('*')
    .eq('merchant_id', merchant.id)
    .eq('is_available', true)
    .gt('stock_qty', 0);

  const catalog = (catalogRows ?? []) as CatalogProduct[];
  const catalogById = new Map(catalog.map((p) => [p.id, p]));

  const { data: essentials } = await supabase
    .from('household_essentials')
    .select('*')
    .eq('household_id', household.id);

  const estimates = estimateEssentialNeeds((essentials ?? []) as EssentialRecord[], {
    lookaheadDays: params.lookaheadDays ?? 3,
  });

  const draftItems: DraftBasketItem[] = [];
  const seen = new Set<string>();
  const unavailableNotices: string[] = [];

  for (const est of estimates) {
    let chosen = est.preferredProductId ? catalogById.get(est.preferredProductId) : undefined;
    let reason = est.reason;

    if (!chosen && est.substituteGroup) {
      const dietary = household.dietary_preferences ?? [];
      chosen = catalog
        .filter(
          (p) =>
            p.substitute_group === est.substituteGroup &&
            !seen.has(p.id) &&
            p.stock_qty >= est.recommendedQty &&
            dietary.every((d) => p.dietary_tags.map((t) => t.toLowerCase()).includes(d.toLowerCase()))
        )
        .sort((a, b) => a.selling_price_paise - b.selling_price_paise)[0];
      if (chosen) reason = `${est.reason} (auto-matched in-stock SKU)`;
    }

    if (!chosen || seen.has(chosen.id)) {
      unavailableNotices.push(`${est.canonicalName} is currently out of stock`);
      continue;
    }

    seen.add(chosen.id);
    draftItems.push({
      essential_id: est.essentialId,
      product: chosen,
      qty: Math.min(est.recommendedQty, chosen.stock_qty),
      priority: est.priority,
      reason,
    });
  }

  if (draftItems.length === 0) {
    return {
      basket: null,
      items: [],
      unavailableNotices,
      message: 'All configured essentials are stocked beyond your lookahead window.',
    };
  }

  const ledger = await getMonthlyLedgerSummary(supabase, household);
  const optimized = optimizeBasketBudget({
    items: draftItems,
    catalog,
    merchant: merchant as MerchantRules,
    cycleBudgetPaise: params.cycleBudgetOverridePaise ?? ledger.cycleCapPaise,
    remainingMonthlyBudgetPaise: ledger.remainingMonthlyPaise,
    dietaryPreferences: household.dietary_preferences ?? [],
  });

  const cycleKey = params.cycleKey ?? `adhoc:${crypto.randomUUID()}`;

  // If scheduled cycleKey already exists, return existing without duplicating
  if (params.cycleKey) {
    const { data: existing } = await supabase
      .from('smart_baskets')
      .select('*, smart_basket_items(*, merchant_products!smart_basket_items_product_id_fkey(name, brand, unit_label, category, sku, substitute_group))')
      .eq('household_id', household.id)
      .eq('cycle_key', params.cycleKey)
      .maybeSingle();
    if (existing) {
      return { deduplicated: true, basket: existing, items: existing.smart_basket_items ?? [], optimized: null };
    }
  }

  const { data: basket, error: bErr } = await supabase
    .from('smart_baskets')
    .insert({
      household_id: household.id,
      merchant_id: merchant.id,
      schedule_id: params.scheduleId ?? null,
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

  if (bErr || !basket) {
    return { errorCode: 'ERR_INTERNAL' as const, errorMessage: bErr?.message ?? 'Basket persistence failed' };
  }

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

  const { data: fullItems } = await supabase
    .from('smart_basket_items')
    .select('*, merchant_products!smart_basket_items_product_id_fkey(name, brand, unit_label, category, sku, substitute_group)')
    .eq('basket_id', basket.id);

  return {
    deduplicated: false,
    basket,
    items: fullItems ?? [],
    optimized,
    unavailableNotices,
    merchant,
  };
}

export async function recomputeBasketTotals(
  supabase: SupabaseClient,
  basketId: string,
  merchant: MerchantRules
) {
  const { data: items } = await supabase
    .from('smart_basket_items')
    .select('*')
    .eq('basket_id', basketId);

  const subtotal = (items ?? []).reduce((sum, i) => sum + Number(i.line_total_paise), 0);
  const deliveryFee = computeDeliveryFeePaise(subtotal, merchant);
  const total = subtotal + deliveryFee;

  const { data: updated } = await supabase
    .from('smart_baskets')
    .update({
      subtotal_paise: subtotal,
      delivery_fee_paise: deliveryFee,
      total_paise: total,
    })
    .eq('id', basketId)
    .select('*')
    .single();

  return { updated, totalInr: formatPaiseToInr(total) };
}
