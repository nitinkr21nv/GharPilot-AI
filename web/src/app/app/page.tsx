'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Bell,
  CalendarClock,
  Check,
  Minus,
  Package,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  Search,
  ShoppingBasket,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { ProductThumb } from '@/components/ProductThumb';
import { EmptyState, FeedbackBanner, StatusPill } from '@/components/ui';
import { formatInr, formatShortDate } from '@/lib/format';

interface HouseholdState {
  user?: { email?: string };
  household: {
    id: string;
    name: string;
    member_count: number;
    dietary_preferences: string[];
    monthly_budget_paise: number;
    cycle_budget_paise: number;
    vacation_start: string | null;
    vacation_end: string | null;
    is_demo: boolean;
  } | null;
  schedule: {
    cadence: string;
    preferred_slot: string;
    next_run_at: string;
    auto_place_enabled: boolean;
    auto_place_max_paise: number;
  } | null;
  estimates: Array<{
    essentialId: string;
    canonicalName: string;
    category: string;
    priority: 'must_have' | 'flexible' | 'optional';
    emaCycleDays: number;
    daysRemaining: number;
    recommendedQty: number;
    status: 'overdue' | 'due_soon' | 'stocked';
    reason: string;
  }>;
  essentials: Array<{
    id: string;
    canonical_name: string;
    default_qty: number;
    priority: 'must_have' | 'flexible' | 'optional';
    is_paused: boolean;
    user_stock_signal: string;
  }>;
  activeBasket: {
    id: string;
    status: string;
    subtotal_paise: number;
    delivery_fee_paise: number;
    total_paise: number;
    budget_cap_paise: number;
    estimated_savings_paise: number;
    optimization_notes: Array<{ phase: string; message: string }>;
    approved_at: string | null;
    smart_basket_items: Array<{
      id: string;
      product_id: string;
      qty: number;
      unit_price_paise: number;
      line_total_paise: number;
      priority: string;
      reason: string;
      was_substituted: boolean;
      merchant_products: {
        id: string;
        name: string;
        brand: string;
        unit_label: string;
        category: string;
        substitute_group: string | null;
      };
    }>;
  } | null;
  orders: Array<{
    id: string;
    order_number: string;
    status: string;
    total_paise: number;
    created_at: string;
  }>;
  catalog: Array<{
    id: string;
    name: string;
    brand: string;
    unit_label: string;
    category: string;
    selling_price_paise: number;
    stock_qty: number;
    is_available: boolean;
    substitute_group: string | null;
  }>;
  notifications: Array<{ id: string; title: string; body: string; read_at: string | null; created_at: string }>;
  ledger: {
    monthKey: string;
    monthlyCapPaise: number;
    netSpentPaise: number;
    remainingMonthlyPaise: number;
    effectiveCycleCapPaise: number;
  };
}

const PRIORITY_LABELS: Record<string, string> = {
  must_have: 'Must-have',
  flexible: 'Flexible',
  optional: 'Optional',
};

function formatDaysLeft(days: number, status: 'overdue' | 'due_soon' | 'stocked'): string {
  if (status === 'overdue' || days <= 0) return 'Due today';
  if (days === 1) return 'Due in 1 day';
  return `${days} days left`;
}

