'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { PackageCheck, RefreshCw, ShoppingBasket, XCircle } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { ProductThumb } from '@/components/ProductThumb';
import { EmptyState, FeedbackBanner, StatusPill } from '@/components/ui';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { formatInr, formatShortDate } from '@/lib/format';

interface OrderRow {
  id: string;
  order_number: string;
  household_id: string;
  status: string;
  subtotal_paise: number;
  delivery_fee_paise: number;
  total_paise: number;
  authorization_mode: string;
  merchant_note: string | null;
  created_at: string;
  merchants: { store_name: string; locality: string } | null;
  order_items: Array<{
    id: string;
    product_name_snapshot: string;
    unit_snapshot: string;
    qty: number;
    line_total_paise: number;
    fulfillment_status: string;
  }>;
}

const STAGES = [
  { id: 'pending_merchant', label: 'Sent to Store' },
  { id: 'confirmed', label: 'Confirmed' },
  { id: 'packed', label: 'Packed' },
  { id: 'out_for_delivery', label: 'Out for Delivery' },
  { id: 'delivered', label: 'Delivered' },
];

export default function OrdersPage() {
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [householdId, setHouseholdId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [realtimeStatus, setRealtimeStatus] = useState<'connecting' | 'live' | 'fallback'>('connecting');

  const fetchOrders = useCallback(async () => {
    try {
      const res = await fetch('/api/household', { cache: 'no-store' });
      const json = await res.json();
      if (json.household?.id) setHouseholdId(json.household.id);
      setOrders(json.orders ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load orders');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  useEffect(() => {
    if (!householdId) return;
    const supabase = createSupabaseBrowserClient();
    const channel = supabase
      .channel(`orders:${householdId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'orders', filter: `household_id=eq.${householdId}` },
        () => fetchOrders()
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') setRealtimeStatus('live');
        else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') setRealtimeStatus('fallback');
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, [householdId, fetchOrders]);

  const handleCancel = async (orderId: string, orderNumber: string) => {
    setBusyId(orderId);
    setError(null);
    setBanner(null);
    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'cancel', order_id: orderId }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error?.message ?? 'Unable to cancel order');
      } else {
        setBanner(`Cancelled ${orderNumber}; stock restored and budget ledger refunded.`);
        await fetchOrders();
      }
    } finally {
      setBusyId(null);
    }
  };

  return (
    <AppShell
      mode="consumer"
      title="Order Tracking & History"
      subtitle="Live synchronization with simulated kirana fulfillment, partial adjustments, and atomic refunds."
      headerAction={
        <div className="flex items-center gap-2">
          <StatusPill
            label={realtimeStatus === 'live' ? 'Realtime Sync Live' : 'Manual Refresh'}
            tone={realtimeStatus === 'live' ? 'success' : 'neutral'}
          />
          <button
            type="button"
            onClick={fetchOrders}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] px-3 py-1.5 text-xs font-semibold hover:bg-[#F2EFE7]"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Refresh</span>
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        {error && <FeedbackBanner kind="error" message={error} />}
        {banner && <FeedbackBanner kind="success" message={banner} />}

        {loading ? (
          <div className="h-52 animate-pulse rounded-2xl bg-[#E7EFEA]" />
        ) : orders.length === 0 ? (
          <EmptyState
            icon={<PackageCheck className="h-5 w-5" aria-hidden="true" />}
            title="No simulated orders placed yet"
            description="Approve your Smart Basket from the Command Center to track store confirmation, packing, and delivery here."
            action={
              <Link
                href="/app"
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[var(--color-primary)] px-4 py-2 text-xs font-semibold text-white"
              >
                <ShoppingBasket className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Open Smart Basket</span>
              </Link>
            }
          />
        ) : (
          orders.map((order) => {
            const effectiveStage = order.status === 'partially_adjusted' ? 'confirmed' : order.status;
            const stageIdx = STAGES.findIndex((s) => s.id === effectiveStage);
            const isTerminalNeg = order.status === 'cancelled' || order.status === 'rejected';
            const canCancel = ['pending_merchant', 'confirmed', 'partially_adjusted'].includes(order.status);

            return (
              <article key={order.id} className="ledger-panel space-y-4 p-5 sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--color-border)] pb-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="tabular-ledger text-base font-bold text-[var(--color-foreground)]">
                        {order.order_number}
                      </span>
                      <StatusPill
                        label={order.status.replace(/_/g, ' ')}
                        tone={
                          isTerminalNeg
                            ? 'danger'
                            : order.status === 'delivered'
                            ? 'success'
                            : 'warn'
                        }
                      />
                      <StatusPill label="Simulated Demo Order" tone="neutral" />
                    </div>
                    <div className="mt-1 text-xs text-[var(--color-muted-foreground)]">
                      {order.merchants?.store_name ?? 'Connected Kirana'}
                      {order.merchants?.locality ? ` · ${order.merchants.locality}` : ''} · {formatShortDate(order.created_at)}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="tabular-ledger text-xl font-bold text-[var(--color-foreground)]">
                      {formatInr(order.total_paise)}
                    </div>
                    <div className="tabular-ledger text-xs text-[var(--color-muted-foreground)]">
                      Items {formatInr(order.subtotal_paise)} · Delivery {formatInr(order.delivery_fee_paise)}
                    </div>
                  </div>
                </div>

                {!isTerminalNeg && (
                  <ol className="grid grid-cols-5 gap-1.5" aria-label="Order fulfillment progress">
                    {STAGES.map((stage, idx) => {
                      const reached = stageIdx >= idx;
                      return (
                        <li key={stage.id} className="space-y-1.5">
                          <div
                            className={`h-1.5 rounded-full ${
                              reached ? 'bg-[var(--color-primary)]' : 'bg-[#E5EAE4]'
                            }`}
                          />
                          <div
                            className={`truncate text-[11px] font-medium ${
                              reached ? 'text-[var(--color-primary)]' : 'text-[var(--color-muted-foreground)]'
                            }`}
                          >
                            {stage.label}
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                )}

                {order.merchant_note && (
                  <div className="rounded-xl border border-[#F6DFA2] bg-[#FFFBEB] px-3.5 py-2.5 text-xs text-[#8F4F08]">
                    Kirana Note: {order.merchant_note}
                  </div>
                )}

                <div className="space-y-2">
                  {order.order_items.map((item) => {
                    const unavail = item.fulfillment_status === 'unavailable';
                    return (
                      <div
                        key={item.id}
                        className="ledger-row flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <ProductThumb name={item.product_name_snapshot} size="sm" />
                          <div className="min-w-0">
                            <div className={`truncate font-medium ${unavail ? 'line-through text-[var(--color-muted-foreground)]' : ''}`}>
                              {item.qty}× {item.product_name_snapshot}
                            </div>
                            <div className="text-xs text-[var(--color-muted-foreground)]">
                              {item.unit_snapshot}
                              {unavail ? ' · Marked unavailable & refunded' : ''}
                            </div>
                          </div>
                        </div>
                        <span className="tabular-ledger shrink-0 text-xs font-semibold">
                          {unavail ? 'Refunded' : formatInr(item.line_total_paise)}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {canCancel && (
                  <div className="flex justify-end border-t border-[var(--color-border)] pt-3">
                    <button
                      type="button"
                      disabled={busyId === order.id}
                      onClick={() => handleCancel(order.id, order.order_number)}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#FECACA] px-3.5 py-1.5 text-xs font-semibold text-[#991B1B] hover:bg-[#FEF2F2]"
                    >
                      <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{busyId === order.id ? 'Cancelling...' : 'Cancel & Refund Order'}</span>
                    </button>
                  </div>
                )}
              </article>
            );
          })
        )}
      </div>
    </AppShell>
  );
}
