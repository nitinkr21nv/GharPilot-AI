import { z } from 'zod';

export const ExtractedPreferencesSchema = z.object({
  member_count: z.number().int().min(1).max(20).optional(),
  dietary_preferences: z.array(z.string().trim().min(1).max(40)).max(10).optional(),
  monthly_budget_inr: z.number().positive().max(500000).optional(),
  cadence: z.enum(['daily', 'twice_weekly', 'weekly', 'biweekly', 'monthly']).optional(),
  staple_keywords: z.array(z.string().trim().min(1).max(60)).max(20).optional(),
});

export type ExtractedPreferences = z.infer<typeof ExtractedPreferencesSchema>;

export type HouseholdIntent =
  | 'generate_basket'
  | 'optimize_budget'
  | 'check_budget'
  | 'pause_vacation'
  | 'track_order'
  | 'search_catalogue'
  | 'update_preferences'
  | 'general_help';

const BILINGUAL_STAPLE_MAP: Array<{ patterns: RegExp[]; canonical: string }> = [
  { patterns: [/\batta\b/i, /\bgehu\b/i, /\bwheat\b/i, /आटा/, /गेहूं/], canonical: 'Atta' },
  { patterns: [/\brice\b/i, /\bchawal\b/i, /\bsona masoori\b/i, /चावल/], canonical: 'Rice' },
  { patterns: [/\btoor\b/i, /\barhar\b/i, /\bdal\b/i, /दाल/, /तूर/], canonical: 'Toor Dal' },
  { patterns: [/\bmoong\b/i, /मूंग/], canonical: 'Moong Dal' },
  { patterns: [/\bmilk\b/i, /\bdoodh\b/i, /\bdudh\b/i, /दूध/], canonical: 'Milk' },
  { patterns: [/\bcurd\b/i, /\bdahi\b/i, /दही/], canonical: 'Curd' },
  { patterns: [/\bpaneer\b/i, /पनीर/], canonical: 'Paneer' },
  { patterns: [/\bghee\b/i, /घी/], canonical: 'Ghee' },
  { patterns: [/\boil\b/i, /\btel\b/i, /\bmustard\b/i, /तेल/], canonical: 'Oil' },
  { patterns: [/\btea\b/i, /\bchai\b/i, /चाय/], canonical: 'Tea' },
  { patterns: [/\bcoffee\b/i, /कॉफी/], canonical: 'Coffee' },
  { patterns: [/\boats\b/i, /ओट्स/], canonical: 'Oats' },
  { patterns: [/\bdishwash\b/i, /\bbartan\b/i, /बर्तन/], canonical: 'Dishwash' },
];

const HINDI_NUMBER_WORDS: Record<string, number> = {
  ek: 1,
  one: 1,
  do: 2,
  two: 2,
  teen: 3,
  three: 3,
  chaar: 4,
  char: 4,
  four: 4,
  paanch: 5,
  panch: 5,
  five: 5,
  chhah: 6,
  six: 6,
};

/**
 * Deterministic bilingual (English + Hindi/Hinglish) household preference extractor.
 */
