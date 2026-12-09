import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { getMonthlyLedgerSummary } from '@/lib/household-server';
import {
  applyStockSignalAdjustment,
  baselineCycleDays,
  estimateEssentialNeeds,
  rescaleCycleOnMemberChange,
} from '@/domain/consumption';
import { deterministicParsePreferences } from '@/domain/nl-parser';
import type { EssentialRecord } from '@/domain/types';

export async function GET() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: { code: 'ERR_UNAUTHORIZED', message: 'Not authenticated' } }, { status: 401 });
  }

  const { data: profile } = await supabase.from('profiles').select('*').eq('id', user.id).maybeSingle();
  const { data: household } = await supabase
    .from('households')
    .select('*')
    .eq('owner_id', user.id)
    .limit(1)
    .maybeSingle();

  const { data: merchants } = await supabase
    .from('merchants')
    .select('id, store_name, locality, city, delivery_fee_paise, free_delivery_above_paise, min_order_paise, is_demo')
    .eq('is_active', true);

  if (!household) {
    return NextResponse.json({
      user: { id: user.id, email: user.email },
      profile,
      household: null,
      merchants: merchants ?? [],
    });
  }

  const [essentialsRes, schedulesRes, basketsRes, ordersRes, notificationsRes, catalogRes, ledger] =
    await Promise.all([
      supabase.from('household_essentials').select('*').eq('household_id', household.id).order('next_due_at'),
      supabase.from('replenishment_schedules').select('*').eq('household_id', household.id).limit(1),
      supabase
        .from('smart_baskets')
        .select('*, smart_basket_items(*, merchant_products!smart_basket_items_product_id_fkey(id, name, brand, unit_label, category, sku, selling_price_paise, stock_qty, substitute_group))')
        .eq('household_id', household.id)
        .in('status', ['draft', 'awaiting_approval', 'approved'])
        .order('created_at', { ascending: false })
        .limit(1),
      supabase
        .from('orders')
        .select('*, merchants(store_name, locality), order_items(*)')
        .eq('household_id', household.id)
        .order('created_at', { ascending: false })
        .limit(15),
      supabase.from('notifications').select('*').eq('user_id', user.id).order('created_at', { ascending: false }).limit(10),
      supabase
        .from('merchant_products')
        .select('*')
        .eq('merchant_id', household.default_merchant_id ?? '11111111-1111-4111-8111-111111111111')
        .order('category'),
      getMonthlyLedgerSummary(supabase, household),
    ]);

  const estimates = estimateEssentialNeeds((essentialsRes.data ?? []) as EssentialRecord[], {
    includeAll: true,
    lookaheadDays: 3,
  });

  return NextResponse.json({
    user: { id: user.id, email: user.email },
    profile,
    household,
    merchants: merchants ?? [],
    essentials: essentialsRes.data ?? [],
    estimates,
    schedule: schedulesRes.data?.[0] ?? null,
    activeBasket: basketsRes.data?.[0] ?? null,
    orders: ordersRes.data ?? [],
    notifications: notificationsRes.data ?? [],
    catalog: catalogRes.data ?? [],
    ledger,
  });
}

const OnboardingSchema = z.object({
  action: z.enum([
    'create_or_update_household',
    'add_essential',
    'calibrate_essential',
    'toggle_essential_pause',
    'remove_essential',
    'update_essential',
    'postpone_essential',
    'update_budget',
    'update_schedule',
    'set_vacation',
    'mark_notifications_read',
  ]),
  payload: z.record(z.unknown()).default({}),
});

