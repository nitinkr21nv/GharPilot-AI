'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import {
  ArrowRight,
  Bot,
  CalendarClock,
  CheckCircle2,
  ShieldCheck,
  ShoppingBasket,
  SlidersHorizontal,
  Store,
} from 'lucide-react';
import { ProductThumb } from '@/components/ProductThumb';
import { StatusPill } from '@/components/ui';
import { formatInr } from '@/lib/format';
import { HeroPantryFallback, type PantryStageMode } from './PantryCanvas3D';

const LazyPantryCanvas = dynamic(
  () => import('./PantryCanvas3D').then((m) => m.PantryCanvas3D),
  {
    ssr: false,
    loading: () => <HeroPantryFallback stage="pantry" />,
  }
);

export interface LandingProduct {
  id: string;
  sku: string;
  name: string;
  brand: string;
  category: string;
  unit_label: string;
  selling_price_paise: number;
  stock_qty: number;
}

const STORY_STEPS = [
  {
    num: '01',
    title: 'Weekly cart fatigue drains time and budgets',
    body: 'Households rebuild nearly identical 15-item staple lists every week while forgotten basics trigger high-fee last-minute orders.',
    tag: 'The Problem',
  },
  {
    num: '02',
    title: 'Learns household consumption without barcode scanning',
    body: 'Scales cycle lengths to family size and dietary habits, calibrating smoothly with one-tap "Finished Early" or "Still Plenty" signals.',
    tag: 'Zero-Friction Burn Rate',
  },
  {
    num: '03',
    title: 'Predicts upcoming essentials before shelves run empty',
    body: 'Tracks daily dairy alongside multi-week flour, rice, and cooking oil cadences so every replenishment cycle stays balanced.',
    tag: 'Predictive Radar',
  },
  {
    num: '04',
    title: 'Prepares a budget-aware Smart Basket automatically',
    body: 'All prices, thresholds, and delivery fees run in exact integer paise—never letting an AI assistant hallucinate totals.',
    tag: 'Deterministic Guardrail',
  },
  {
    num: '05',
    title: 'Explains brand and pack swaps with real savings',
    body: 'When extras push a basket past your cap, must-have staples stay protected while value swaps and pack downsizers balance the bill.',
    tag: 'Explainable Savings',
  },
  {
    num: '06',
    title: 'Coordinates directly with your neighborhood kirana',
    body: 'Approved baskets flow to the simulated local store portal where items are confirmed, partially adjusted if out of stock, and packed.',
    tag: 'Two-Sided Loop',
  },
  {
    num: '07',
    title: 'Keeps the home stocked with explicit user authorization',
    body: 'Defaults to manual review with vacation pauses and spending-capped autopilot—never placing silent unapproved orders.',
    tag: 'Human-in-the-Loop',
  },
];

export function HeroInteractiveStage() {
  const [stage, setStage] = useState<PantryStageMode>('pantry');

  return (
    <div className="space-y-3">
      <LazyPantryCanvas stage={stage} />
      <div className="grid grid-cols-3 gap-1.5 sm:gap-2" role="group" aria-label="3D Pantry Stage View">
        {(
          [
            { id: 'pantry', title: '1. Pantry' },
            { id: 'budget', title: '2. Budget' },
            { id: 'kirana', title: '3. Kirana' },
          ] as Array<{ id: PantryStageMode; title: string }>
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setStage(item.id)}
            className={`min-h-[40px] min-w-0 truncate rounded-xl border px-2 py-2 text-[11px] font-semibold sm:px-2.5 sm:text-xs ${
              stage === item.id
                ? 'border-[var(--color-primary)] bg-[var(--color-primary)] text-white'
                : 'border-[var(--color-border)] bg-[var(--color-card)] text-[var(--color-foreground)] hover:bg-[#EDF3EF]'
            }`}
          >
            {item.title}
          </button>
        ))}
      </div>
    </div>
  );
}

