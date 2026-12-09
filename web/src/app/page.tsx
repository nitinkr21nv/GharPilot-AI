import Link from 'next/link';
import { ArrowRight, Compass, ShieldCheck, ShoppingBasket, Store } from 'lucide-react';
import { getPublicSupabaseClient } from '@/lib/supabase';
import { formatInr } from '@/lib/format';
import { ProductThumb } from '@/components/ProductThumb';
import { BrandMark, StatusPill } from '@/components/ui';
import {
  HeroInteractiveStage,
  InteractiveStoryAndOptimizer,
  type LandingProduct,
} from '@/components/landing/InteractiveShowcase';

export const dynamic = 'force-dynamic';

interface MerchantRow {
  id: string;
  store_name: string;
  locality: string;
  city: string;
  free_delivery_above_paise: number;
}

export default async function HomePage() {
  let merchant: MerchantRow | null = null;
  let products: LandingProduct[] = [];

  try {
    const supabase = getPublicSupabaseClient();
    const { data: merchants } = await supabase
      .from('merchants')
      .select('id, store_name, locality, city, free_delivery_above_paise')
      .eq('is_active', true);

    merchant =
      (merchants ?? []).find((m) => m.id === '11111111-1111-4111-8111-111111111111') ??
      merchants?.[0] ??
      null;

    if (merchant) {
      const { data: prodData } = await supabase
        .from('merchant_products')
        .select('id, sku, name, brand, category, unit_label, selling_price_paise, stock_qty')
        .eq('merchant_id', merchant.id)
        .eq('is_available', true)
        .order('selling_price_paise', { ascending: true })
        .limit(8);
      products = prodData ?? [];
    }
  } catch {
    // Graceful SSR fallback if offline during build
  }

  return (
    <div className="min-h-screen bg-[var(--color-background)] text-[var(--color-foreground)]">
      <header className="sticky top-0 z-30 border-b border-[var(--color-border)] bg-[var(--color-background)]/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-3.5 py-3 sm:gap-4 sm:px-6">
          <Link href="/" className="shrink-0">
            <BrandMark />
          </Link>

          <nav aria-label="Landing navigation" className="hidden items-center gap-6 text-sm font-medium text-[var(--color-muted-foreground)] md:flex">
            <a href="#how-it-works" className="hover:text-[var(--color-foreground)]">
              How It Works
            </a>
            <a href="#kirana-catalog" className="hover:text-[var(--color-foreground)]">
              Live Catalogue
            </a>
            <Link href="/merchant" className="hover:text-[var(--color-foreground)]">
              Merchant Portal
            </Link>
          </nav>

          <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
            <Link
              href="/login"
              className="hidden min-h-[40px] items-center rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] px-3.5 py-2 text-xs font-semibold hover:bg-[#F2EFE7] sm:inline-flex"
            >
              Sign in
            </Link>
            <Link
              href="/login"
              className="inline-flex min-h-[40px] items-center gap-1 whitespace-nowrap rounded-lg bg-[var(--color-primary)] px-3 py-2 text-xs font-semibold text-white hover:bg-[var(--color-secondary)] sm:gap-1.5 sm:px-4 sm:text-sm"
            >
              <span>Try GharPilot Demo</span>
              <ArrowRight className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-20 px-4 py-10 sm:px-6 lg:py-14">
        {/* Hero Stage */}
        <section className="grid gap-10 lg:grid-cols-12 lg:items-center">
          <div className="min-w-0 space-y-6 lg:col-span-6">
            <StatusPill label="Neighborhood Kirana & Budget Autopilot" tone="success" />
            <h1 className="font-[family-name:var(--font-display)] text-4xl font-semibold leading-[1.08] tracking-tight sm:text-5xl lg:text-[3.4rem]">
              Set Once. Stay Stocked.
            </h1>
            <p className="max-w-xl text-base leading-relaxed text-[var(--color-muted-foreground)] sm:text-lg">
              GharPilot tracks household staple burn rates without manual barcode scanning, guards your monthly grocery budget in exact rupees, and coordinates approved baskets directly with your local kirana.
            </p>

            <div className="flex flex-wrap items-center gap-3">
              <Link
                href="/login"
                className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-[var(--color-primary)] px-5 py-3 text-sm font-semibold text-white hover:bg-[var(--color-secondary)]"
              >
                <ShoppingBasket className="h-4 w-4" aria-hidden="true" />
                <span>Try GharPilot Demo</span>
              </Link>
              <a
                href="#how-it-works"
                className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-card)] px-5 py-3 text-sm font-semibold text-[var(--color-foreground)] hover:bg-[#F2EFE7]"
              >
                <Compass className="h-4 w-4 text-[var(--color-primary)]" aria-hidden="true" />
                <span>Explore How It Works</span>
              </a>
            </div>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-[var(--color-border)] pt-5 text-xs text-[var(--color-muted-foreground)]">
              <Link href="/onboarding" className="inline-flex items-center gap-1.5 font-semibold text-[var(--color-primary)] hover:underline">
                <span>Household Onboarding</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
              <Link href="/merchant" className="inline-flex items-center gap-1.5 font-semibold text-[var(--color-foreground)] hover:underline">
                <Store className="h-3.5 w-3.5 text-[#8F4F08]" aria-hidden="true" />
                <span>Kirana Merchant Portal</span>
              </Link>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-[var(--color-secondary)]" aria-hidden="true" />
                <span>Built on NitroStack MCP & Supabase RLS</span>
              </span>
            </div>
          </div>

          <div className="min-w-0 lg:col-span-6">
            <HeroInteractiveStage />
          </div>
        </section>

        {/* Scroll Storytelling + Live Cap Simulator + Surface Tabs */}
        <InteractiveStoryAndOptimizer
          products={products}
          merchantName={merchant?.store_name ?? 'Gupta Fresh & Staples'}
          freeDeliveryAbovePaise={merchant?.free_delivery_above_paise ?? 49900}
        />

        {/* Connected Live Kirana Catalogue */}
        <section id="kirana-catalog" className="scroll-mt-20 space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <StatusPill label="Simulated Participating Store" tone="warn" />
              <h2 className="mt-2 font-[family-name:var(--font-display)] text-2xl font-semibold sm:text-3xl">
                {merchant ? `${merchant.store_name} · ${merchant.locality}` : 'Live Demo Kirana Catalogue'}
              </h2>
            </div>
            <span className="text-xs text-[var(--color-muted-foreground)]">
              Live database inventory · Free delivery above {formatInr(merchant?.free_delivery_above_paise ?? 49900)}
            </span>
          </div>

          <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
            {products.map((item) => (
              <div key={item.id} className="ledger-panel flex flex-col justify-between gap-3 p-4">
                <div className="flex items-start gap-3">
                  <ProductThumb name={item.name} category={item.category} sku={item.sku} size="md" />
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-[var(--color-secondary)]">{item.category}</div>
                    <h3 className="mt-0.5 text-sm font-semibold leading-snug">{item.name}</h3>
                    <div className="mt-0.5 text-xs text-[var(--color-muted-foreground)]">
                      {item.brand} · {item.unit_label}
                    </div>
                  </div>
                </div>
                <div className="flex items-center justify-between border-t border-[var(--color-border)] pt-3 text-xs">
                  <span className="tabular-ledger text-base font-bold text-[var(--color-primary)]">
                    {formatInr(item.selling_price_paise)}
                  </span>
                  <span className="tabular-ledger text-[var(--color-muted-foreground)]">
                    {item.stock_qty} in stock
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Final Call to Action */}
        <section className="rounded-2xl bg-[#113D2F] px-6 py-10 text-[#FAF8F3] sm:px-10">
          <div className="flex flex-col items-start justify-between gap-6 lg:flex-row lg:items-center">
            <div className="max-w-xl space-y-2">
              <h2 className="font-[family-name:var(--font-display)] text-2xl font-semibold sm:text-3xl">
                Experience the two-sided consumer & kirana loop in 60 seconds
              </h2>
              <p className="text-sm text-[#D5E3DC]">
                Every consumer demo launch provisions an isolated household ledger so you can test budget swaps, order placement, merchant partial adjustments, and instant refunds safely.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/login"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#FAF8F3] px-5 py-2.5 text-sm font-semibold text-[#113D2F] hover:bg-white"
              >
                <ShoppingBasket className="h-4 w-4" aria-hidden="true" />
                <span>Try GharPilot Demo</span>
              </Link>
              <Link
                href="/login"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-white/25 px-5 py-2.5 text-sm font-semibold text-white hover:bg-white/10"
              >
                <Store className="h-4 w-4" aria-hidden="true" />
                <span>Open Merchant Portal</span>
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[var(--color-border)] bg-[var(--color-card)] py-8">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-4 px-4 text-xs text-[var(--color-muted-foreground)] sm:flex-row sm:items-center sm:px-6">
          <div className="flex items-center gap-3">
            <BrandMark />
            <span>Set Once. Stay Stocked.</span>
          </div>
          <div>
            Simulated merchant catalogue and demo orders only · Zero mandatory paid AI APIs · Built with NitroStack TypeScript SDK & Supabase RLS
          </div>
        </div>
      </footer>
    </div>
  );
}
