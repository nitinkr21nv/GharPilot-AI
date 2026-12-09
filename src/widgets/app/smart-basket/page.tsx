'use client';

import React from 'react';
import {
  useWidgetSDK,
  useWidgetState,
  useTheme,
  isPrimarilyTouchDevice,
  prefersReducedMotion,
} from '@nitrostack/widgets';

interface BasketItemView {
  id: string;
  product_id: string;
  qty: number;
  unit_price_inr: string;
  line_total_inr: string;
  priority: 'must_have' | 'flexible' | 'optional';
  reason: string;
  was_substituted: boolean;
  merchant_products?: {
    name: string;
    brand: string;
    unit_label: string;
    category: string;
  };
}

interface SmartBasketOutput {
  basket: {
    id: string;
    status: string;
    subtotal_inr: string;
    delivery_fee_inr: string;
    total_inr: string;
    budget_cap_inr: string;
    estimated_savings_inr: string;
    approved_at?: string | null;
    optimization_notes?: Array<{ phase: string; message: string }>;
  } | null;
  items: BasketItemView[];
  merchant_name?: string;
  requires_budget_override?: boolean;
  shortfall_inr?: string;
  meets_min_order?: boolean;
  suggested_idempotency_key?: string;
  message?: string;
}

export default function SmartBasketWidget() {
  const theme = useTheme();
  const { isReady, getToolOutput, callTool, sendFollowUpMessage } = useWidgetSDK();
  const [widgetState, setWidgetState] = useWidgetState<{
    busyProductId: string | null;
    isApproving: boolean;
    isOrdering: boolean;
    orderConfirmation: { order_number: string; total_inr: string } | null;
    errorMessage: string | null;
    idempotencyKey: string | null;
  }>(() => ({
    busyProductId: null,
    isApproving: false,
    isOrdering: false,
    orderConfirmation: null,
    errorMessage: null,
    idempotencyKey: null,
  }));

  if (!isReady) {
    return <div style={{ padding: 20, fontSize: 14 }}>Connecting to GharPilot AI...</div>;
  }

  const data = getToolOutput<SmartBasketOutput>();
  if (!data || !data.basket) {
    return (
      <div style={{ padding: 20, fontSize: 14 }}>
        {data?.message ?? 'No active smart basket generated for this cycle yet.'}
      </div>
    );
  }

  const isDark = theme === 'dark';
  const touch = isPrimarilyTouchDevice();
  const reducedMotion = prefersReducedMotion();

  const colors = isDark
    ? {
        bg: '#0C1612',
        card: '#13221C',
        border: '#21382F',
        text: '#F2F5F3',
        muted: '#9FB3AA',
        primary: '#34D399',
        primaryText: '#091A13',
        amberBg: '#2A1F0D',
        amberText: '#FBBF24',
        dangerBg: '#2E1215',
        dangerText: '#FCA5A5',
      }
    : {
        bg: '#FAF8F3',
        card: '#FFFFFF',
        border: '#DCE5DF',
        text: '#131D19',
        muted: '#4A5D55',
        primary: '#113D2F',
        primaryText: '#FFFFFF',
        amberBg: '#FEF3C7',
        amberText: '#9A5B0D',
        dangerBg: '#FEE2E2',
        dangerText: '#991B1B',
      };

  const basket = data.basket;
  const tapHeight = touch ? 44 : 34;

  const updateQty = async (productId: string, nextQty: number) => {
    setWidgetState({ ...widgetState, busyProductId: productId, errorMessage: null });
    try {
      if (nextQty <= 0) {
        await callTool('modify_basket', {
          basket_id: basket.id,
          action: 'skip_item',
          product_id: productId,
        });
      } else {
        await callTool('modify_basket', {
          basket_id: basket.id,
          action: 'set_qty',
          product_id: productId,
          qty: nextQty,
        });
      }
    } catch (err) {
      setWidgetState({
        ...widgetState,
        busyProductId: null,
        errorMessage: err instanceof Error ? err.message : 'Unable to update item quantity',
      });
      return;
    }
    setWidgetState({ ...widgetState, busyProductId: null });
  };

  const handleApproveAndOrder = async () => {
    setWidgetState({ ...widgetState, isApproving: true, errorMessage: null });
    try {
      let idempKey = data.suggested_idempotency_key || widgetState?.idempotencyKey;
      if (basket.status !== 'approved') {
        const approved = (await callTool('approve_basket', {
          basket_id: basket.id,
          allow_budget_override: false,
        })) as unknown as SmartBasketOutput;
        idempKey = approved?.suggested_idempotency_key ?? `order:${basket.id}:${Date.now()}`;
      }

      setWidgetState({
        ...widgetState,
        isApproving: false,
        isOrdering: true,
        idempotencyKey: idempKey,
      });

      const placed = (await callTool('place_approved_order', {
        basket_id: basket.id,
        idempotency_key: idempKey || `order:${basket.id}:manual`,
        authorization_mode: 'manual_approval',
      })) as unknown as { order_number: string; total_inr: string };

      setWidgetState({
        ...widgetState,
        isApproving: false,
        isOrdering: false,
        idempotencyKey: idempKey,
        orderConfirmation: placed,
      });
    } catch (err) {
      setWidgetState({
        ...widgetState,
        isApproving: false,
        isOrdering: false,
        errorMessage: err instanceof Error ? err.message : 'Approval or order placement blocked',
      });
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
        transition: reducedMotion ? 'none' : 'all 180ms ease',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, marginBottom: 12 }}>
        <div>
          <div style={{ fontSize: 12, color: colors.muted }}>
            {data.merchant_name ?? 'Participating Kirana'} · Status: {basket.status}
          </div>
          <h3 style={{ margin: '2px 0 0 0', fontSize: 18, fontWeight: 700 }}>
            Smart Replenishment Basket
          </h3>
        </div>
        <div style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
          <div style={{ fontSize: 18, fontWeight: 700 }}>{basket.total_inr}</div>
          <div style={{ fontSize: 12, color: colors.muted }}>Cap {basket.budget_cap_inr}</div>
        </div>
      </div>

      {data.requires_budget_override && (
        <div
          style={{
            backgroundColor: colors.dangerBg,
            color: colors.dangerText,
            padding: '10px 12px',
            borderRadius: 8,
            fontSize: 13,
            marginBottom: 12,
          }}
        >
          Must-have essentials exceed cycle cap by {data.shortfall_inr}. Remove an item or review budget override.
        </div>
      )}

      {widgetState?.errorMessage && (
        <div
          style={{
            backgroundColor: colors.dangerBg,
            color: colors.dangerText,
            padding: '10px 12px',
            borderRadius: 8,
            fontSize: 13,
            marginBottom: 12,
          }}
        >
          {widgetState.errorMessage}
        </div>
      )}

      {widgetState?.orderConfirmation ? (
        <div
          style={{
            backgroundColor: colors.card,
            border: `1px solid ${colors.primary}`,
            borderRadius: 10,
            padding: 14,
            marginBottom: 12,
          }}
        >
          <div style={{ fontWeight: 700, fontSize: 15 }}>
            Order {widgetState.orderConfirmation.order_number} sent to kirana
          </div>
          <div style={{ fontSize: 13, color: colors.muted, marginTop: 4 }}>
            Total {widgetState.orderConfirmation.total_inr} (Pay on Delivery Demo · No real charge)
          </div>
        </div>
      ) : null}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 14 }}>
        {data.items.map((item) => {
          const busy = widgetState?.busyProductId === item.product_id;
          return (
            <div
              key={item.id}
              style={{
                backgroundColor: colors.card,
                border: `1px solid ${colors.border}`,
                borderRadius: 10,
                padding: '10px 12px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 10,
              }}
            >
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 600, fontSize: 14 }}>
                  {item.merchant_products?.name ?? item.product_id}{' '}
                  <span style={{ fontWeight: 400, color: colors.muted, fontSize: 12 }}>
                    {item.merchant_products?.brand} · {item.merchant_products?.unit_label}
                  </span>
                </div>
                <div style={{ fontSize: 12, color: colors.muted, marginTop: 2 }}>
                  {item.priority === 'must_have' ? 'Must-have' : item.priority} · {item.reason}
                </div>
                {item.was_substituted && (
                  <span
                    style={{
                      display: 'inline-block',
                      marginTop: 4,
                      backgroundColor: colors.amberBg,
                      color: colors.amberText,
                      fontSize: 11,
                      padding: '2px 6px',
                      borderRadius: 6,
                      fontWeight: 600,
                    }}
                  >
                    Budget-optimized swap
                  </span>
                )}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                <button
                  type="button"
                  aria-label="Decrease quantity"
                  disabled={busy || basket.status === 'converted_to_order'}
                  onClick={() => updateQty(item.product_id, item.qty - 1)}
                  style={{
                    minWidth: tapHeight,
                    height: tapHeight,
                    borderRadius: 8,
                    border: `1px solid ${colors.border}`,
                    background: 'transparent',
                    color: colors.text,
                    cursor: 'pointer',
                  }}
                >
                  -
                </button>
                <span style={{ minWidth: 20, textAlign: 'center', fontVariantNumeric: 'tabular-nums', fontWeight: 600 }}>
                  {item.qty}
                </span>
                <button
                  type="button"
                  aria-label="Increase quantity"
                  disabled={busy || basket.status === 'converted_to_order'}
                  onClick={() => updateQty(item.product_id, item.qty + 1)}
                  style={{
                    minWidth: tapHeight,
                    height: tapHeight,
                    borderRadius: 8,
                    border: `1px solid ${colors.border}`,
                    background: 'transparent',
                    color: colors.text,
                    cursor: 'pointer',
                  }}
                >
                  +
                </button>
                <div style={{ minWidth: 64, textAlign: 'right', fontWeight: 600, fontVariantNumeric: 'tabular-nums', fontSize: 13 }}>
                  {item.line_total_inr}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ fontSize: 12, color: colors.muted }}>
          Subtotal {basket.subtotal_inr} · Delivery {basket.delivery_fee_inr} · Saved {basket.estimated_savings_inr}
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            type="button"
            onClick={() => sendFollowUpMessage(`Optimize basket ${basket.id} further to save more`)}
            style={{
              height: tapHeight,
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
            Optimize
          </button>
          <button
            type="button"
            disabled={
              Boolean(widgetState?.isApproving || widgetState?.isOrdering || widgetState?.orderConfirmation) ||
              basket.status === 'converted_to_order' ||
              Boolean(data.requires_budget_override)
            }
            onClick={handleApproveAndOrder}
            style={{
              height: tapHeight,
              padding: '0 14px',
              borderRadius: 8,
              border: 'none',
              background: colors.primary,
              color: colors.primaryText,
              fontSize: 13,
              fontWeight: 700,
              cursor: 'pointer',
              opacity: data.requires_budget_override ? 0.5 : 1,
            }}
          >
            {widgetState?.isApproving
              ? 'Approving...'
              : widgetState?.isOrdering
                ? 'Placing Order...'
                : widgetState?.orderConfirmation || basket.status === 'converted_to_order'
                  ? 'Order Placed'
                  : 'Approve & Place Order'}
          </button>
        </div>
      </div>
    </div>
  );
}
