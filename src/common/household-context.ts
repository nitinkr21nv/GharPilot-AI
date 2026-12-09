import type { ExecutionContext } from '@nitrostack/core';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getRequestAuth, getScopedSupabase } from './auth.guard.js';
import { DomainError } from './errors.js';

export interface HouseholdRow {
  id: string;
  owner_id: string | null;
  name: string;
  member_count: number;
  dietary_preferences: string[];
  brand_preferences: Record<string, unknown>;
  monthly_budget_paise: number;
  cycle_budget_paise: number;
  timezone: string;
  default_merchant_id: string | null;
  delivery_address: Record<string, unknown>;
  vacation_start: string | null;
  vacation_end: string | null;
  is_demo: boolean;
}

export async function resolveOwnedHousehold(
  ctx: ExecutionContext,
  requestedHouseholdId?: string
): Promise<{ supabase: SupabaseClient; household: HouseholdRow; userId: string }> {
  const auth = getRequestAuth(ctx);
  const supabase = getScopedSupabase(ctx);

  let query = supabase.from('households').select('*');
  if (requestedHouseholdId) {
    query = query.eq('id', requestedHouseholdId);
  } else {
    query = query.eq('owner_id', auth.subject).limit(1);
  }

  const { data, error } = await query.maybeSingle();
  if (error) {
    throw new DomainError('ERR_INTERNAL', `Household lookup failed: ${error.message}`);
  }
  if (!data) {
    throw new DomainError(
      requestedHouseholdId ? 'ERR_UNAUTHORIZED' : 'ERR_NOT_FOUND',
      requestedHouseholdId
        ? 'Household not found or access denied'
        : 'No household configured for this account'
    );
  }
  if (data.owner_id !== auth.subject) {
    throw new DomainError('ERR_UNAUTHORIZED', 'Cross-household access denied');
  }
  if (auth.isDemoSession && !data.is_demo) {
    throw new DomainError('ERR_UNAUTHORIZED', 'Demo session cannot access non-demo households');
  }

  return {
    supabase,
    household: data as HouseholdRow,
    userId: auth.subject,
  };
}

export function getMonthKeyInTimezone(timezone: string, now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone || 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(now);
  const year = parts.find((p) => p.type === 'year')?.value ?? String(now.getUTCFullYear());
  const month = parts.find((p) => p.type === 'month')?.value ?? String(now.getUTCMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export async function getMonthlyBudgetSummary(
  supabase: SupabaseClient,
  household: HouseholdRow,
  now: Date = new Date()
) {
  const monthKey = getMonthKeyInTimezone(household.timezone, now);
  const { data: entries, error } = await supabase
    .from('budget_ledger')
    .select('entry_type, amount_paise')
    .eq('household_id', household.id)
    .eq('month_key', monthKey);

  if (error) {
    throw new DomainError('ERR_INTERNAL', `Budget ledger query failed: ${error.message}`);
  }

  let debits = 0;
  let refunds = 0;
  for (const row of entries ?? []) {
    if (row.entry_type === 'order_debit' || row.entry_type === 'manual_adjustment') {
      debits += Number(row.amount_paise);
    } else if (row.entry_type === 'order_refund') {
      refunds += Number(row.amount_paise);
    }
  }

  const netSpentPaise = Math.max(0, debits - refunds);
  const monthlyCapPaise = Number(household.monthly_budget_paise);
  const remainingMonthlyPaise = Math.max(0, monthlyCapPaise - netSpentPaise);
  const cycleCapPaise = Number(household.cycle_budget_paise);
  const effectiveCycleCapPaise = Math.min(cycleCapPaise, remainingMonthlyPaise);

  return {
    monthKey,
    monthlyCapPaise,
    cycleCapPaise,
    netSpentPaise,
    refundsPaise: refunds,
    remainingMonthlyPaise,
    effectiveCycleCapPaise,
  };
}
