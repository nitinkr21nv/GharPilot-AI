import {
  Module,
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
import { summarizeSpendingWithAI } from '../../common/ai.js';
import { formatPaiseToInr } from '../../domain/budget-optimizer.js';

const budgetQuerySchema = z.object({
  household_id: z.string().uuid().optional(),
});

export class InsightsTools {
  @Tool({
    name: 'get_remaining_budget',
    description:
      'Compute exact monthly grocery budget cap, net spent, refunds, remaining INR balance, and safe cycle cap from budget_ledger.',
    inputSchema: budgetQuerySchema,
  })
  @Widget('budget-meter')
  @UseGuards(HouseholdAuthGuard)
  @UseInterceptors(AuditLoggingInterceptor)
  async getRemainingBudget(input: z.infer<typeof budgetQuerySchema>, ctx: ExecutionContext) {
    const { supabase, household } = await resolveOwnedHousehold(ctx, input.household_id);
    const budget = await getMonthlyBudgetSummary(supabase, household);

    const utilizationPct =
      budget.monthlyCapPaise > 0
        ? Math.min(100, Math.round((budget.netSpentPaise / budget.monthlyCapPaise) * 100))
        : 0;

    return {
      household_id: household.id,
      household_name: household.name,
      month_key: budget.monthKey,
      monthly_cap_paise: budget.monthlyCapPaise,
      monthly_cap_inr: formatPaiseToInr(budget.monthlyCapPaise),
      net_spent_paise: budget.netSpentPaise,
      net_spent_inr: formatPaiseToInr(budget.netSpentPaise),
      refunds_paise: budget.refundsPaise,
      refunds_inr: formatPaiseToInr(budget.refundsPaise),
      remaining_monthly_paise: budget.remainingMonthlyPaise,
      remaining_monthly_inr: formatPaiseToInr(budget.remainingMonthlyPaise),
      effective_cap_paise: budget.effectiveCycleCapPaise,
      effective_cap_inr: formatPaiseToInr(budget.effectiveCycleCapPaise),
      utilization_percent: utilizationPct,
    };
  }

  @Tool({
    name: 'get_spending_insights',
    description:
      'Aggregate household spending by category, substitution savings, and optional open-weight AI narrative summary grounded strictly in verified ledger figures.',
    inputSchema: budgetQuerySchema,
    taskSupport: 'optional',
  })
  @Widget('budget-meter')
  @UseGuards(HouseholdAuthGuard)
  @UseInterceptors(AuditLoggingInterceptor)
  async getSpendingInsights(input: z.infer<typeof budgetQuerySchema>, ctx: ExecutionContext) {
    const { supabase, household } = await resolveOwnedHousehold(ctx, input.household_id);
    const budget = await getMonthlyBudgetSummary(supabase, household);

    const { data: orderItems } = await supabase
      .from('order_items')
      .select(
        'line_total_paise, fulfillment_status, merchant_products(category), orders!inner(household_id, status)'
      )
      .eq('orders.household_id', household.id)
      .not('orders.status', 'in', '("rejected","cancelled")');

    const categoryTotals = new Map<string, number>();
    for (const row of orderItems ?? []) {
      if (row.fulfillment_status === 'unavailable') continue;
      const prod = row.merchant_products as unknown as { category?: string } | null;
      const cat = prod?.category ?? 'Other Essentials';
      categoryTotals.set(cat, (categoryTotals.get(cat) ?? 0) + Number(row.line_total_paise));
    }

    const { data: baskets } = await supabase
      .from('smart_baskets')
      .select('estimated_savings_paise')
      .eq('household_id', household.id)
      .eq('status', 'converted_to_order');

    const totalSavingsPaise = (baskets ?? []).reduce(
      (sum, b) => sum + Number(b.estimated_savings_paise ?? 0),
      0
    );

    const categoryBreakdown = Array.from(categoryTotals.entries())
      .map(([category, paise]) => ({
        category,
        spent_paise: paise,
        spent_inr: formatPaiseToInr(paise),
      }))
      .sort((a, b) => b.spent_paise - a.spent_paise);

    const aiSummary = await summarizeSpendingWithAI({
      monthlyBudgetInr: formatPaiseToInr(budget.monthlyCapPaise),
      spentInr: formatPaiseToInr(budget.netSpentPaise),
      remainingInr: formatPaiseToInr(budget.remainingMonthlyPaise),
      topCategories: categoryBreakdown.slice(0, 3).map((c) => ({
        category: c.category,
        spentInr: c.spent_inr,
      })),
      savingsInr: formatPaiseToInr(totalSavingsPaise),
    });

    return {
      household_id: household.id,
      month_key: budget.monthKey,
      monthly_cap_paise: budget.monthlyCapPaise,
      monthly_cap_inr: formatPaiseToInr(budget.monthlyCapPaise),
      net_spent_paise: budget.netSpentPaise,
      net_spent_inr: formatPaiseToInr(budget.netSpentPaise),
      remaining_monthly_paise: budget.remainingMonthlyPaise,
      remaining_monthly_inr: formatPaiseToInr(budget.remainingMonthlyPaise),
      estimated_savings_paise: totalSavingsPaise,
      estimated_savings_inr: formatPaiseToInr(totalSavingsPaise),
      category_breakdown: categoryBreakdown,
      narrative: aiSummary.narrative,
      narrative_source: aiSummary.source,
    };
  }
}

@Module({
  name: 'insights',
  description: 'Deterministic monthly budget tracking and spending insights',
  controllers: [InsightsTools],
})
export class InsightsModule {}
