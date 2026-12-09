import test from 'node:test';
import assert from 'node:assert/strict';
import type { ExecutionContext } from '@nitrostack/core';
import { authorizeHouseholdContext, authorizeMerchantContext } from '../../common/auth-logic.js';
import { deterministicParsePreferences, detectHouseholdIntent } from '../../domain/nl-parser.js';
import { extractPreferencesWithAI, summarizeSpendingWithAI } from '../../common/ai.js';
import { DomainError, mapPgError } from '../../common/errors.js';

function fakeContext(metadata: Record<string, unknown> = {}): ExecutionContext {
  return {
    toolName: 'test_tool',
    requestId: 'req-1',
    metadata,
    logger: {
      info: () => {},
      warn: () => {},
      error: () => {},
      debug: () => {},
    },
  } as unknown as ExecutionContext;
}

test('authorizeHouseholdContext denies unauthenticated requests when MCP_DEMO_MODE is false', async () => {
  const prev = process.env.MCP_DEMO_MODE;
  process.env.MCP_DEMO_MODE = 'false';
  try {
    const allowed = await authorizeHouseholdContext(fakeContext());
    assert.equal(allowed, false);
  } finally {
    process.env.MCP_DEMO_MODE = prev;
  }
});

test('authorizeMerchantContext denies unauthenticated requests when MCP_DEMO_MODE is false', async () => {
  const prev = process.env.MCP_DEMO_MODE;
  process.env.MCP_DEMO_MODE = 'false';
  try {
    const allowed = await authorizeMerchantContext(fakeContext());
    assert.equal(allowed, false);
  } finally {
    process.env.MCP_DEMO_MODE = prev;
  }
});

test('deterministicParsePreferences extracts English and Hindi family size, INR budget, dietary tags, and staples', () => {
  const en = deterministicParsePreferences(
    'We are a family of 4 members, vegetarian and low-sugar, weekly delivery within ₹12,500 per month.'
  );
  assert.equal(en.member_count, 4);
  assert.equal(en.monthly_budget_inr, 12500);
  assert.deepEqual(en.dietary_preferences, ['vegetarian', 'low-sugar']);
  assert.equal(en.cadence, 'weekly');

  const hi = deterministicParsePreferences(
    '4 logon ka shakahari parivar hai, 10 hazar rupaye monthly budget, roz doodh aur atta chahiye.'
  );
  assert.equal(hi.member_count, 4);
  assert.equal(hi.monthly_budget_inr, 10000);
  assert.ok(hi.dietary_preferences?.includes('vegetarian'));
  assert.equal(hi.cadence, 'daily');
  assert.ok(hi.staple_keywords?.includes('Milk'));
  assert.ok(hi.staple_keywords?.includes('Atta'));
});

test('detectHouseholdIntent classifies bilingual intents accurately', () => {
  assert.equal(detectHouseholdIntent('Check what is running low and generate my basket').intent, 'generate_basket');
  assert.equal(detectHouseholdIntent('Pause replenishment for vacation next week').intent, 'pause_vacation');
  assert.equal(detectHouseholdIntent('Kitna budget bacha hai?').intent, 'check_budget');
});

test('AI helpers operate with zero paid API keys and fall back deterministically when HF_API_TOKEN is unset', async () => {
  const prev = process.env.HF_API_TOKEN;
  delete process.env.HF_API_TOKEN;
  try {
    const extracted = await extractPreferencesWithAI('3 people vegetarian ₹9000 monthly');
    assert.equal(extracted.source, 'deterministic_fallback');
    assert.equal(extracted.preferences.member_count, 3);

    const summary = await summarizeSpendingWithAI({
      monthlyBudgetInr: '₹10000.00',
      spentInr: '₹2500.00',
      remainingInr: '₹7500.00',
      topCategories: [{ category: 'Dairy', spentInr: '₹900.00' }],
      savingsInr: '₹120.00',
    });
    assert.equal(summary.source, 'deterministic_fallback');
    assert.ok(summary.narrative.includes('₹2500.00'));
  } finally {
    if (prev) process.env.HF_API_TOKEN = prev;
  }
});

test('mapPgError translates Postgres domain exceptions and unique violations cleanly', () => {
  const err1 = mapPgError({ message: 'ERR_BUDGET_EXCEEDED: Order total exceeds cap' });
  assert.ok(err1 instanceof DomainError);
  assert.equal(err1.code, 'ERR_BUDGET_EXCEEDED');

  const err2 = mapPgError({ message: 'duplicate key value', code: '23505' });
  assert.equal(err2.code, 'ERR_BASKET_ALREADY_ORDERED');
});
