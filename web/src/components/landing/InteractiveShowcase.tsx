'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Check, Menu, SlidersHorizontal, X } from 'lucide-react';
import { BrandMark } from '@/components/ui';
import { formatInr, resolveCategoryPhoto } from '@/lib/format';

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

export function LandingHeader() {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--color-border)] bg-[#F8F6EF]/92 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
        <Link href="/" className="shrink-0">
          <BrandMark />
        </Link>

        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-7 text-sm font-medium text-[var(--color-muted-foreground)] md:flex"
        >
          <a href="#how-it-works" className="hover:text-[var(--color-foreground)]">
            How it works
          </a>
          <a href="#explore-products" className="hover:text-[var(--color-foreground)]">
            Explore products
          </a>
          <a href="#for-local-stores" className="hover:text-[var(--color-foreground)]">
            For local stores
          </a>
        </nav>

        <div className="flex shrink-0 items-center gap-2.5">
          <Link
            href="/login"
            className="hidden min-h-[40px] items-center rounded-full px-3.5 py-2 text-sm font-medium text-[var(--color-foreground)] hover:bg-[#DDE9D7]/60 sm:inline-flex"
          >
            Sign in
          </Link>
          <Link
            href="/login"
            className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-full bg-[var(--color-primary)] px-4 py-2 text-xs font-semibold text-[#F8F6EF] hover:bg-[var(--color-secondary)] sm:px-5 sm:text-sm"
          >
            <span>Try GharPilot</span>
            <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          </Link>
          <button
            type="button"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((v) => !v)}
            className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-full border border-[var(--color-border)] bg-white text-[var(--color-foreground)] md:hidden"
          >
            {mobileOpen ? <X className="h-4 w-4" aria-hidden="true" /> : <Menu className="h-4 w-4" aria-hidden="true" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <nav
          aria-label="Mobile navigation"
          className="border-t border-[var(--color-border)] bg-[#F8F6EF] px-4 py-4 md:hidden"
        >
          <div className="flex flex-col gap-2 text-sm font-medium text-[var(--color-foreground)]">
            <a
              href="#how-it-works"
              onClick={() => setMobileOpen(false)}
              className="rounded-xl px-3 py-2.5 hover:bg-[#DDE9D7]/50"
            >
              How it works
            </a>
            <a
              href="#explore-products"
              onClick={() => setMobileOpen(false)}
              className="rounded-xl px-3 py-2.5 hover:bg-[#DDE9D7]/50"
            >
              Explore products
            </a>
            <a
              href="#for-local-stores"
              onClick={() => setMobileOpen(false)}
              className="rounded-xl px-3 py-2.5 hover:bg-[#DDE9D7]/50"
            >
              For local stores
            </a>
            <Link
              href="/login"
              onClick={() => setMobileOpen(false)}
              className="rounded-xl px-3 py-2.5 hover:bg-[#DDE9D7]/50"
            >
              Sign in
            </Link>
          </div>
        </nav>
      )}
    </header>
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
  const [capInr, setCapInr] = useState(1050);
  const [qtys, setQtys] = useState<Record<string, number>>({});
  const [surfaceTab, setSurfaceTab] = useState<'basket' | 'budget' | 'kirana'>('basket');

  const previewItems = useMemo(() => {
    const base = products.slice(0, 5);
    const capPaise = capInr * 100;
    let running = 0;

    const selected = base.map((p, idx) => {
      const qty = qtys[p.id] ?? 1;
      const linePaise = p.selling_price_paise * qty;
      const isEssential = idx < 2;
      if (qty === 0) {
        return { ...p, qty, linePaise: 0, isEssential, status: 'skipped' as const };
      }
      if (isEssential || running + linePaise <= capPaise) {
        running += linePaise;
        return { ...p, qty, linePaise, isEssential, status: 'kept' as const };
      }
      return { ...p, qty, linePaise, isEssential, status: 'held' as const };
    });

    const deliveryPaise = running >= freeDeliveryAbovePaise || running === 0 ? 0 : 2500;
    const totalPaise = running + deliveryPaise;
    const heldCount = selected.filter((s) => s.status === 'held').length;
    const remainingPaise = Math.max(0, capPaise - totalPaise);
    const fillPct = Math.min(100, Math.round((totalPaise / Math.max(1, capPaise)) * 100));

    return { selected, running, deliveryPaise, totalPaise, remainingPaise, heldCount, fillPct };
  }, [products, capInr, qtys, freeDeliveryAbovePaise]);

  const adjustQty = (id: string, delta: number) => {
    setQtys((prev) => {
      const next = Math.max(0, Math.min(5, (prev[id] ?? 1) + delta));
      return { ...prev, [id]: next };
    });
  };

  return (
    <section className="grid gap-10 lg:grid-cols-12 lg:items-center">
      <div className="min-w-0 space-y-6 lg:col-span-5">
        <h2 className="font-[family-name:var(--font-display)] text-3xl font-semibold leading-tight text-[var(--color-primary)] sm:text-4xl">
          See how your weekly basket stays balanced
        </h2>
        <p className="text-base leading-relaxed text-[var(--color-muted-foreground)]">
          Move the budget slider or adjust any item quantity. Everyday essentials stay protected while lower-priority extras wait when your budget gets tight.
        </p>

        <div className="inline-flex flex-wrap gap-1.5 rounded-full bg-[#EFECE3] p-1">
          {(
            [
              { id: 'basket', label: 'Upcoming basket' },
              { id: 'budget', label: 'Budget guard' },
              { id: 'kirana', label: 'Kirana dispatch' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSurfaceTab(tab.id)}
              className={`min-h-[36px] rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                surfaceTab === tab.id
                  ? 'bg-[var(--color-primary)] text-[#F8F6EF]'
                  : 'text-[var(--color-foreground)] hover:bg-white/60'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="border-l-2 border-[var(--color-honey)] pl-4 text-sm leading-relaxed text-[var(--color-foreground)]">
          {surfaceTab === 'basket' &&
            'Items running low are queued automatically based on your household rhythm — ready for a quick review before anything is ordered.'}
          {surfaceTab === 'budget' &&
            'If add-ons push the total above your limit, GharPilot looks for value swaps first or sets flexible extras aside so staples never miss delivery.'}
          {surfaceTab === 'kirana' &&
            `Approved baskets go straight to your selected store (${merchantName} in demo mode) for packing, live status updates, or effortless refunds if an item is out of stock.`}
        </div>

        <div className="pt-1">
          <Link
            href="/login"
            className="inline-flex min-h-[44px] items-center gap-2 text-sm font-semibold text-[var(--color-primary)] underline decoration-[#E6B84E] decoration-2 underline-offset-4 hover:text-[var(--color-secondary)]"
          >
            <span>Open full household basket in demo</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>

      <div className="min-w-0 lg:col-span-7">
        <div className="rounded-3xl border border-[var(--color-border)] bg-white p-5 shadow-[0_14px_40px_rgba(18,61,43,0.06)] sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-border)] pb-4">
            <div className="flex items-center gap-2.5">
              <SlidersHorizontal className="h-4 w-4 text-[var(--color-primary)]" aria-hidden="true" />
              <span className="text-sm font-semibold text-[var(--color-foreground)]">
                Smart Basket Preview · {merchantName}
              </span>
            </div>
            <span className="tabular-ledger rounded-full bg-[#DDE9D7] px-3 py-1 text-xs font-semibold text-[#123D2B]">
              Cap ₹{capInr.toLocaleString('en-IN')}
            </span>
          </div>

          <div className="mt-4">
            <div className="flex items-center justify-between text-xs font-medium text-[var(--color-muted-foreground)]">
              <label htmlFor="landing-cap-slider">Adjust weekly grocery budget</label>
              <span className="tabular-ledger font-semibold text-[var(--color-primary)]">
                ₹{capInr.toLocaleString('en-IN')} / basket
              </span>
            </div>
            <input
              id="landing-cap-slider"
              type="range"
              min={450}
              max={1600}
              step={50}
              value={capInr}
              onChange={(e) => setCapInr(Number(e.target.value))}
              className="mt-2.5 w-full accent-[#123D2B]"
            />
          </div>

          <div className="mt-4 space-y-2.5">
            {previewItems.selected.length === 0 ? (
              <div className="rounded-2xl bg-[var(--color-background)] p-4 text-sm text-[var(--color-muted-foreground)]">
                Sign in or launch the demo to browse live store essentials.
              </div>
            ) : (
              previewItems.selected.map((item) => (
                <div
                  key={item.id}
                  className={`flex flex-col gap-2.5 rounded-2xl border border-[var(--color-border)] bg-[#FAF9F4] px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between ${
                    item.status !== 'kept' ? 'opacity-55' : ''
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <img
                      src={resolveCategoryPhoto(item.name, item.category, item.sku)}
                      alt={item.name}
                      width={44}
                      height={44}
                      className="h-11 w-11 shrink-0 rounded-xl object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-semibold leading-snug text-[var(--color-foreground)]">
                          {item.name}
                        </span>
                        {item.isEssential && (
                          <span className="rounded-full bg-[#DDE9D7] px-2 py-0.5 text-[10px] font-semibold text-[#123D2B]">
                            Essential
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-[var(--color-muted-foreground)]">
                        {item.brand} · {item.unit_label}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3 border-t border-[var(--color-border)]/60 pt-2 sm:shrink-0 sm:justify-end sm:border-0 sm:pt-0">
                    <div className="inline-flex items-center rounded-full border border-[var(--color-border)] bg-white px-1 py-0.5 text-xs">
                      <button
                        type="button"
                        aria-label={`Decrease quantity for ${item.name}`}
                        onClick={() => adjustQty(item.id, -1)}
                        className="h-6 w-6 rounded-full font-semibold hover:bg-[#EFECE3]"
                      >
                        -
                      </button>
                      <span className="tabular-ledger w-5 text-center font-semibold">{item.qty}</span>
                      <button
                        type="button"
                        aria-label={`Increase quantity for ${item.name}`}
                        onClick={() => adjustQty(item.id, 1)}
                        className="h-6 w-6 rounded-full font-semibold hover:bg-[#EFECE3]"
                      >
                        +
                      </button>
                    </div>

                    <div className="w-20 text-right">
                      <div className="tabular-ledger text-sm font-semibold text-[var(--color-foreground)]">
                        {item.status === 'skipped' ? 'Skipped' : formatInr(item.linePaise)}
                      </div>
                      <div className="text-[10px] font-medium text-[var(--color-muted-foreground)]">
                        {item.status === 'kept'
                          ? 'In basket'
                          : item.status === 'held'
                          ? 'Saved for later'
                          : 'Removed'}
                      </div>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="mt-5 rounded-2xl bg-[#123D2B] p-4 text-[#F8F6EF]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs text-[#DDE9D7]">
                  {previewItems.deliveryPaise === 0
                    ? 'Qualifies for free store delivery'
                    : `Includes ${formatInr(previewItems.deliveryPaise)} delivery (free above ${formatInr(freeDeliveryAbovePaise)})`}
                </div>
                <div className="mt-0.5 text-sm font-medium">
                  {previewItems.heldCount > 0
                    ? `Set aside ${previewItems.heldCount} extra item(s) to stay inside ₹${capInr.toLocaleString('en-IN')}`
                    : `Remaining cushion: ${formatInr(previewItems.remainingPaise)}`}
                </div>
              </div>
              <div className="text-right">
                <div className="text-[11px] text-[#DDE9D7]">Estimated total</div>
                <div className="tabular-ledger text-xl font-bold text-[#E6B84E]">
                  {formatInr(previewItems.totalPaise)}
                </div>
              </div>
            </div>

            <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-white/15">
              <div
                className="h-full rounded-full bg-[#E6B84E] transition-[width] duration-500 ease-out"
                style={{ width: `${previewItems.fillPct}%` }}
              />
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#DDE9D7]">
              <span className="inline-flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5 text-[#E6B84E]" aria-hidden="true" />
                <span>Waits for your approval before ordering</span>
              </span>
              <Link
                href="/login"
                className="font-semibold text-[#E6B84E] hover:underline"
              >
                Approve inside app →
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export function ExploreCatalogueGrid({
  products,
  merchantName,
  locality,
  freeDeliveryAbovePaise,
}: {
  products: LandingProduct[];
  merchantName: string;
  locality: string;
  freeDeliveryAbovePaise: number;
}) {
  const categories = useMemo(() => {
    const uniq = Array.from(new Set(products.map((p) => p.category)));
    return ['All', ...uniq];
  }, [products]);

  const [selectedCategory, setSelectedCategory] = useState('All');

  const visibleProducts = useMemo(() => {
    if (selectedCategory === 'All') return products;
    return products.filter((p) => p.category === selectedCategory);
  }, [products, selectedCategory]);

  return (
    <section id="explore-products" className="scroll-mt-24 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-xl">
          <h2 className="font-[family-name:var(--font-display)] text-3xl font-semibold text-[var(--color-primary)] sm:text-4xl">
            Fresh stock from {merchantName}
          </h2>
          <p className="mt-2 text-sm text-[var(--color-muted-foreground)]">
            {locality} (simulated partner store) · Free delivery on orders above {formatInr(freeDeliveryAbovePaise)}. Category imagery shown for everyday recognition.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter products by category">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`min-h-[36px] rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                selectedCategory === cat
                  ? 'bg-[var(--color-primary)] text-[#F8F6EF]'
                  : 'border border-[var(--color-border)] bg-white text-[var(--color-foreground)] hover:bg-[#DDE9D7]/40'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
        {visibleProducts.map((item) => (
          <article
            key={item.id}
            className="group overflow-hidden rounded-2xl border border-[var(--color-border)] bg-white transition-all duration-200 hover:-translate-y-0.5 hover:border-[#123D2B]/40 hover:shadow-[0_10px_28px_rgba(18,61,43,0.08)]"
          >
            <div className="relative aspect-square overflow-hidden bg-[#EFECE3] sm:aspect-[4/3]">
              <img
                src={resolveCategoryPhoto(item.name, item.category, item.sku)}
                alt={`${item.name} (${item.category})`}
                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
              />
            </div>
            <div className="space-y-1.5 p-3 sm:space-y-2 sm:p-4">
              <div className="flex items-center justify-between gap-1 text-[11px] text-[var(--color-muted-foreground)] sm:text-xs">
                <span className="truncate">{item.category}</span>
                <span className="shrink-0">{item.unit_label}</span>
              </div>
              <h3 className="font-[family-name:var(--font-display)] text-base font-semibold leading-snug text-[var(--color-foreground)] sm:text-lg">
                {item.name}
              </h3>
              <div className="flex flex-wrap items-baseline justify-between gap-1 border-t border-[var(--color-border)] pt-2.5 sm:pt-3">
                <div>
                  <span className="tabular-ledger text-base font-bold text-[var(--color-primary)] sm:text-lg">
                    {formatInr(item.selling_price_paise)}
                  </span>
                  <span className="ml-1 text-[11px] text-[var(--color-muted-foreground)] sm:ml-1.5 sm:text-xs">{item.brand}</span>
                </div>
                <span className="tabular-ledger text-[11px] font-medium text-[var(--color-secondary)] sm:text-xs">
                  {item.stock_qty} in stock
                </span>
              </div>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