export function deterministicParsePreferences(text: string): ExtractedPreferences {
  const normalized = text.trim();
  const lower = normalized.toLowerCase();

  let memberCount: number | undefined;
  const digitMemberMatch = lower.match(
    /(\d+)\s*(?:people|members|persons|family|adults|log|logon|sadasya|सदस्य|लोग)/i
  );
  if (digitMemberMatch) {
    memberCount = Math.min(20, Math.max(1, Number(digitMemberMatch[1])));
  } else {
    for (const [word, num] of Object.entries(HINDI_NUMBER_WORDS)) {
      if (new RegExp(`\\b${word}\\s+(?:people|members|log|logon|sadasya|family)\\b`, 'i').test(lower)) {
        memberCount = num;
        break;
      }
    }
  }

  let monthlyBudgetInr: number | undefined;
  const hazarMatch = lower.match(/(\d+(?:\.\d+)?)\s*(?:hazar|hazaar|k)\b/i);
  const budgetMatch = lower.match(/(?:(?:\b(?:rs\.?|inr|budget|rupaye|rupees))|₹)\s*(\d[\d,]*)/i);
  if (budgetMatch) {
    const val = Number(budgetMatch[1].replace(/,/g, ''));
    if (Number.isFinite(val) && val > 0) monthlyBudgetInr = val;
  } else if (hazarMatch) {
    const val = Math.round(Number(hazarMatch[1]) * 1000);
    if (Number.isFinite(val) && val > 0) monthlyBudgetInr = val;
  }

  const dietarySet = new Set<string>();
  if (/\b(?:vegetarian|veg|shakahari|शाकाहारी)\b/i.test(normalized)) dietarySet.add('vegetarian');
  if (/\bvegan\b/i.test(lower)) dietarySet.add('vegan');
  if (/\borganic|jaivik|जैविक\b/i.test(normalized)) dietarySet.add('organic');
  if (/\bgluten[- ]?free\b/i.test(lower)) dietarySet.add('gluten-free');
  if (/\bhigh[- ]?protein|protein\b/i.test(lower)) dietarySet.add('high-protein');
  if (/\blow[- ]?sugar|diabetic|sugar[- ]?free|kam cheeni|कम चीनी\b/i.test(normalized)) {
    dietarySet.add('low-sugar');
  }

  let cadence: ExtractedPreferences['cadence'] = 'weekly';
  if (/\b(?:daily|roz|rozana|हर दिन|रोज)\b/i.test(normalized)) {
    cadence = 'daily';
  } else if (/\b(?:twice[- ]weekly|do baar)\b/i.test(lower)) {
    cadence = 'twice_weekly';
  } else if (/\b(?:biweekly|fortnight|15 din|do hafte)\b/i.test(lower)) {
    cadence = 'biweekly';
  } else if (/\b(?:monthly|mahine|हर महीने)\b/i.test(normalized)) {
    cadence = 'monthly';
  }

  const staples: string[] = [];
  for (const item of BILINGUAL_STAPLE_MAP) {
    if (item.patterns.some((p) => p.test(normalized))) {
      staples.push(item.canonical);
    }
  }

  return {
    member_count: memberCount,
    monthly_budget_inr: monthlyBudgetInr,
    dietary_preferences: dietarySet.size > 0 ? Array.from(dietarySet) : undefined,
    cadence,
    staple_keywords: staples.length > 0 ? staples : undefined,
  };
}

/**
 * Deterministic bilingual intent classifier for the household assistant.
 */
export function detectHouseholdIntent(message: string): {
  intent: HouseholdIntent;
  budgetCapInr?: number;
  searchQuery?: string;
} {
  const lower = message.toLowerCase();
  const parsed = deterministicParsePreferences(message);

  if (/\b(?:vacation|pause|skip|chhutti|chutti|ruk|band)\b/i.test(lower)) {
    return { intent: 'pause_vacation' };
  }
  if (/\b(?:track|order status|delivery|kahan|status)\b/i.test(lower)) {
    return { intent: 'track_order' };
  }
  if (/\b(?:optimize|save|reduce|sasta|kam karo|within budget|under)\b/i.test(lower) && /\b(?:basket|cart|tokri)\b/i.test(lower)) {
    return { intent: 'optimize_budget', budgetCapInr: parsed.monthly_budget_inr };
  }
  if (/\b(?:basket|cart|tokri|generate|replenish|mangwana|order banana|kya chahiye)\b/i.test(lower)) {
    return { intent: 'generate_basket', budgetCapInr: parsed.monthly_budget_inr };
  }
  if (/\b(?:budget|remaining|spent|kharch|kitna bacha|insights)\b/i.test(lower)) {
    return { intent: 'check_budget' };
  }
  if (/\b(?:search|find|price|rate|available|stock|kya hai|dikhao)\b/i.test(lower) || (parsed.staple_keywords && parsed.staple_keywords.length > 0)) {
    return {
      intent: 'search_catalogue',
      searchQuery: parsed.staple_keywords?.[0] ?? message.trim().slice(0, 60),
    };
  }
  if (parsed.member_count || parsed.monthly_budget_inr || parsed.dietary_preferences) {
    return { intent: 'update_preferences' };
  }
  return { intent: 'general_help' };
}
