'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Package,
  PlusCircle,
  RefreshCw,
  Search,
  ShieldAlert,
  Store,
  Truck,
} from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { ProductThumb } from '@/components/ProductThumb';
import { EmptyState, FeedbackBanner, StatusPill } from '@/components/ui';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { formatInr, formatShortDate } from '@/lib/format';

interface MerchantState {
  user?: { email?: string };
  merchant: {
    id: string;
    store_name: string;
    locality: string;
    city: string;
    is_demo: boolean;
  };
  products: Array<{
    id: string;
    sku: string;
    name: string;
    brand: string;
    category: string;
    unit_label: string;
    mrp_paise: number;
    selling_price_paise: number;
    stock_qty: number;
    is_available: boolean;
  }>;
  orders: Array<{
    id: string;
    order_number: string;
    status: string;
    total_paise: number;
    merchant_note: string | null;
    created_at: string;
    households: { name: string; delivery_address: { locality?: string; flat?: string } } | null;
    order_items: Array<{
      id: string;
      product_id: string;
      product_name_snapshot: string;
      unit_snapshot: string;
      qty: number;
      line_total_paise: number;
      fulfillment_status: string;
    }>;
  }>;
  analytics: {
    totalOrders: number;
    pendingCount: number;
    deliveredCount: number;
    partialCount: number;
    activeRevenuePaise: number;
    lowStockCount: number;
  };
}

function formatAddress(addr?: { locality?: string; flat?: string } | null): string {
  if (!addr) return '';
  return [addr.flat, addr.locality].filter((p) => Boolean(p && p.trim())).join(', ');
}

