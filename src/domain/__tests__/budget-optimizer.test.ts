import test from 'node:test';
import assert from 'node:assert/strict';
import { optimizeBasketBudget, computeDeliveryFeePaise, formatPaiseToInr } from '../budget-optimizer.js';
import type { CatalogProduct, DraftBasketItem } from '../types.js';

const merchant = {
  id: 'm1',
  delivery_fee_paise: 2500, // ₹25
  free_delivery_above_paise: 49900, // ₹499
  min_order_paise: 19900, // ₹199
};

const catalog: CatalogProduct[] = [
  {
    id: 'atta-prem-5kg',
    sku: 'KIR-ATTA-5KG',
    name: 'Whole Wheat Chakki Atta',
    brand: 'Aashirvaad',
    category: 'Atta & Flours',
    unit_label: '5 kg',
    unit_grams_or_ml: 5000,
    selling_price_paise: 28900,
    stock_qty: 20,
    is_available: true,
    dietary_tags: ['vegetarian', 'vegan'],
    substitute_group: 'whole_wheat_atta',
  },
  {
    id: 'atta-val-5kg',
    sku: 'KIR-ATTA-VAL-5KG',
    name: 'Farmhouse Chakki Atta',
    brand: 'Fortune',
    category: 'Atta & Flours',
    unit_label: '5 kg',
    unit_grams_or_ml: 5000,
    selling_price_paise: 24900,
    stock_qty: 25,
    is_available: true,
    dietary_tags: ['vegetarian', 'vegan'],
    substitute_group: 'whole_wheat_atta',
  },
  {
    id: 'atta-prem-2kg',
    sku: 'KIR-ATTA-2KG',
    name: 'Whole Wheat Chakki Atta',
    brand: 'Aashirvaad',
    category: 'Atta & Flours',
    unit_label: '2 kg',
    unit_grams_or_ml: 2000,
    selling_price_paise: 12900,
    stock_qty: 20,
    is_available: true,
    dietary_tags: ['vegetarian', 'vegan'],
    substitute_group: 'whole_wheat_atta',
  },
  {
    id: 'rice-prem-5kg',
    sku: 'KIR-RICE-5KG',
    name: 'Aged Sona Masoori Rice',
    brand: 'India Gate',
    category: 'Rice & Grains',
    unit_label: '5 kg',
    unit_grams_or_ml: 5000,
    selling_price_paise: 39500,
    stock_qty: 15,
    is_available: true,
    dietary_tags: ['vegetarian', 'vegan'],
    substitute_group: 'staple_rice',
  },
  {
    id: 'rice-val-2kg',
    sku: 'KIR-RICE-2KG',
    name: 'Daily Sona Masoori Rice',
    brand: 'Gupta Gold',
    category: 'Rice & Grains',
    unit_label: '2 kg',
    unit_grams_or_ml: 2000,
    selling_price_paise: 14200,
    stock_qty: 20,
    is_available: true,
    dietary_tags: ['vegetarian', 'vegan'],
    substitute_group: 'staple_rice',
  },
  {
    id: 'coffee-200g',
    sku: 'KIR-COFFEE-200G',
    name: 'Filter Coffee Blend',
    brand: 'Bru',
    category: 'Beverages',
    unit_label: '200 g',
    unit_grams_or_ml: 200,
    selling_price_paise: 23900,
    stock_qty: 10,
    is_available: true,
    dietary_tags: ['vegetarian'],
    substitute_group: 'coffee_powder',
  },
];

test('computeDeliveryFeePaise handles ₹498.99 vs ₹499.00 cliff exactly in integer paise', () => {
  assert.equal(computeDeliveryFeePaise(49899, merchant), 2500);
  assert.equal(computeDeliveryFeePaise(49900, merchant), 0);
  assert.equal(formatPaiseToInr(49899), '₹498.99');
});

test('Phase A1 value brand swap brings basket within budget without dropping must_have items', () => {
  const items: DraftBasketItem[] = [
    {
      essential_id: 'e1',
      product: catalog[0], // 28900
      qty: 1,
      priority: 'must_have',
      reason: 'Overdue staple',
    },
    {
      essential_id: 'e2',
      product: catalog[5], // 23900 -> subtotal 52800 (free delivery)
      qty: 1,
      priority: 'flexible',
      reason: 'Due soon',
    },
  ];

  // Effective cap ₹500.00 (50000 paise); swapping Atta 28900 -> 24900 makes subtotal 48800 + delivery 2500 = 51300 (delivery cliff!)
  // Wait: test ₹520.00 (52000 paise): 48800 + 2500 = 51300 <= 52000!
  const result = optimizeBasketBudget({
    items,
    catalog,
    merchant,
    cycleBudgetPaise: 52000,
    remainingMonthlyBudgetPaise: 100000,
    dietaryPreferences: ['vegetarian'],
  });

  assert.equal(result.status, 'optimized_within_budget');
  assert.equal(result.totalPaise, 51300);
  assert.equal(result.items.length, 2);
  assert.equal(result.items[0].product.id, 'atta-val-5kg');
  assert.equal(result.items[0].wasSubstituted, true);
});

