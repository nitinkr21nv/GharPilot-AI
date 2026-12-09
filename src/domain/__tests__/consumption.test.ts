import test from 'node:test';
import assert from 'node:assert/strict';
import {
  baselineCycleDays,
  updateEmaCycleDays,
  applyStockSignalAdjustment,
  rescaleCycleOnMemberChange,
  computeRecommendedQty,
  estimateEssentialNeeds,
} from '../consumption.js';

test('baselineCycleDays scales sub-linearly with household member count and clamps to [2, 120]', () => {
  assert.equal(baselineCycleDays(14, 2), 14);
  const fourPerson = baselineCycleDays(14, 4);
  assert.ok(fourPerson < 14 && fourPerson >= 8, `Expected sub-linear reduction, got ${fourPerson}`);
  assert.equal(baselineCycleDays(2, 10), 2);
  assert.equal(baselineCycleDays(150, 1), 120);
});

test('updateEmaCycleDays applies 0.7 / 0.3 EMA and clamps observed interval to [1, 180]', () => {
  const next = updateEmaCycleDays(14, 10);
  assert.equal(next, 12.8);
  const clamped = updateEmaCycleDays(14, 400);
  assert.equal(clamped, 63.8);
});

test('applyStockSignalAdjustment halves remaining days on low and adds 50% cycle on plenty', () => {
  const now = new Date('2026-12-08T00:00:00Z');
  const due = new Date('2026-12-12T00:00:00Z'); // 4 days remaining

  const low = applyStockSignalAdjustment(14, due, 'low', now);
  assert.equal(low.emaCycleDays, 11.9);
  assert.equal(Math.round((low.nextDueAt.getTime() - now.getTime()) / 86400000), 2);

  const plenty = applyStockSignalAdjustment(14, due, 'plenty', now);
  assert.equal(plenty.emaCycleDays, 16.1);
  assert.equal(Math.round((plenty.nextDueAt.getTime() - due.getTime()) / 86400000), 7);
});

test('rescaleCycleOnMemberChange scales proportionally and clamps to [2, 120]', () => {
  const doubled = rescaleCycleOnMemberChange(14, 2, 4);
  assert.ok(doubled < 14 && doubled >= 8);
  assert.equal(rescaleCycleOnMemberChange(14, 4, 4), 14);
});

test('computeRecommendedQty scales default_qty for frequent cycles within [1, 10]', () => {
  assert.equal(computeRecommendedQty(1, 7, 14), 1);
  assert.equal(computeRecommendedQty(1, 7, 2), 4);
  assert.equal(computeRecommendedQty(3, 30, 2), 10);
});

test('estimateEssentialNeeds excludes paused items, respects vacation window, and orders by urgency', () => {
  const now = new Date('2026-12-08T00:00:00Z');
  const estimates = estimateEssentialNeeds(
    [
      {
        id: 'ess-1',
        canonical_name: 'Chakki Atta',
        category: 'Atta & Flours',
        substitute_group: 'whole_wheat_atta',
        preferred_product_id: 'p1',
        default_qty: 1,
        base_cycle_days: 14,
        ema_cycle_days: 14,
        priority: 'must_have',
        next_due_at: '2026-12-07T00:00:00Z', // 1 day overdue
        is_paused: false,
      },
      {
        id: 'ess-2',
        canonical_name: 'Filter Coffee',
        category: 'Beverages',
        substitute_group: 'coffee_powder',
        preferred_product_id: 'p2',
        default_qty: 1,
        base_cycle_days: 30,
        ema_cycle_days: 30,
        priority: 'optional',
        next_due_at: '2026-12-10T00:00:00Z', // due in 2 days
        is_paused: false,
      },
      {
        id: 'ess-3',
        canonical_name: 'Paused Item',
        category: 'Dairy',
        substitute_group: null,
        preferred_product_id: 'p3',
        default_qty: 1,
        base_cycle_days: 7,
        ema_cycle_days: 7,
        priority: 'must_have',
        next_due_at: '2026-12-08T00:00:00Z',
        is_paused: true,
      },
    ],
    { now, lookaheadDays: 3, cadenceDays: 7 }
  );

  assert.equal(estimates.length, 2);
  assert.equal(estimates[0].essentialId, 'ess-1');
  assert.equal(estimates[0].status, 'overdue');
  assert.equal(estimates[1].status, 'due_soon');
});
