import {
  ToolDecorator as Tool,
  Widget,
  UseGuards,
  UseInterceptors,
  ExecutionContext,
  z,
} from '@nitrostack/core';
import { HouseholdAuthGuard } from '../../common/auth.guard.js';
import { AuditLoggingInterceptor } from '../../common/logging.interceptor.js';
import {
  getMonthlyBudgetSummary,
  resolveOwnedHousehold,
} from '../../common/household-context.js';
import { DomainError } from '../../common/errors.js';
import { extractPreferencesWithAI } from '../../common/ai.js';
import {
  applyStockSignalAdjustment,
  estimateEssentialNeeds,
  isDateInVacation,
  rescaleCycleOnMemberChange,
} from '../../domain/consumption.js';
import { formatPaiseToInr } from '../../domain/budget-optimizer.js';
import type { EssentialRecord } from '../../domain/types.js';

const getProfileSchema = z.object({
  household_id: z.string().uuid().optional().describe('Optional household UUID (must belong to authenticated owner)'),
});

const updatePrefsSchema = z.object({
  household_id: z.string().uuid().optional(),
  natural_language_description: z.string().max(1000).optional().describe('Optional plain-language description of family diet/budget to extract'),
  member_count: z.number().int().min(1).max(20).optional(),
  dietary_preferences: z.array(z.string().trim().min(1).max(40)).max(10).optional(),
  monthly_budget_inr: z.number().positive().max(500000).optional(),
  cycle_budget_inr: z.number().positive().max(200000).optional(),
  brand_preferences: z.record(z.unknown()).optional(),
  default_merchant_id: z.string().uuid().optional(),
});

const getHistorySchema = z.object({
  household_id: z.string().uuid().optional(),
  limit: z.number().int().min(1).max(30).default(10),
});

const estimateConsumptionSchema = z.object({
  household_id: z.string().uuid().optional(),
  lookahead_days: z.number().int().min(0).max(30).default(3),
  include_stocked: z.boolean().default(false),
  calibrate_essential_id: z.string().uuid().optional().describe('Optional essential ID for 1-tap stock calibration'),
  stock_signal: z.enum(['normal', 'low', 'plenty']).optional(),
});

const scheduleReplenishmentSchema = z.object({
  household_id: z.string().uuid().optional(),
  cadence: z.enum(['daily', 'twice_weekly', 'weekly', 'biweekly', 'monthly']),
  preferred_day_of_week: z.number().int().min(0).max(6).optional(),
  preferred_slot: z.string().min(3).max(30).default('07:00-09:00'),
  authorize_autopilot: z.boolean().default(false).describe('Explicit household authorization for automatic ordering within spending cap'),
  auto_place_max_inr: z.number().nonnegative().max(100000).default(0).describe('Mandatory hard ceiling in INR when autopilot is authorized'),
});

const pauseReplenishmentSchema = z.object({
  household_id: z.string().uuid().optional(),
  scope: z.enum(['household_vacation', 'essential_item']).default('household_vacation'),
  start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  end_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  essential_id: z.string().uuid().optional(),
  resume: z.boolean().default(false),
});

