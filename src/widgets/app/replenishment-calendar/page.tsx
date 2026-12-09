'use client';

import React from 'react';
import {
  useWidgetSDK,
  useWidgetState,
  useTheme,
  isPrimarilyTouchDevice,
} from '@nitrostack/widgets';

interface CalendarOutput {
  schedule?: {
    household_id: string;
    cadence: string;
    preferred_slot: string;
    next_run_at: string;
    auto_place_enabled: boolean;
  };
  autopilot_mode?: string;
  vacation_active?: boolean;
  start_date?: string;
  end_date?: string;
  skipped_baskets_count?: number;
  message?: string;
}

export default function ReplenishmentCalendarWidget() {
  const theme = useTheme();
  const { isReady, getToolOutput, callTool } = useWidgetSDK();
  const [state, setState] = useWidgetState<{ busy: boolean; info: string | null }>(() => ({
    busy: false,
    info: null,
  }));

  if (!isReady) {
    return <div style={{ padding: 20, fontSize: 14 }}>Loading replenishment schedule...</div>;
  }

  const data = getToolOutput<CalendarOutput>();
  if (!data) {
    return <div style={{ padding: 20, fontSize: 14 }}>No schedule data available.</div>;
  }

  const isDark = theme === 'dark';
  const touch = isPrimarilyTouchDevice();
  const colors = isDark
    ? { bg: '#0C1612', card: '#13221C', border: '#21382F', text: '#F2F5F3', muted: '#9FB3AA', primary: '#34D399' }
    : { bg: '#FAF8F3', card: '#FFFFFF', border: '#DCE5DF', text: '#131D19', muted: '#4A5D55', primary: '#113D2F' };

  const toggleVacation = async (resume: boolean) => {
    setState({ busy: true, info: null });
    try {
      const today = new Date().toISOString().slice(0, 10);
      const plus3 = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);
      await callTool('pause_replenishment', {
        scope: 'household_vacation',
        resume,
        start_date: resume ? undefined : today,
        end_date: resume ? undefined : plus3,
      });
      setState({
        busy: false,
        info: resume ? 'Replenishment resumed.' : `Vacation pause enabled (${today} to ${plus3}).`,
      });
    } catch (err) {
      setState({ busy: false, info: err instanceof Error ? err.message : 'Unable to update pause state' });
    }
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
      <div style={{ fontSize: 11, color: colors.muted }}>GharPilot AI · Replenishment Schedule</div>
      <h3 style={{ margin: '2px 0 10px 0', fontSize: 17, fontWeight: 700, textTransform: 'capitalize' }}>
        {data.vacation_active
          ? `Vacation Pause (${data.start_date} – ${data.end_date})`
          : `${(data.schedule?.cadence ?? 'weekly').replace(/_/g, ' ')} · ${data.schedule?.preferred_slot ?? '07:00-09:00'}`}
      </h3>

      <div
        style={{
          backgroundColor: colors.card,
          border: `1px solid ${colors.border}`,
          borderRadius: 10,
          padding: 12,
          marginBottom: 12,
          fontSize: 13,
        }}
      >
        {data.autopilot_mode && <div>Mode: {data.autopilot_mode}</div>}
        {data.schedule?.next_run_at && (
          <div style={{ color: colors.muted, marginTop: 4 }}>
            Next run: {new Date(data.schedule.next_run_at).toLocaleDateString('en-IN')}
          </div>
        )}
        {typeof data.skipped_baskets_count === 'number' && (
          <div style={{ color: colors.muted, marginTop: 4 }}>
            Skipped pending drafts: {data.skipped_baskets_count}
          </div>
        )}
      </div>

      {state?.info && <div style={{ fontSize: 12, color: colors.primary, marginBottom: 8 }}>{state.info}</div>}

      <div style={{ display: 'flex', gap: 8 }}>
        {data.vacation_active ? (
          <button
            type="button"
            disabled={state?.busy}
            onClick={() => toggleVacation(true)}
            style={{
              height: touch ? 44 : 34,
              padding: '0 14px',
              borderRadius: 8,
              border: 'none',
              background: colors.primary,
              color: isDark ? '#091A13' : '#FFFFFF',
              fontSize: 12,
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Resume Replenishment
          </button>
        ) : (
          <button
            type="button"
            disabled={state?.busy}
            onClick={() => toggleVacation(false)}
            style={{
              height: touch ? 44 : 34,
              padding: '0 14px',
              borderRadius: 8,
              border: `1px solid ${colors.border}`,
              background: colors.card,
              color: colors.text,
              fontSize: 12,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Pause 3 Days (Vacation)
          </button>
        )}
      </div>
    </div>
  );
}
