'use client';

import React from 'react';
import {
  useWidgetSDK,
  useWidgetState,
  useTheme,
  isPrimarilyTouchDevice,
} from '@nitrostack/widgets';

interface OrderItemView {
  id: string;
  product_name_snapshot: string;
  unit_snapshot: string;
  qty: number;
  line_total_paise: number;
  fulfillment_status: string;
}

interface OrderTrackerOutput {
  order?: {
    id: string;
    order_number: string;
    status: string;
    total_inr?: string;
    total_paise?: number;
    merchant_note?: string | null;
    merchants?: { store_name: string; locality: string } | null;
    order_items?: OrderItemView[];
  };
  order_id?: string;
  order_number?: string;
  status?: string;
  total_inr?: string;
  deduplicated?: boolean;
  cancelled?: boolean;
}

const STAGE_LABELS: Array<{ id: string; label: string }> = [
  { id: 'pending_merchant', label: 'Sent' },
  { id: 'confirmed', label: 'Confirmed' },
  { id: 'packed', label: 'Packed' },
  { id: 'out_for_delivery', label: 'On Way' },
  { id: 'delivered', label: 'Delivered' },
];

export default function OrderTrackerWidget() {
  const theme = useTheme();
  const { isReady, getToolOutput, callTool } = useWidgetSDK();
  const [state, setState] = useWidgetState<{ busy: boolean; message: string | null }>(() => ({
    busy: false,
    message: null,
  }));

  if (!isReady) {
    return <div style={{ padding: 20, fontSize: 14 }}>Loading order tracker...</div>;
  }

  const data = getToolOutput<OrderTrackerOutput>();
  if (!data) {
    return <div style={{ padding: 20, fontSize: 14 }}>No order data available.</div>;
  }

  const isDark = theme === 'dark';
  const touch = isPrimarilyTouchDevice();
  const orderId = data.order?.id ?? data.order_id;
  const orderNumber = data.order?.order_number ?? data.order_number ?? 'Order';
  const status = data.order?.status ?? data.status ?? 'pending_merchant';
  const totalInr = data.order?.total_inr ?? data.total_inr ?? '';
  const stageIdx = STAGE_LABELS.findIndex(
    (s) => s.id === (status === 'partially_adjusted' ? 'confirmed' : status)
  );

  const colors = isDark
    ? { bg: '#0C1612', card: '#13221C', border: '#21382F', text: '#F2F5F3', muted: '#9FB3AA', primary: '#34D399' }
    : { bg: '#FAF8F3', card: '#FFFFFF', border: '#DCE5DF', text: '#131D19', muted: '#4A5D55', primary: '#113D2F' };

  const refreshOrder = async () => {
    if (!orderId) return;
    setState({ busy: true, message: null });
    try {
      await callTool('track_order', { order_id: orderId });
      setState({ busy: false, message: 'Status refreshed from kirana.' });
    } catch (err) {
      setState({ busy: false, message: err instanceof Error ? err.message : 'Refresh failed' });
    }
  };

  const cancelOrder = async () => {
    if (!orderId) return;
    setState({ busy: true, message: null });
    try {
      await callTool('track_order', { order_id: orderId, cancel_order: true });
      setState({ busy: false, message: 'Order cancelled and budget ledger refunded.' });
    } catch (err) {
      setState({ busy: false, message: err instanceof Error ? err.message : 'Cancellation failed' });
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
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 10 }}>
        <div>
          <div style={{ fontSize: 11, color: colors.muted }}>
            GharPilot AI · {data.order?.merchants?.store_name ?? 'Participating Kirana (Simulated)'}
          </div>
          <h3 style={{ margin: '2px 0 0 0', fontSize: 17, fontWeight: 700 }}>
            {orderNumber} · {status.replace(/_/g, ' ')}
          </h3>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div style={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{totalInr}</div>
          <div style={{ fontSize: 10, color: colors.muted }}>Simulated Order</div>
        </div>
      </div>

      {data.deduplicated && (
        <div style={{ fontSize: 12, color: colors.primary, marginBottom: 8 }}>
          Idempotent retry prevented a duplicate order.
        </div>
      )}

      {stageIdx >= 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 4, marginBottom: 12 }}>
          {STAGE_LABELS.map((st, idx) => (
            <div
              key={st.id}
              style={{
                padding: '6px 4px',
                borderRadius: 6,
                textAlign: 'center',
                fontSize: 11,
                fontWeight: 600,
                backgroundColor: idx <= stageIdx ? colors.primary : colors.card,
                color: idx <= stageIdx ? (isDark ? '#091A13' : '#FFFFFF') : colors.muted,
                border: `1px solid ${colors.border}`,
              }}
            >
              {st.label}
            </div>
          ))}
        </div>
      )}

      {data.order?.order_items && data.order.order_items.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginBottom: 12 }}>
          {data.order.order_items.map((item) => (
            <div key={item.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
              <span>
                {item.qty}x {item.product_name_snapshot} ({item.unit_snapshot})
              </span>
              <span style={{ color: colors.muted }}>{item.fulfillment_status}</span>
            </div>
          ))}
        </div>
      )}

      {state?.message && <div style={{ fontSize: 12, color: colors.muted, marginBottom: 8 }}>{state.message}</div>}

      <div style={{ display: 'flex', gap: 8 }}>
        <button
          type="button"
          disabled={state?.busy || !orderId}
          onClick={refreshOrder}
          style={{
            height: touch ? 44 : 34,
            padding: '0 12px',
            borderRadius: 8,
            border: `1px solid ${colors.border}`,
            background: colors.card,
            color: colors.text,
            fontSize: 12,
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          Refresh Status
        </button>
        {(status === 'pending_merchant' || status === 'confirmed') && orderId && (
          <button
            type="button"
            disabled={state?.busy}
            onClick={cancelOrder}
            style={{
              height: touch ? 44 : 34,
              padding: '0 12px',
              borderRadius: 8,
              border: '1px solid #FCA5A5',
              background: 'transparent',
              color: '#B91C1C',
              fontSize: 12,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Cancel Order
          </button>
        )}
      </div>
    </div>
  );
}
