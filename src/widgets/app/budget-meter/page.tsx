'use client';

import React from 'react';
import {
  useWidgetSDK,
  useTheme,
  isPrimarilyTouchDevice,
  prefersReducedMotion,
} from '@nitrostack/widgets';

interface BudgetMeterOutput {
  household_name?: string;
  month_key?: string;
  monthly_cap_inr?: string;
  net_spent_inr?: string;
  remaining_monthly_inr?: string;
  effective_cap_inr?: string;
  estimated_savings_inr?: string;
  utilization_percent?: number;
  category_breakdown?: Array<{ category: string; spent_inr: string; spent_paise: number }>;
  notes?: Array<{ phase: string; message: string }>;
  narrative?: string;
  basket_id?: string;
}

export default function BudgetMeterWidget() {
  const theme = useTheme();
  const { isReady, getToolOutput, sendFollowUpMessage } = useWidgetSDK();

  if (!isReady) {
    return <div style={{ padding: 20, fontSize: 14 }}>Loading budget meter...</div>;
  }

  const data = getToolOutput<BudgetMeterOutput>();
  if (!data) {
    return <div style={{ padding: 20, fontSize: 14 }}>No budget data available.</div>;
  }

  const isDark = theme === 'dark';
  const touch = isPrimarilyTouchDevice();
  const reducedMotion = prefersReducedMotion();
  const pct = Math.min(100, Math.max(0, data.utilization_percent ?? 0));

  const colors = isDark
    ? {
        bg: '#0C1612',
        card: '#13221C',
        border: '#21382F',
        text: '#F2F5F3',
        muted: '#9FB3AA',
        barTrack: '#1D332B',
        barFill: pct >= 90 ? '#F87171' : '#34D399',
        amberBg: '#2A1F0D',
        amberText: '#FBBF24',
      }
    : {
        bg: '#FAF8F3',
        card: '#FFFFFF',
        border: '#DCE5DF',
        text: '#131D19',
        muted: '#4A5D55',
        barTrack: '#E6EFEA',
        barFill: pct >= 90 ? '#B91C1C' : '#113D2F',
        amberBg: '#FEF3C7',
        amberText: '#9A5B0D',
      };

  return (
    <div
      style={{
        backgroundColor: colors.bg,
        color: colors.text,
        border: `1px solid ${colors.border}`,
        borderRadius: 14,
        padding: 16,
        fontFamily: 'system-ui, -apple-system, sans-serif',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 10 }}>
        <div>
          <div style={{ fontSize: 12, color: colors.muted }}>
            {data.household_name ?? 'Household Budget'} · {data.month_key ?? 'Current Month'}
          </div>
          <h3 style={{ margin: '2px 0 0 0', fontSize: 18, fontWeight: 700 }}>
            Monthly Grocery Guardrail
          </h3>
        </div>
        <div style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
          <span style={{ fontSize: 18, fontWeight: 700 }}>{data.remaining_monthly_inr ?? data.effective_cap_inr}</span>
          <span style={{ fontSize: 12, color: colors.muted }}> left</span>
        </div>
      </div>

      <div
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        style={{
          height: 10,
          width: '100%',
          backgroundColor: colors.barTrack,
          borderRadius: 999,
          overflow: 'hidden',
          marginBottom: 10,
        }}
      >
        <div
          style={{
            height: '100%',
            width: `${pct}%`,
            backgroundColor: colors.barFill,
            transition: reducedMotion ? 'none' : 'width 240ms ease',
          }}
        />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginBottom: 12 }}>
        <div style={{ backgroundColor: colors.card, border: `1px solid ${colors.border}`, borderRadius: 8, padding: 10 }}>
          <div style={{ fontSize: 11, color: colors.muted }}>Monthly Cap</div>
          <div style={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums', marginTop: 2 }}>
            {data.monthly_cap_inr ?? '—'}
          </div>
        </div>
        <div style={{ backgroundColor: colors.card, border: `1px solid ${colors.border}`, borderRadius: 8, padding: 10 }}>
          <div style={{ fontSize: 11, color: colors.muted }}>Net Spent</div>
          <div style={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums', marginTop: 2 }}>
            {data.net_spent_inr ?? '—'}
          </div>
        </div>
        <div style={{ backgroundColor: colors.card, border: `1px solid ${colors.border}`, borderRadius: 8, padding: 10 }}>
          <div style={{ fontSize: 11, color: colors.muted }}>Saved</div>
          <div style={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums', marginTop: 2, color: colors.amberText }}>
            {data.estimated_savings_inr ?? '₹0.00'}
          </div>
        </div>
      </div>

      {data.narrative && (
        <p style={{ fontSize: 13, lineHeight: 1.5, color: colors.text, margin: '0 0 12px 0' }}>
          {data.narrative}
        </p>
      )}

      {data.notes && data.notes.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 12 }}>
          {data.notes.map((n, i) => (
            <div
              key={i}
              style={{
                backgroundColor: colors.amberBg,
                color: colors.amberText,
                fontSize: 12,
                padding: '6px 10px',
                borderRadius: 8,
              }}
            >
              {n.message}
            </div>
          ))}
        </div>
      )}

      {data.category_breakdown && data.category_breakdown.length > 0 && (() => {
        const maxPaise = Math.max(1, ...data.category_breakdown.slice(0, 4).map((c) => c.spent_paise));
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 12 }}>
            {data.category_breakdown.slice(0, 4).map((cat) => (
              <div key={cat.category}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 3 }}>
                  <span style={{ color: colors.muted }}>{cat.category}</span>
                  <span style={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{cat.spent_inr}</span>
                </div>
                <div style={{ height: 5, borderRadius: 999, backgroundColor: colors.barTrack, overflow: 'hidden' }}>
                  <div style={{ height: '100%', width: `${Math.round((cat.spent_paise / maxPaise) * 100)}%`, backgroundColor: colors.barFill }} />
                </div>
              </div>
            ))}
          </div>
        );
      })()}

      <button
        type="button"
        onClick={() => sendFollowUpMessage('Show items due this week and build an in-budget basket')}
        style={{
          height: touch ? 44 : 34,
          padding: '0 12px',
          borderRadius: 8,
          border: `1px solid ${colors.border}`,
          background: colors.card,
          color: colors.text,
          fontSize: 13,
          fontWeight: 600,
          cursor: 'pointer',
        }}
      >
        Generate In-Budget Basket
      </button>
    </div>
  );
}