test('Phase A2 pack-size downsize + Phase B optional deferral protects must_have items', () => {
  const items: DraftBasketItem[] = [
    { essential_id: 'e1', product: catalog[0], qty: 1, priority: 'must_have', reason: 'Must have' }, // 28900
    { essential_id: 'e2', product: catalog[3], qty: 1, priority: 'must_have', reason: 'Must have' }, // 39500
    { essential_id: 'e3', product: catalog[5], qty: 1, priority: 'optional', reason: 'Optional' }, // 23900
  ];

  // Budget cap ₹450.00 (45000 paise)
  const result = optimizeBasketBudget({
    items,
    catalog,
    merchant,
    cycleBudgetPaise: 45000,
    remainingMonthlyBudgetPaise: 45000,
    dietaryPreferences: ['vegetarian'],
  });

  assert.equal(result.status, 'optimized_within_budget');
  assert.ok(result.totalPaise <= 45000, `Expected <= 45000, got ${result.totalPaise}`);
  // Both must_have essentials remain in basket; optional coffee deferred
  const mustHaveCount = result.items.filter((i) => i.priority === 'must_have').length;
  assert.equal(mustHaveCount, 2);
});

test('Phase C blocks approval when must_have items alone exceed effective budget cap', () => {
  const items: DraftBasketItem[] = [
    { essential_id: 'e1', product: catalog[2], qty: 1, priority: 'must_have', reason: 'Must have' }, // 12900
    { essential_id: 'e2', product: catalog[4], qty: 1, priority: 'must_have', reason: 'Must have' }, // 14200
  ];
  // Subtotal 27100 + delivery 2500 = 29600; cap = 25000
  const result = optimizeBasketBudget({
    items,
    catalog,
    merchant,
    cycleBudgetPaise: 25000,
    remainingMonthlyBudgetPaise: 25000,
    dietaryPreferences: ['vegetarian'],
  });

  assert.equal(result.status, 'over_budget_unresolvable');
  assert.equal(result.requiresBudgetOverride, true);
  assert.equal(result.shortfallPaise, 4600);
});

test('Enforces merchant minimum order threshold', () => {
  const items: DraftBasketItem[] = [
    { essential_id: 'e1', product: catalog[2], qty: 1, priority: 'must_have', reason: 'Must have' }, // 12900 < 19900
  ];
  const result = optimizeBasketBudget({
    items,
    catalog,
    merchant,
    cycleBudgetPaise: 50000,
    remainingMonthlyBudgetPaise: 50000,
    dietaryPreferences: ['vegetarian'],
  });

  assert.equal(result.meetsMinOrder, false);
});

test('Reconciles swap-then-deferral without double-counting savings or leaving stale swap notes', () => {
  const oatsPrem: CatalogProduct = {
    id: 'oats-prem-1kg',
    sku: 'KIR-OATS-1KG',
    name: 'Rolled Oats',
    brand: 'Quaker',
    category: 'Breakfast',
    unit_label: '1 kg',
    unit_grams_or_ml: 1000,
    selling_price_paise: 18500,
    stock_qty: 15,
    is_available: true,
    dietary_tags: ['vegetarian'],
    substitute_group: 'breakfast_oats',
  };
  const oatsVal: CatalogProduct = {
    id: 'oats-val-1kg',
    sku: 'KIR-OATS-VAL-1KG',
    name: 'Wholegrain Rolled Oats',
    brand: 'Saffola',
    category: 'Breakfast',
    unit_label: '1 kg',
    unit_grams_or_ml: 1000,
    selling_price_paise: 15900,
    stock_qty: 15,
    is_available: true,
    dietary_tags: ['vegetarian'],
    substitute_group: 'breakfast_oats',
  };

  // Must-have: Aashirvaad Atta (28900) -> swaps to Fortune Atta (24900, real swap savings = 4000 paise)
  // Flexible: Quaker Oats (18500) -> Phase A1 swaps to Saffola (15900), then Phase B defers to fit 28000 cap
  const items: DraftBasketItem[] = [
    { essential_id: 'e1', product: catalog[0], qty: 1, priority: 'must_have', reason: 'Must have' },
    { essential_id: 'e2', product: oatsPrem, qty: 1, priority: 'flexible', reason: 'Flexible' },
  ];

  const result = optimizeBasketBudget({
    items,
    catalog: [catalog[0], catalog[1], oatsPrem, oatsVal],
    merchant,
    cycleBudgetPaise: 28000,
    remainingMonthlyBudgetPaise: 100000,
    dietaryPreferences: ['vegetarian'],
  });

  // Only swapped Aashirvaad->Fortune stays in basket; Oats deferred entirely
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].product.id, 'atta-val-5kg');
  assert.equal(result.swapSavingsPaise, 4000);
  assert.equal(result.estimatedSavingsPaise, 4000);
  assert.equal(result.deferredTotalPaise, 18500);
  assert.equal(result.budgetReductionPaise, 22500); // 47400 - 24900 === 4000 + 18500
  assert.equal(result.deferredItems.length, 1);
  assert.equal(result.deferredItems[0].savedPaise, 18500);
  // Ensure no stale swap note remains for the deferred oats item
  assert.equal(result.notes.filter((n) => n.phase === 'A1_value_swap').length, 1);
  assert.ok(!result.notes.some((n) => n.phase === 'A1_value_swap' && /oats/i.test(n.message)));
});