export default function MerchantPage() {
  const [data, setData] = useState<MerchantState | null>(null);
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [tab, setTab] = useState<'orders' | 'inventory' | 'history'>('orders');
  const [orderFilter, setOrderFilter] = useState<'all' | 'pending' | 'in_progress'>('all');
  const [skuSearch, setSkuSearch] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [unavailableMap, setUnavailableMap] = useState<Record<string, string[]>>({});
  const [notesMap, setNotesMap] = useState<Record<string, string>>({});
  const [editPrice, setEditPrice] = useState<Record<string, string>>({});
  const [editStock, setEditStock] = useState<Record<string, string>>({});

  const [newSku, setNewSku] = useState('');
  const [newName, setNewName] = useState('');
  const [newBrand, setNewBrand] = useState('');
  const [newCategory, setNewCategory] = useState('Pulses & Dals');
  const [newUnit, setNewUnit] = useState('1 kg');
  const [newPriceInr, setNewPriceInr] = useState('150');

  const load = useCallback(async () => {
    setError(null);
    setForbidden(null);
    try {
      const res = await fetch('/api/merchant', { cache: 'no-store' });
      const json = await res.json();
      if (res.status === 403 || res.status === 401) {
        setForbidden(json.error?.message ?? 'Merchant role required');
        return;
      }
      if (!res.ok) {
        setError(json.error?.message ?? 'Unable to load merchant portal');
        return;
      }
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!data?.merchant?.id) return;
    const supabase = createSupabaseBrowserClient();
    const channel = supabase
      .channel(`merchant-orders:${data.merchant.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'orders', filter: `merchant_id=eq.${data.merchant.id}` },
        () => load()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [data?.merchant?.id, load]);

  const toggleUnavailable = (orderId: string, productId: string) => {
    setUnavailableMap((prev) => {
      const curr = prev[orderId] ?? [];
      const next = curr.includes(productId) ? curr.filter((id) => id !== productId) : [...curr, productId];
      return { ...prev, [orderId]: next };
    });
  };

  const handleOrderAction = async (
    orderId: string,
    orderAction: 'confirm' | 'partial_adjust' | 'reject' | 'pack' | 'out_for_delivery' | 'deliver'
  ) => {
    setBusyId(orderId);
    setError(null);
    setBanner(null);
    try {
      const res = await fetch('/api/merchant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update_order',
          order_id: orderId,
          order_action: orderAction,
          unavailable_product_ids: unavailableMap[orderId] ?? [],
          merchant_note: notesMap[orderId] || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error?.message ?? 'Order update failed');
        return;
      }
      setBanner(`Order ${json.result.order_number} updated to "${json.result.status}".`);
      await load();
    } finally {
      setBusyId(null);
    }
  };

  const handleProductSave = async (
    productId: string,
    currentPricePaise: number,
    currentStock: number,
    isAvailable: boolean
  ) => {
    setBusyId(productId);
    setError(null);
    setBanner(null);
    try {
      const priceInr = editPrice[productId] !== undefined ? Number(editPrice[productId]) : currentPricePaise / 100;
      const stockQty = editStock[productId] !== undefined ? Number(editStock[productId]) : currentStock;
      const res = await fetch('/api/merchant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update_product',
          product_id: productId,
          selling_price_inr: priceInr,
          stock_qty: stockQty,
          is_available: isAvailable,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error?.message ?? 'Failed to update SKU');
        return;
      }
      setBanner(`Updated ${json.product.name} (${formatInr(json.product.selling_price_paise)}, stock ${json.product.stock_qty}).`);
      await load();
    } finally {
      setBusyId(null);
    }
  };

  const handleAddSku = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyId('add-sku');
    setError(null);
    setBanner(null);
    try {
      const res = await fetch('/api/merchant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'add_product',
          sku: newSku,
          name: newName,
          brand: newBrand,
          category: newCategory,
          unit_label: newUnit,
          selling_price_inr: Number(newPriceInr),
          stock_qty: 20,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error?.message ?? 'Failed to add product');
        return;
      }
      setNewSku('');
      setNewName('');
      setNewBrand('');
      setBanner(`Added SKU ${json.product.sku} to store catalogue.`);
      await load();
    } finally {
      setBusyId(null);
    }
  };

  if (loading) {
    return (
      <AppShell mode="merchant" title="Kirana Merchant Portal" subtitle="Loading store queue and inventory...">
        <div className="h-56 animate-pulse rounded-2xl bg-[#E7EFEA]" />
      </AppShell>
    );
  }

  if (forbidden) {
    return (
      <AppShell mode="merchant" title="Merchant Authorization Required" subtitle="Consumer accounts cannot manage kirana orders.">
        <EmptyState
          icon={<ShieldAlert className="h-5 w-5" aria-hidden="true" />}
          title={forbidden}
          description="Sign in with a merchant role or launch Merchant Demo (Ramesh Kirana) from the login page to manage simulated orders."
          action={
            <Link
              href="/login"
              className="inline-flex min-h-[40px] items-center rounded-lg bg-[var(--color-primary)] px-4 py-2 text-xs font-semibold text-white"
            >
              Switch Account at Login
            </Link>
          }
        />
      </AppShell>
    );
  }

  if (!data) return null;

  const { merchant, orders, products, analytics } = data;
  const activeOrdersAll = orders.filter((o) =>
    ['pending_merchant', 'confirmed', 'partially_adjusted', 'packed', 'out_for_delivery'].includes(o.status)
  );
  const activeOrders = activeOrdersAll.filter((o) => {
    if (orderFilter === 'pending') return o.status === 'pending_merchant';
    if (orderFilter === 'in_progress') return o.status !== 'pending_merchant';
    return true;
  });
  const historyOrders = orders.filter((o) => ['delivered', 'rejected', 'cancelled'].includes(o.status));
  const filteredProducts = products.filter(
    (p) =>
      !skuSearch.trim() ||
      p.name.toLowerCase().includes(skuSearch.toLowerCase()) ||
      p.brand.toLowerCase().includes(skuSearch.toLowerCase()) ||
      p.sku.toLowerCase().includes(skuSearch.toLowerCase())
  );

  return (
    <AppShell
      mode="merchant"
      title={merchant.store_name}
      subtitle={`${merchant.locality}, ${merchant.city} · Simulated Neighborhood Kirana (No real commercial settlement)`}
      userLabel={data.user?.email}
      headerAction={
        <button
          type="button"
          onClick={load}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] px-3.5 py-1.5 text-xs font-semibold hover:bg-[#F2EFE7]"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Refresh Queue</span>
        </button>
      }
    >
      <div className="space-y-6">
        {error && <FeedbackBanner kind="error" message={error} />}
        {banner && <FeedbackBanner kind="success" message={banner} />}

        {/* Simulated Merchant KPIs */}
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="ledger-panel p-4">
            <div className="text-xs font-medium text-[var(--color-muted-foreground)]">Pending Acceptance</div>
            <div className="tabular-ledger mt-1 text-2xl font-bold text-[#8F4F08]">{analytics.pendingCount}</div>
          </div>
          <div className="ledger-panel p-4">
            <div className="text-xs font-medium text-[var(--color-muted-foreground)]">Simulated Active Value</div>
            <div className="tabular-ledger mt-1 text-2xl font-bold text-[var(--color-primary)]">
              {formatInr(analytics.activeRevenuePaise)}
            </div>
          </div>
          <div className="ledger-panel p-4">
            <div className="text-xs font-medium text-[var(--color-muted-foreground)]">Delivered (Demo)</div>
            <div className="tabular-ledger mt-1 text-2xl font-bold">{analytics.deliveredCount}</div>
          </div>
          <div className="ledger-panel p-4">
            <div className="text-xs font-medium text-[var(--color-muted-foreground)]">Low Stock / Disabled SKUs</div>
            <div className="tabular-ledger mt-1 text-2xl font-bold">{analytics.lowStockCount}</div>
          </div>
        </section>

        {/* Tabs & Sub-filters */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {[
              { id: 'orders', label: `Active Orders (${activeOrdersAll.length})`, icon: Truck },
              { id: 'inventory', label: `Inventory (${products.length})`, icon: Package },
              { id: 'history', label: `History (${historyOrders.length})`, icon: Store },
            ].map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id as typeof tab)}
                  className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold ${
                    tab === t.id
                      ? 'bg-[var(--color-primary)] text-white'
                      : 'border border-[var(--color-border)] bg-[var(--color-card)]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>

          {tab === 'orders' && (
            <div className="flex gap-1.5">
              {[
                { id: 'all', label: 'All' },
                { id: 'pending', label: 'Pending' },
                { id: 'in_progress', label: 'In Progress' },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setOrderFilter(f.id as typeof orderFilter)}
                  className={`min-h-[36px] rounded-lg px-3 text-xs font-medium ${
                    orderFilter === f.id
                      ? 'bg-[#E8F3EE] font-semibold text-[var(--color-primary)]'
                      : 'border border-[var(--color-border)] bg-white text-[var(--color-muted-foreground)]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {tab === 'orders' && (
          <div className="space-y-4">
            {activeOrders.length === 0 ? (
              <EmptyState
                icon={<Truck className="h-5 w-5" aria-hidden="true" />}
                title="No matching active orders"
                description="Place a simulated order from Consumer App or switch filters to review confirmed orders."
              />
            ) : (
              activeOrders.map((order) => {
                const selectedUnavail = unavailableMap[order.id] ?? [];
                const addrText = formatAddress(order.households?.delivery_address);
                return (
                  <div key={order.id} className="ledger-panel space-y-4 p-5">
                    <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[var(--color-border)] pb-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="tabular-ledger text-base font-bold">{order.order_number}</span>
                          <StatusPill
                            label={order.status.replace(/_/g, ' ')}
                            tone={order.status === 'pending_merchant' ? 'warn' : 'success'}
                          />
                        </div>
                        <div className="mt-1 text-xs text-[var(--color-muted-foreground)]">
                          {order.households?.name ?? 'Household'}
                          {addrText ? ` · ${addrText}` : ''} · {formatShortDate(order.created_at)}
                        </div>
                      </div>
                      <div className="tabular-ledger text-xl font-bold">{formatInr(order.total_paise)}</div>
                    </div>

                    <div className="space-y-2">
                      {order.order_items.map((item) => (
                        <label
                          key={item.id}
                          className="ledger-row flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            {order.status === 'pending_merchant' && (
                              <input
                                type="checkbox"
                                checked={selectedUnavail.includes(item.product_id)}
                                onChange={() => toggleUnavailable(order.id, item.product_id)}
                                aria-label={`Mark ${item.product_name_snapshot} unavailable`}
                                className="h-4 w-4 shrink-0 accent-[#B91C1C]"
                              />
                            )}
                            <ProductThumb name={item.product_name_snapshot} size="sm" />
                            <span className="truncate font-medium">
                              {item.qty}× {item.product_name_snapshot}{' '}
                              <span className="text-xs font-normal text-[var(--color-muted-foreground)]">
                                ({item.unit_snapshot})
                              </span>
                            </span>
                          </div>
                          <span className="tabular-ledger shrink-0 text-xs font-semibold">
                            {formatInr(item.line_total_paise)}
                          </span>
                        </label>
                      ))}
                    </div>

                    {order.status === 'pending_merchant' && (
                      <input
                        type="text"
                        value={notesMap[order.id] ?? ''}
                        onChange={(e) => setNotesMap((prev) => ({ ...prev, [order.id]: e.target.value }))}
                        placeholder="Optional kirana note (e.g. 'Fresh stock packed' or 'Brand unavailable today')"
                        className="min-h-[40px] w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-xs"
                      />
                    )}

                    <div className="flex flex-wrap gap-2">
                      {order.status === 'pending_merchant' && (
                        <>
                          <button
                            type="button"
                            disabled={busyId === order.id}
                            onClick={() => handleOrderAction(order.id, 'confirm')}
                            className="min-h-[40px] rounded-lg bg-[var(--color-primary)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--color-secondary)]"
                          >
                            Confirm All Available
                          </button>
                          {selectedUnavail.length > 0 && (
                            <button
                              type="button"
                              disabled={busyId === order.id}
                              onClick={() => handleOrderAction(order.id, 'partial_adjust')}
                              className="min-h-[40px] rounded-lg bg-[#C87A19] px-4 py-2 text-xs font-semibold text-white"
                            >
                              Partial Fulfill & Refund ({selectedUnavail.length} unavail.)
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={busyId === order.id}
                            onClick={() => handleOrderAction(order.id, 'reject')}
                            className="min-h-[40px] rounded-lg border border-[#FECACA] px-3.5 py-2 text-xs font-semibold text-[#991B1B]"
                          >
                            Reject & Refund
                          </button>
                        </>
                      )}
                      {(order.status === 'confirmed' || order.status === 'partially_adjusted') && (
                        <button
                          type="button"
                          disabled={busyId === order.id}
                          onClick={() => handleOrderAction(order.id, 'pack')}
                          className="min-h-[40px] rounded-lg bg-[var(--color-primary)] px-4 py-2 text-xs font-semibold text-white"
                        >
                          Mark Packed
                        </button>
                      )}
                      {order.status === 'packed' && (
                        <button
                          type="button"
                          disabled={busyId === order.id}
                          onClick={() => handleOrderAction(order.id, 'out_for_delivery')}
                          className="min-h-[40px] rounded-lg bg-[var(--color-primary)] px-4 py-2 text-xs font-semibold text-white"
                        >
                          Out for Delivery
                        </button>
                      )}
                      {order.status === 'out_for_delivery' && (
                        <button
                          type="button"
                          disabled={busyId === order.id}
                          onClick={() => handleOrderAction(order.id, 'deliver')}
                          className="min-h-[40px] rounded-lg bg-[#1E6B52] px-4 py-2 text-xs font-semibold text-white"
                        >
                          Mark Delivered
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {tab === 'inventory' && (
          <div className="space-y-5">
            <form onSubmit={handleAddSku} className="ledger-panel grid gap-3 p-4 sm:grid-cols-6">
              <input
                type="text"
                required
                placeholder="SKU (e.g. KIR-SOOJI-1KG)"
                value={newSku}
                onChange={(e) => setNewSku(e.target.value)}
                className="min-h-[38px] rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-xs"
              />
              <input
                type="text"
                required
                placeholder="Product Name"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="min-h-[38px] rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-xs"
              />
              <input
                type="text"
                required
                placeholder="Brand"
                value={newBrand}
                onChange={(e) => setNewBrand(e.target.value)}
                className="min-h-[38px] rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-xs"
              />
              <input
                type="text"
                required
                placeholder="Category"
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                className="min-h-[38px] rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-xs"
              />
              <div className="flex gap-1.5">
                <input
                  type="text"
                  required
                  placeholder="Pack"
                  value={newUnit}
                  onChange={(e) => setNewUnit(e.target.value)}
                  className="min-h-[38px] w-1/2 rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-2 text-xs"
                />
                <input
                  type="number"
                  required
                  placeholder="₹ Price"
                  value={newPriceInr}
                  onChange={(e) => setNewPriceInr(e.target.value)}
                  className="tabular-ledger min-h-[38px] w-1/2 rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-2 text-xs"
                />
              </div>
              <button
                type="submit"
                disabled={busyId === 'add-sku'}
                className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-lg bg-[var(--color-primary)] px-3 py-2 text-xs font-semibold text-white"
              >
                <PlusCircle className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add SKU</span>
              </button>
            </form>

            <div className="relative max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--color-muted-foreground)]" aria-hidden="true" />
              <input
                type="search"
                value={skuSearch}
                onChange={(e) => setSkuSearch(e.target.value)}
                placeholder="Search SKU, name, or brand..."
                aria-label="Filter store inventory"
                className="min-h-[38px] w-full rounded-lg border border-[var(--color-border)] bg-white pl-8 pr-3 text-xs"
              />
            </div>

            {/* Desktop Table */}
            <div className="ledger-panel hidden overflow-x-auto md:block">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[var(--color-border)] bg-[#F2F6F3] text-[var(--color-muted-foreground)]">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Item & Brand</th>
                    <th className="px-4 py-3 font-semibold">Pack</th>
                    <th className="px-4 py-3 font-semibold">Price (₹)</th>
                    <th className="px-4 py-3 font-semibold">Stock Qty</th>
                    <th className="px-4 py-3 font-semibold">Availability</th>
                    <th className="px-4 py-3 text-right font-semibold">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)]">
                  {filteredProducts.map((p) => (
                    <tr key={p.id}>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <ProductThumb name={p.name} category={p.category} sku={p.sku} size="sm" />
                          <div>
                            <div className="text-sm font-semibold">{p.name}</div>
                            <div className="text-[var(--color-muted-foreground)]">
                              {p.brand} · {p.sku}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="tabular-ledger px-4 py-3">{p.unit_label}</td>
                      <td className="px-4 py-3">
                        <input
                          type="number"
                          step="1"
                          aria-label={`Price in INR for ${p.name}`}
                          value={editPrice[p.id] ?? String(Math.round(p.selling_price_paise / 100))}
                          onChange={(e) => setEditPrice((prev) => ({ ...prev, [p.id]: e.target.value }))}
                          className="tabular-ledger min-h-[34px] w-20 rounded border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1"
                        />
                      </td>
                      <td className="px-4 py-3">
                        <input
                          type="number"
                          aria-label={`Stock quantity for ${p.name}`}
                          value={editStock[p.id] ?? String(p.stock_qty)}
                          onChange={(e) => setEditStock((prev) => ({ ...prev, [p.id]: e.target.value }))}
                          className="tabular-ledger min-h-[34px] w-20 rounded border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1"
                        />
                      </td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => handleProductSave(p.id, p.selling_price_paise, p.stock_qty, !p.is_available)}
                          className="rounded-full"
                        >
                          <StatusPill label={p.is_available ? 'In Stock' : 'Disabled'} tone={p.is_available ? 'success' : 'danger'} />
                        </button>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          disabled={busyId === p.id}
                          onClick={() => handleProductSave(p.id, p.selling_price_paise, p.stock_qty, p.is_available)}
                          className="min-h-[34px] rounded-lg bg-[var(--color-primary)] px-3.5 py-1 text-xs font-semibold text-white"
                        >
                          Save
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Card Inventory */}
            <div className="space-y-3 md:hidden">
              {filteredProducts.map((p) => (
                <div key={p.id} className="ledger-panel space-y-3 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-3">
                      <ProductThumb name={p.name} category={p.category} sku={p.sku} size="sm" />
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold">{p.name}</div>
                        <div className="text-xs text-[var(--color-muted-foreground)]">
                          {p.brand} · {p.unit_label}
                        </div>
                      </div>
                    </div>
                    <StatusPill label={p.is_available ? 'In Stock' : 'Disabled'} tone={p.is_available ? 'success' : 'danger'} />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      aria-label={`Mobile price for ${p.name}`}
                      value={editPrice[p.id] ?? String(Math.round(p.selling_price_paise / 100))}
                      onChange={(e) => setEditPrice((prev) => ({ ...prev, [p.id]: e.target.value }))}
                      className="tabular-ledger min-h-[38px] rounded-lg border border-[var(--color-border)] px-2.5 text-xs"
                    />
                    <input
                      type="number"
                      aria-label={`Mobile stock for ${p.name}`}
                      value={editStock[p.id] ?? String(p.stock_qty)}
                      onChange={(e) => setEditStock((prev) => ({ ...prev, [p.id]: e.target.value }))}
                      className="tabular-ledger min-h-[38px] rounded-lg border border-[var(--color-border)] px-2.5 text-xs"
                    />
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => handleProductSave(p.id, p.selling_price_paise, p.stock_qty, !p.is_available)}
                      className="min-h-[38px] flex-1 rounded-lg border border-[var(--color-border)] text-xs font-semibold"
                    >
                      {p.is_available ? 'Mark Out of Stock' : 'Enable Stock'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleProductSave(p.id, p.selling_price_paise, p.stock_qty, p.is_available)}
                      className="min-h-[38px] flex-1 rounded-lg bg-[var(--color-primary)] text-xs font-semibold text-white"
                    >
                      Save Changes
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'history' && (
          <div className="space-y-3">
            {historyOrders.length === 0 ? (
              <EmptyState
                icon={<Store className="h-5 w-5" aria-hidden="true" />}
                title="No completed or cancelled orders yet"
                description="Delivered, rejected, and cancelled orders appear in this fulfillment ledger."
              />
            ) : (
              historyOrders.map((o) => (
                <div key={o.id} className="ledger-panel flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="tabular-ledger font-bold">{o.order_number}</span>
                      <StatusPill
                        label={o.status.replace(/_/g, ' ')}
                        tone={o.status === 'delivered' ? 'success' : 'danger'}
                      />
                    </div>
                    <div className="mt-0.5 text-xs text-[var(--color-muted-foreground)]">
                      {o.households?.name ?? 'Household'} · {formatShortDate(o.created_at)}
                    </div>
                  </div>
                  <span className="tabular-ledger font-bold">{formatInr(o.total_paise)}</span>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}
