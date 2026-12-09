'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  BarChart3,
  Bot,
  CalendarDays,
  LogOut,
  PackageCheck,
  ShoppingBasket,
  Store,
} from 'lucide-react';
import { BrandMark, StatusPill } from './ui';

interface AppShellProps {
  mode: 'consumer' | 'merchant';
  title: string;
  subtitle?: string;
  userLabel?: string;
  headerAction?: React.ReactNode;
  children: React.ReactNode;
}

const CONSUMER_NAV = [
  { href: '/app', label: 'Command', icon: ShoppingBasket },
  { href: '/app/calendar', label: 'Schedule', icon: CalendarDays },
  { href: '/app/orders', label: 'Orders', icon: PackageCheck },
  { href: '/app/insights', label: 'Budget', icon: BarChart3 },
  { href: '/app/assistant', label: 'Copilot', icon: Bot },
];

const MERCHANT_NAV = [
  { href: '/merchant', label: 'Store Queue & Stock', icon: Store },
  { href: '/app', label: 'Consumer App', icon: ShoppingBasket },
];

function formatIdentityLabel(raw?: string): string | null {
  if (!raw) return null;
  if (raw.startsWith('demo-') && raw.endsWith('@gharpilot.app')) {
    return 'Demo Visitor';
  }
  if (raw === 'priya.demo@gharpilot.app') return 'Priya Sharma';
  if (raw === 'ramesh.kirana@gharpilot.app') return 'Ramesh Gupta';
  return raw;
}

export function AppShell({
  mode,
  title,
  subtitle,
  userLabel,
  headerAction,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const navItems = mode === 'merchant' ? MERCHANT_NAV : CONSUMER_NAV;
  const friendlyUser = formatIdentityLabel(userLabel);

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/login');
    router.refresh();
  };

  return (
    <div className="min-h-screen bg-[var(--color-background)] text-[var(--color-foreground)] pb-24 md:pb-10">
      <header className="sticky top-0 z-30 border-b border-[var(--color-border)] bg-[var(--color-card)]/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
          <div className="flex shrink-0 items-center gap-3">
            <Link href="/" className="shrink-0">
              <BrandMark />
            </Link>
            <div className="hidden sm:block">
              <StatusPill
                label={mode === 'merchant' ? 'Simulated Kirana' : 'Household Ledger'}
                tone={mode === 'merchant' ? 'warn' : 'success'}
              />
            </div>
          </div>

          <nav aria-label="Primary navigation" className="hidden items-center gap-1 md:flex">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium ${
                    active
                      ? 'bg-[var(--color-primary)] text-white'
                      : 'text-[var(--color-muted-foreground)] hover:bg-[#EFF4F0] hover:text-[var(--color-foreground)]'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="flex shrink-0 items-center gap-2.5">
            {friendlyUser && (
              <span className="hidden max-w-[140px] truncate text-xs font-medium text-[var(--color-muted-foreground)] lg:inline">
                {friendlyUser}
              </span>
            )}
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] px-3 py-1.5 text-xs font-semibold text-[var(--color-foreground)] hover:bg-[#F2EFE7]"
            >
              <LogOut className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Sign out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        <div className="mb-6 flex flex-col gap-3 border-b border-[var(--color-border)] pb-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="font-[family-name:var(--font-display)] text-2xl font-semibold tracking-tight text-[var(--color-foreground)] sm:text-3xl">
              {title}
            </h1>
            {subtitle && (
              <p className="mt-1 text-sm text-[var(--color-muted-foreground)]">{subtitle}</p>
            )}
          </div>
          {headerAction && <div className="flex shrink-0 flex-wrap gap-2">{headerAction}</div>}
        </div>
        {children}
      </main>

      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 left-0 right-0 z-30 border-t border-[var(--color-border)] bg-[var(--color-card)]/95 backdrop-blur md:hidden"
      >
        <div className={`grid ${mode === 'merchant' ? 'grid-cols-2' : 'grid-cols-5'}`}>
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex min-h-[56px] flex-col items-center justify-center gap-1 px-1 text-[11px] font-medium ${
                  active
                    ? 'font-semibold text-[var(--color-primary)]'
                    : 'text-[var(--color-muted-foreground)]'
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
