import type {
  ConsumptionEstimate,
  EssentialPriority,
  EssentialRecord,
  StockSignal,
} from './types.js';

const MS_PER_DAY = 86_400_000;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Sub-linear family-size scaling relative to a 2-person baseline household.
 */
export function baselineCycleDays(baseCycleDays: number, memberCount: number): number {
  const safeMembers = Math.max(1, memberCount);
  const scaled = baseCycleDays * Math.pow(2 / safeMembers, 0.65);
  return round2(clamp(scaled, 2, 120));
}

/**
 * Exponential moving average calibration from confirmed order intervals.
 */
export function updateEmaCycleDays(currentEmaDays: number, observedIntervalDays: number): number {
  const clampedObserved = clamp(observedIntervalDays, 1, 180);
  const next = 0.7 * currentEmaDays + 0.3 * clampedObserved;
  return round2(clamp(next, 1, 180));
}

/**
 * Rescales EMA cycle proportionally when household member count changes.
 */
export function rescaleCycleOnMemberChange(
  currentEmaDays: number,
  oldMemberCount: number,
  newMemberCount: number
): number {
  const safeOld = Math.max(1, oldMemberCount);
  const safeNew = Math.max(1, newMemberCount);
  if (safeOld === safeNew) {
    return round2(clamp(currentEmaDays, 2, 120));
  }
  const rescaled = currentEmaDays * Math.pow(safeOld / safeNew, 0.65);
  return round2(clamp(rescaled, 2, 120));
}

/**
 * Applies 1-tap user pantry feedback ("finished early" vs "still plenty").
 */
export function applyStockSignalAdjustment(
  currentEmaDays: number,
  currentDueAt: Date,
  signal: StockSignal,
  now: Date = new Date()
): { emaCycleDays: number; nextDueAt: Date } {
  if (signal === 'low') {
    const remainingMs = Math.max(0, currentDueAt.getTime() - now.getTime());
    const nextDueAt = new Date(now.getTime() + Math.round(remainingMs * 0.5));
    const emaCycleDays = round2(clamp(currentEmaDays * 0.85, 2, 180));
    return { emaCycleDays, nextDueAt };
  }
  if (signal === 'plenty') {
    const bonusMs = Math.round(currentEmaDays * 0.5 * MS_PER_DAY);
    const baseTime = Math.max(now.getTime(), currentDueAt.getTime());
    const nextDueAt = new Date(baseTime + bonusMs);
    const emaCycleDays = round2(clamp(currentEmaDays * 1.15, 2, 180));
    return { emaCycleDays, nextDueAt };
  }
  return { emaCycleDays: round2(currentEmaDays), nextDueAt: currentDueAt };
}

/**
 * Scales default quantity by delivery cadence vs item burn cycle, clamped to [1, 10].
 */
export function computeRecommendedQty(
  defaultQty: number,
  cadenceDays: number,
  emaCycleDays: number
): number {
  const safeEma = Math.max(1, emaCycleDays);
  const multiplier = Math.max(1, cadenceDays / safeEma);
  return clamp(Math.round(defaultQty * multiplier), 1, 10);
}

function priorityWeight(priority: EssentialPriority): number {
  switch (priority) {
    case 'must_have':
      return 3;
    case 'flexible':
      return 2;
    case 'optional':
      return 1;
  }
}

export function isDateInVacation(
  targetDate: Date,
  vacationStart: string | null | undefined,
  vacationEnd: string | null | undefined
): boolean {
  if (!vacationStart || !vacationEnd) return false;
  const isoDay = targetDate.toISOString().slice(0, 10);
  return isoDay >= vacationStart && isoDay <= vacationEnd;
}

/**
 * Computes deterministic consumption estimates across configured household essentials.
 */
export function estimateEssentialNeeds(
  essentials: EssentialRecord[],
  options: {
    now?: Date;
    lookaheadDays?: number;
    cadenceDays?: number;
    includeAll?: boolean;
  } = {}
): ConsumptionEstimate[] {
  const now = options.now ?? new Date();
  const lookaheadDays = options.lookaheadDays ?? 3;
  const cadenceDays = options.cadenceDays ?? 7;

  const estimates: ConsumptionEstimate[] = [];

  for (const item of essentials) {
    if (item.is_paused) continue;

    const dueMs = new Date(item.next_due_at).getTime();
    const daysRemaining = Math.ceil((dueMs - now.getTime()) / MS_PER_DAY);
    const status: ConsumptionEstimate['status'] =
      daysRemaining < 0 ? 'overdue' : daysRemaining <= lookaheadDays ? 'due_soon' : 'stocked';

    if (!options.includeAll && status === 'stocked') {
      continue;
    }

    const recommendedQty = computeRecommendedQty(
      item.default_qty,
      cadenceDays,
      Number(item.ema_cycle_days)
    );
    const overdueBoost = 1 + Math.max(0, -daysRemaining) * 0.25;
    const urgencyScore = round2(priorityWeight(item.priority) * overdueBoost);

    const reason =
      status === 'overdue'
        ? `Overdue by ${Math.abs(daysRemaining)} day(s) based on ${item.ema_cycle_days}d cycle`
        : status === 'due_soon'
          ? `Due in ${daysRemaining} day(s) (within ${lookaheadDays}d replenishment window)`
          : `Stocked (~${daysRemaining} days remaining on ${item.ema_cycle_days}d cycle)`;

    estimates.push({
      essentialId: item.id,
      canonicalName: item.canonical_name,
      category: item.category,
      substituteGroup: item.substitute_group,
      preferredProductId: item.preferred_product_id,
      priority: item.priority,
      emaCycleDays: Number(item.ema_cycle_days),
      daysRemaining,
      recommendedQty,
      urgencyScore,
      status,
      reason,
    });
  }

  return estimates.sort((a, b) => b.urgencyScore - a.urgencyScore || a.daysRemaining - b.daysRemaining);
}