export async function POST(request: NextRequest) {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: { code: 'ERR_UNAUTHORIZED', message: 'Not authenticated' } }, { status: 401 });
  }

  const parsedBody = OnboardingSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsedBody.success) {
    return NextResponse.json(
      { error: { code: 'ERR_VALIDATION', message: parsedBody.error.message } },
      { status: 400 }
    );
  }

  const { action, payload } = parsedBody.data;

  if (action === 'mark_notifications_read') {
    await supabase
      .from('notifications')
      .update({ read_at: new Date().toISOString() })
      .eq('user_id', user.id)
      .is('read_at', null);
    return NextResponse.json({ ok: true });
  }

  if (action === 'create_or_update_household') {
    const nlText = typeof payload.nl_description === 'string' ? payload.nl_description : '';
    const nlParsed = nlText ? deterministicParsePreferences(nlText) : {};

    const name = typeof payload.name === 'string' && payload.name.trim() ? payload.name.trim() : 'My Household';
    const memberCount = Number(payload.member_count ?? nlParsed.member_count ?? 2);
    const monthlyInr = Number(payload.monthly_budget_inr ?? nlParsed.monthly_budget_inr ?? 10000);
    const cycleInr = Number(payload.cycle_budget_inr ?? Math.round(monthlyInr / 4));
    const dietary = Array.isArray(payload.dietary_preferences)
      ? (payload.dietary_preferences as string[])
      : nlParsed.dietary_preferences ?? ['vegetarian'];
    const defaultMerchantId =
      typeof payload.default_merchant_id === 'string'
        ? payload.default_merchant_id
        : '11111111-1111-4111-8111-111111111111';
    const brandNotes = typeof payload.brand_notes === 'string' ? payload.brand_notes : '';
    const locality = typeof payload.locality === 'string' ? payload.locality : 'Bengaluru';

    const { data: existing } = await supabase
      .from('households')
      .select('id, member_count')
      .eq('owner_id', user.id)
      .limit(1)
      .maybeSingle();

    const rowData = {
      owner_id: user.id,
      name,
      member_count: Math.min(20, Math.max(1, Math.round(memberCount))),
      dietary_preferences: dietary,
      brand_preferences: { tier: 'balanced', notes: brandNotes },
      monthly_budget_paise: Math.max(10000, Math.round(monthlyInr * 100)),
      cycle_budget_paise: Math.max(5000, Math.round(cycleInr * 100)),
      default_merchant_id: defaultMerchantId,
      delivery_address: { locality, city: 'Bengaluru' },
    };

    if (existing) {
      const { data: updated, error } = await supabase
        .from('households')
        .update(rowData)
        .eq('id', existing.id)
        .select('*')
        .single();
      if (error) return NextResponse.json({ error: { code: 'ERR_INTERNAL', message: error.message } }, { status: 400 });

      if (existing.member_count !== rowData.member_count) {
        const { data: essentials } = await supabase
          .from('household_essentials')
          .select('id, ema_cycle_days')
          .eq('household_id', existing.id);
        for (const ess of essentials ?? []) {
          await supabase
            .from('household_essentials')
            .update({
              ema_cycle_days: rescaleCycleOnMemberChange(
                Number(ess.ema_cycle_days),
                existing.member_count,
                rowData.member_count
              ),
            })
            .eq('id', ess.id);
        }
      }
      return NextResponse.json({ household: updated });
    }

    const { data: created, error } = await supabase
      .from('households')
      .insert(rowData)
      .select('*')
      .single();
    if (error) return NextResponse.json({ error: { code: 'ERR_INTERNAL', message: error.message } }, { status: 400 });

    // Seed starter essentials if requested
    if (payload.seed_starter_pantry !== false) {
      const { data: products } = await supabase
        .from('merchant_products')
        .select('id, name, category, substitute_group')
        .eq('merchant_id', defaultMerchantId)
        .in('sku', ['KIR-ATTA-5KG', 'KIR-DAL-1KG', 'KIR-MILK-1L', 'KIR-OIL-1L', 'KIR-OATS-1KG']);

      const starterRows = (products ?? []).map((p, idx) => {
        const baseDays = p.category === 'Dairy' ? 3 : 14;
        const ema = baselineCycleDays(baseDays, rowData.member_count);
        const dueOffsetDays = idx < 3 ? 0 : 2;
        return {
          household_id: created.id,
          preferred_product_id: p.id,
          canonical_name: p.name,
          category: p.category,
          substitute_group: p.substitute_group,
          default_qty: p.category === 'Dairy' ? 2 : 1,
          base_cycle_days: baseDays,
          ema_cycle_days: ema,
          priority: p.category === 'Breakfast' ? 'flexible' : 'must_have',
          next_due_at: new Date(Date.now() + dueOffsetDays * 86_400_000).toISOString(),
        };
      });

      if (starterRows.length > 0) {
        await supabase.from('household_essentials').insert(starterRows);
      }

      const cadence = typeof payload.cadence === 'string' ? payload.cadence : nlParsed.cadence ?? 'weekly';
      await supabase.from('replenishment_schedules').insert({
        household_id: created.id,
        cadence,
        preferred_day_of_week: 0,
        preferred_slot: typeof payload.preferred_slot === 'string' ? payload.preferred_slot : '07:00-09:00',
        next_run_at: new Date(Date.now() + 7 * 86_400_000).toISOString(),
        is_active: true,
        auto_place_enabled: false,
        auto_place_max_paise: 0,
      });
    }

    return NextResponse.json({ household: created });
  }

  const { data: household } = await supabase
    .from('households')
    .select('*')
    .eq('owner_id', user.id)
    .limit(1)
    .maybeSingle();

  if (!household) {
    return NextResponse.json({ error: { code: 'ERR_NOT_FOUND', message: 'Complete onboarding first' } }, { status: 404 });
  }

  if (action === 'add_essential') {
    const productId = String(payload.product_id ?? '');
    const { data: prod } = await supabase
      .from('merchant_products')
      .select('id, name, category, substitute_group')
      .eq('id', productId)
      .maybeSingle();
    if (!prod) {
      return NextResponse.json({ error: { code: 'ERR_NOT_FOUND', message: 'Product not found' } }, { status: 404 });
    }
    const baseDays = Math.min(180, Math.max(1, Number(payload.base_cycle_days ?? 14)));
    const priority = ['must_have', 'flexible', 'optional'].includes(String(payload.priority))
      ? String(payload.priority)
      : 'must_have';
    const dueNow = Boolean(payload.due_now);

    const { data: created, error } = await supabase
      .from('household_essentials')
      .insert({
        household_id: household.id,
        preferred_product_id: prod.id,
        canonical_name: prod.name,
        category: prod.category,
        substitute_group: prod.substitute_group,
        default_qty: Math.min(20, Math.max(1, Number(payload.default_qty ?? 1))),
        base_cycle_days: baseDays,
        ema_cycle_days: baselineCycleDays(baseDays, household.member_count),
        priority,
        next_due_at: dueNow ? new Date().toISOString() : new Date(Date.now() + baseDays * 86_400_000).toISOString(),
      })
      .select('*')
      .single();
    if (error) return NextResponse.json({ error: { code: 'ERR_INTERNAL', message: error.message } }, { status: 400 });
    return NextResponse.json({ essential: created });
  }

  if (action === 'calibrate_essential') {
    const essentialId = String(payload.essential_id ?? '');
    const signal = payload.signal === 'low' || payload.signal === 'plenty' ? payload.signal : 'normal';
    const { data: ess } = await supabase
      .from('household_essentials')
      .select('*')
      .eq('id', essentialId)
      .eq('household_id', household.id)
      .maybeSingle();

    if (!ess) return NextResponse.json({ error: { code: 'ERR_NOT_FOUND', message: 'Essential not found' } }, { status: 404 });
    const adj = applyStockSignalAdjustment(Number(ess.ema_cycle_days), new Date(ess.next_due_at), signal);
    const { data: updated } = await supabase
      .from('household_essentials')
      .update({
        ema_cycle_days: adj.emaCycleDays,
        next_due_at: adj.nextDueAt.toISOString(),
        user_stock_signal: signal,
      })
      .eq('id', ess.id)
      .select('*')
      .single();
    return NextResponse.json({ essential: updated });
  }

  if (action === 'toggle_essential_pause') {
    const essentialId = String(payload.essential_id ?? '');
    const isPaused = Boolean(payload.is_paused);
    const { data: updated } = await supabase
      .from('household_essentials')
      .update({ is_paused: isPaused })
      .eq('id', essentialId)
      .eq('household_id', household.id)
      .select('*')
      .single();
    return NextResponse.json({ essential: updated });
  }

  if (action === 'remove_essential') {
    const essentialId = String(payload.essential_id ?? '');
    const { error } = await supabase
      .from('household_essentials')
      .delete()
      .eq('id', essentialId)
      .eq('household_id', household.id);
    if (error) {
      return NextResponse.json({ error: { code: 'ERR_INTERNAL', message: error.message } }, { status: 400 });
    }
    return NextResponse.json({ removed: true, essential_id: essentialId });
  }

  if (action === 'update_essential') {
    const essentialId = String(payload.essential_id ?? '');
    const { data: ess } = await supabase
      .from('household_essentials')
      .select('*')
      .eq('id', essentialId)
      .eq('household_id', household.id)
      .maybeSingle();
    if (!ess) {
      return NextResponse.json({ error: { code: 'ERR_NOT_FOUND', message: 'Essential not found' } }, { status: 404 });
    }

    const patch: Record<string, unknown> = {};
    if (payload.default_qty !== undefined) {
      patch.default_qty = Math.min(20, Math.max(1, Math.round(Number(payload.default_qty))));
    }
    if (typeof payload.priority === 'string' && ['must_have', 'flexible', 'optional'].includes(payload.priority)) {
      patch.priority = payload.priority;
    }
    if (payload.base_cycle_days !== undefined) {
      const days = Math.min(180, Math.max(1, Math.round(Number(payload.base_cycle_days))));
      patch.base_cycle_days = days;
      patch.ema_cycle_days = baselineCycleDays(days, household.member_count);
    }
    if (typeof payload.preferred_product_id === 'string' && payload.preferred_product_id) {
      const { data: prod } = await supabase
        .from('merchant_products')
        .select('id, name, category, substitute_group')
        .eq('id', payload.preferred_product_id)
        .maybeSingle();
      if (prod) {
        patch.preferred_product_id = prod.id;
        patch.canonical_name = prod.name;
        patch.category = prod.category;
        patch.substitute_group = prod.substitute_group;
      }
    }

    const { data: updated, error } = await supabase
      .from('household_essentials')
      .update(patch)
      .eq('id', ess.id)
      .eq('household_id', household.id)
      .select('*')
      .single();
    if (error) return NextResponse.json({ error: { code: 'ERR_INTERNAL', message: error.message } }, { status: 400 });
    return NextResponse.json({ essential: updated });
  }

  if (action === 'postpone_essential') {
    const essentialId = String(payload.essential_id ?? '');
    const days = Math.min(30, Math.max(1, Math.round(Number(payload.days ?? 4))));
    const { data: ess } = await supabase
      .from('household_essentials')
      .select('id, next_due_at')
      .eq('id', essentialId)
      .eq('household_id', household.id)
      .maybeSingle();
    if (!ess) return NextResponse.json({ error: { code: 'ERR_NOT_FOUND', message: 'Essential not found' } }, { status: 404 });

    const baseMs = Math.max(Date.now(), new Date(ess.next_due_at).getTime());
    const nextDueAt = new Date(baseMs + days * 86_400_000).toISOString();
    const { data: updated, error } = await supabase
      .from('household_essentials')
      .update({ next_due_at: nextDueAt })
      .eq('id', ess.id)
      .select('*')
      .single();
    if (error) return NextResponse.json({ error: { code: 'ERR_INTERNAL', message: error.message } }, { status: 400 });
    return NextResponse.json({ essential: updated, postponed_days: days });
  }

  if (action === 'update_budget') {
    const monthlyInr = Number(payload.monthly_budget_inr);
    const cycleInr = payload.cycle_budget_inr !== undefined ? Number(payload.cycle_budget_inr) : Math.round(monthlyInr / 4);
    if (!Number.isFinite(monthlyInr) || monthlyInr < 500 || monthlyInr > 500000) {
      return NextResponse.json({ error: { code: 'ERR_VALIDATION', message: 'Monthly budget must be between ₹500 and ₹5,00,000' } }, { status: 400 });
    }
    const monthlyPaise = Math.round(monthlyInr * 100);
    const cyclePaise = Math.min(monthlyPaise, Math.max(25000, Math.round(cycleInr * 100)));
    const { data: updated, error } = await supabase
      .from('households')
      .update({ monthly_budget_paise: monthlyPaise, cycle_budget_paise: cyclePaise })
      .eq('id', household.id)
      .select('*')
      .single();
    if (error) return NextResponse.json({ error: { code: 'ERR_INTERNAL', message: error.message } }, { status: 400 });
    return NextResponse.json({ household: updated });
  }

  if (action === 'update_schedule') {
    const cadence = ['daily', 'twice_weekly', 'weekly', 'biweekly', 'monthly'].includes(String(payload.cadence))
      ? String(payload.cadence)
      : 'weekly';
    const autoPlace = Boolean(payload.authorize_autopilot);
    const maxPaise = Math.max(0, Math.round(Number(payload.auto_place_max_inr ?? 0) * 100));

    if (autoPlace && maxPaise <= 0) {
      return NextResponse.json(
        { error: { code: 'ERR_AUTOPILOT_NOT_AUTHORIZED', message: 'Autopilot requires a positive INR spending cap' } },
        { status: 400 }
      );
    }
    if (autoPlace && maxPaise > Number(household.monthly_budget_paise)) {
      return NextResponse.json(
        { error: { code: 'ERR_BUDGET_EXCEEDED', message: 'Autopilot cap cannot exceed monthly budget' } },
        { status: 400 }
      );
    }

    const cadenceDays = cadence === 'daily' ? 1 : cadence === 'twice_weekly' ? 3 : cadence === 'biweekly' ? 14 : cadence === 'monthly' ? 30 : 7;
    const { data: existingSched } = await supabase
      .from('replenishment_schedules')
      .select('id')
      .eq('household_id', household.id)
      .limit(1)
      .maybeSingle();

    const schedPayload = {
      household_id: household.id,
      cadence,
      preferred_day_of_week: Number(payload.preferred_day_of_week ?? 0),
      preferred_slot: typeof payload.preferred_slot === 'string' ? payload.preferred_slot : '07:00-09:00',
      next_run_at: new Date(Date.now() + cadenceDays * 86_400_000).toISOString(),
      is_active: true,
      auto_place_enabled: autoPlace,
      auto_place_max_paise: autoPlace ? maxPaise : 0,
      auto_authorized_at: autoPlace ? new Date().toISOString() : null,
    };

    const q = existingSched
      ? supabase.from('replenishment_schedules').update(schedPayload).eq('id', existingSched.id)
      : supabase.from('replenishment_schedules').insert(schedPayload);
    const { data: saved, error } = await q.select('*').single();
    if (error) return NextResponse.json({ error: { code: 'ERR_INTERNAL', message: error.message } }, { status: 400 });
    return NextResponse.json({ schedule: saved });
  }

  if (action === 'set_vacation') {
    const resume = Boolean(payload.resume);
    if (resume) {
      await supabase
        .from('households')
        .update({ vacation_start: null, vacation_end: null })
        .eq('id', household.id);
      return NextResponse.json({ vacation_active: false });
    }

    const start = String(payload.start_date ?? '');
    const end = String(payload.end_date ?? '');
    if (!start || !end || end < start) {
      return NextResponse.json(
        { error: { code: 'ERR_VALIDATION', message: 'Valid vacation start and end dates required' } },
        { status: 400 }
      );
    }

    const days = Math.max(1, Math.ceil((new Date(end).getTime() - new Date(start).getTime()) / 86_400_000) + 1);
    await supabase.from('households').update({ vacation_start: start, vacation_end: end }).eq('id', household.id);
    await supabase
      .from('smart_baskets')
      .update({ status: 'skipped' })
      .eq('household_id', household.id)
      .in('status', ['draft', 'awaiting_approval']);

    const { data: essentials } = await supabase
      .from('household_essentials')
      .select('id, next_due_at')
      .eq('household_id', household.id)
      .eq('is_paused', false);
    for (const ess of essentials ?? []) {
      await supabase
        .from('household_essentials')
        .update({ next_due_at: new Date(new Date(ess.next_due_at).getTime() + days * 86_400_000).toISOString() })
        .eq('id', ess.id);
    }
    return NextResponse.json({ vacation_active: true, days_shifted: days });
  }

  return NextResponse.json({ error: { code: 'ERR_VALIDATION', message: 'Unsupported action' } }, { status: 400 });
}