export function InteractiveStoryAndOptimizer({
  products,
  merchantName,
  freeDeliveryAbovePaise,
}: {
  products: LandingProduct[];
  merchantName: string;
  freeDeliveryAbovePaise: number;
}) {
  const storyContainerRef = useRef<HTMLDivElement>(null);
  const [activeStep, setActiveStep] = useState(0);
  const [capInr, setCapInr] = useState(1100);
  const [surfaceTab, setSurfaceTab] = useState<'consumer' | 'merchant' | 'mcp'>('consumer');

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (mq.matches) return;

    let lenisInstance: { raf: (t: number) => void; destroy: () => void } | null = null;
    let rafId = 0;
    let gsapCtx: { revert: () => void } | null = null;

    (async () => {
      try {
        const [{ default: Lenis }, { gsap }, { ScrollTrigger }] = await Promise.all([
          import('lenis'),
          import('gsap'),
          import('gsap/ScrollTrigger'),
        ]);
        gsap.registerPlugin(ScrollTrigger);

        const lenis = new Lenis({ duration: 1.05, smoothWheel: true });
        lenisInstance = lenis;
        const loop = (time: number) => {
          lenis.raf(time);
          rafId = requestAnimationFrame(loop);
        };
        rafId = requestAnimationFrame(loop);

        if (storyContainerRef.current) {
          gsapCtx = gsap.context(() => {
            const cards = gsap.utils.toArray<HTMLElement>('.story-step-card');
            cards.forEach((card, idx) => {
              ScrollTrigger.create({
                trigger: card,
                start: 'top 62%',
                end: 'bottom 40%',
                onEnter: () => setActiveStep(idx),
                onEnterBack: () => setActiveStep(idx),
              });
            });
          }, storyContainerRef);
        }
      } catch {
        // Fallback smoothly to click selection if animation chunks fail
      }
    })();

    return () => {
      cancelAnimationFrame(rafId);
      gsapCtx?.revert();
      lenisInstance?.destroy();
    };
  }, []);

  // Deterministic live preview using real DB items fetched at render
  const previewCalc = useMemo(() => {
    const capPaise = capInr * 100;
    const base = products.slice(0, 5);
    const selected: Array<LandingProduct & { status: 'kept' | 'swapped' | 'deferred' }> = [];
    let running = 0;

    for (let i = 0; i < base.length; i++) {
      const p = base[i];
      if (i < 2 || running + p.selling_price_paise <= capPaise) {
        running += p.selling_price_paise;
        selected.push({ ...p, status: 'kept' });
      } else {
        selected.push({ ...p, status: 'deferred' });
      }
    }

    const deliveryPaise = running >= freeDeliveryAbovePaise || running === 0 ? 0 : 2500;
    const totalPaise = running + deliveryPaise;
    const deferredCount = selected.filter((s) => s.status === 'deferred').length;
    return { selected, subtotalPaise: running, deliveryPaise, totalPaise, deferredCount };
  }, [products, capInr, freeDeliveryAbovePaise]);

  return (
    <div className="space-y-20">
      {/* 7-Step Storytelling Sequence */}
      <section id="how-it-works" ref={storyContainerRef} className="scroll-mt-20">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <StatusPill label="How GharPilot Works" tone="success" />
            <h2 className="mt-2 font-[family-name:var(--font-display)] text-3xl font-semibold tracking-tight sm:text-4xl">
              From forgotten staples to calm, capped weekly replenishment
            </h2>
          </div>
          <Link
            href="/login"
            className="inline-flex min-h-[42px] items-center gap-1.5 text-sm font-semibold text-[var(--color-primary)] underline"
          >
            <span>Try interactive household demo</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        <div className="grid gap-8 lg:grid-cols-12 lg:items-start">
          <div className="min-w-0 space-y-3 lg:col-span-7">
            {STORY_STEPS.map((step, idx) => {
              const active = activeStep === idx;
              return (
                <button
                  key={step.num}
                  type="button"
                  onClick={() => setActiveStep(idx)}
                  className={`story-step-card block w-full rounded-2xl border p-5 text-left transition-colors ${
                    active
                      ? 'border-[var(--color-primary)] bg-[var(--color-card)]'
                      : 'border-[var(--color-border)] bg-[#F6F3EB]/70 hover:bg-[var(--color-card)]'
                  }`}
                >
                  <div className="flex items-start gap-4">
                    <span
                      className={`tabular-ledger flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-bold ${
                        active
                          ? 'bg-[var(--color-primary)] text-white'
                          : 'bg-[#E5EAE4] text-[var(--color-foreground)]'
                      }`}
                    >
                      {step.num}
                    </span>
                    <div>
                      <div className="text-xs font-semibold text-[var(--color-secondary)]">{step.tag}</div>
                      <h3 className="mt-0.5 font-[family-name:var(--font-display)] text-lg font-semibold">
                        {step.title}
                      </h3>
                      <p className="mt-1 text-sm leading-relaxed text-[var(--color-muted-foreground)]">
                        {step.body}
                      </p>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Sticky Live Story Reader / Budget Sandbox */}
          <div className="min-w-0 lg:sticky lg:top-24 lg:col-span-5">
            <div className="ledger-panel space-y-5 p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border)] pb-3">
                <div className="flex items-center gap-2">
                  <SlidersHorizontal className="h-4 w-4 text-[var(--color-primary)]" aria-hidden="true" />
                  <span className="text-sm font-semibold">Live Smart Basket Cap Simulator</span>
                </div>
                <StatusPill label={merchantName} tone="neutral" />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs font-medium">
                  <label htmlFor="landing-cap-slider">Adjust weekly cycle budget cap</label>
                  <span className="tabular-ledger text-sm font-bold text-[var(--color-primary)]">
                    ₹{capInr.toLocaleString('en-IN')}
                  </span>
                </div>
                <input
                  id="landing-cap-slider"
                  type="range"
                  min={500}
                  max={1800}
                  step={50}
                  value={capInr}
                  onChange={(e) => setCapInr(Number(e.target.value))}
                  className="mt-2 w-full accent-[#113D2F]"
                />
              </div>

              <div className="space-y-2">
                {previewCalc.selected.map((item) => (
                  <div
                    key={item.id}
                    className={`ledger-row flex items-center justify-between gap-2 px-3 py-2 text-xs ${
                      item.status === 'deferred' ? 'opacity-55' : ''
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <ProductThumb name={item.name} category={item.category} sku={item.sku} size="sm" />
                      <div className="min-w-0">
                        <div className="truncate font-semibold">{item.name}</div>
                        <div className="text-[11px] text-[var(--color-muted-foreground)]">
                          {item.brand} · {item.unit_label}
                        </div>
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <div className="tabular-ledger font-bold">{formatInr(item.selling_price_paise)}</div>
                      <div className="text-[10px] font-medium text-[var(--color-secondary)]">
                        {item.status === 'kept' ? 'Included' : 'Deferred to stay under cap'}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="rounded-xl bg-[#113D2F] p-4 text-xs text-[#FAF8F3]">
                <div className="flex justify-between">
                  <span>Included Basket + Delivery</span>
                  <span className="tabular-ledger text-base font-bold">
                    {formatInr(previewCalc.totalPaise)}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-[#CFE0D7]">
                  {previewCalc.deferredCount > 0
                    ? `Deferred ${previewCalc.deferredCount} flexible item(s) automatically so essentials fit ₹${capInr.toLocaleString('en-IN')}.`
                    : `All essentials fit within your ₹${capInr.toLocaleString('en-IN')} cycle guardrail.`}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Product Surfaces & Ecosystem Switcher */}
      <section className="ledger-panel p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--color-border)] pb-5">
          <div>
            <StatusPill label="Dual-Surface Ecosystem" tone="neutral" />
            <h2 className="mt-2 font-[family-name:var(--font-display)] text-2xl font-semibold sm:text-3xl">
              One deterministic pantry core across Web, Kirana Store & MCP Chat
            </h2>
          </div>
          <div className="flex flex-wrap gap-2">
            {[
              { id: 'consumer', label: 'Household App', icon: ShoppingBasket },
              { id: 'merchant', label: 'Kirana Portal', icon: Store },
              { id: 'mcp', label: 'NitroStack MCP Widgets', icon: Bot },
            ].map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSurfaceTab(t.id as typeof surfaceTab)}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold ${
                    surfaceTab === t.id
                      ? 'bg-[var(--color-primary)] text-white'
                      : 'border border-[var(--color-border)] bg-[var(--color-background)]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-12 lg:items-center">
          <div className="min-w-0 space-y-3 lg:col-span-6">
            {surfaceTab === 'consumer' && (
              <>
                <h3 className="font-[family-name:var(--font-display)] text-xl font-semibold">
                  Household Command Center, Calendar & Copilot
                </h3>
                <p className="text-sm leading-relaxed text-[var(--color-muted-foreground)]">
                  See exactly what runs out next, adjust pack quantities with 1-tap calibration, authorize capped auto-ordering or vacation pauses, and converse in English or Hindi with zero mandatory LLM billing.
                </p>
                <ul className="space-y-2 text-xs text-[var(--color-foreground)]">
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-[var(--color-secondary)]" aria-hidden="true" />
                    <span>Integer-paise ledger audit & append-only refund tracking</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CalendarClock className="h-4 w-4 text-[var(--color-secondary)]" aria-hidden="true" />
                    <span>Idempotent scheduled baskets with human approval gate</span>
                  </li>
                </ul>
              </>
            )}

            {surfaceTab === 'merchant' && (
              <>
                <h3 className="font-[family-name:var(--font-display)] text-xl font-semibold">
                  Simulated Neighborhood Kirana Operations Console
                </h3>
                <p className="text-sm leading-relaxed text-[var(--color-muted-foreground)]">
                  Local kirana merchants confirm orders, flag unavailable SKUs with automatic consumer refunds via atomic Postgres RPCs, update stock & selling prices live, and progress delivery stages in real time.
                </p>
                <ul className="space-y-2 text-xs text-[var(--color-foreground)]">
                  <li className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-[var(--color-secondary)]" aria-hidden="true" />
                    <span>Role-guarded merchant APIs isolated by store ownership</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Store className="h-4 w-4 text-[var(--color-secondary)]" aria-hidden="true" />
                    <span>No fake commercial settlement—clearly labeled demo loop</span>
                  </li>
                </ul>
              </>
            )}

            {surfaceTab === 'mcp' && (
              <>
                <h3 className="font-[family-name:var(--font-display)] text-xl font-semibold">
                  16 NitroStack MCP Tools, 5 Resources & 4 Interactive Widgets
                </h3>
                <p className="text-sm leading-relaxed text-[var(--color-muted-foreground)]">
                  Connect NitroChat or ChatGPT directly to the NitroStack TypeScript server to inspect remaining INR budget, trigger Smart Basket optimization, approve idempotent orders, and track fulfillment inline.
                </p>
                <ul className="space-y-2 text-xs text-[var(--color-foreground)]">
                  <li className="flex items-center gap-2">
                    <Bot className="h-4 w-4 text-[var(--color-secondary)]" aria-hidden="true" />
                    <span>4 interactive React widgets: Smart Basket, Budget Meter, Order Tracker, Calendar</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-[var(--color-secondary)]" aria-hidden="true" />
                    <span>Bearer JWT guards enforcing household & merchant RLS parity</span>
                  </li>
                </ul>
              </>
            )}
          </div>

          <div className="min-w-0 rounded-xl border border-[var(--color-border)] bg-[#FAF8F3] p-4 sm:p-5 lg:col-span-6">
            <div className="mb-3 flex items-center justify-between text-xs font-semibold text-[var(--color-primary)]">
              <span>Live Connected Kirana Catalogue Snapshot</span>
              <span className="tabular-ledger text-[var(--color-muted-foreground)]">{products.length} SKUs shown</span>
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2">
              {products.slice(0, 4).map((p) => (
                <div key={p.id} className="flex items-center gap-3 rounded-lg border border-[var(--color-border)] bg-white p-2.5">
                  <ProductThumb name={p.name} category={p.category} sku={p.sku} size="sm" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-semibold">{p.name}</div>
                    <div className="text-[11px] text-[var(--color-muted-foreground)]">
                      {p.brand} · {p.unit_label}
                    </div>
                  </div>
                  <div className="tabular-ledger text-xs font-bold text-[var(--color-primary)]">
                    {formatInr(p.selling_price_paise)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
