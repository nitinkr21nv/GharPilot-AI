import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { detectHouseholdIntent, deterministicParsePreferences } from '@/domain/nl-parser';
import { estimateEssentialNeeds } from '@/domain/consumption';
import { formatPaiseToInr } from '@/domain/budget-optimizer';
import { generateSmartBasketForHousehold, getMonthlyLedgerSummary } from '@/lib/household-server';
import type { EssentialRecord } from '@/domain/types';

const AssistantRequestSchema = z.object({
  message: z.string().trim().min(1).max(1000),
});

export async function POST(request: NextRequest) {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: { code: 'ERR_UNAUTHORIZED', message: 'Not authenticated' } }, { status: 401 });
  }

  const parsed = AssistantRequestSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: { code: 'ERR_VALIDATION', message: parsed.error.message } }, { status: 400 });
  }

  const message = parsed.data.message;
  const lower = message.toLowerCase();
  const { data: household } = await supabase
    .from('households')
    .select('*')
    .eq('owner_id', user.id)
    .limit(1)
    .maybeSingle();

  if (!household) {
    return NextResponse.json({
      intent: 'general_help',
      toolExecuted: 'get_household_profile',
      source: 'deterministic_engine',
      reply: 'Please complete your household setup first so I can personalize baskets, pantry burn-rate signals, and budget caps.',
      suggestedAction: { type: 'navigate', href: '/onboarding', label: 'Open Household Setup' },
    });
  }

  const prefs = deterministicParsePreferences(message);
  const merchantId = household.default_merchant_id ?? '11111111-1111-4111-8111-111111111111';

  // 1. Explain substitution rationale from actual active basket
  if (/(?:why|explain|reason).*(?:substitut|swap|recommend|pick)/i.test(lower)) {
    const { data: basket } = await supabase
      .from('smart_baskets')
      .select('*, smart_basket_items(*, merchant_products(name, brand, unit_label))')
      .eq('household_id', household.id)
      .in('status', ['draft', 'awaiting_approval', 'approved'])
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    const notes = Array.isArray(basket?.optimization_notes) ? basket.optimization_notes : [];
    const swaps = (basket?.smart_basket_items ?? []).filter((i: { was_substituted?: boolean }) => i.was_substituted);

    if (!basket) {
      return NextResponse.json({
        intent: 'explain_substitution',
        toolExecuted: 'optimize_basket_budget',
        source: 'deterministic_engine',
        reply: 'You do not have an active Smart Basket yet. Generate a basket first and I will explain every deterministic substitution and unit-price savings.',
        suggestedAction: { type: 'generate_basket', label: 'Generate Smart Basket' },
      });
    }

    const summaryLines =
      notes.length > 0
        ? notes.map((n: { message?: string }) => n.message).join(' ')
        : swaps.length > 0
        ? `Substituted ${swaps.length} item(s) to save ${formatPaiseToInr(Number(basket.estimated_savings_paise))} while keeping must-have essentials protected.`
        : `All ${basket.smart_basket_items?.length ?? 0} selected items fit cleanly under your ${formatPaiseToInr(Number(basket.budget_cap_paise))} cycle cap without needing brand or pack substitutions.`;

    return NextResponse.json({
      intent: 'explain_substitution',
      toolExecuted: 'optimize_basket_budget',
      source: 'deterministic_engine',
      data: { notes, total_paise: basket.total_paise, savings_paise: basket.estimated_savings_paise },
      reply: summaryLines,
    });
  }

  // 2. Savings opportunities across household staples & store catalog
  if (/(?:where.*save|save money|cheaper|savings|sasta)/i.test(lower) && !/\b(?:basket|cart|tokri)\b/i.test(lower)) {
    const [{ data: essentials }, { data: products }] = await Promise.all([
      supabase
        .from('household_essentials')
        .select('id, canonical_name, preferred_product_id, substitute_group')
        .eq('household_id', household.id),
      supabase
        .from('merchant_products')
        .select('id, name, brand, unit_label, selling_price_paise, substitute_group, is_available, stock_qty')
        .eq('merchant_id', merchantId)
        .eq('is_available', true)
        .gt('stock_qty', 0),
    ]);

    const byId = new Map((products ?? []).map((p) => [p.id, p]));
    const tips: string[] = [];
    for (const ess of essentials ?? []) {
      const current = ess.preferred_product_id ? byId.get(ess.preferred_product_id) : null;
      if (!current || !current.substitute_group) continue;
      const cheaper = (products ?? [])
        .filter((p) => p.id !== current.id && p.substitute_group === current.substitute_group && p.selling_price_paise < current.selling_price_paise)
        .sort((a, b) => a.selling_price_paise - b.selling_price_paise)[0];
      if (cheaper) {
        const diff = current.selling_price_paise - cheaper.selling_price_paise;
        tips.push(`Swap ${current.brand} ${current.name} (${formatPaiseToInr(current.selling_price_paise)}) -> ${cheaper.brand} ${cheaper.name} (${formatPaiseToInr(cheaper.selling_price_paise)}) to save ${formatPaiseToInr(diff)} per pack`);
      }
    }

    return NextResponse.json({
      intent: 'savings_audit',
      toolExecuted: 'search_merchant_catalogue',
      source: 'deterministic_engine',
      data: { tips },
      reply:
        tips.length > 0
          ? `Found ${tips.length} verified kirana substitution(s): ${tips.slice(0, 3).join('; ')}.`
          : 'Your current pantry selections are already the lowest-cost options in their substitution groups at your connected store.',
    });
  }

  // 3. Running low on an item -> calibrate_essential confirmation
  if (/(?:running low|finished|out of|khatam|kam ho gaya)/i.test(lower)) {
    const keyword = prefs.staple_keywords?.[0] ?? message.replace(/.*(?:low on|finished|out of)\s+/i, '').trim().slice(0, 40);
    const { data: essentials } = await supabase
      .from('household_essentials')
      .select('id, canonical_name, category')
      .eq('household_id', household.id);

    const match = (essentials ?? []).find((e) =>
      e.canonical_name.toLowerCase().includes(keyword.toLowerCase()) ||
      keyword.toLowerCase().includes(e.canonical_name.toLowerCase().split(' ')[0] ?? '')
    );

    if (match) {
      return NextResponse.json({
        intent: 'calibrate_low',
        toolExecuted: 'update_consumption_feedback',
        source: 'deterministic_engine',
        reply: `Matched "${match.canonical_name}" in your pantry. Confirm below to log a Low Stock signal—this halves remaining days and schedules it into your next Smart Basket.`,
        suggestedAction: {
          type: 'calibrate_essential',
          essentialId: match.id,
          signal: 'low',
          label: `Mark ${match.canonical_name} Low Stock`,
        },
      });
    }
  }

  // 4. Add staple to next basket
  if (/(?:\badd\b|include|jodo|dal do|chahiye)/i.test(lower) && prefs.staple_keywords && prefs.staple_keywords.length > 0) {
    const kw = prefs.staple_keywords[0];
    const safeKw = kw.replace(/[%_,()]/g, '');
    const { data: prod } = await supabase
      .from('merchant_products')
      .select('id, name, brand, unit_label, selling_price_paise')
      .eq('merchant_id', merchantId)
      .eq('is_available', true)
      .gt('stock_qty', 0)
      .or(`name.ilike.%${safeKw}%,category.ilike.%${safeKw}%`)
      .order('selling_price_paise', { ascending: true })
      .limit(1)
      .maybeSingle();

    if (prod) {
      return NextResponse.json({
        intent: 'add_item',
        toolExecuted: 'add_essential',
        source: 'deterministic_engine',
        reply: `Found ${prod.brand} ${prod.name} (${prod.unit_label}) at ${formatPaiseToInr(prod.selling_price_paise)}. Confirm below to mark it due now and add it to your Smart Basket.`,
        suggestedAction: {
          type: 'add_to_basket',
          productId: prod.id,
          label: `Add ${prod.name} (${formatPaiseToInr(prod.selling_price_paise)})`,
        },
      });
    }
  }

  // 5. Reduce monthly budget with explicit confirmation
  if (/(?:reduce|lower|cut|decrease|set|kam).*(?:budget|cap|kharch)/i.test(lower)) {
    const currentMonthlyInr = Math.round(Number(household.monthly_budget_paise) / 100);
    const targetMonthly =
      prefs.monthly_budget_inr && prefs.monthly_budget_inr >= 500
        ? prefs.monthly_budget_inr
        : Math.max(2000, Math.round(currentMonthlyInr * 0.85 / 100) * 100);

    return NextResponse.json({
      intent: 'reduce_budget',
      toolExecuted: 'update_household_preferences',
      source: 'deterministic_engine',
      reply: `Your current monthly cap is ${formatPaiseToInr(Number(household.monthly_budget_paise))}. Confirm below to update your monthly guardrail to ₹${targetMonthly.toLocaleString('en-IN')} (cycle cap ₹${Math.round(targetMonthly / 4).toLocaleString('en-IN')}).`,
      suggestedAction: {
        type: 'update_budget',
        monthlyBudgetInr: targetMonthly,
        cycleBudgetInr: Math.round(targetMonthly / 4),
        label: `Confirm Budget Cap ₹${targetMonthly.toLocaleString('en-IN')}/mo`,
      },
    });
  }

  const detected = detectHouseholdIntent(message);

  if (detected.intent === 'check_budget') {
    const ledger = await getMonthlyLedgerSummary(supabase, household);
    return NextResponse.json({
      intent: 'check_budget',
      toolExecuted: 'get_remaining_budget',
      source: 'deterministic_engine',
      data: ledger,
      reply: `For ${ledger.monthKey}, net spend is ${formatPaiseToInr(ledger.netSpentPaise)} of ${formatPaiseToInr(ledger.monthlyCapPaise)}. Remaining budget is ${formatPaiseToInr(ledger.remainingMonthlyPaise)} (cycle cap ${formatPaiseToInr(ledger.effectiveCycleCapPaise)}).`,
    });
  }

  if (detected.intent === 'generate_basket' || detected.intent === 'optimize_budget') {
    const res = await generateSmartBasketForHousehold({
      supabase,
      household,
      cycleBudgetOverridePaise: detected.budgetCapInr ? Math.round(detected.budgetCapInr * 100) : undefined,
      lookaheadDays: 3,
    });

    if ('errorCode' in res && res.errorCode) {
      return NextResponse.json({
        intent: detected.intent,
        toolExecuted: 'generate_smart_basket',
        source: 'deterministic_engine',
        reply: res.errorMessage,
      });
    }

    if (!res.basket) {
      return NextResponse.json({
        intent: detected.intent,
        toolExecuted: 'generate_smart_basket',
        source: 'deterministic_engine',
        reply: res.message,
      });
    }

    return NextResponse.json({
      intent: detected.intent,
      toolExecuted: 'generate_smart_basket + optimize_basket_budget',
      source: 'deterministic_engine',
      data: res,
      reply: `Prepared a ${res.items.length}-item Smart Basket totaling ${formatPaiseToInr(Number(res.basket.total_paise))} (cap ${formatPaiseToInr(Number(res.basket.budget_cap_paise))}, saved ${formatPaiseToInr(Number(res.basket.estimated_savings_paise))}). Review or approve it in Command Center.`,
      suggestedAction: { type: 'navigate', href: '/app', label: 'Review Smart Basket' },
    });
  }

  if (detected.intent === 'track_order') {
    const { data: latestOrder } = await supabase
      .from('orders')
      .select('order_number, status, total_paise, merchants(store_name)')
      .eq('household_id', household.id)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    return NextResponse.json({
      intent: 'track_order',
      toolExecuted: 'track_order',
      source: 'deterministic_engine',
      data: latestOrder,
      reply: latestOrder
        ? `Order ${latestOrder.order_number} (${formatPaiseToInr(Number(latestOrder.total_paise))}) is currently "${latestOrder.status.replace(/_/g, ' ')}".`
        : 'No simulated kirana orders have been placed yet.',
      suggestedAction: latestOrder ? { type: 'navigate', href: '/app/orders', label: 'Open Live Order Tracker' } : undefined,
    });
  }

  if (detected.intent === 'pause_vacation') {
    const startDate = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
    const endDate = new Date(Date.now() + 8 * 86_400_000).toISOString().slice(0, 10);
    return NextResponse.json({
      intent: 'pause_vacation',
      toolExecuted: 'pause_replenishment',
      source: 'deterministic_engine',
      reply: `Ready to pause deliveries from ${startDate} to ${endDate} (7 days) and shift pending cycles forward cleanly. Confirm below or customize exact dates in Schedule.`,
      suggestedAction: {
        type: 'set_vacation',
        startDate,
        endDate,
        label: `Confirm 7-Day Pause (${startDate} -> ${endDate})`,
      },
    });
  }

  if (detected.intent === 'search_catalogue' && detected.searchQuery) {
    const q = detected.searchQuery.replace(/[%_,()]/g, '');
    const { data: products } = await supabase
      .from('merchant_products')
      .select('id, name, brand, unit_label, selling_price_paise, stock_qty')
      .eq('merchant_id', merchantId)
      .eq('is_available', true)
      .gt('stock_qty', 0)
      .or(`name.ilike.%${q}%,brand.ilike.%${q}%,category.ilike.%${q}%`)
      .limit(5);

    return NextResponse.json({
      intent: 'search_catalogue',
      toolExecuted: 'search_merchant_catalogue',
      source: 'deterministic_engine',
      data: products ?? [],
      reply:
        products && products.length > 0
          ? `Found ${products.length} in-stock match(es): ${products.map((p) => `${p.brand} ${p.name} (${p.unit_label}) at ${formatPaiseToInr(p.selling_price_paise)}`).join(', ')}.`
          : `No in-stock matches found for "${detected.searchQuery}".`,
    });
  }

  if (detected.intent === 'update_preferences') {
    return NextResponse.json({
      intent: 'update_preferences',
      toolExecuted: 'parse_preferences',
      source: 'deterministic_engine',
      data: prefs,
      reply: `Extracted preferences (${prefs.member_count ? `${prefs.member_count} members` : 'current size'}${prefs.monthly_budget_inr ? `, ₹${prefs.monthly_budget_inr} budget` : ''}${prefs.dietary_preferences ? `, ${prefs.dietary_preferences.join(', ')}` : ''}).`,
      suggestedAction: { type: 'navigate', href: '/onboarding', label: 'Review Household Setup' },
    });
  }

  const { data: essentials } = await supabase
    .from('household_essentials')
    .select('*')
    .eq('household_id', household.id);
  const dueSoon = estimateEssentialNeeds((essentials ?? []) as EssentialRecord[], { lookaheadDays: 3 });

  return NextResponse.json({
    intent: 'general_help',
    toolExecuted: 'estimate_consumption',
    source: 'deterministic_engine',
    reply: `You have ${dueSoon.length} essential item(s) due within 3 days. Try asking: "We are running low on milk", "Show me where I can save money", or "Prepare my basket under ₹1,200".`,
  });
}
