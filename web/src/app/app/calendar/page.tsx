'use client';

import React, { useEffect, useState } from 'react';
import { CalendarDays, Pause, Play, ShieldCheck, Zap } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { FeedbackBanner, StatusPill } from '@/components/ui';
import { formatInr, formatShortDate } from '@/lib/format';

interface EstimateRow {
  essentialId: string;
  canonicalName: string;
  daysRemaining: number;
  priority: string;
  status: string;
}

export default function CalendarPage() {
  const [loading, setLoading] = useState(true);
  const [cadence, setCadence] = useState<'daily' | 'twice_weekly' | 'weekly' | 'biweekly' | 'monthly'>('weekly');
  const [preferredSlot, setPreferredSlot] = useState('07:00-09:00');
  const [autoPlace, setAutoPlace] = useState(false);
  const [autoMaxInr, setAutoMaxInr] = useState(2000);
  const [monthlyCapInr, setMonthlyCapInr] = useState(14000);
  const [nextRunAt, setNextRunAt] = useState<string | null>(null);
  const [estimates, setEstimates] = useState<EstimateRow[]>([]);
  const [vacStart, setVacStart] = useState('');
  const [vacEnd, setVacEnd] = useState('');
  const [vacActive, setVacActive] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/household', { cache: 'no-store' });
      const data = await res.json();
      if (data.household) {
        setMonthlyCapInr(Math.round(Number(data.household.monthly_budget_paise) / 100));
        if (data.household.vacation_start && data.household.vacation_end) {
          setVacStart(data.household.vacation_start);
          setVacEnd(data.household.vacation_end);
          setVacActive(true);
        } else {
          setVacActive(false);
        }
      }
      if (data.schedule) {
        setCadence(data.schedule.cadence);
        setPreferredSlot(data.schedule.preferred_slot);
        setAutoPlace(Boolean(data.schedule.auto_place_enabled));
        setAutoMaxInr(Math.round(Number(data.schedule.auto_place_max_paise) / 100) || 2000);
        setNextRunAt(data.schedule.next_run_at);
      }
      if (Array.isArray(data.estimates)) {
        setEstimates(data.estimates);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const saveSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/household', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update_schedule',
          payload: {
            cadence,
            preferred_slot: preferredSlot,
            authorize_autopilot: autoPlace,
            auto_place_max_inr: autoPlace ? autoMaxInr : 0,
          },
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error?.message ?? 'Failed to save schedule');
        return;
      }
      setStatusMsg(
        autoPlace
          ? `Authorized Autopilot saved up to ${formatInr(autoMaxInr * 100)} per cycle.`
          : 'Saved in Manual Approval mode (baskets stay pending until you approve).'
      );
      await load();
    } finally {
      setSaving(false);
    }
  };

  const handleVacation = async (resume: boolean) => {
    setSaving(true);
    setError(null);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/household', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'set_vacation',
          payload: resume ? { resume: true } : { start_date: vacStart, end_date: vacEnd },
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error?.message ?? 'Failed to update vacation mode');
        return;
      }
      setStatusMsg(
        resume
          ? 'Vacation mode cleared. Replenishment resumed.'
          : `Vacation pause active; shifted due dates forward by ${json.days_shifted} day(s) and skipped pending drafts.`
      );
      await load();
    } finally {
      setSaving(false);
    }
  };

  const runDemoCronNow = async () => {
    setSaving(true);
    setError(null);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/cron/replenish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ demoTrigger: true }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error?.message ?? 'Scheduler trigger failed');
        return;
      }
      setStatusMsg(`Scheduler result: ${json.outcome}`);
      await load();
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell
      mode="consumer"
      title="Replenishment Calendar & Autopilot"
      subtitle="Control delivery cadence, explicit auto-ordering limits, vacation pauses, and upcoming run-out dates."
    >
      {error && <FeedbackBanner kind="error" message={error} />}
      {statusMsg && <FeedbackBanner kind="success" message={statusMsg} />}

      {loading ? (
        <div className="mt-4 h-56 animate-pulse rounded-2xl bg-[#E7EFEA]" />
      ) : (
        <div className="mt-5 grid gap-6 lg:grid-cols-12">
          <form onSubmit={saveSchedule} className="ledger-panel min-w-0 space-y-5 p-6 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border)] pb-3">
              <div className="flex items-center gap-2">
                <CalendarDays className="h-4 w-4 text-[var(--color-primary)]" aria-hidden="true" />
                <h2 className="font-[family-name:var(--font-display)] text-lg font-semibold">
                  Replenishment Cadence & Authorization
                </h2>
              </div>
              {nextRunAt && <StatusPill label={`Next cycle ${formatShortDate(nextRunAt)}`} tone="neutral" />}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="cal-cadence" className="block text-xs font-semibold">
                  Cycle Frequency
                </label>
                <select
                  id="cal-cadence"
                  value={cadence}
                  onChange={(e) => setCadence(e.target.value as typeof cadence)}
                  className="mt-1.5 min-h-[42px] w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm"
                >
                  <option value="daily">Daily</option>
                  <option value="twice_weekly">Twice weekly</option>
                  <option value="weekly">Weekly</option>
                  <option value="biweekly">Biweekly</option>
                  <option value="monthly">Monthly</option>
                </select>
              </div>

              <div>
                <label htmlFor="cal-slot" className="block text-xs font-semibold">
                  Preferred Slot
                </label>
                <select
                  id="cal-slot"
                  value={preferredSlot}
                  onChange={(e) => setPreferredSlot(e.target.value)}
                  className="mt-1.5 min-h-[42px] w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm"
                >
                  <option value="07:00-09:00">07:00 – 09:00 Morning</option>
                  <option value="18:00-20:00">18:00 – 20:00 Evening</option>
                </select>
              </div>
            </div>

            {/* Explicit Manual vs Authorized Autopilot selector */}
            <div className="grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setAutoPlace(false)}
                className={`rounded-xl border p-4 text-left ${
                  !autoPlace
                    ? 'border-[var(--color-primary)] bg-[#EDF6F1]'
                    : 'border-[var(--color-border)] bg-[var(--color-background)]'
                }`}
              >
                <div className="text-sm font-semibold">Manual Approval (Default)</div>
                <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
                  Smart Baskets stay in review state until you click Approve. Zero silent orders.
                </p>
              </button>
              <button
                type="button"
                onClick={() => setAutoPlace(true)}
                className={`rounded-xl border p-4 text-left ${
                  autoPlace
                    ? 'border-[#C87A19] bg-[#FFFBEB]'
                    : 'border-[var(--color-border)] bg-[var(--color-background)]'
                }`}
              >
                <div className="flex items-center gap-1.5 text-sm font-semibold">
                  <ShieldCheck className="h-4 w-4 text-[#8F4F08]" aria-hidden="true" />
                  <span>Authorized Autopilot</span>
                </div>
                <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
                  Auto-dispatch simulated order only when total stays within explicit cycle cap.
                </p>
              </button>
            </div>

            {autoPlace && (
              <div className="rounded-xl border border-[#F6DFA2] bg-[#FFFBEB] p-4 space-y-2">
                <label htmlFor="auto-max" className="block text-xs font-semibold text-[#8F4F08]">
                  Maximum Autopilot Per-Order Cap (₹) — Monthly limit ₹{monthlyCapInr.toLocaleString('en-IN')}
                </label>
                <input
                  id="auto-max"
                  type="number"
                  min={250}
                  max={monthlyCapInr}
                  step={100}
                  value={autoMaxInr}
                  onChange={(e) => setAutoMaxInr(Number(e.target.value))}
                  className="tabular-ledger min-h-[40px] w-44 rounded-lg border border-[#F6DFA2] bg-white px-3 py-1.5 text-sm"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-[42px] items-center rounded-lg bg-[var(--color-primary)] px-5 py-2 text-sm font-semibold text-white hover:bg-[var(--color-secondary)] disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save Replenishment Rules'}
            </button>
          </form>

          <div className="min-w-0 space-y-6 lg:col-span-5">
            <div className="ledger-panel space-y-4 p-5">
              <div className="flex items-center justify-between">
                <h2 className="font-[family-name:var(--font-display)] text-lg font-semibold">
                  Vacation & Away Pause
                </h2>
                <StatusPill label={vacActive ? 'Paused' : 'Active'} tone={vacActive ? 'warn' : 'success'} />
              </div>
              <p className="text-xs text-[var(--color-muted-foreground)]">
                Shifts pending essential due dates forward automatically and skips scheduled baskets while away.
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="vac-start" className="block text-xs font-semibold">
                    From
                  </label>
                  <input
                    id="vac-start"
                    type="date"
                    value={vacStart}
                    onChange={(e) => setVacStart(e.target.value)}
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="vac-end" className="block text-xs font-semibold">
                    Until
                  </label>
                  <input
                    id="vac-end"
                    type="date"
                    value={vacEnd}
                    onChange={(e) => setVacEnd(e.target.value)}
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] px-2.5 py-1.5 text-xs"
                  />
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleVacation(false)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#C87A19] px-4 py-2 text-xs font-semibold text-white"
                >
                  <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Pause Deliveries</span>
                </button>
                {vacActive && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleVacation(true)}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[var(--color-border)] px-4 py-2 text-xs font-semibold"
                  >
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Resume Now</span>
                  </button>
                )}
              </div>
            </div>

            <div className="ledger-panel space-y-3 p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-[family-name:var(--font-display)] text-lg font-semibold">
                  On-Demand Scheduler Trigger
                </h2>
                <StatusPill label="Judge Demo Control" tone="neutral" />
              </div>
              <p className="text-xs text-[var(--color-muted-foreground)]">
                Executes the exact idempotent replenishment check immediately without waiting for the daily cron schedule.
              </p>
              <button
                type="button"
                disabled={saving}
                onClick={runDemoCronNow}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[var(--color-primary)] bg-[#EDF6F1] px-4 py-2 text-xs font-semibold text-[var(--color-primary)] hover:bg-[#DCECE4]"
              >
                <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Run Demo Scheduler Now</span>
              </button>
            </div>
          </div>

          {/* Upcoming Essential Forecast Timeline */}
          <section className="ledger-panel min-w-0 p-6 lg:col-span-12">
            <h2 className="font-[family-name:var(--font-display)] text-lg font-semibold">
              Upcoming Essential Restock Timeline
            </h2>
            <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
              Sorted by predicted run-out window from least remaining days to most stocked.
            </p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {estimates.slice(0, 8).map((item) => (
                <div key={item.essentialId} className="ledger-row flex items-center justify-between gap-2 p-3">
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold">{item.canonicalName}</div>
                    <div className="text-[11px] text-[var(--color-muted-foreground)]">
                      {item.daysRemaining <= 0 ? 'Due today' : `In ${item.daysRemaining} day(s)`}
                    </div>
                  </div>
                  <StatusPill
                    label={item.status === 'overdue' ? 'Due' : item.status === 'due_soon' ? 'Soon' : `${item.daysRemaining}d`}
                    tone={item.status === 'overdue' ? 'danger' : item.status === 'due_soon' ? 'warn' : 'success'}
                  />
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </AppShell>
  );
}
