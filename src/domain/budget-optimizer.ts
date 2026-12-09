import type {
  BudgetOptimizationResult,
  CatalogProduct,
  EssentialPriority,
  MerchantRules,
  OptimizationNote,
  OptimizedBasketItem,
  DraftBasketItem,
} from './types.js';

export function formatPaiseToInr(paise: number): string {
  const safe = Math.round(paise);
  return `₹${(safe / 100).toFixed(2)}`;
}

export function computeDeliveryFeePaise(subtotalPaise: number, merchant: MerchantRules): number {
  if (subtotalPaise <= 0) return 0;
  return subtotalPaise >= merchant.free_delivery_above_paise ? 0 : merchant.delivery_fee_paise;
}

function matchesDietary(product: CatalogProduct, dietaryPreferences: string[]): boolean {
  if (dietaryPreferences.length === 0) return true;
  const tags = new Set(product.dietary_tags.map((t) => t.toLowerCase()));
  return dietaryPreferences.every((pref) => tags.has(pref.toLowerCase()));
}

function unitPricePerBaseUnit(product: CatalogProduct): number {
  return product.selling_price_paise / Math.max(1, product.unit_grams_or_ml);
}

function computeTotals(items: OptimizedBasketItem[], merchant: MerchantRules) {
  let subtotalPaise = 0;
  for (const item of items) {
    item.lineTotalPaise = item.qty * item.product.selling_price_paise;
    subtotalPaise += item.lineTotalPaise;
  }
  const deliveryFeePaise = computeDeliveryFeePaise(subtotalPaise, merchant);
  return {
    subtotalPaise,
    deliveryFeePaise,
    totalPaise: subtotalPaise + deliveryFeePaise,
  };
}

/**
 * Deterministic 3-Phase Budget Optimizer (Integer Paise):
 * - Phase A1: Value brand swap (strictly lower unit price AND lower pack price)
 * - Phase A2: Pack-size downsize (lower pack price in same substitute_group)
 * - Phase B: Priority-based trim/deferral (optional -> flexible; NEVER auto-drops must_have)
 * - Phase C: Hard guardrail flagging unresolvable shortfall
 */