function cadenceDaysFromEnum(cadence: string): number {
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

export class HouseholdTools {
  @Tool({
    name: 'get_household_profile',
    description:
      'Retrieve household profile, member count, dietary tags, monthly/cycle budget caps, vacation window, and default kirana.',
    inputSchema: getProfileSchema,
  })
  @UseGuards(HouseholdAuthGuard)
  @UseInterceptors(AuditLoggingInterceptor)
  async getHouseholdProfile(input: z.infer<typeof getProfileSchema>, ctx: ExecutionContext) {
    const { supabase, household } = await resolveOwnedHousehold(ctx, input.household_id);
    const budget = await getMonthlyBudgetSummary(supabase, household);
    const { data: schedules } = await supabase
      .from('replenishment_schedules')
      .select('*')
      .eq('household_id', household.id)
      .order('created_at', { ascending: false });

    const { count: essentialsCount } = await supabase
      .from('household_essentials')
      .select('*', { count: 'exact', head: true })
      .eq('household_id', household.id);

    return {
      household: {
        id: household.id,
        name: household.name,
        member_count: household.member_count,
        dietary_preferences: household.dietary_preferences,
        brand_preferences: household.brand_preferences,
        monthly_budget_paise: budget.monthlyCapPaise,
        monthly_budget_inr: formatPaiseToInr(budget.monthlyCapPaise),
        cycle_budget_paise: budget.cycleCapPaise,
        cycle_budget_inr: formatPaiseToInr(budget.cycleCapPaise),
        remaining_monthly_paise: budget.remainingMonthlyPaise,
        remaining_monthly_inr: formatPaiseToInr(budget.remainingMonthlyPaise),
        timezone: household.timezone,
        default_merchant_id: household.default_merchant_id,
        vacation_start: household.vacation_start,
        vacation_end: household.vacation_end,
        vacation_active_today: isDateInVacation(
          new Date(),
          household.vacation_start,
          household.vacation_end
        ),
        is_demo: household.is_demo,
      },
      essentials_count: essentialsCount ?? 0,
      schedules: schedules ?? [],
    };
  }

  @Tool({
    name: 'update_household_preferences',
    description:
      'Update household member count, dietary preferences, INR budgets, or extract preferences from natural language. Rescales pantry burn cycles automatically when member count changes.',
    inputSchema: updatePrefsSchema,
  })
  @UseGuards(HouseholdAuthGuard)
  @UseInterceptors(AuditLoggingInterceptor)
  async updateHouseholdPreferences(
    input: z.infer<typeof updatePrefsSchema>,
    ctx: ExecutionContext
  ) {
    const { supabase, household } = await resolveOwnedHousehold(ctx, input.household_id);

    let aiMeta: { source: string; extracted?: unknown } | undefined;
    let extractedPrefs: Awaited<ReturnType<typeof extractPreferencesWithAI>>['preferences'] = {};

    if (input.natural_language_description) {
      const aiRes = await extractPreferencesWithAI(input.natural_language_description);
      extractedPrefs = aiRes.preferences;
      aiMeta = { source: aiRes.source, extracted: aiRes.preferences };
    }

    const nextMemberCount = input.member_count ?? extractedPrefs.member_count ?? household.member_count;
    const nextDietary =
      input.dietary_preferences ?? extractedPrefs.dietary_preferences ?? household.dietary_preferences;
    const nextMonthlyPaise =
      input.monthly_budget_inr !== undefined
        ? Math.round(input.monthly_budget_inr * 100)
        : extractedPrefs.monthly_budget_inr !== undefined
          ? Math.round(extractedPrefs.monthly_budget_inr * 100)
          : household.monthly_budget_paise;
    const nextCyclePaise =
      input.cycle_budget_inr !== undefined
        ? Math.round(input.cycle_budget_inr * 100)
        : Math.min(household.cycle_budget_paise, nextMonthlyPaise);

    const updates: Record<string, unknown> = {
      member_count: nextMemberCount,
      dietary_preferences: nextDietary,
      monthly_budget_paise: nextMonthlyPaise,
      cycle_budget_paise: nextCyclePaise,
    };
    if (input.brand_preferences) updates.brand_preferences = input.brand_preferences;
    if (input.default_merchant_id) updates.default_merchant_id = input.default_merchant_id;

    const { data: updated, error } = await supabase
      .from('households')
      .update(updates)
      .eq('id', household.id)
      .select('*')
      .single();

    if (error) {
      throw new DomainError('ERR_INTERNAL', `Failed to update preferences: ${error.message}`);
    }

    let rescaledCount = 0;
    if (nextMemberCount !== household.member_count) {
      const { data: essentials } = await supabase
        .from('household_essentials')
        .select('id, ema_cycle_days')
        .eq('household_id', household.id);

      for (const ess of essentials ?? []) {
        const rescaled = rescaleCycleOnMemberChange(
          Number(ess.ema_cycle_days),
          household.member_count,
          nextMemberCount
        );
        await supabase
          .from('household_essentials')
          .update({ ema_cycle_days: rescaled })
          .eq('id', ess.id);
        rescaledCount += 1;
      }
    }

    return {
      updated: true,
      household: updated,
      rescaled_essentials_count: rescaledCount,
      ai_extraction: aiMeta,
    };
  }

  @Tool({
    name: 'get_purchase_history',
    description: 'Fetch past household grocery orders and itemized snapshots for audit and pattern review.',
    inputSchema: getHistorySchema,
  })
  @UseGuards(HouseholdAuthGuard)
  @UseInterceptors(AuditLoggingInterceptor)
  async getPurchaseHistory(input: z.infer<typeof getHistorySchema>, ctx: ExecutionContext) {
    const { supabase, household } = await resolveOwnedHousehold(ctx, input.household_id);

    const { data: orders, error } = await supabase
      .from('orders')
      .select(
        'id, order_number, status, subtotal_paise, delivery_fee_paise, total_paise, authorization_mode, merchant_note, created_at, confirmed_at, delivered_at, merchants(store_name, locality), order_items(product_id, product_name_snapshot, unit_snapshot, qty, unit_price_paise, line_total_paise, fulfillment_status)'
      )
      .eq('household_id', household.id)
      .order('created_at', { ascending: false })
      .limit(input.limit);

    if (error) {
      throw new DomainError('ERR_INTERNAL', `Failed to fetch purchase history: ${error.message}`);
    }

    return {
      household_id: household.id,
      count: orders?.length ?? 0,
      orders: (orders ?? []).map((o) => ({
        ...o,
        total_inr: formatPaiseToInr(Number(o.total_paise)),
      })),
    };
  }

  @Tool({
    name: 'estimate_consumption',
    description:
      'Compute deterministic consumption estimates, urgency scores, and recommended quantities across household essentials; optionally applies 1-tap stock calibration feedback.',
    inputSchema: estimateConsumptionSchema,
    taskSupport: 'optional',
  })
  @UseGuards(HouseholdAuthGuard)
  @UseInterceptors(AuditLoggingInterceptor)
  async estimateConsumption(
    input: z.infer<typeof estimateConsumptionSchema>,
    ctx: ExecutionContext
  ) {
    const { supabase, household } = await resolveOwnedHousehold(ctx, input.household_id);

    if (input.calibrate_essential_id && input.stock_signal) {
      const { data: targetEss, error: fetchErr } = await supabase
        .from('household_essentials')
        .select('*')
        .eq('id', input.calibrate_essential_id)
        .eq('household_id', household.id)
        .maybeSingle();

      if (fetchErr || !targetEss) {
        throw new DomainError('ERR_NOT_FOUND', 'Essential item not found for calibration');
      }

      const adjusted = applyStockSignalAdjustment(
        Number(targetEss.ema_cycle_days),
        new Date(targetEss.next_due_at),
        input.stock_signal
      );

      await supabase
        .from('household_essentials')
        .update({
          ema_cycle_days: adjusted.emaCycleDays,
          next_due_at: adjusted.nextDueAt.toISOString(),
          user_stock_signal: input.stock_signal,
        })
        .eq('id', targetEss.id);
    }

    const { data: essentials, error } = await supabase
      .from('household_essentials')
      .select('*')
      .eq('household_id', household.id);

    if (error) {
      throw new DomainError('ERR_INTERNAL', `Failed to load household essentials: ${error.message}`);
    }

    const { data: activeSchedule } = await supabase
      .from('replenishment_schedules')
      .select('cadence')
      .eq('household_id', household.id)
      .eq('is_active', true)
      .limit(1)
      .maybeSingle();

    const cadenceDays = cadenceDaysFromEnum(activeSchedule?.cadence ?? 'weekly');
    const estimates = estimateEssentialNeeds((essentials ?? []) as EssentialRecord[], {
      lookaheadDays: input.lookahead_days,
      cadenceDays,
      includeAll: input.include_stocked,
    });

    return {
      household_id: household.id,
      vacation_active: isDateInVacation(new Date(), household.vacation_start, household.vacation_end),
      cadence_days: cadenceDays,
      due_count: estimates.filter((e) => e.status !== 'stocked').length,
      estimates,
    };
  }

  @Tool({
    name: 'schedule_replenishment',
    description:
      'Create or update delivery replenishment cadence and slot. Enabling automatic ordering requires explicit authorize_autopilot=true and a positive auto_place_max_inr spending limit.',
    inputSchema: scheduleReplenishmentSchema,
  })
  @Widget('replenishment-calendar')
  @UseGuards(HouseholdAuthGuard)
  @UseInterceptors(AuditLoggingInterceptor)
  async scheduleReplenishment(
    input: z.infer<typeof scheduleReplenishmentSchema>,
    ctx: ExecutionContext
  ) {
    const { supabase, household } = await resolveOwnedHousehold(ctx, input.household_id);

    const maxAutoPaise = Math.round(input.auto_place_max_inr * 100);
    if (input.authorize_autopilot && maxAutoPaise <= 0) {
      throw new DomainError(
        'ERR_AUTOPILOT_NOT_AUTHORIZED',
        'Enabling automatic ordering requires auto_place_max_inr > 0'
      );
    }
    if (input.authorize_autopilot && maxAutoPaise > household.monthly_budget_paise) {
      throw new DomainError(
        'ERR_BUDGET_EXCEEDED',
        'Autopilot spending limit cannot exceed household monthly budget'
      );
    }

    const cadenceDays = cadenceDaysFromEnum(input.cadence);
    const nextRun = new Date(Date.now() + cadenceDays * 86_400_000).toISOString();

    const { data: existing } = await supabase
      .from('replenishment_schedules')
      .select('id')
      .eq('household_id', household.id)
      .limit(1)
      .maybeSingle();

    const payload = {
      household_id: household.id,
      cadence: input.cadence,
      preferred_day_of_week: input.preferred_day_of_week ?? 0,
      preferred_slot: input.preferred_slot,
      next_run_at: nextRun,
      is_active: true,
      auto_place_enabled: input.authorize_autopilot,
      auto_place_max_paise: input.authorize_autopilot ? maxAutoPaise : 0,
      auto_authorized_at: input.authorize_autopilot ? new Date().toISOString() : null,
    };

    const query = existing
      ? supabase.from('replenishment_schedules').update(payload).eq('id', existing.id)
      : supabase.from('replenishment_schedules').insert(payload);

    const { data: saved, error } = await query.select('*').single();
    if (error) {
      throw new DomainError('ERR_INTERNAL', `Failed to save schedule: ${error.message}`);
    }

    return {
      schedule: saved,
      autopilot_mode: saved.auto_place_enabled
        ? `Authorized up to ${formatPaiseToInr(saved.auto_place_max_paise)} per cycle`
        : 'Manual approval required before every order',
    };
  }

  @Tool({
    name: 'pause_replenishment',
    description:
      'Activate or clear household vacation mode (skipping overlapping awaiting_approval baskets and shifting due dates) or pause/resume an individual essential item.',
    inputSchema: pauseReplenishmentSchema,
  })
  @Widget('replenishment-calendar')
  @UseGuards(HouseholdAuthGuard)
  @UseInterceptors(AuditLoggingInterceptor)
  async pauseReplenishment(input: z.infer<typeof pauseReplenishmentSchema>, ctx: ExecutionContext) {
    const { supabase, household } = await resolveOwnedHousehold(ctx, input.household_id);

    if (input.scope === 'essential_item') {
      if (!input.essential_id) {
        throw new DomainError('ERR_VALIDATION', 'essential_id is required when scope is essential_item');
      }
      const { data: updatedEss, error } = await supabase
        .from('household_essentials')
        .update({ is_paused: !input.resume })
        .eq('id', input.essential_id)
        .eq('household_id', household.id)
        .select('*')
        .maybeSingle();

      if (error || !updatedEss) {
        throw new DomainError('ERR_NOT_FOUND', 'Essential item not found');
      }
      return { scope: 'essential_item', paused: !input.resume, essential: updatedEss };
    }

    if (input.resume) {
      await supabase
        .from('households')
        .update({ vacation_start: null, vacation_end: null })
        .eq('id', household.id);
      return { scope: 'household_vacation', vacation_active: false, message: 'Replenishment resumed' };
    }

    if (!input.start_date || !input.end_date || input.end_date < input.start_date) {
      throw new DomainError('ERR_VALIDATION', 'Valid start_date and end_date (YYYY-MM-DD) required for vacation mode');
    }

    const vacationDays = Math.max(
      1,
      Math.ceil((new Date(input.end_date).getTime() - new Date(input.start_date).getTime()) / 86_400_000) + 1
    );

    await supabase
      .from('households')
      .update({ vacation_start: input.start_date, vacation_end: input.end_date })
      .eq('id', household.id);

    // Skip awaiting_approval baskets so scheduled items do not deliver during vacation
    const { data: skippedBaskets } = await supabase
      .from('smart_baskets')
      .update({ status: 'skipped' })
      .eq('household_id', household.id)
      .in('status', ['draft', 'awaiting_approval'])
      .select('id');

    // Shift next_due_at forward by vacationDays for unpaused essentials
    const { data: essentials } = await supabase
      .from('household_essentials')
      .select('id, next_due_at')
      .eq('household_id', household.id)
      .eq('is_paused', false);

    for (const ess of essentials ?? []) {
      const shifted = new Date(new Date(ess.next_due_at).getTime() + vacationDays * 86_400_000).toISOString();
      await supabase
        .from('household_essentials')
        .update({ next_due_at: shifted })
        .eq('id', ess.id);
    }

    return {
      scope: 'household_vacation',
      vacation_active: true,
      start_date: input.start_date,
      end_date: input.end_date,
      vacation_days_shifted: vacationDays,
      skipped_baskets_count: skippedBaskets?.length ?? 0,
    };
  }
}