export default function ConsumerAppPage() {
  const [data, setData] = useState<HouseholdState | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [customCapInr, setCustomCapInr] = useState<string>('');
  const [addProductId, setAddProductId] = useState<string>('');
  const [addPriority, setAddPriority] = useState<'must_have' | 'flexible' | 'optional'>('flexible');
  const [pantryQuery, setPantryQuery] = useState('');
  const [pantryFilter, setPantryFilter] = useState<'all' | 'due' | 'must_have'>('all');

  const loadState = useCallback(async () => {
    setError(null);
    try {
      const res = await fetch('/api/household', { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error?.message ?? 'Failed to load household');
      } else {
        setData(json);
        if (json.catalog?.length > 0 && !addProductId) {
          setAddProductId(json.catalog[0].id);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error');
    } finally {
      setLoading(false);
    }
  }, [addProductId]);

  useEffect(() => {
    loadState();
  }, [loadState]);

  const callHousehold = async (action: string, payload: Record<string, unknown>, busyKey: string, successMsg?: string) => {
    setBusy(busyKey);
    setError(null);
    setBanner(null);
    try {
      const res = await fetch('/api/household', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, payload }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error?.message ?? 'Action failed');
        return;
      }
      if (successMsg) setBanner(successMsg);
      await loadState();
    } finally {
      setBusy(null);
    }
  };

  const callBasketApi = async (body: Record<string, unknown>, busyKey: string, successMsg?: string) => {
    setBusy(busyKey);
    setError(null);
    setBanner(null);
    try {
      const res = await fetch('/api/basket', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error?.message ?? 'Basket action failed');
        await loadState();
        return null;
      }
      if (successMsg) setBanner(successMsg);
      await loadState();
      return json;
    } finally {
      setBusy(null);
    }
  };

  const handleApproveAndPlace = async (allowOverride = false) => {
    const basket = data?.activeBasket;
    if (!basket) return;
    setBusy('place_order');
    setError(null);
    setBanner(null);

    try {
      let idempKey = basket.approved_at ? `order:${basket.id}:${basket.approved_at}` : null;
      if (basket.status !== 'approved' || allowOverride) {
        const appRes = await fetch('/api/basket', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'approve',
            basket_id: basket.id,
            allow_budget_override: allowOverride,
          }),
        });
        const appJson = await appRes.json();
        if (!appRes.ok) {
          setError(appJson.error?.message ?? 'Approval blocked');
          await loadState();
          return;
        }
        idempKey = appJson.idempotency_key;
      }

      const ordRes = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'place',
          basket_id: basket.id,
          idempotency_key: idempKey,
        }),
      });
      const ordJson = await ordRes.json();
      if (!ordRes.ok) {
        setError(ordJson.error?.message ?? 'Order placement failed');
        await loadState();
        return;
      }

      setBanner(
        `Simulated order ${ordJson.order.order_number} (${formatInr(Number(ordJson.order.total_paise))}) dispatched to Gupta Fresh & Staples.`
      );
      await loadState();
    } finally {
      setBusy(null);
    }
  };

  const handleAddEssential = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addProductId) return;
    await callHousehold(
      'add_essential',
      { product_id: addProductId, priority: addPriority, due_now: true },
      'add_essential',
      'Added staple to your pantry and scheduled for next basket.'
    );
  };

  if (loading) {
    return (
      <AppShell mode="consumer" title="Overview" subtitle="Loading your home pantry and grocery budget...">
        <div className="space-y-4">
          <div className="h-40 animate-pulse rounded-2xl bg-[#E7EFEA]" />
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="h-80 animate-pulse rounded-2xl bg-[#E7EFEA] lg:col-span-7" />
            <div className="h-80 animate-pulse rounded-2xl bg-[#E7EFEA] lg:col-span-5" />
          </div>
        </div>
      </AppShell>
    );
  }

  if (!data?.household) {
    return (
      <AppShell mode="consumer" title="Welcome to GharPilot AI" subtitle="Set up your household profile once to begin.">
        <EmptyState
          icon={<ShoppingBasket className="h-5 w-5" aria-hidden="true" />}
          title="No household profile configured"
          description="Set your family size, dietary rules, monthly INR budget, and connected neighborhood kirana in four quick steps."
          action={
            <Link
              href="/onboarding"
              className="inline-flex min-h-[44px] items-center rounded-lg bg-[var(--color-primary)] px-5 py-2.5 text-sm font-semibold text-white"
            >
              Start Household Setup
            </Link>
          }
        />
      </AppShell>
    );
  }

  const { household, schedule, ledger, activeBasket, estimates, essentials, catalog, notifications, orders } = data;
  const utilization =
    ledger.monthlyCapPaise > 0
      ? Math.min(100, Math.round((ledger.netSpentPaise / ledger.monthlyCapPaise) * 100))
      : 0;
  const essById = new Map(essentials.map((e) => [e.id, e]));
  const unreadNotifs = notifications.filter((n) => !n.read_at);
  const dueItems = estimates.filter((e) => e.status === 'overdue' || e.status === 'due_soon');
  const latestOrder = orders[0];

  const filteredEstimates = estimates.filter((item) => {
    const matchesSearch =
      !pantryQuery.trim() ||
      item.canonicalName.toLowerCase().includes(pantryQuery.toLowerCase()) ||
      item.category.toLowerCase().includes(pantryQuery.toLowerCase());
    if (!matchesSearch) return false;
    if (pantryFilter === 'due') return item.status !== 'stocked';
    if (pantryFilter === 'must_have') return item.priority === 'must_have';
    return true;
  });

  return (
    <AppShell
      mode="consumer"
      title={household.name}
      subtitle={`${household.member_count} members · ${household.dietary_preferences.join(', ') || 'Balanced diet'}${household.is_demo ? ' · Personal Demo' : ''}`}
      userLabel={data.user?.email}
      headerAction={
        <Link
          href="/onboarding"
          className="inline-flex min-h-[38px] items-center rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] px-3.5 py-1.5 text-xs font-semibold hover:bg-[#F2EFE7]"
        >
          Edit Household Profile
        </Link>
      }
    >
      <div className="space-y-6">
        {error && (
          <FeedbackBanner
            kind="error"
            message={error}
            action={
              error.includes('exceeds cap') && activeBasket ? (
                <button
                  type="button"
                  onClick={() => handleApproveAndPlace(true)}
                  className="rounded-lg bg-[#991B1B] px-3 py-1.5 text-xs font-semibold text-white"
                >
                  Confirm Budget Override & Place Order
                </button>
              ) : undefined
            }
          />
        )}

        {banner && <FeedbackBanner kind="success" message={banner} />}

        {household.vacation_start && household.vacation_end && (
          <FeedbackBanner
            kind="warning"
            message={`Vacation Mode active (${formatShortDate(household.vacation_start)} to ${formatShortDate(household.vacation_end)}). Scheduled deliveries are paused.`}
            action={
              <Link href="/app/calendar" className="text-xs font-semibold underline">
                Manage Vacation
              </Link>
            }
          />
        )}

        {/* Executive Household Brief: Immediate 3-second clarity */}
        <section className="grid gap-4 lg:grid-cols-12" aria-label="Household summary">
          <div className="min-w-0 rounded-2xl bg-[#113D2F] p-5 text-[#FAF8F3] lg:col-span-8 sm:p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium text-[#B8D0C4]">
                  What your household needs next · {ledger.monthKey}
                </p>
                <h2 className="mt-1 font-[family-name:var(--font-display)] text-2xl font-semibold text-white">
                  {dueItems.length > 0
                    ? `${dueItems.length} essential${dueItems.length > 1 ? 's' : ''} ready for restock`
                    : 'Pantry is comfortably stocked'}
                </h2>
                <p className="mt-1 text-xs text-[#D5E3DC]">
                  {dueItems.length > 0
                    ? `Priority items: ${dueItems.slice(0, 3).map((d) => d.canonicalName).join(', ')}`
                    : 'Trigger "Low Stock" on any item below or generate a basket anytime.'}
                </p>
              </div>
              <div className="shrink-0 text-left sm:text-right">
                <div className="text-xs text-[#B8D0C4]">Remaining monthly budget</div>
                <div className="tabular-ledger mt-0.5 text-2xl font-bold text-white">
                  {formatInr(ledger.remainingMonthlyPaise)}
                </div>
                <div className="tabular-ledger text-xs text-[#D5E3DC]">
                  of {formatInr(ledger.monthlyCapPaise)} ({utilization}% used · Weekly grocery budget {formatInr(ledger.effectiveCycleCapPaise)})
                </div>
              </div>
            </div>

            <div
              role="progressbar"
              aria-valuenow={utilization}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Monthly budget utilization"
              className="mt-4 h-2 w-full overflow-hidden rounded-full bg-white/15"
            >
              <div
                className={`h-full rounded-full transition-[width] duration-500 ease-out ${utilization >= 90 ? 'bg-[#F87171]' : 'bg-[#F3C969]'}`}
                style={{ width: `${utilization}%` }}
              />
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/15 pt-3.5 text-xs text-[#D5E3DC]">
              <div className="flex flex-wrap items-center gap-4">
                <span className="inline-flex items-center gap-1.5">
                  <CalendarClock className="h-3.5 w-3.5 text-[#F3C969]" aria-hidden="true" />
                  <span>
                    {schedule
                      ? `Next cycle ${formatShortDate(schedule.next_run_at)} · ${schedule.auto_place_enabled ? `Autopilot <= ${formatInr(schedule.auto_place_max_paise)}` : 'Manual approval'}`
                      : 'Manual schedule'}
                  </span>
                </span>
                {latestOrder && (
                  <Link href="/app/orders" className="inline-flex items-center gap-1.5 underline hover:text-white">
                    <Package className="h-3.5 w-3.5 text-[#F3C969]" aria-hidden="true" />
                    <span>
                      Latest: {latestOrder.order_number} ({latestOrder.status.replace(/_/g, ' ')})
                    </span>
                  </Link>
                )}
              </div>
              <Link href="/app/insights" className="font-semibold text-[#F3C969] hover:underline">
                View Spending
              </Link>
            </div>
          </div>

          <div className="ledger-panel flex min-w-0 flex-col justify-between p-5 lg:col-span-4">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-sm font-semibold">
                  <Bell className="h-4 w-4 text-[var(--color-primary)]" aria-hidden="true" />
                  <span>Alerts & Updates</span>
                </span>
                {unreadNotifs.length > 0 && (
                  <button
                    type="button"
                    onClick={() => callHousehold('mark_notifications_read', {}, 'notifs', 'Cleared unread notifications.')}
                    className="text-xs font-semibold text-[var(--color-primary)] underline"
                  >
                    Mark {unreadNotifs.length} read
                  </button>
                )}
              </div>
              {notifications.length === 0 ? (
                <p className="mt-3 text-xs leading-relaxed text-[var(--color-muted-foreground)]">
                  No new household notifications. Scheduled basket reminders and kirana order updates appear here.
                </p>
              ) : (
                <ul className="mt-3 space-y-2 text-xs">
                  {notifications.slice(0, 3).map((n) => (
                    <li key={n.id} className="ledger-row px-3 py-2">
                      <div className="font-semibold text-[var(--color-foreground)]">{n.title}</div>
                      <div className="mt-0.5 text-[var(--color-muted-foreground)]">{n.body}</div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="mt-4 flex flex-wrap gap-2 border-t border-[var(--color-border)] pt-3">
              <Link
                href="/app/calendar"
                className="inline-flex min-h-[36px] flex-1 items-center justify-center rounded-lg border border-[var(--color-border)] px-3 py-1.5 text-xs font-semibold hover:bg-[#F2EFE7]"
              >
                Schedule & Autopilot
              </Link>
              <Link
                href="/app/assistant"
                className="inline-flex min-h-[36px] flex-1 items-center justify-center rounded-lg bg-[#E8F3EE] px-3 py-1.5 text-xs font-semibold text-[var(--color-primary)] hover:bg-[#DCECE4]"
              >
                Ask Copilot
              </Link>
            </div>
          </div>
        </section>

        {/* Main Workspace */}
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Smart Basket Workspace */}
          <section className="min-w-0 space-y-4 lg:col-span-7" aria-labelledby="basket-heading">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 id="basket-heading" className="font-[family-name:var(--font-display)] text-xl font-semibold">
                  Your Smart Basket
                </h2>
                <p className="text-xs text-[var(--color-muted-foreground)]">
                  Prepared from staples due soon and kept inside your grocery budget
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="number"
                  placeholder="Basket budget ₹"
                  aria-label="Optional cycle budget cap in INR"
                  value={customCapInr}
                  onChange={(e) => setCustomCapInr(e.target.value)}
                  className="tabular-ledger min-h-[40px] w-32 rounded-lg border border-[var(--color-border)] bg-white px-3 py-1.5 text-xs"
                />
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() =>
                    callBasketApi(
                      {
                        action: 'generate',
                        target_budget_inr: customCapInr ? Number(customCapInr) : undefined,
                      },
                      'generate',
                      'Prepared your grocery basket from staples due soon.'
                    )
                  }
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[var(--color-primary)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--color-secondary)] disabled:opacity-60"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{busy === 'generate' ? 'Building...' : 'Build My Grocery Basket'}</span>
                </button>
              </div>
            </div>

            {!activeBasket ? (
              <EmptyState
                icon={<ShoppingBasket className="h-5 w-5" aria-hidden="true" />}
                title="No basket awaiting review"
                description="Generate a Smart Basket now to pull due household essentials and run 3-phase budget optimization."
                action={
                  <button
                    type="button"
                    onClick={() => callBasketApi({ action: 'generate' }, 'generate', 'Smart Basket generated.')}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[var(--color-primary)] px-4 py-2 text-xs font-semibold text-white"
                  >
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Build Smart Basket Now</span>
                  </button>
                }
              />
            ) : (
              <div key={activeBasket.id} className="gp-enter ledger-panel p-5">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-border)] pb-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusPill
                      label={activeBasket.status === 'approved' ? 'Approved & Ready' : 'Awaiting Your Approval'}
                      tone={activeBasket.status === 'approved' ? 'success' : 'warn'}
                    />
                    {activeBasket.estimated_savings_paise > 0 && (
                      <StatusPill
                        label={`Saved ${formatInr(activeBasket.estimated_savings_paise)}`}
                        tone="success"
                      />
                    )}
                  </div>
                  <div className="text-right">
                    <div className="tabular-ledger text-2xl font-bold text-[var(--color-foreground)]">
                      {formatInr(activeBasket.total_paise)}
                    </div>
                    <div className="tabular-ledger text-xs text-[var(--color-muted-foreground)]">
                      Subtotal {formatInr(activeBasket.subtotal_paise)} · Delivery {formatInr(activeBasket.delivery_fee_paise)} · Cap {formatInr(activeBasket.budget_cap_paise)}
                    </div>
                  </div>
                </div>

                {activeBasket.optimization_notes && activeBasket.optimization_notes.length > 0 && (
                  <div className="mb-4 space-y-2 rounded-xl border border-[#F6DFA2] bg-[#FFFBEB] p-3.5">
                    <div className="text-xs font-semibold text-[#8F4F08]">Explainable Budget Optimization</div>
                    <ul className="space-y-1 text-xs text-[#6B3B06]">
                      {activeBasket.optimization_notes.map((note, idx) => (
                        <li key={idx}>• {note.message}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="space-y-3">
                  {activeBasket.smart_basket_items.map((item) => {
                    const swapOptions = catalog.filter(
                      (c) =>
                        c.id !== item.product_id &&
                        c.is_available &&
                        c.stock_qty >= item.qty &&
                        item.merchant_products.substitute_group &&
                        c.substitute_group === item.merchant_products.substitute_group
                    );
                    return (
                      <div
                        key={item.id}
                        className="ledger-row flex flex-col gap-3 overflow-hidden p-3.5 transition-colors duration-150 hover:border-[#123D2B]/35 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="flex min-w-0 flex-1 items-start gap-3">
                          <ProductThumb
                            name={item.merchant_products.name}
                            category={item.merchant_products.category}
                            size="md"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-semibold text-[var(--color-foreground)]">
                                {item.merchant_products.name}
                              </span>
                              <StatusPill
                                label={PRIORITY_LABELS[item.priority] ?? item.priority}
                                tone={item.priority === 'must_have' ? 'success' : 'neutral'}
                              />
                              {item.was_substituted && <StatusPill label="Substituted" tone="warn" />}
                            </div>
                            <div className="mt-0.5 text-xs text-[var(--color-muted-foreground)]">
                              {item.merchant_products.brand} · {item.merchant_products.unit_label} · {formatInr(item.unit_price_paise)}/pack
                            </div>
                            {item.reason && (
                              <p className="mt-1 text-xs text-[var(--color-secondary)]">{item.reason}</p>
                            )}
                            {swapOptions.length > 0 && (
                              <div className="mt-2 min-w-0 max-w-full">
                                <select
                                  aria-label={`Swap ${item.merchant_products.name}`}
                                  disabled={busy !== null}
                                  defaultValue=""
                                  onChange={(e) => {
                                    if (!e.target.value) return;
                                    callBasketApi(
                                      {
                                        action: 'modify',
                                        basket_id: activeBasket.id,
                                        modify_action: 'swap_item',
                                        product_id: item.product_id,
                                        replacement_product_id: e.target.value,
                                      },
                                      `swap:${item.id}`,
                                      'Swapped product inside budget rules.'
                                    );
                                  }}
                                  className="min-h-[34px] w-full max-w-full min-w-0 truncate rounded-lg border border-[var(--color-border)] bg-white px-2.5 py-1 text-xs"
                                >
                                  <option value="" disabled>
                                    Swap alternative ({swapOptions.length})...
                                  </option>
                                  {swapOptions.map((alt) => (
                                    <option key={alt.id} value={alt.id}>
                                      {alt.brand} {alt.name} ({alt.unit_label}) — {formatInr(alt.selling_price_paise)}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 self-stretch sm:justify-end sm:self-center">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              aria-label={`Decrease quantity for ${item.merchant_products.name}`}
                              disabled={busy !== null}
                              onClick={() =>
                                callBasketApi(
                                  {
                                    action: 'modify',
                                    basket_id: activeBasket.id,
                                    modify_action: item.qty <= 1 ? 'skip_item' : 'set_qty',
                                    product_id: item.product_id,
                                    qty: item.qty > 1 ? item.qty - 1 : undefined,
                                  },
                                  `qty:${item.id}`
                                )
                              }
                              className="flex h-10 w-10 items-center justify-center rounded-lg border border-[var(--color-border)] bg-white hover:bg-[#F2EFE7]"
                            >
                              {item.qty <= 1 ? (
                                <Trash2 className="h-3.5 w-3.5 text-[#B91C1C]" aria-hidden="true" />
                              ) : (
                                <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                              )}
                            </button>
                            <span className="tabular-ledger w-7 text-center text-sm font-semibold">
                              {item.qty}
                            </span>
                            <button
                              type="button"
                              aria-label={`Increase quantity for ${item.merchant_products.name}`}
                              disabled={busy !== null}
                              onClick={() =>
                                callBasketApi(
                                  {
                                    action: 'modify',
                                    basket_id: activeBasket.id,
                                    modify_action: 'set_qty',
                                    product_id: item.product_id,
                                    qty: item.qty + 1,
                                  },
                                  `qty:${item.id}`
                                )
                              }
                              className="flex h-10 w-10 items-center justify-center rounded-lg border border-[var(--color-border)] bg-white hover:bg-[#F2EFE7]"
                            >
                              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                          <span className="tabular-ledger min-w-[78px] text-right text-sm font-bold text-[var(--color-foreground)]">
                            {formatInr(item.line_total_paise)}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border)] pt-4">
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busy !== null}
                      onClick={() =>
                        callBasketApi(
                          {
                            action: 'optimize',
                            basket_id: activeBasket.id,
                            target_budget_inr: customCapInr ? Number(customCapInr) : undefined,
                          },
                          'optimize',
                          'Balanced basket to fit inside your grocery budget.'
                        )
                      }
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-[var(--color-border)] bg-white px-3.5 py-2 text-xs font-semibold hover:bg-[#F2EFE7]"
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{busy === 'optimize' ? 'Optimizing...' : 'Optimize to Cap'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy !== null}
                      onClick={() =>
                        callBasketApi(
                          { action: 'skip', basket_id: activeBasket.id },
                          'skip',
                          'Skipped this cycle basket.'
                        )
                      }
                      className="inline-flex min-h-[42px] items-center rounded-lg border border-[var(--color-border)] px-3 py-2 text-xs font-medium text-[var(--color-muted-foreground)] hover:bg-[#F2EFE7]"
                    >
                      Skip Cycle
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={busy !== null || activeBasket.smart_basket_items.length === 0}
                    onClick={() => handleApproveAndPlace(false)}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[var(--color-primary)] px-5 py-2 text-sm font-semibold text-white hover:bg-[var(--color-secondary)] disabled:opacity-60"
                  >
                    <Check className="h-4 w-4" aria-hidden="true" />
                    <span>{busy === 'place_order' ? 'Placing Demo Order...' : 'Approve & Place Order (Demo)'}</span>
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* Pantry Management & Burn-Rate Radar */}
          <section className="min-w-0 space-y-4 lg:col-span-5" aria-labelledby="pantry-heading">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 id="pantry-heading" className="font-[family-name:var(--font-display)] text-xl font-semibold">
                  My Pantry
                </h2>
                <p className="text-xs text-[var(--color-muted-foreground)]">
                  Tap Low or Plenty to keep refill dates accurate without barcode scanning
                </p>
              </div>
            </div>

            <form onSubmit={handleAddEssential} className="ledger-panel space-y-3 overflow-hidden p-4">
              <div className="text-xs font-semibold text-[var(--color-primary)]">
                Add Essential from Kirana Catalogue
              </div>
              <select
                aria-label="Choose product from kirana catalogue"
                value={addProductId}
                onChange={(e) => setAddProductId(e.target.value)}
                className="min-h-[40px] w-full max-w-full min-w-0 truncate rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-xs"
              >
                {catalog.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.brand} {c.name} ({c.unit_label}) — {formatInr(c.selling_price_paise)}
                  </option>
                ))}
              </select>
              <div className="flex flex-wrap gap-2">
                <select
                  aria-label="Priority tier"
                  value={addPriority}
                  onChange={(e) => setAddPriority(e.target.value as typeof addPriority)}
                  className="min-h-[40px] min-w-0 flex-1 rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-xs"
                >
                  <option value="must_have">Must-have (Protected)</option>
                  <option value="flexible">Flexible (Swappable)</option>
                  <option value="optional">Optional</option>
                </select>
                <button
                  type="submit"
                  disabled={busy !== null}
                  className="min-h-[40px] shrink-0 rounded-lg bg-[var(--color-primary)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--color-secondary)]"
                >
                  Add to Pantry
                </button>
              </div>
            </form>

            {/* Search & Priority Filters */}
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <div className="relative w-full min-w-0 sm:flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--color-muted-foreground)]" aria-hidden="true" />
                <input
                  type="search"
                  value={pantryQuery}
                  onChange={(e) => setPantryQuery(e.target.value)}
                  placeholder="Search pantry..."
                  aria-label="Search household pantry items"
                  className="min-h-[38px] w-full min-w-0 rounded-lg border border-[var(--color-border)] bg-white pl-8 pr-3 text-xs"
                />
              </div>
              <div className="flex gap-1">
                {[
                  { id: 'all', label: 'All' },
                  { id: 'due', label: 'Due' },
                  { id: 'must_have', label: 'Must-have' },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setPantryFilter(f.id as typeof pantryFilter)}
                    className={`min-h-[38px] rounded-lg px-2.5 text-xs font-medium ${
                      pantryFilter === f.id
                        ? 'bg-[var(--color-primary)] text-white'
                        : 'border border-[var(--color-border)] bg-white text-[var(--color-muted-foreground)]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              {filteredEstimates.map((item) => {
                const essRecord = essById.get(item.essentialId);
                const isPaused = Boolean(essRecord?.is_paused);
                const statusTone =
                  item.status === 'overdue' ? 'danger' : item.status === 'due_soon' ? 'warn' : 'success';

                return (
                  <div key={item.essentialId} className="ledger-panel p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-start gap-3">
                        <ProductThumb name={item.canonicalName} category={item.category} size="sm" />
                        <div className="min-w-0">
                          <div className="font-semibold text-[var(--color-foreground)] truncate">
                            {item.canonicalName}
                          </div>
                          <div className="mt-0.5 text-xs text-[var(--color-muted-foreground)]">
                            {PRIORITY_LABELS[item.priority]} · Every {Math.round(item.emaCycleDays)}d · {formatDaysLeft(item.daysRemaining, item.status)}
                          </div>
                        </div>
                      </div>
                      <StatusPill
                        label={item.status === 'overdue' ? 'Due now' : item.status === 'due_soon' ? 'Due soon' : 'Stocked'}
                        tone={statusTone}
                      />
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border)] pt-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          disabled={busy !== null}
                          onClick={() =>
                            callHousehold(
                              'calibrate_essential',
                              { essential_id: item.essentialId, signal: 'low' },
                              `cal:${item.essentialId}`,
                              `Marked ${item.canonicalName} as low stock.`
                            )
                          }
                          className="min-h-[34px] rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] px-2.5 text-xs font-medium hover:bg-[#EDF3EF]"
                        >
                          Finished Early
                        </button>
                        <button
                          type="button"
                          disabled={busy !== null}
                          onClick={() =>
                            callHousehold(
                              'calibrate_essential',
                              { essential_id: item.essentialId, signal: 'plenty' },
                              `cal:${item.essentialId}`,
                              `Extended cycle for ${item.canonicalName}.`
                            )
                          }
                          className="min-h-[34px] rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] px-2.5 text-xs font-medium hover:bg-[#EDF3EF]"
                        >
                          Still Plenty
                        </button>
                        <button
                          type="button"
                          disabled={busy !== null}
                          onClick={() =>
                            callHousehold(
                              'postpone_essential',
                              { essential_id: item.essentialId, days: 4 },
                              `postpone:${item.essentialId}`,
                              `Postponed ${item.canonicalName} by 4 days.`
                            )
                          }
                          className="min-h-[34px] rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] px-2.5 text-xs font-medium hover:bg-[#EDF3EF]"
                        >
                          +4d
                        </button>
                      </div>

                      <div className="flex items-center gap-2">
                        <select
                          aria-label={`Priority for ${item.canonicalName}`}
                          value={item.priority}
                          disabled={busy !== null}
                          onChange={(e) =>
                            callHousehold(
                              'update_essential',
                              { essential_id: item.essentialId, priority: e.target.value },
                              `prio:${item.essentialId}`
                            )
                          }
                          className="min-h-[34px] rounded-lg border border-[var(--color-border)] bg-white px-2 text-xs"
                        >
                          <option value="must_have">Must-have</option>
                          <option value="flexible">Flexible</option>
                          <option value="optional">Optional</option>
                        </select>
                        <button
                          type="button"
                          disabled={busy !== null}
                          onClick={() =>
                            callHousehold(
                              'toggle_essential_pause',
                              { essential_id: item.essentialId, is_paused: !isPaused },
                              `pause:${item.essentialId}`
                            )
                          }
                          aria-label={isPaused ? `Resume ${item.canonicalName}` : `Pause ${item.canonicalName}`}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[var(--color-border)] px-2 text-xs font-medium text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]"
                        >
                          {isPaused ? (
                            <PlayCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <PauseCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          <span>{isPaused ? 'Resume' : 'Pause'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={busy !== null}
                          aria-label={`Remove ${item.canonicalName} from pantry`}
                          onClick={() =>
                            callHousehold(
                              'remove_essential',
                              { essential_id: item.essentialId },
                              `del:${item.essentialId}`,
                              `Removed ${item.canonicalName} from pantry.`
                            )
                          }
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#FECACA] text-[#B91C1C] hover:bg-[#FEF2F2]"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </AppShell>
  );
}
