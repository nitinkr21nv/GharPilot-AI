'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Lock, ShieldCheck, Sparkles, Store, User } from 'lucide-react';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { BrandMark, FeedbackBanner, StatusPill } from '@/components/ui';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [demoLoading, setDemoLoading] = useState<'consumer' | 'merchant' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const { error: signErr } = await supabase.auth.signInWithPassword({ email, password });
      if (signErr) {
        setError(signErr.message);
        return;
      }
      const { data: profile } = await supabase.from('profiles').select('role').maybeSingle();
      router.push(profile?.role === 'merchant' ? '/merchant' : '/app');
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed');
    } finally {
      setLoading(false);
    }
  };

  const handleDemo = async (persona: 'consumer' | 'merchant') => {
    setError(null);
    setDemoLoading(persona);
    try {
      const res = await fetch('/api/auth/demo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ persona }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'Demo login unavailable');
        return;
      }
      router.push(data.redirectTo || '/app');
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start demo session');
    } finally {
      setDemoLoading(null);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--color-background)]">
      <div className="mx-auto grid min-h-screen max-w-6xl lg:grid-cols-12">
        <aside className="flex flex-col justify-between bg-[#113D2F] px-6 py-8 text-[#FAF8F3] lg:col-span-5 lg:px-10 lg:py-12">
          <div>
            <div className="flex items-center justify-between gap-3">
              <Link href="/">
                <BrandMark light />
              </Link>
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#D5E3DC] hover:text-white"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Home</span>
              </Link>
            </div>

            <h1 className="mt-10 font-[family-name:var(--font-display)] text-3xl font-semibold leading-tight sm:text-4xl">
              Your weekly kitchen ledger, without cart fatigue.
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[#CFE0D7]">
              Sign in to review upcoming essentials, enforce your monthly INR cap, or manage simulated kirana fulfillment.
            </p>
          </div>

          <div className="mt-10 space-y-3 border-t border-white/15 pt-6 text-xs text-[#D5E3DC]">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#F3C969]" aria-hidden="true" />
              <span>Isolated visitor demo households powered by Postgres RLS</span>
            </div>
            <div className="flex items-center gap-2">
              <Store className="h-4 w-4 text-[#F3C969]" aria-hidden="true" />
              <span>Real two-sided loop with Gupta Fresh & Staples (simulated store)</span>
            </div>
          </div>
        </aside>

        <main className="flex flex-col justify-center px-6 py-10 lg:col-span-7 lg:px-14">
          <div className="mx-auto w-full max-w-md space-y-6">
            <div>
              <StatusPill label="One-Click Isolated Demo" tone="success" />
              <h2 className="mt-2 font-[family-name:var(--font-display)] text-2xl font-semibold text-[var(--color-foreground)]">
                Enter GharPilot AI
              </h2>
              <p className="mt-1 text-sm text-[var(--color-muted-foreground)]">
                Start instantly with an isolated consumer sandbox or inspect the kirana store queue.
              </p>
            </div>

            {error && <FeedbackBanner kind="error" message={error} />}

            <div className="space-y-3">
              <button
                type="button"
                disabled={demoLoading !== null}
                onClick={() => handleDemo('consumer')}
                className="flex min-h-[54px] w-full items-center justify-between gap-3 rounded-xl border border-[#CBE0D5] bg-[var(--color-card)] px-4 py-3 text-left hover:border-[var(--color-primary)] hover:bg-[#F2F7F4] disabled:opacity-60"
              >
                <span className="flex items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#E8F3EE] text-[var(--color-primary)]">
                    <User className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span>
                    <span className="block text-sm font-semibold text-[var(--color-foreground)]">
                      {demoLoading === 'consumer' ? 'Preparing Demo Household...' : 'Consumer Demo (Priya Sharma)'}
                    </span>
                    <span className="block text-xs text-[var(--color-muted-foreground)]">
                      Clones a private 4-member pantry under ₹14,000/mo cap
                    </span>
                  </span>
                </span>
                <Sparkles className="h-4 w-4 shrink-0 text-[var(--color-accent-text)]" aria-hidden="true" />
              </button>

              <button
                type="button"
                disabled={demoLoading !== null}
                onClick={() => handleDemo('merchant')}
                className="flex min-h-[54px] w-full items-center justify-between gap-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-card)] px-4 py-3 text-left hover:border-[var(--color-primary)] hover:bg-[#F5F3EC] disabled:opacity-60"
              >
                <span className="flex items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#FEF3C7] text-[#8F4F08]">
                    <Store className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span>
                    <span className="block text-sm font-semibold text-[var(--color-foreground)]">
                      {demoLoading === 'merchant' ? 'Opening Kirana Portal...' : 'Merchant Demo (Ramesh Kirana)'}
                    </span>
                    <span className="block text-xs text-[var(--color-muted-foreground)]">
                      Confirm orders, adjust stock & test delivery progression
                    </span>
                  </span>
                </span>
                <span className="text-xs font-medium text-[var(--color-muted-foreground)]">Store</span>
              </button>
            </div>

            <div className="flex items-center gap-3 text-xs text-[var(--color-muted-foreground)]">
              <div className="h-px flex-1 bg-[var(--color-border)]" />
              <span>Or sign in with email</span>
              <div className="h-px flex-1 bg-[var(--color-border)]" />
            </div>

            <form onSubmit={handleLogin} className="ledger-panel space-y-4 p-5">
              <div>
                <label htmlFor="email" className="block text-xs font-semibold text-[var(--color-foreground)]">
                  Email address
                </label>
                <input
                  id="email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1.5 min-h-[42px] w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm focus:border-[var(--color-primary)] focus:outline-none"
                  placeholder="you@example.com"
                />
              </div>

              <div>
                <label htmlFor="password" className="block text-xs font-semibold text-[var(--color-foreground)]">
                  Password
                </label>
                <input
                  id="password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1.5 min-h-[42px] w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm focus:border-[var(--color-primary)] focus:outline-none"
                  placeholder="Enter password"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[var(--color-primary)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--color-secondary)] disabled:opacity-60"
              >
                <Lock className="h-4 w-4" aria-hidden="true" />
                <span>{loading ? 'Signing in...' : 'Sign in'}</span>
              </button>
            </form>

            <p className="text-center text-sm text-[var(--color-muted-foreground)]">
              New household?{' '}
              <Link href="/signup" className="font-semibold text-[var(--color-primary)] underline">
                Create private account
              </Link>
            </p>
          </div>
        </main>
      </div>
    </div>
  );
}
