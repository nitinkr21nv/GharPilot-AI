import React from 'react';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';

export function BrandMark({ light = false }: { light?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap">
      <svg
        width="32"
        height="32"
        viewBox="0 0 64 64"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          width="64"
          height="64"
          rx="16"
          fill={light ? '#F8F6EF' : '#123D2B'}
        />
        <path
          d="M19 42C19 28 29 20 45 20C45 36 37 45 23 45C21.5 45 20.2 44.8 19 44.3"
          stroke={light ? '#123D2B' : '#F8F6EF'}
          strokeWidth="4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M20 43L36 28"
          stroke={light ? '#123D2B' : '#F8F6EF'}
          strokeWidth="3.5"
          strokeLinecap="round"
        />
        <circle cx="44" cy="44" r="5" fill="#E6B84E" />
      </svg>
      <span
        className={`font-[family-name:var(--font-display)] text-lg font-semibold tracking-tight ${
          light ? 'text-[#F8F6EF]' : 'text-[var(--color-primary)]'
        }`}
      >
        GharPilot AI
      </span>
    </span>
  );
}

type StatusTone = 'success' | 'warn' | 'danger' | 'neutral';

const TONE_MAP: Record<StatusTone, { wrap: string; dot: string }> = {
  success: { wrap: 'bg-[#E8F3EE] text-[#113D2F] border-[#CBE0D5]', dot: 'bg-[#1E6B52]' },
  warn: { wrap: 'bg-[#FEF3C7] text-[#8F4F08] border-[#F6DFA2]', dot: 'bg-[#C87A19]' },
  danger: { wrap: 'bg-[#FEE2E2] text-[#991B1B] border-[#FECACA]', dot: 'bg-[#B91C1C]' },
  neutral: { wrap: 'bg-[#F2EFE7] text-[#35453E] border-[#DCE3DD]', dot: 'bg-[#4A5D55]' },
};

export function StatusPill({
  label,
  tone = 'neutral',
  className = '',
}: {
  label: string;
  tone?: StatusTone;
  className?: string;
}) {
  const styles = TONE_MAP[tone];
  return (
    <span
      className={`inline-flex max-w-full items-center gap-1.5 overflow-hidden whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium ${styles.wrap} ${className}`}
    >
      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${styles.dot}`} aria-hidden="true" />
      <span className="truncate">{label}</span>
    </span>
  );
}

export function FeedbackBanner({
  kind,
  message,
  action,
}: {
  kind: 'error' | 'success' | 'warning';
  message: string;
  action?: React.ReactNode;
}) {
  const styles =
    kind === 'error'
      ? 'border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]'
      : kind === 'warning'
      ? 'border-[#F6DFA2] bg-[#FFFBEB] text-[#8F4F08]'
      : 'border-[#CBE0D5] bg-[#EDF6F1] text-[#113D2F]';

  return (
    <div
      role={kind === 'error' ? 'alert' : 'status'}
      className={`gp-enter flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${styles}`}
    >
      <div className="flex items-start gap-2.5">
        {kind === 'success' ? (
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        ) : (
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        )}
        <span>{message}</span>
      </div>
      {action}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--color-border)] bg-[var(--color-card)] px-6 py-10 text-center">
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-[#F2EFE7] text-[var(--color-primary)]">
        {icon}
      </div>
      <h3 className="font-[family-name:var(--font-display)] text-lg font-medium text-[var(--color-foreground)]">
        {title}
      </h3>
      <p className="mt-1 max-w-md text-sm text-[var(--color-muted-foreground)]">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
