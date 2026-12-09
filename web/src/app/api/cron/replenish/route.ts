import { NextResponse, type NextRequest } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createSupabaseAdminClient, createSupabaseServerClient } from '@/lib/supabase/server';
import { generateSmartBasketForHousehold } from '@/lib/household-server';
import { isDateInVacation } from '@/domain/consumption';
import { formatInr } from '@/lib/format';

function cadenceDays(cadence: string): number {
  switch (cadence) {
    case 'daily':
      return 1;
    case 'twice_weekly':
      return 3;
    case 'biweekly':
      return 14;
    case 'monthly':
      return 30;
    default:
      return 7;
  }
}

async function processScheduleForHousehold(
  supabase: SupabaseClient,
  schedule: {
    id: string;
    household_id: string;
    cadence: string;
    next_run_at: string;
    auto_place_enabled: boolean;
    auto_place_max_paise: number;
    auto_authorized_at: string | null;
  },
  household: {
    id: string;
    owner_id: string | null;
    member_count: number;
    dietary_preferences: string[];
    monthly_budget_paise: number;
    cycle_budget_paise: number;
    timezone: string;
    default_merchant_id: string | null;
    vacation_start: string | null;
    vacation_end: string | null;
  },
  now: Date
): Promise<{ status: string; detail: string }> {
  if (isDateInVacation(now, household.vacation_start, household.vacation_end)) {
    return { status: 'skipped_vacation', detail: 'Household in vacation window' };
  }

  const runDateKey = now.toISOString().slice(0, 10);
  const cycleKey = `sched:${schedule.id}:${runDateKey}`;

  const gen = await generateSmartBasketForHousehold({
    supabase,
    household,
    scheduleId: schedule.id,
    cycleKey,
    lookaheadDays: 3,
  });

  if ('errorCode' in gen && gen.errorCode) {
    return { status: 'error', detail: gen.errorMessage };
  }
  if (!gen.basket) {
    return { status: 'nothing_due', detail: 'No essentials due within 3-day window' };
  }

  if (gen.deduplicated) {
    return { status: 'deduplicated', detail: `Cycle ${cycleKey} already prepared (retry-safe)` };
  }

  const nextRunIso = new Date(now.getTime() + cadenceDays(schedule.cadence) * 86_400_000).toISOString();
  await supabase.from('replenishment_schedules').update({ next_run_at: nextRunIso }).eq('id', schedule.id);

  // Authorized automatic ordering only when explicitly enabled AND within ceiling & budget
  const basketTotal = Number(gen.basket.total_paise);
  const canAutoPlace =
    schedule.auto_place_enabled &&
    Boolean(schedule.auto_authorized_at) &&
    schedule.auto_place_max_paise > 0 &&
    basketTotal <= Number(schedule.auto_place_max_paise) &&
    basketTotal <= Number(gen.basket.budget_cap_paise) &&
    !(gen.optimized?.requiresBudgetOverride);

  if (canAutoPlace) {
    await supabase
      .from('smart_baskets')
      .update({ status: 'approved', approved_at: now.toISOString() })
      .eq('id', gen.basket.id);

    const { data: orderRes, error: ordErr } = await supabase.rpc('place_approved_order', {
      p_basket_id: gen.basket.id,
      p_idempotency_key: `auto:${schedule.id}:${runDateKey}`,
      p_authorization_mode: 'authorized_autopilot',
    });

    if (!ordErr && orderRes && household.owner_id) {
      await supabase.from('notifications').insert({
        user_id: household.owner_id,
        household_id: household.id,
        type: 'order_update',
        title: `Autopilot Order ${(orderRes as { order_number?: string }).order_number ?? ''} Placed`,
        body: `Within your ${formatInr(schedule.auto_place_max_paise)} autopilot cap (${formatInr(basketTotal)}).`,
      });
      return { status: 'auto_ordered', detail: `Placed autopilot order within spending limit` };
    }
  }

  if (household.owner_id) {
    await supabase.from('notifications').insert({
      user_id: household.owner_id,
      household_id: household.id,
      type: 'basket_ready',
      title: 'Scheduled Smart Basket Ready',
      body: `Basket totaling ${formatInr(basketTotal)} is awaiting your approval.`,
    });
  }

  return { status: 'awaiting_approval', detail: `Prepared basket ${formatInr(basketTotal)} for review` };
}

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => ({}))) as { demoTrigger?: boolean };

  // Authenticated single-household demo trigger from /app/calendar
  if (body.demoTrigger) {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: { code: 'ERR_UNAUTHORIZED', message: 'Login required' } }, { status: 401 });
    }

    const { data: household } = await supabase
      .from('households')
      .select('*')
      .eq('owner_id', user.id)
      .limit(1)
      .maybeSingle();
    if (!household) {
      return NextResponse.json({ error: { code: 'ERR_NOT_FOUND', message: 'Household not found' } }, { status: 404 });
    }

    const { data: schedule } = await supabase
      .from('replenishment_schedules')
      .select('*')
      .eq('household_id', household.id)
      .eq('is_active', true)
      .limit(1)
      .maybeSingle();

    if (!schedule) {
      return NextResponse.json({ outcome: 'No active replenishment schedule found' });
    }

    const res = await processScheduleForHousehold(supabase, schedule, household, new Date());
    return NextResponse.json({ outcome: `${res.status}: ${res.detail}`, result: res });
  }

  return GET(request);
}

export async function GET(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get('authorization');
  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json(
      { error: { code: 'ERR_UNAUTHORIZED', message: 'Valid CRON_SECRET bearer token required' } },
      { status: 401 }
    );
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json(
      { error: { code: 'ERR_INTERNAL', message: 'SUPABASE_SECRET_KEY not configured for background cron' } },
      { status: 503 }
    );
  }

  const now = new Date();
  const lookaheadIso = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString();

  const { data: dueSchedules, error } = await admin
    .from('replenishment_schedules')
    .select('*, households(*)')
    .eq('is_active', true)
    .lte('next_run_at', lookaheadIso);

  if (error) {
    return NextResponse.json({ error: { code: 'ERR_INTERNAL', message: error.message } }, { status: 500 });
  }

  const summary: Array<{ scheduleId: string; status: string; detail: string }> = [];
  for (const row of dueSchedules ?? []) {
    const household = row.households;
    if (!household) continue;
    const outcome = await processScheduleForHousehold(admin, row, household, now);
    summary.push({ scheduleId: row.id, ...outcome });
  }

  return NextResponse.json({
    processed: summary.length,
    summary,
  });
}
