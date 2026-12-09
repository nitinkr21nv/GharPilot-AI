import {
  ExtractedPreferencesSchema,
  deterministicParsePreferences,
  type ExtractedPreferences,
} from '../domain/nl-parser.js';

export type AIInferenceSource =
  | 'hf_inference'
  | 'browser_onnx'
  | 'deterministic_fallback';

/**
 * Provider-independent AI layer.
 * - Requires ZERO paid APIs (no Gemini, OpenAI, or Claude keys).
 * - Optionally calls Hugging Face Inference Router only if HF_API_TOKEN is explicitly provided.
 * - Always validates structured output via Zod and falls back deterministically (EN/HI).
 */
export async function extractPreferencesWithAI(promptText: string): Promise<{
  source: AIInferenceSource;
  model: string;
  preferences: ExtractedPreferences;
}> {
  const hfToken = process.env.HF_API_TOKEN;
  const hfModel = process.env.HF_MODEL_ID || 'Qwen/Qwen2.5-1.5B-Instruct';

  if (!hfToken) {
    return {
      source: 'deterministic_fallback',
      model: 'bilingual-rule-parser-v1',
      preferences: deterministicParsePreferences(promptText),
    };
  }

  try {
    const response = await fetch('https://router.huggingface.co/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${hfToken}`,
        'Content-Type': 'application/json',
      },
      signal: AbortSignal.timeout(8000),
      body: JSON.stringify({
        model: hfModel,
        temperature: 0.1,
        max_tokens: 220,
        messages: [
          {
            role: 'system',
            content:
              'Extract household grocery preferences from English or Hindi input into strict JSON with optional keys: ' +
              'member_count (1-20), dietary_preferences (vegetarian|vegan|organic|gluten-free|high-protein|low-sugar), ' +
              'monthly_budget_inr (number), cadence (daily|twice_weekly|weekly|biweekly|monthly), staple_keywords (string[]). Output JSON only.',
          },
          {
            role: 'user',
            content: promptText.slice(0, 1000),
          },
        ],
      }),
    });

    if (!response.ok) {
      return {
        source: 'deterministic_fallback',
        model: 'bilingual-rule-parser-v1',
        preferences: deterministicParsePreferences(promptText),
      };
    }

    const payload = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const raw = payload.choices?.[0]?.message?.content?.trim();
    if (!raw) {
      return {
        source: 'deterministic_fallback',
        model: 'bilingual-rule-parser-v1',
        preferences: deterministicParsePreferences(promptText),
      };
    }

    const jsonMatch = raw.match(/\{[\s\S]*\}/);
    const parsed = ExtractedPreferencesSchema.safeParse(JSON.parse(jsonMatch ? jsonMatch[0] : raw));
    if (!parsed.success) {
      return {
        source: 'deterministic_fallback',
        model: 'bilingual-rule-parser-v1',
        preferences: deterministicParsePreferences(promptText),
      };
    }

    return {
      source: 'hf_inference',
      model: hfModel,
      preferences: parsed.data,
    };
  } catch {
    return {
      source: 'deterministic_fallback',
      model: 'bilingual-rule-parser-v1',
      preferences: deterministicParsePreferences(promptText),
    };
  }
}

export async function summarizeSpendingWithAI(summaryData: {
  monthlyBudgetInr: string;
  spentInr: string;
  remainingInr: string;
  topCategories: Array<{ category: string; spentInr: string }>;
  savingsInr: string;
}): Promise<{ source: AIInferenceSource; model: string; narrative: string }> {
  const topCat = summaryData.topCategories[0];
  const catNote = topCat
    ? ` Top spend category is ${topCat.category} (${topCat.spentInr}).`
    : '';
  const fallbackNarrative = `You have spent ${summaryData.spentInr} out of your ${summaryData.monthlyBudgetInr} monthly grocery budget, leaving ${summaryData.remainingInr} remaining (with ${summaryData.savingsInr} saved via smart substitutions).${catNote}`;

  const hfToken = process.env.HF_API_TOKEN;
  const hfModel = process.env.HF_MODEL_ID || 'Qwen/Qwen2.5-1.5B-Instruct';
  if (!hfToken) {
    return {
      source: 'deterministic_fallback',
      model: 'bilingual-rule-summarizer-v1',
      narrative: fallbackNarrative,
    };
  }

  try {
    const response = await fetch('https://router.huggingface.co/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${hfToken}`,
        'Content-Type': 'application/json',
      },
      signal: AbortSignal.timeout(7000),
      body: JSON.stringify({
        model: hfModel,
        temperature: 0.25,
        max_tokens: 140,
        messages: [
          {
            role: 'system',
            content:
              'Write a concise 2-sentence household grocery spending insight using ONLY the exact verified INR amounts provided. Never invent numbers.',
          },
          {
            role: 'user',
            content: JSON.stringify(summaryData),
          },
        ],
      }),
    });

    if (!response.ok) {
      return {
        source: 'deterministic_fallback',
        model: 'bilingual-rule-summarizer-v1',
        narrative: fallbackNarrative,
      };
    }

    const payload = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = payload.choices?.[0]?.message?.content?.trim();
    return text
      ? { source: 'hf_inference', model: hfModel, narrative: text }
      : {
          source: 'deterministic_fallback',
          model: 'bilingual-rule-summarizer-v1',
          narrative: fallbackNarrative,
        };
  } catch {
    return {
      source: 'deterministic_fallback',
      model: 'bilingual-rule-summarizer-v1',
      narrative: fallbackNarrative,
    };
  }
}
