import Link from 'next/link';
import { ArrowRight, Check, Store } from 'lucide-react';
import { getPublicSupabaseClient } from '@/lib/supabase';
import { formatInr, resolveCategoryPhoto } from '@/lib/format';
import { BrandMark } from '@/components/ui';
import { MotionReveal } from '@/components/MotionReveal';
import {
  ExploreCatalogueGrid,
  InteractiveStoryAndOptimizer,
  LandingHeader,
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
    // Graceful SSR fallback
  }

  const merchantName = merchant?.store_name ?? 'Gupta Fresh & Staples';
  const locality = merchant ? `${merchant.locality}, ${merchant.city}` : 'Indiranagar, Bengaluru';
  const freeDeliveryPaise = merchant?.free_delivery_above_paise ?? 49900;
  const heroSample = products.slice(0, 3);

  return (
    <div className="min-h-screen bg-[var(--color-background)] text-[var(--color-foreground)]">
      <LandingHeader />

      <main className="mx-auto max-w-6xl space-y-24 px-4 py-10 sm:px-6 lg:py-16">
        {/* 1. Editorial Hero */}
        <section className="grid gap-10 lg:grid-cols-12 lg:items-center">
          <div className="min-w-0 space-y-6 lg:col-span-5">
            <h1 className="gp-stagger-1 font-[family-name:var(--font-display)] text-[2.65rem] font-semibold leading-[1.04] tracking-tight text-[var(--color-primary)] sm:text-5xl lg:text-[3.75rem]">
              Your home, always stocked.
            </h1>

            <p className="gp-stagger-2 max-w-md text-base leading-relaxed text-[var(--color-muted-foreground)] sm:text-lg">
              Know what you need, stay within your grocery budget, and shop from your neighbourhood kirana without the everyday hassle.
            </p>

            <div className="gp-stagger-3 flex flex-wrap items-center gap-3.5 pt-1">
              <Link
                href="/login"
                className="inline-flex min-h-[48px] items-center gap-2 rounded-full bg-[var(--color-primary)] px-6 py-3 text-sm font-semibold text-[#F8F6EF] hover:bg-[var(--color-secondary)]"
              >
                <span>Try GharPilot</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <a
                href="#how-it-works"
                className="inline-flex min-h-[48px] items-center rounded-full border border-[var(--color-border)] bg-white px-5 py-3 text-sm font-semibold text-[var(--color-foreground)] hover:bg-[#DDE9D7]/50"
              >
                See how it works
              </a>
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-[var(--color-border)] pt-5 text-xs font-medium text-[var(--color-muted-foreground)]">
              <span className="text-[var(--color-foreground)]">Set Once. Stay Stocked.</span>
              <Link href="/onboarding" className="text-[var(--color-primary)] hover:underline">
                Set up your home
              </Link>
              <Link href="/merchant" className="text-[var(--color-primary)] hover:underline">
                Local store view
              </Link>
            </div>
          </div>

          {/* Editorial Hero Photograph + Calm Floating Basket Peek */}
          <div className="gp-stagger-4 relative min-w-0 lg:col-span-7">
            <div className="overflow-hidden rounded-[1.75rem] border border-[var(--color-border)] bg-[#EAE6DA] shadow-[0_24px_60px_rgba(18,61,43,0.09)]">
              <img
                src="/images/hero-pantry.webp"
                alt="Fresh Indian greens, tomatoes, milk bottle, golden ghee, basmati rice, lentils, and whole wheat atta arranged on a warm kitchen counter"
                width={1344}
                height={756}
                className="aspect-[16/10] w-full object-cover"
              />
            </div>

            {heroSample.length > 0 && (
              <div className="relative z-10 mx-3 -mt-8 rounded-2xl border border-[var(--color-border)] bg-white/96 p-4 shadow-[0_14px_34px_rgba(18,61,43,0.10)] backdrop-blur sm:mx-6 sm:-mt-10">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border)] pb-2.5">
                  <span className="text-xs font-semibold text-[var(--color-primary)]">
                    This week&apos;s basket preview
                  </span>
                  <span className="rounded-full bg-[#DDE9D7] px-2.5 py-0.5 text-[11px] font-semibold text-[#123D2B]">
                    Within monthly cap
                  </span>
                </div>
                <div className="mt-3 grid gap-2 sm:grid-cols-3">
                  {heroSample.map((item) => (
                    <div key={item.id} className="flex items-start gap-2 rounded-xl bg-[#F8F6EF] p-2.5 text-xs">
                      <img
                        src={resolveCategoryPhoto(item.name, item.category, item.sku)}
                        alt={item.name}
                        width={32}
                        height={32}
                        className="mt-0.5 h-8 w-8 shrink-0 rounded-lg object-cover"
                      />
                      <div className="min-w-0 leading-tight">
                        <div className="font-medium text-[var(--color-foreground)]">
                          {item.name}
                        </div>
                        <div className="tabular-ledger mt-1 font-semibold text-[var(--color-primary)]">
                          {formatInr(item.selling_price_paise)}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* 2. Problem & Benefits — Asymmetric Photo + Hairline Typography */}
        <MotionReveal>
        <section className="grid gap-10 lg:grid-cols-12 lg:items-center">
          <div className="min-w-0 lg:col-span-6">
            <div className="overflow-hidden rounded-[1.5rem] border border-[var(--color-border)] bg-[#EAE6DA]">
              <img
                src="/images/kitchen-shelf.webp"
                alt="Sunlit Indian kitchen oak shelf stocked with labeled-free clear jars of pulses, rice, oats, spices, and brass canisters"
                width={1152}
                height={864}
                className="aspect-[4/3] w-full object-cover"
              />
            </div>
          </div>

          <div className="min-w-0 space-y-6 lg:col-span-6 lg:pl-4">
            <h2 className="font-[family-name:var(--font-display)] text-3xl font-semibold leading-tight text-[var(--color-primary)] sm:text-4xl">
              Less time rebuilding carts. No more surprise bills.
            </h2>

            <div className="divide-y divide-[var(--color-border)] border-y border-[var(--color-border)]">
              <div className="py-4">
                <h3 className="font-[family-name:var(--font-display)] text-xl font-semibold text-[var(--color-foreground)]">
                  Stop running out of essentials mid-week
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-[var(--color-muted-foreground)]">
                  No daily barcode scanning required. Tell GharPilot once how big your household is and tap if milk finishes early or rice still has plenty left.
                </p>
              </div>

              <div className="py-4">
                <h3 className="font-[family-name:var(--font-display)] text-xl font-semibold text-[var(--color-foreground)]">
                  Stay inside your monthly grocery budget
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-[var(--color-muted-foreground)]">
                  Your must-have staples come first. If extras push a basket above your spending cap, GharPilot suggests value swaps before you approve.
                </p>
              </div>

              <div className="py-4">
                <h3 className="font-[family-name:var(--font-display)] text-xl font-semibold text-[var(--color-foreground)]">
                  End repeated Sunday list-making
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-[var(--color-muted-foreground)]">
                  Review one ready-to-go basket for your week, trim or add items in seconds, or pause deliveries completely when visiting family.
                </p>
              </div>
            </div>
          </div>
        </section>
        </MotionReveal>

        {/* 3. How It Works — 3 Simple Steps on Soft Sage */}
        <MotionReveal>
        <section
          id="how-it-works"
          className="scroll-mt-24 rounded-[2rem] bg-[#DDE9D7]/55 px-6 py-10 sm:px-10 sm:py-12"
        >
          <div className="max-w-xl">
            <h2 className="font-[family-name:var(--font-display)] text-3xl font-semibold text-[var(--color-primary)] sm:text-4xl">
              Three quiet steps from pantry to doorstep
            </h2>
          </div>

          <div className="mt-8 grid gap-8 md:grid-cols-3">
            <div className="border-t-2 border-[var(--color-primary)] pt-4">
              <div className="text-xs font-semibold text-[var(--color-primary)]">Step 1</div>
              <h3 className="mt-1.5 font-[family-name:var(--font-display)] text-xl font-semibold text-[var(--color-foreground)]">
                Tell us what your home needs
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[var(--color-muted-foreground)]">
                Pick your household size, dietary choices, monthly budget, and the staples your kitchen relies on every week.
              </p>
            </div>

            <div className="border-t-2 border-[var(--color-primary)] pt-4">
              <div className="text-xs font-semibold text-[var(--color-primary)]">Step 2</div>
              <h3 className="mt-1.5 font-[family-name:var(--font-display)] text-xl font-semibold text-[var(--color-foreground)]">
                Get a smart grocery basket within your budget
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[var(--color-muted-foreground)]">
                GharPilot gathers what is due next, checks local store prices and stock, and balances the basket to fit your spending plan.
              </p>
            </div>

            <div className="border-t-2 border-[var(--color-honey)] pt-4">
              <div className="text-xs font-semibold text-[var(--color-primary)]">Step 3</div>
              <h3 className="mt-1.5 font-[family-name:var(--font-display)] text-xl font-semibold text-[var(--color-foreground)]">
                Approve and shop from your neighbourhood kirana
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[var(--color-muted-foreground)]">
                Nothing orders behind your back without permission. Review, tap approve, and follow delivery straight from your local store.
              </p>
            </div>
          </div>
        </section>
        </MotionReveal>

        {/* 4. Interactive Product Showcase (Existing Real Calculation + Data) */}
        <MotionReveal>
        <InteractiveStoryAndOptimizer
          products={products}
          merchantName={merchantName}
          freeDeliveryAbovePaise={freeDeliveryPaise}
        />
        </MotionReveal>

        {/* 5. Live Grocery Catalogue */}
        <MotionReveal>
        <ExploreCatalogueGrid
          products={products}
          merchantName={merchantName}
          locality={locality}
          freeDeliveryAbovePaise={freeDeliveryPaise}
        />
        </MotionReveal>

        {/* 6. For Households and Neighbourhood Kirana Stores */}
        <MotionReveal>
        <section id="for-local-stores" className="scroll-mt-24 grid gap-6 lg:grid-cols-2">
          <div className="overflow-hidden rounded-3xl border border-[var(--color-border)] bg-white">
            <img
              src="/images/staples-editorial.webp"
              alt="Everyday Indian household ingredients including flour, yellow lentils, rice, milk, ghee, and oats"
              width={1152}
              height={864}
              className="aspect-[16/10] w-full object-cover"
            />
            <div className="space-y-3 p-6 sm:p-8">
              <h2 className="font-[family-name:var(--font-display)] text-2xl font-semibold text-[var(--color-primary)]">
                For households
              </h2>
              <p className="text-sm leading-relaxed text-[var(--color-muted-foreground)]">
                Launch a personal demo kitchen in one click. Adjust pantry quantities, ask the English/Hindi kitchen helper for swaps, and track spending across the month.
              </p>
              <div className="pt-2">
                <Link
                  href="/login"
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-full bg-[var(--color-primary)] px-5 py-2 text-sm font-semibold text-[#F8F6EF] hover:bg-[var(--color-secondary)]"
                >
                  <span>Try household demo</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>

          <div className="overflow-hidden rounded-3xl border border-[var(--color-border)] bg-white">
            <img
              src="/images/kirana-store.webp"
              alt="Warm sunlit neighbourhood Indian kirana store counter with fresh vegetables and stacked grain sacks"
              width={1152}
              height={864}
              className="aspect-[16/10] w-full object-cover"
            />
            <div className="space-y-3 p-6 sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-[family-name:var(--font-display)] text-2xl font-semibold text-[var(--color-primary)]">
                  For local kirana stores
                </h2>
                <span className="rounded-full bg-[#FBF1D4] px-2.5 py-0.5 text-[11px] font-semibold text-[#7A5406]">
                  Simulated demo store
                </span>
              </div>
              <p className="text-sm leading-relaxed text-[var(--color-muted-foreground)]">
                Confirm incoming household baskets, mark missing items with automatic customer refunds, update daily stock prices, and dispatch deliveries — all inside a simulated store environment with zero real payments.
              </p>
              <div className="pt-2">
                <Link
                  href="/merchant"
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-full border border-[var(--color-border)] bg-[#F8F6EF] px-5 py-2 text-sm font-semibold text-[var(--color-foreground)] hover:bg-[#DDE9D7]/60"
                >
                  <Store className="h-4 w-4 text-[var(--color-primary)]" aria-hidden="true" />
                  <span>Open kirana store portal</span>
                </Link>
              </div>
            </div>
          </div>
        </section>
        </MotionReveal>

        {/* 7. Closing CTA */}
        <section className="overflow-hidden rounded-[2rem] bg-[#123D2B] px-6 py-12 text-[#F8F6EF] sm:px-12 sm:py-14">
          <div className="flex flex-col items-start justify-between gap-8 lg:flex-row lg:items-center">
            <div className="max-w-xl space-y-3">
              <h2 className="font-[family-name:var(--font-display)] text-3xl font-semibold leading-tight sm:text-4xl">
                Less grocery planning. More living.
              </h2>
              <p className="text-sm leading-relaxed text-[#DDE9D7] sm:text-base">
                Each demo session creates your own isolated home kitchen ledger so you can test smart baskets, local store confirmation, and budget protection safely.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Link
                href="/login"
                className="inline-flex min-h-[48px] items-center gap-2 rounded-full bg-[#E6B84E] px-6 py-3 text-sm font-semibold text-[#202A23] hover:bg-[#eec565]"
              >
                <span>Try GharPilot</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                href="/merchant"
                className="inline-flex min-h-[48px] items-center rounded-full border border-white/25 px-5 py-3 text-sm font-semibold text-[#F8F6EF] hover:bg-white/10"
              >
                Explore store view
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="mt-16 border-t border-[var(--color-border)] bg-white py-10">
        <div className="mx-auto max-w-6xl space-y-6 px-4 text-xs text-[var(--color-muted-foreground)] sm:px-6">
          <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
            <div className="flex items-center gap-3">
              <BrandMark />
              <span className="font-medium text-[var(--color-foreground)]">Set Once. Stay Stocked.</span>
            </div>
            <div className="flex flex-wrap gap-5 font-medium">
              <a href="#how-it-works" className="hover:text-[var(--color-foreground)]">
                How it works
              </a>
              <a href="#explore-products" className="hover:text-[var(--color-foreground)]">
                Explore products
              </a>
              <a href="#for-local-stores" className="hover:text-[var(--color-foreground)]">
                For local stores
              </a>
              <Link href="/login" className="hover:text-[var(--color-foreground)]">
                Sign in
              </Link>
            </div>
          </div>

          <div className="flex flex-col items-start justify-between gap-3 border-t border-[var(--color-border)] pt-5 sm:flex-row sm:items-center">
            <p>
              All participating kirana catalogues, stock counts, and pay-on-delivery orders in this demonstration are simulated. No real financial charges are processed.
            </p>
            <details className="text-left sm:text-right">
              <summary className="cursor-pointer font-semibold text-[var(--color-primary)] hover:underline">
                For judges &amp; developers
              </summary>
              <div className="mt-2 max-w-lg rounded-xl border border-[var(--color-border)] bg-[#F8F6EF] p-3.5 text-left text-[11px] leading-relaxed text-[var(--color-foreground)]">
                Built with the official NitroStack TypeScript MCP SDK (16 guarded tools, 4 resource templates, 4 prompts, and 4 interactive React widgets), Next.js App Router, client-side open-weight models (`all-MiniLM-L6-v2`, opt-in `Qwen2.5-0.5B-Instruct`) with bilingual fallback, and Supabase Postgres Row-Level Security. Sign in on `/app/assistant` to copy an isolated session Bearer JWT for `/sse` MCP inspection.
              </div>
            </details>
          </div>
        </div>
      </footer>
    </div>
  );
}
