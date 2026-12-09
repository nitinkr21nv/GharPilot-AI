'use client';

export interface ModelLoadProgress {
  status: 'idle' | 'loading' | 'ready' | 'error';
  progressPct: number;
  message: string;
  modelId: string;
}

type EmbedderFn = (text: string, opts?: Record<string, unknown>) => Promise<{ data: Float32Array }>;
type GeneratorFn = (
  messages: Array<{ role: string; content: string }>,
  opts?: Record<string, unknown>
) => Promise<Array<{ generated_text?: Array<{ content?: string }> | string }>>;

let cachedEmbedder: EmbedderFn | null = null;
let cachedGenerator: GeneratorFn | null = null;

export const SEMANTIC_MODEL_ID = 'Xenova/all-MiniLM-L6-v2';
export const INSTRUCT_MODEL_ID = 'onnx-community/Qwen2.5-0.5B-Instruct';

function cosineSimilarity(a: Float32Array, b: Float32Array): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom > 0 ? dot / denom : 0;
}

function forwardModelProgress(
  modelId: string,
  verb: string,
  onProgress?: (p: ModelLoadProgress) => void
) {
  return (info: unknown) => {
    if (info && typeof info === 'object' && 'progress' in info && typeof info.progress === 'number') {
      onProgress?.({
        status: 'loading',
        progressPct: Math.min(99, Math.round(info.progress)),
        message: `${verb} ${modelId} (${Math.round(info.progress)}%)`,
        modelId,
      });
    }
  };
}

export async function loadSemanticMatcher(
  onProgress?: (p: ModelLoadProgress) => void
): Promise<boolean> {
  if (cachedEmbedder) {
    onProgress?.({
      status: 'ready',
      progressPct: 100,
      message: 'Semantic matcher ready (all-MiniLM-L6-v2)',
      modelId: SEMANTIC_MODEL_ID,
    });
    return true;
  }

  try {
    onProgress?.({
      status: 'loading',
      progressPct: 10,
      message: 'Loading Xenova/all-MiniLM-L6-v2 (~23MB ONNX)...',
      modelId: SEMANTIC_MODEL_ID,
    });

    const { pipeline, env } = await import('@huggingface/transformers');
    env.allowLocalModels = false;

    const extractor = await pipeline('feature-extraction', SEMANTIC_MODEL_ID, {
      dtype: 'q8',
      progress_callback: forwardModelProgress(SEMANTIC_MODEL_ID, 'Downloading', onProgress),
    });

    cachedEmbedder = extractor as unknown as EmbedderFn;
    onProgress?.({
      status: 'ready',
      progressPct: 100,
      message: 'On-device semantic matcher active (all-MiniLM-L6-v2)',
      modelId: SEMANTIC_MODEL_ID,
    });
    return true;
  } catch (err) {
    onProgress?.({
      status: 'error',
      progressPct: 0,
      message: err instanceof Error ? err.message : 'Unable to load MiniLM ONNX model; using deterministic matcher',
      modelId: SEMANTIC_MODEL_ID,
    });
    return false;
  }
}

export async function rankProductsSemantically<
  T extends { id: string; name: string; brand: string; category: string; dietary_tags?: string[] }
>(
  query: string,
  products: T[]
): Promise<{ source: 'semantic_minilm' | 'deterministic_fallback'; matches: Array<T & { score: number }> }> {
  if (!cachedEmbedder) {
    const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
    const scored = products
      .map((p) => {
        const hay = `${p.name} ${p.brand} ${p.category} ${(p.dietary_tags ?? []).join(' ')}`.toLowerCase();
        const hits = terms.reduce((s, t) => s + (hay.includes(t) ? 1 : 0), 0);
        return { ...p, score: terms.length > 0 ? hits / terms.length : 0 };
      })
      .filter((p) => p.score > 0)
      .sort((a, b) => b.score - a.score);
    return { source: 'deterministic_fallback', matches: scored };
  }

  const qOut = await cachedEmbedder(query, { pooling: 'mean', normalize: true });
  const results: Array<T & { score: number }> = [];

  for (const p of products) {
    const desc = `${p.name} by ${p.brand} (${p.category}) ${(p.dietary_tags ?? []).join(' ')}`;
    const pOut = await cachedEmbedder(desc, { pooling: 'mean', normalize: true });
    const score = cosineSimilarity(qOut.data, pOut.data);
    results.push({ ...p, score: Math.round(score * 1000) / 1000 });
  }

  results.sort((a, b) => b.score - a.score);
  return { source: 'semantic_minilm', matches: results.slice(0, 6) };
}

export async function loadInstructModel(
  onProgress?: (p: ModelLoadProgress) => void
): Promise<boolean> {
  if (cachedGenerator) {
    onProgress?.({
      status: 'ready',
      progressPct: 100,
      message: 'On-device Qwen2.5-0.5B-Instruct ready',
      modelId: INSTRUCT_MODEL_ID,
    });
    return true;
  }

  try {
    onProgress?.({
      status: 'loading',
      progressPct: 5,
      message: 'Loading Qwen2.5-0.5B-Instruct ONNX (~350MB)...',
      modelId: INSTRUCT_MODEL_ID,
    });

    const { pipeline, env } = await import('@huggingface/transformers');
    env.allowLocalModels = false;

    const gen = await pipeline('text-generation', INSTRUCT_MODEL_ID, {
      dtype: 'q4',
      progress_callback: forwardModelProgress(INSTRUCT_MODEL_ID, 'Caching', onProgress),
    });

    cachedGenerator = gen as unknown as GeneratorFn;
    onProgress?.({
      status: 'ready',
      progressPct: 100,
      message: 'On-device Qwen2.5-0.5B-Instruct active',
      modelId: INSTRUCT_MODEL_ID,
    });
    return true;
  } catch (err) {
    onProgress?.({
      status: 'error',
      progressPct: 0,
      message:
        err instanceof Error
          ? err.message
          : 'On-device Qwen2.5-0.5B failed to load; deterministic assistant remains active.',
      modelId: INSTRUCT_MODEL_ID,
    });
    return false;
  }
}

export async function generateOnDeviceExplanation(
  userPrompt: string,
  verifiedContext: string
): Promise<{ source: 'on_device_qwen' | 'deterministic_fallback'; text: string }> {
  if (!cachedGenerator) {
    return {
      source: 'deterministic_fallback',
      text: verifiedContext,
    };
  }

  try {
    const output = await cachedGenerator(
      [
        {
          role: 'system',
          content:
            'You are GharPilot AI, a concise household grocery assistant. Summarize ONLY the verified facts below in 2 helpful sentences (English or Hindi matching the user). Do not invent prices or items.\nFacts: ' +
            verifiedContext,
        },
        { role: 'user', content: userPrompt.slice(0, 400) },
      ],
      { max_new_tokens: 96, do_sample: false }
    );

    const gen = output[0]?.generated_text;
    const reply = Array.isArray(gen) ? gen[gen.length - 1]?.content : typeof gen === 'string' ? gen : '';
    if (reply && reply.trim().length > 0) {
      return { source: 'on_device_qwen', text: reply.trim() };
    }
    return { source: 'deterministic_fallback', text: verifiedContext };
  } catch {
    return { source: 'deterministic_fallback', text: verifiedContext };
  }
}

