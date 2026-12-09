'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ArrowRight, Check, Sparkles, Store, Users, Wallet, Wand2 } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { FeedbackBanner, StatusPill } from '@/components/ui';
import { deterministicParsePreferences } from '@/domain/nl-parser';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { formatInr } from '@/lib/format';

interface MerchantOption {
  id: string;
  store_name: string;
  locality: string;
  city: string;
  free_delivery_above_paise: number;
  min_order_paise: number;
}

const DIETARY_OPTIONS = [
  { id: 'vegetarian', label: 'Vegetarian' },
  { id: 'vegan', label: 'Vegan' },
  { id: 'organic', label: 'Organic Staples' },
  { id: 'gluten-free', label: 'Gluten-Free' },
  { id: 'high-protein', label: 'High Protein' },
  { id: 'low-sugar', label: 'Low Sugar / Diabetic' },
];

const STEPS = [
  { id: 1, title: 'Household & Diet', icon: Users },
  { id: 2, title: 'Brands & Pantry', icon: Sparkles },
  { id: 3, title: 'Budget & Cadence', icon: Wallet },
  { id: 4, title: 'Kirana & Finish', icon: Store },
];

export default function OnboardingPage() {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [merchants, setMerchants] = useState<MerchantOption[]>([]);
  const [nlText, setNlText] = useState('');
  const [name, setName] = useState('Sharma Family');
  const [memberCount, setMemberCount] = useState(4);
  const [dietary, setDietary] = useState<string[]>(['vegetarian']);
  const [brandNotes, setBrandNotes] = useState('Prefer unpolished dals and Aashirvaad/Nandini staples');
  const [monthlyBudgetInr, setMonthlyBudgetInr] = useState(12000);
  const [cycleBudgetInr, setCycleBudgetInr] = useState(2500);
  const [cadence, setCadence] = useState<'daily' | 'twice_weekly' | 'weekly' | 'biweekly' | 'monthly'>('weekly');
  const [preferredSlot, setPreferredSlot] = useState('07:00-09:00');
  const [selectedMerchantId, setSelectedMerchantId] = useState('11111111-1111-4111-8111-111111111111');
  const [locality, setLocality] = useState('Indiranagar 12th Main');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nlFeedback, setNlFeedback] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/household')
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.merchants) && d.merchants.length > 0) {
          const preferred = d.merchants.find((m: MerchantOption) => m.id === '11111111-1111-4111-8111-111111111111') ?? d.merchants[0];
          setMerchants(d.merchants);
          setSelectedMerchantId(preferred.id);
        }
        if (d.household) {
          setName(d.household.name);
          setMemberCount(d.household.member_count);
          setDietary(d.household.dietary_preferences ?? []);
          setMonthlyBudgetInr(Math.round(Number(d.household.monthly_budget_paise) / 100));
          setCycleBudgetInr(Math.round(Number(d.household.cycle_budget_paise) / 100));
        }
      })
      .catch(() => {});
  }, []);

  const applyNaturalLanguage = () => {
    if (!nlText.trim()) return;
    const parsed = deterministicParsePreferences(nlText);
    if (parsed.member_count) setMemberCount(parsed.member_count);
    if (parsed.monthly_budget_inr) {
      setMonthlyBudgetInr(parsed.monthly_budget_inr);
      setCycleBudgetInr(Math.round(parsed.monthly_budget_inr / 4));
    }
    if (parsed.dietary_preferences) setDietary(parsed.dietary_preferences);
    if (parsed.cadence) setCadence(parsed.cadence);
    setNlFeedback(
      `Applied: ${parsed.member_count ?? memberCount} members, ₹${(parsed.monthly_budget_inr ?? monthlyBudgetInr).toLocaleString('en-IN')}/mo, ${(parsed.dietary_preferences ?? dietary).join(', ') || 'standard diet'}, ${parsed.cadence ?? cadence} cadence.`
    );
  };

  const toggleDietary = (tag: string) => {
    setDietary((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]));
  };

  const validateAndNext = () => {
    setError(null);
    if (step === 1 && (!name.trim() || memberCount < 1 || memberCount > 20)) {
      setError('Enter a valid household name and between 1 and 20 members.');
      return;
    }
    if (step === 3 && (monthlyBudgetInr < 500 || cycleBudgetInr < 250 || cycleBudgetInr > monthlyBudgetInr)) {
      setError('Cycle cap must be at least ₹250 and cannot exceed your monthly budget.');
      return;
    }
    setStep((s) => Math.min(4, s + 1));
  };

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch('/api/household', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create_or_update_household',
          payload: {
            name: name.trim(),
            member_count: memberCount,
            dietary_preferences: dietary,
            brand_notes: brandNotes,
            monthly_budget_inr: monthlyBudgetInr,
            cycle_budget_inr: cycleBudgetInr,
            cadence,
            preferred_slot: preferredSlot,
            default_merchant_id: selectedMerchantId,
            locality: locality.trim(),
            seed_starter_pantry: true,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error?.message ?? 'Failed to save household setup');
        return;
      }
      router.push('/app');
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save setup');
    } finally {
      setSaving(false);
    }
  };

  const handleCloneDemo = async () => {
    setSaving(true);
    setError(null);
    try {
      const supabase = createSupabaseBrowserClient();
      const { error: rpcErr } = await supabase.rpc('clone_demo_household_for_user');
      if (rpcErr) {
        setError(rpcErr.message);
        return;
      }
      router.push('/app');
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to clone demo pantry');
    } finally {
      setSaving(false);
    }
  };

  const chosenMerchant = merchants.find((m) => m.id === selectedMerchantId);

  return (
    <AppShell
      mode="consumer"
      title="Set Up Your Household Once"
      subtitle="Configure family profile, budget limits, and kirana preferences in four quick steps."
      headerAction={
        <button
          type="button"
          onClick={handleCloneDemo}
          disabled={saving}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] px-3.5 py-2 text-xs font-semibold text-[var(--color-primary)] hover:bg-[#EEF4F0] disabled:opacity-60"
        >
          <Sparkles className="h-3.5 w-3.5 text-[var(--color-accent-text)]" aria-hidden="true" />
          <span>Load Isolated Starter Demo Pantry</span>
        </button>
      }
    >
      <div className="mx-auto max-w-3xl space-y-6">
        {/* Progress Stepper */}
        <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="Onboarding steps">
          {STEPS.map((s) => {
            const Icon = s.icon;
            const active = step === s.id;
            const done = step > s.id;
            return (
              <li
                key={s.id}
                className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-xs font-medium ${
                  active
                    ? 'border-[var(--color-primary)] bg-[#E8F3EE] text-[var(--color-primary)]'
                    : done
                    ? 'border-[#CBE0D5] bg-[var(--color-card)] text-[var(--color-foreground)]'
                    : 'border-[var(--color-border)] bg-[var(--color-card)] text-[var(--color-muted-foreground)]'
                }`}
              >
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${
                    active || done
                      ? 'bg-[var(--color-primary)] text-white'
                      : 'bg-[#F2EFE7] text-[var(--color-muted-foreground)]'
                  }`}
                >
                  {done ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : s.id}
                </span>
                <span className="truncate">{s.title}</span>
              </li>
            );
          })}
        </ol>

        {error && <FeedbackBanner kind="error" message={error} />}

        <div className="ledger-panel p-6 sm:p-7">
          {step === 1 && (
            <div className="space-y-6">
              <div className="rounded-xl border border-[var(--color-border)] bg-[#F7F4EC] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor="nl-quickfill" className="text-sm font-semibold text-[var(--color-foreground)]">
                    Optional Bilingual Quick-Fill (English or Hindi)
                  </label>
                  <StatusPill label="Instant Parser" tone="neutral" />
                </div>
                <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
                  Try: &quot;4 logon ka shakahari parivar, ₹14,000 monthly budget, weekly delivery&quot;
                </p>
                <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                  <input
                    id="nl-quickfill"
                    type="text"
                    value={nlText}
                    onChange={(e) => setNlText(e.target.value)}
                    placeholder="Describe household size, dietary habits, and monthly budget..."
                    className="min-h-[42px] flex-1 rounded-lg border border-[var(--color-border)] bg-white px-3 py-2 text-sm"
                  />
                  <button
                    type="button"
                    onClick={applyNaturalLanguage}
                    className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[var(--color-primary)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--color-secondary)]"
                  >
                    <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Parse & Fill</span>
                  </button>
                </div>
                {nlFeedback && (
                  <p className="mt-2.5 text-xs font-medium text-[var(--color-secondary)]">{nlFeedback}</p>
                )}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="hh-name" className="block text-xs font-semibold">
                    Household name
                  </label>
                  <input
                    id="hh-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="mt-1.5 min-h-[42px] w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="hh-members" className="block text-xs font-semibold">
                    Household members (scales consumption cycle)
                  </label>
                  <input
                    id="hh-members"
                    type="number"
                    min={1}
                    max={20}
                    value={memberCount}
                    onChange={(e) => setMemberCount(Math.max(1, Number(e.target.value)))}
                    className="tabular-ledger mt-1.5 min-h-[42px] w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <span className="block text-xs font-semibold">Dietary preferences</span>
                <div className="mt-2 flex flex-wrap gap-2">
                  {DIETARY_OPTIONS.map((tag) => {
                    const active = dietary.includes(tag.id);
                    return (
                      <button
                        key={tag.id}
                        type="button"
                        onClick={() => toggleDietary(tag.id)}
                        className={`min-h-[38px] rounded-lg border px-3.5 py-1.5 text-xs font-medium ${
                          active
                            ? 'border-[var(--color-primary)] bg-[var(--color-primary)] text-white'
                            : 'border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-foreground)] hover:bg-[#EEF4F0]'
                        }`}
                      >
                        {tag.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-5">
              <div>
                <h2 className="font-[family-name:var(--font-display)] text-lg font-semibold">
                  Brand & Pantry Priorities
                </h2>
                <p className="mt-1 text-sm text-[var(--color-muted-foreground)]">
                  Tell GharPilot which brands or quality tiers you prefer. Must-have essentials stay protected when the budget optimizer runs.
                </p>
              </div>
              <div>
                <label htmlFor="brand-notes" className="block text-xs font-semibold">
                  Preferred brands & staple notes
                </label>
                <textarea
                  id="brand-notes"
                  rows={3}
                  value={brandNotes}
                  onChange={(e) => setBrandNotes(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2.5 text-sm"
                />
              </div>
              <div className="rounded-xl border border-[var(--color-border)] bg-[#F7F4EC] p-4 text-xs text-[var(--color-muted-foreground)] space-y-1.5">
                <div className="font-semibold text-[var(--color-foreground)]">Starter Pantry Included on Finish</div>
                <p>
                  We seed 5 calibrated essentials (Whole Wheat Atta, Toor Dal, Fresh Milk, Mustard Oil, Rolled Oats) scaled cleanly to a{' '}
                  <strong className="text-[var(--color-foreground)]">{memberCount}-member</strong> household. You can add, adjust, or reprioritize any item anytime.
                </p>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-5">
              <div>
                <h2 className="font-[family-name:var(--font-display)] text-lg font-semibold">
                  Monthly Budget Guardrail & Cadence
                </h2>
                <p className="mt-1 text-sm text-[var(--color-muted-foreground)]">
                  All currency math runs in exact integer paise—baskets exceeding your cycle cap trigger explainable swaps before approval.
                </p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="monthly-inr" className="block text-xs font-semibold">
                    Monthly Grocery Cap (₹)
                  </label>
                  <input
                    id="monthly-inr"
                    type="number"
                    min={500}
                    step={100}
                    value={monthlyBudgetInr}
                    onChange={(e) => setMonthlyBudgetInr(Number(e.target.value))}
                    className="tabular-ledger mt-1.5 min-h-[42px] w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm"
                  />
                  <span className="mt-1 block text-[11px] text-[var(--color-muted-foreground)]">
                    Approx. ₹{Math.round(monthlyBudgetInr / Math.max(1, memberCount)).toLocaleString('en-IN')} per member / month
                  </span>
                </div>
                <div>
                  <label htmlFor="cycle-inr" className="block text-xs font-semibold">
                    Per-Cycle Basket Cap (₹)
                  </label>
                  <input
                    id="cycle-inr"
                    type="number"
                    min={250}
                    step={50}
                    value={cycleBudgetInr}
                    onChange={(e) => setCycleBudgetInr(Number(e.target.value))}
                    className="tabular-ledger mt-1.5 min-h-[42px] w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="cadence-sel" className="block text-xs font-semibold">
                    Replenishment Frequency
                  </label>
                  <select
                    id="cadence-sel"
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
                  <label htmlFor="slot-sel" className="block text-xs font-semibold">
                    Preferred Delivery Slot
                  </label>
                  <select
                    id="slot-sel"
                    value={preferredSlot}
                    onChange={(e) => setPreferredSlot(e.target.value)}
                    className="mt-1.5 min-h-[42px] w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm"
                  >
                    <option value="07:00-09:00">07:00 – 09:00 Morning</option>
                    <option value="18:00-20:00">18:00 – 20:00 Evening</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-5">
              <div>
                <h2 className="font-[family-name:var(--font-display)] text-lg font-semibold">
                  Neighborhood Kirana Connection
                </h2>
                <p className="mt-1 text-sm text-[var(--color-muted-foreground)]">
                  Select a simulated neighborhood kirana for live inventory checks and order confirmation.
                </p>
              </div>
              <div>
                <label htmlFor="merchant-sel" className="block text-xs font-semibold">
                  Connected Kirana Store (Simulated)
                </label>
                <select
                  id="merchant-sel"
                  value={selectedMerchantId}
                  onChange={(e) => setSelectedMerchantId(e.target.value)}
                  className="mt-1.5 min-h-[42px] w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm"
                >
                  {merchants.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.store_name} — {m.locality}, {m.city} (Free delivery above {formatInr(m.free_delivery_above_paise)})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="locality-input" className="block text-xs font-semibold">
                  Neighborhood / Delivery Locality
                </label>
                <input
                  id="locality-input"
                  type="text"
                  value={locality}
                  onChange={(e) => setLocality(e.target.value)}
                  className="mt-1.5 min-h-[42px] w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm"
                />
              </div>

              <div className="rounded-xl border border-[#CBE0D5] bg-[#EDF6F1] p-4 text-xs text-[#113D2F] space-y-1">
                <div className="font-semibold">Summary Ready</div>
                <div>
                  {name} ({memberCount} members) · Monthly cap ₹{monthlyBudgetInr.toLocaleString('en-IN')} · Cycle cap ₹{cycleBudgetInr.toLocaleString('en-IN')} · {cadence.replace(/_/g, ' ')}
                  {chosenMerchant ? ` · ${chosenMerchant.store_name}` : ''}
                </div>
              </div>
            </div>
          )}

          <div className="mt-7 flex items-center justify-between border-t border-[var(--color-border)] pt-5">
            <button
              type="button"
              onClick={() => setStep((s) => Math.max(1, s - 1))}
              disabled={step === 1 || saving}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] px-4 py-2 text-sm font-medium disabled:opacity-40"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Back</span>
            </button>

            {step < 4 ? (
              <button
                type="button"
                onClick={validateAndNext}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg bg-[var(--color-primary)] px-5 py-2 text-sm font-semibold text-white hover:bg-[var(--color-secondary)]"
              >
                <span>Continue</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg bg-[var(--color-primary)] px-5 py-2 text-sm font-semibold text-white hover:bg-[var(--color-secondary)] disabled:opacity-60"
              >
                <Check className="h-4 w-4" aria-hidden="true" />
                <span>{saving ? 'Saving Pantry...' : 'Finish & Open Command Center'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
