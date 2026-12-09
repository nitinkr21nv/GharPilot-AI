'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ShieldCheck, UserPlus } from 'lucide-react';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { BrandMark, FeedbackBanner, StatusPill } from '@/components/ui';

export default function SignupPage() {
  const router = useRouter();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const { data, error: signErr } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { full_name: fullName.trim() || 'Household Member' },
        },
      });
      if (signErr) {
        setError(signErr.message);
        return;
      }
      if (data.session) {
        router.push('/onboarding');
        router.refresh();
      } else {
        setNotice(
          'Account created. Check your inbox to confirm your email address, or use Instant Demo Access on /login.'
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Signup failed');
    } finally {
      setLoading(false);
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
              Set your household pantry once.
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[#CFE0D7]">
              Every new household receives isolated Postgres row-level security, deterministic budget protection, and local kirana ordering.
            </p>
          </div>
          <div className="mt-10 flex items-center gap-2 border-t border-white/15 pt-6 text-xs text-[#D5E3DC]">
            <ShieldCheck className="h-4 w-4 text-[#F3C969]" aria-hidden="true" />
            <span>New registrations are locked to consumer role by database policy</span>
          </div>
        </aside>

        <main className="flex flex-col justify-center px-6 py-10 lg:col-span-7 lg:px-14">
          <div className="mx-auto w-full max-w-md space-y-5">
            <div>
              <StatusPill label="Private Household Account" tone="neutral" />
              <h2 className="mt-2 font-[family-name:var(--font-display)] text-2xl font-semibold">
                Create your account
              </h2>
              <p className="mt-1 text-sm text-[var(--color-muted-foreground)]">
                Configure family size, staples, and budget cap in the next step.
              </p>
            </div>

            {error && <FeedbackBanner kind="error" message={error} />}
            {notice && <FeedbackBanner kind="success" message={notice} />}

            <form onSubmit={handleSignup} className="ledger-panel space-y-4 p-5">
              <div>
                <label htmlFor="full-name" className="block text-xs font-semibold">
                  Full name
                </label>
                <input
                  id="full-name"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="mt-1.5 min-h-[42px] w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm focus:border-[var(--color-primary)] focus:outline-none"
                  placeholder="Aarav Mehta"
                />
              </div>

              <div>
                <label htmlFor="email" className="block text-xs font-semibold">
                  Email address
                </label>
                <input
                  id="email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1.5 min-h-[42px] w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm focus:border-[var(--color-primary)] focus:outline-none"
                  placeholder="you@domain.com"
                />
              </div>

              <div>
                <label htmlFor="password" className="block text-xs font-semibold">
                  Password (min 8 characters)
                </label>
                <input
                  id="password"
                  type="password"
                  minLength={8}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1.5 min-h-[42px] w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm focus:border-[var(--color-primary)] focus:outline-none"
                  placeholder="Choose a strong password"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[var(--color-primary)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--color-secondary)] disabled:opacity-60"
              >
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                <span>{loading ? 'Creating account...' : 'Create Account'}</span>
              </button>
            </form>

            <p className="text-center text-sm text-[var(--color-muted-foreground)]">
              Already registered?{' '}
              <Link href="/login" className="font-semibold text-[var(--color-primary)] underline">
                Sign in or launch demo
              </Link>
            </p>
          </div>
        </main>
      </div>
    </div>
  );
}