export function optimizeBasketBudget(params: {
  items: DraftBasketItem[];
  catalog: CatalogProduct[];
  merchant: MerchantRules;
  cycleBudgetPaise: number;
  remainingMonthlyBudgetPaise: number;
  dietaryPreferences?: string[];
}): BudgetOptimizationResult {
  const dietary = params.dietaryPreferences ?? [];
  const effectiveCapPaise = Math.max(
    0,
    Math.min(params.cycleBudgetPaise, params.remainingMonthlyBudgetPaise)
  );

  const working: OptimizedBasketItem[] = params.items.map((item) => ({
    ...item,
    wasSubstituted: false,
    originalProductId: null,
    lineTotalPaise: item.qty * item.product.selling_price_paise,
  }));

  const notes: OptimizationNote[] = [];
  const deferredItems: BudgetOptimizationResult['deferredItems'] = [];
  const initialTotals = computeTotals(working, params.merchant);
  let totals = { ...initialTotals };

  if (totals.totalPaise <= effectiveCapPaise) {
    return {
      status: 'within_budget',
      items: working,
      deferredItems,
      subtotalPaise: totals.subtotalPaise,
      deliveryFeePaise: totals.deliveryFeePaise,
      totalPaise: totals.totalPaise,
      effectiveCapPaise,
      estimatedSavingsPaise: 0,
      meetsMinOrder: totals.subtotalPaise >= params.merchant.min_order_paise,
      requiresBudgetOverride: false,
      shortfallPaise: 0,
      notes,
    };
  }

  // Phase A1: Value brand swaps (lower unit price AND lower pack price)
  const usedProductIds = () => new Set(working.map((w) => w.product.id));

  const a1Candidates = working
    .map((item, idx) => {
      if (!item.product.substitute_group) return null;
      const curUnit = unitPricePerBaseUnit(item.product);
      const alts = params.catalog
        .filter(
          (p) =>
            p.id !== item.product.id &&
            !usedProductIds().has(p.id) &&
            p.is_available &&
            p.stock_qty >= item.qty &&
            p.substitute_group === item.product.substitute_group &&
            p.selling_price_paise < item.product.selling_price_paise &&
            unitPricePerBaseUnit(p) <= curUnit &&
            matchesDietary(p, dietary)
        )
        .sort((a, b) => a.selling_price_paise - b.selling_price_paise);
      if (alts.length === 0) return null;
      const best = alts[0];
      const savings = (item.product.selling_price_paise - best.selling_price_paise) * item.qty;
      return { idx, best, savings };
    })
    .filter((c): c is NonNullable<typeof c> => c !== null)
    .sort((a, b) => b.savings - a.savings);

  for (const cand of a1Candidates) {
    if (totals.totalPaise <= effectiveCapPaise) break;
    const target = working[cand.idx];
    if (usedProductIds().has(cand.best.id)) continue;
    const prevProduct = target.product;
    target.originalProductId = target.originalProductId ?? prevProduct.id;
    target.product = cand.best;
    target.wasSubstituted = true;
    target.reason = `Value swap from ${prevProduct.brand} (${formatPaiseToInr(prevProduct.selling_price_paise)})`;
    totals = computeTotals(working, params.merchant);
    notes.push({
      phase: 'A1_value_swap',
      message: `Swapped ${prevProduct.brand} ${prevProduct.name} -> ${cand.best.brand} ${cand.best.name} (saves ${formatPaiseToInr(cand.savings)})`,
      savingsPaise: cand.savings,
    });
  }

  // Phase A2: Pack-size downsize (lower out-of-pocket pack price, even if unit price is higher)
  if (totals.totalPaise > effectiveCapPaise) {
    const a2Candidates = working
      .map((item, idx) => {
        if (!item.product.substitute_group) return null;
        const alts = params.catalog
          .filter(
            (p) =>
              p.id !== item.product.id &&
              !usedProductIds().has(p.id) &&
              p.is_available &&
              p.stock_qty >= item.qty &&
              p.substitute_group === item.product.substitute_group &&
              p.selling_price_paise < item.product.selling_price_paise &&
              matchesDietary(p, dietary)
          )
          .sort((a, b) => a.selling_price_paise - b.selling_price_paise);
        if (alts.length === 0) return null;
        const best = alts[0];
        const savings = (item.product.selling_price_paise - best.selling_price_paise) * item.qty;
        return { idx, best, savings };
      })
      .filter((c): c is NonNullable<typeof c> => c !== null)
      .sort((a, b) => b.savings - a.savings);

    for (const cand of a2Candidates) {
      if (totals.totalPaise <= effectiveCapPaise) break;
      const target = working[cand.idx];
      if (usedProductIds().has(cand.best.id)) continue;
      const prevProduct = target.product;
      target.originalProductId = target.originalProductId ?? prevProduct.id;
      target.product = cand.best;
      target.wasSubstituted = true;
      target.reason = `Downsized pack from ${prevProduct.unit_label} to fit cycle budget`;
      totals = computeTotals(working, params.merchant);
      notes.push({
        phase: 'A2_pack_downsize',
        message: `Downsized ${prevProduct.name} (${prevProduct.unit_label}) -> ${cand.best.unit_label} (saves ${formatPaiseToInr(cand.savings)}; smaller pack unit-rate trade-off)`,
        savingsPaise: cand.savings,
      });
    }
  }

  // Phase B: Trim qty (>1 -> 1) or defer optional -> flexible (NEVER touch must_have)
  const trimPriorityOrder: EssentialPriority[] = ['optional', 'flexible'];
  for (const prio of trimPriorityOrder) {
    if (totals.totalPaise <= effectiveCapPaise) break;

    for (const item of working) {
      if (totals.totalPaise <= effectiveCapPaise) break;
      if (item.priority !== prio || item.qty <= 1) continue;
      const prevQty = item.qty;
      while (item.qty > 1 && totals.totalPaise > effectiveCapPaise) {
        item.qty -= 1;
        totals = computeTotals(working, params.merchant);
      }
      if (item.qty < prevQty) {
        const saved = (prevQty - item.qty) * item.product.selling_price_paise;
        notes.push({
          phase: 'B_qty_trim',
          message: `Reduced ${item.product.name} qty from ${prevQty} to ${item.qty} (saves ${formatPaiseToInr(saved)})`,
          savingsPaise: saved,
        });
      }
    }

    // Defer whole optional/flexible items if still over cap
    for (let i = working.length - 1; i >= 0; i--) {
      if (totals.totalPaise <= effectiveCapPaise) break;
      const item = working[i];
      if (item.priority !== prio) continue;
      const saved = item.qty * item.product.selling_price_paise;
      working.splice(i, 1);
      deferredItems.push({ name: item.product.name, priority: prio, savedPaise: saved });
      totals = computeTotals(working, params.merchant);
      notes.push({
        phase: 'B_item_deferred',
        message: `Deferred ${prio} item "${item.product.name}" to next cycle (saves ${formatPaiseToInr(saved)})`,
        savingsPaise: saved,
      });
    }
  }

  const shortfallPaise = Math.max(0, totals.totalPaise - effectiveCapPaise);
  const requiresBudgetOverride = shortfallPaise > 0;
  const estimatedSavingsPaise = Math.max(0, initialTotals.subtotalPaise - totals.subtotalPaise);

  if (requiresBudgetOverride) {
    notes.push({
      phase: 'C_guardrail',
      message: `Must-have essentials exceed effective cap (${formatPaiseToInr(effectiveCapPaise)}) by ${formatPaiseToInr(shortfallPaise)}. Explicit budget override or manual edit required.`,
      savingsPaise: 0,
    });
  }

  return {
    status: requiresBudgetOverride ? 'over_budget_unresolvable' : 'optimized_within_budget',
    items: working,
    deferredItems,
    subtotalPaise: totals.subtotalPaise,
    deliveryFeePaise: totals.deliveryFeePaise,
    totalPaise: totals.totalPaise,
    effectiveCapPaise,
    estimatedSavingsPaise,
    meetsMinOrder: totals.subtotalPaise >= params.merchant.min_order_paise,
    requiresBudgetOverride,
    shortfallPaise,
    notes,
  };
}
