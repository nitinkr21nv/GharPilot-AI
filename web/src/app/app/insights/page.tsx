'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { BarChart3, PiggyBank, ShoppingBasket } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { EmptyState, StatusPill } from '@/components/ui';
import { formatInr, formatShortDate } from '@/lib/format';

interface InsightsData {
  household: { name: string } | null;
  orders: Array<{
    status: string;
    order_items: Array<{
      product_name_snapshot: string;
      line_total_paise: number;
      fulfillment_status: string;
    }>;
  }>;
  activeBasket: {
    total_paise: number;
    estimated_savings_paise: number;
    smart_basket_items: Array<{
      line_total_paise: number;
      merchant_products: { name: string; category: string };
    }>;
  } | null;
  ledger: {
    monthKey: string;
    monthlyCapPaise: number;
    netSpentPaise: number;
    refundsPaise: number;
    remainingMonthlyPaise: number;
    entries: Array<{
      entry_type: string;
      amount_paise: number;
      description: string;
      created_at: string;
    }>;
  };
}

export default function InsightsPage() {
  const [data, setData] = useState<InsightsData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/household', { cache: 'no-store' })
      .then((r) => r.json())
      .then((json) => setData(json))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <AppShell mode="consumer" title="Budget & Spending Insights" subtitle="Loading integer-paise audit ledger...">
        <div className="h-56 animate-pulse rounded-2xl bg-[#E7EFEA]" />
      </AppShell>
    );
  }

  const ledger = data?.ledger;
  const itemTotals = new Map<string, number>();
  for (const ord of data?.orders ?? []) {
    if (ord.status === 'rejected' || ord.status === 'cancelled') continue;
    for (const item of ord.order_items ?? []) {
      if (item.fulfillment_status === 'unavailable') continue;
      itemTotals.set(
        item.product_name_snapshot,
        (itemTotals.get(item.product_name_snapshot) ?? 0) + Number(item.line_total_paise)
      );
    }
  }
  const topItems = Array.from(itemTotals.entries()).sort((a, b) => b[1] - a[1]).slice(0, 6);
  const maxItemPaise = topItems[0]?.[1] ?? 1;

  // Projected basket categories if activeBasket exists (separate from historical spent)
  const projectedByCategory = new Map<string, number>();
  for (const bItem of data?.activeBasket?.smart_basket_items ?? []) {
    const cat = bItem.merchant_products?.category || 'Staples';
    projectedByCategory.set(cat, (projectedByCategory.get(cat) ?? 0) + Number(bItem.line_total_paise));
  }
  const projectedList = Array.from(projectedByCategory.entries()).sort((a, b) => b[1] - a[1]);
  const maxProj = projectedList[0]?.[1] ?? 1;

  const cap = ledger?.monthlyCapPaise ?? 0;
  const spentPct = cap > 0 ? Math.min(100, Math.round(((ledger?.netSpentPaise ?? 0) / cap) * 100)) : 0;

  return (
    <AppShell
      mode="consumer"
      title="Budget & Spending Insights"
      subtitle="Exact integer-paise spend tracking, unavailability refunds, and upcoming basket allocation."
    >
      {!ledger ? (
        <EmptyState
          icon={<BarChart3 className="h-5 w-5" aria-hidden="true" />}
          title="No budget ledger found"
          description="Complete household setup to initialize your monthly INR guardrail."
          action={
            <Link
              href="/onboarding"
              className="inline-flex min-h-[40px] items-center rounded-lg bg-[var(--color-primary)] px-4 py-2 text-xs font-semibold text-white"
            >
              Set Up Household
            </Link>
          }
        />
      ) : (
        <div className="space-y-6">
          {/* Metric Strip */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="ledger-panel p-4">
              <div className="text-xs font-medium text-[var(--color-muted-foreground)]">Monthly Guardrail</div>
              <div className="tabular-ledger mt-1 text-2xl font-bold">{formatInr(ledger.monthlyCapPaise)}</div>
              <div className="mt-1 text-xs text-[var(--color-muted-foreground)]">{ledger.monthKey}</div>
            </div>
            <div className="ledger-panel p-4">
              <div className="text-xs font-medium text-[var(--color-muted-foreground)]">Net Confirmed Spend</div>
              <div className="tabular-ledger mt-1 text-2xl font-bold text-[var(--color-primary)]">
                {formatInr(ledger.netSpentPaise)}
              </div>
              <div className="mt-1 text-xs text-[var(--color-muted-foreground)]">{spentPct}% of monthly cap</div>
            </div>
            <div className="ledger-panel p-4">
              <div className="text-xs font-medium text-[var(--color-muted-foreground)]">Credits & Refunds</div>
              <div className="tabular-ledger mt-1 text-2xl font-bold text-[#8F4F08]">
                {formatInr(ledger.refundsPaise)}
              </div>
              <div className="mt-1 text-xs text-[var(--color-muted-foreground)]">Partial unavailability / cancels</div>
            </div>
            <div className="ledger-panel p-4">
              <div className="text-xs font-medium text-[var(--color-muted-foreground)]">Remaining Headroom</div>
              <div className="tabular-ledger mt-1 text-2xl font-bold">
                {formatInr(ledger.remainingMonthlyPaise)}
              </div>
              <div className="mt-1 text-xs text-[var(--color-muted-foreground)]">Protected before next cycle</div>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            {/* Spend Breakdown + Projection */}
            <section className="ledger-panel min-w-0 p-5 sm:p-6">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-[family-name:var(--font-display)] text-lg font-semibold">
                  {topItems.length > 0 ? 'Top Essentials Spend (Orders)' : 'Pending Basket Allocation'}
                </h2>
                <StatusPill
                  label={topItems.length > 0 ? 'Live Orders' : projectedList.length > 0 ? 'Draft Basket' : 'Awaiting Order'}
                  tone={topItems.length > 0 ? 'success' : 'neutral'}
                />
              </div>

              {topItems.length > 0 ? (
                <div className="space-y-3.5">
                  {topItems.map(([name, paise]) => (
                    <div key={name}>
                      <div className="mb-1 flex justify-between text-xs font-medium">
                        <span className="truncate pr-2">{name}</span>
                        <span className="tabular-ledger font-semibold">{formatInr(paise)}</span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#E8EFEA]">
                        <div
                          className="h-full rounded-full bg-[var(--color-primary)]"
                          style={{ width: `${Math.round((paise / maxItemPaise) * 100)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              ) : projectedList.length > 0 ? (
                <div className="space-y-3.5">
                  <p className="text-xs text-[var(--color-muted-foreground)]">
                    No placed orders yet this month. Showing category split for your active draft Smart Basket:
                  </p>
                  {projectedList.map(([cat, paise]) => (
                    <div key={cat}>
                      <div className="mb-1 flex justify-between text-xs font-medium">
                        <span>{cat}</span>
                        <span className="tabular-ledger font-semibold">{formatInr(paise)}</span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#FEF3C7]">
                        <div
                          className="h-full rounded-full bg-[#C87A19]"
                          style={{ width: `${Math.round((paise / maxProj) * 100)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-[var(--color-border)] bg-[var(--color-background)] p-5 text-center text-xs text-[var(--color-muted-foreground)]">
                  <PiggyBank className="mx-auto mb-2 h-6 w-6 text-[var(--color-primary)]" aria-hidden="true" />
                  <p>No active spend recorded yet. Build and place a simulated Smart Basket to populate item charts.</p>
                  <Link
                    href="/app"
                    className="mt-3 inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[var(--color-primary)] px-3.5 py-1.5 font-semibold text-white"
                  >
                    <ShoppingBasket className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Open Smart Basket</span>
                  </Link>
                </div>
              )}

              {data?.activeBasket && data.activeBasket.estimated_savings_paise > 0 && (
                <div className="mt-5 rounded-xl border border-[#CBE0D5] bg-[#EDF6F1] px-4 py-3 text-xs text-[#113D2F]">
                  Active basket deterministic substitution savings:{' '}
                  <strong className="tabular-ledger">{formatInr(data.activeBasket.estimated_savings_paise)}</strong>
                </div>
              )}
            </section>

            {/* Append-Only Ledger */}
            <section className="ledger-panel min-w-0 p-5 sm:p-6">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-[family-name:var(--font-display)] text-lg font-semibold">
                  Append-Only Audit Ledger
                </h2>
                <StatusPill label={`${ledger.entries.length} entries`} tone="neutral" />
              </div>

              {ledger.entries.length === 0 ? (
                <p className="text-sm text-[var(--color-muted-foreground)]">
                  Debits from placed orders and automatic credits from rejections, cancellations, or unavailable items appear here chronologically.
                </p>
              ) : (
                <div className="space-y-2">
                  {ledger.entries.map((entry, idx) => {
                    const isCredit = entry.amount_paise < 0;
                    return (
                      <div
                        key={idx}
                        className="ledger-row flex min-w-0 items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="truncate font-semibold text-[var(--color-foreground)]">
                            {entry.description}
                          </div>
                          <div className="text-[11px] text-[var(--color-muted-foreground)]">
                            {entry.entry_type.replace(/_/g, ' ')} · {formatShortDate(entry.created_at)}
                          </div>
                        </div>
                        <span
                          className={`tabular-ledger shrink-0 font-bold ${
                            isCredit ? 'text-[#1E6B52]' : 'text-[var(--color-foreground)]'
                          }`}
                        >
                          {isCredit ? `-${formatInr(Math.abs(entry.amount_paise))}` : formatInr(entry.amount_paise)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        </div>
      )}
    </AppShell>
  );
}
