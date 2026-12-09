export type EssentialPriority = 'must_have' | 'flexible' | 'optional';
export type StockSignal = 'normal' | 'low' | 'plenty';

export interface EssentialRecord {
  id: string;
  canonical_name: string;
  category: string;
  substitute_group: string | null;
  preferred_product_id: string | null;
  default_qty: number;
  base_cycle_days: number;
  ema_cycle_days: number;
  priority: EssentialPriority;
  next_due_at: string;
  is_paused: boolean;
}

export interface ConsumptionEstimate {
  essentialId: string;
  canonicalName: string;
  category: string;
  substituteGroup: string | null;
  preferredProductId: string | null;
  priority: EssentialPriority;
  emaCycleDays: number;
  daysRemaining: number;
  recommendedQty: number;
  urgencyScore: number;
  status: 'overdue' | 'due_soon' | 'stocked';
  reason: string;
}

export interface CatalogProduct {
  id: string;
  sku: string;
  name: string;
  brand: string;
  category: string;
  unit_label: string;
  unit_grams_or_ml: number;
  selling_price_paise: number;
  stock_qty: number;
  is_available: boolean;
  dietary_tags: string[];
  substitute_group: string | null;
}

export interface MerchantRules {
  id: string;
  delivery_fee_paise: number;
  free_delivery_above_paise: number;
  min_order_paise: number;
}

export interface DraftBasketItem {
  essential_id: string | null;
  product: CatalogProduct;
  qty: number;
  priority: EssentialPriority;
  reason: string;
}

export interface OptimizedBasketItem extends DraftBasketItem {
  wasSubstituted: boolean;
  originalProductId: string | null;
  lineTotalPaise: number;
}

export interface OptimizationNote {
  phase: 'A1_value_swap' | 'A2_pack_downsize' | 'B_qty_trim' | 'B_item_deferred' | 'C_guardrail';
  message: string;
  savingsPaise: number;
}

export interface BudgetOptimizationResult {
  status: 'within_budget' | 'optimized_within_budget' | 'over_budget_unresolvable';
  items: OptimizedBasketItem[];
  deferredItems: Array<{ name: string; priority: EssentialPriority; savedPaise: number }>;
  subtotalPaise: number;
  deliveryFeePaise: number;
  totalPaise: number;
  effectiveCapPaise: number;
  estimatedSavingsPaise: number;
  swapSavingsPaise: number;
  deferredTotalPaise: number;
  budgetReductionPaise: number;
  meetsMinOrder: boolean;
  requiresBudgetOverride: boolean;
  shortfallPaise: number;
  notes: OptimizationNote[];
}
