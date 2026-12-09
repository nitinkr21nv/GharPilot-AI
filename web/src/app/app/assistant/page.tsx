'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Bot, CheckCircle2, Copy, Cpu, Search, Send, Sparkles } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { ProductThumb } from '@/components/ProductThumb';
import { FeedbackBanner, StatusPill } from '@/components/ui';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import {
  generateOnDeviceExplanation,
  INSTRUCT_MODEL_ID,
  loadInstructModel,
  loadSemanticMatcher,
  rankProductsSemantically,
  SEMANTIC_MODEL_ID,
  type ModelLoadProgress,
} from '@/lib/browser-ai';
import { formatInr } from '@/lib/format';

interface SuggestedAction {
  type: 'calibrate_essential' | 'add_to_basket' | 'update_budget' | 'set_vacation' | 'generate_basket' | 'navigate';
  label: string;
  essentialId?: string;
  signal?: 'low' | 'plenty';
  productId?: string;
  monthlyBudgetInr?: number;
  cycleBudgetInr?: number;
  startDate?: string;
  endDate?: string;
  href?: string;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  source?: string;
  toolExecuted?: string;
  suggestedAction?: SuggestedAction;
  actionApplied?: string;
}

interface CatalogItem {
  id: string;
  name: string;
  brand: string;
  category: string;
  unit_label: string;
  selling_price_paise: number;
  dietary_tags?: string[];
}

const SOURCE_LABELS: Record<string, string> = {
  on_device_qwen: 'On-Device Qwen2.5-0.5B',
  deterministic_engine: 'GharPilot Grocery Engine',
  deterministic_fallback: 'GharPilot Grocery Engine',
  semantic_minilm: 'Smart Semantic Search',
};

const QUICK_PROMPTS = [
  'We are running low on milk',
  'Prepare my basket under ₹1,200',
  'Why did you recommend this substitution?',
  'Show me where I can save money',
  'Reduce my grocery budget to ₹10,000',
  'Kitna budget bacha hai?',
];

export default function AssistantPage() {
  const router = useRouter();
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Namaste. Ask in English or Hindi to check your budget ledger, mark staples low stock, explain basket substitutions, or prepare your next kirana basket.',
      source: 'deterministic_engine',
    },
  ]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [semanticQuery, setSemanticQuery] = useState('');
  const [semanticResults, setSemanticResults] = useState<Array<CatalogItem & { score: number }>>([]);
  const [semanticSource, setSemanticSource] = useState<string | null>(null);
  const [miniLmState, setMiniLmState] = useState<ModelLoadProgress>({
    status: 'idle',
    progressPct: 0,
    message: 'Optional smart product search (~23MB download)',
    modelId: SEMANTIC_MODEL_ID,
  });
  const [qwenState, setQwenState] = useState<ModelLoadProgress>({
    status: 'idle',
    progressPct: 0,
    message: 'Optional enhanced summaries (~350MB download)',
    modelId: INSTRUCT_MODEL_ID,
  });
  const [mcpCopied, setMcpCopied] = useState<'url' | 'token' | null>(null);

  const liveMcpSseUrl =
    process.env.NEXT_PUBLIC_MCP_SSE_URL ||
    'https://gharpilot-ai-6b18d82b-nitin-kumar-quadai.app.nitrocloud.ai/sse';

  const handleCopySessionBearer = async () => {
    const sb = createSupabaseBrowserClient();
    const { data } = await sb.auth.getSession();
    const token = data.session?.access_token;
    if (!token) {
      setActionError('Active session token unavailable; please sign in again.');
      return;
    }
    await navigator.clipboard.writeText(token);
    setMcpCopied('token');
    setTimeout(() => setMcpCopied(null), 2500);
  };

  useEffect(() => {
    fetch('/api/household')
      .then((r) => r.json())
      .then((d) => setCatalog(d.catalog ?? []))
      .catch(() => {});
  }, []);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const prompt = input.trim();
    if (!prompt || sending) return;
    setInput('');
    setActionError(null);
    setMessages((prev) => [...prev, { id: `u-${Date.now()}`, role: 'user', text: prompt }]);
    setSending(true);

    try {
      const res = await fetch('/api/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: prompt }),
      });
      const json = await res.json();
      const verifiedReply = json.reply ?? json.error?.message ?? 'Action completed.';

      let finalReply = verifiedReply;
      let finalSource = json.source ?? 'deterministic_engine';

      if (qwenState.status === 'ready') {
        const enhanced = await generateOnDeviceExplanation(prompt, verifiedReply);
        finalReply = enhanced.text;
        finalSource = enhanced.source;
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: finalReply,
          source: finalSource,
          toolExecuted: json.toolExecuted,
          suggestedAction: json.suggestedAction,
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const handleConfirmAction = async (msgId: string, act: SuggestedAction) => {
    setActionError(null);
    if (act.type === 'navigate' && act.href) {
      router.push(act.href);
      return;
    }

    setConfirmingId(msgId);
    try {
      let res: Response;
      if (act.type === 'calibrate_essential') {
        res = await fetch('/api/household', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'calibrate_essential',
            payload: { essential_id: act.essentialId, signal: act.signal ?? 'low' },
          }),
        });
      } else if (act.type === 'add_to_basket') {
        res = await fetch('/api/household', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'add_essential',
            payload: { product_id: act.productId, priority: 'flexible', due_now: true },
          }),
        });
      } else if (act.type === 'update_budget') {
        res = await fetch('/api/household', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'update_budget',
            payload: {
              monthly_budget_inr: act.monthlyBudgetInr,
              cycle_budget_inr: act.cycleBudgetInr,
            },
          }),
        });
      } else if (act.type === 'set_vacation') {
        res = await fetch('/api/household', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'set_vacation',
            payload: { start_date: act.startDate, end_date: act.endDate },
          }),
        });
      } else {
        res = await fetch('/api/basket', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'generate' }),
        });
      }

      const json = await res.json();
      if (!res.ok) {
        setActionError(json.error?.message ?? 'Action could not be completed');
        return;
      }

      setMessages((prev) =>
        prev.map((m) => (m.id === msgId ? { ...m, actionApplied: `Confirmed & saved: ${act.label}` } : m))
      );
    } finally {
      setConfirmingId(null);
    }
  };

  const handleSemanticSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!semanticQuery.trim() || catalog.length === 0) return;
    const res = await rankProductsSemantically(semanticQuery, catalog);
    setSemanticResults(res.matches);
    setSemanticSource(res.source);
  };

  return (
    <AppShell
      mode="consumer"
      title="Kitchen Assistant"
      subtitle="Ask in English or Hindi to check your budget, mark staples low stock, or prepare your next basket."
    >
      {actionError && <FeedbackBanner kind="error" message={actionError} />}

      <div className="mt-4 grid gap-6 lg:grid-cols-12">
        {/* Conversation Panel */}
        <section className="ledger-panel flex min-w-0 flex-col p-5 lg:col-span-7">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border)] pb-3">
            <span className="inline-flex items-center gap-2 text-sm font-semibold">
              <Bot className="h-4 w-4 text-[var(--color-primary)]" aria-hidden="true" />
              <span>Authorized Household Chat</span>
            </span>
            <StatusPill
              label={qwenState.status === 'ready' ? 'Enhanced Local Mode' : 'Instant Assistant Active'}
              tone={qwenState.status === 'ready' ? 'success' : 'neutral'}
            />
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto pr-1" style={{ maxHeight: 420 }}>
            {messages.map((m) => (
              <div
                key={m.id}
                className={`rounded-xl px-4 py-3 text-sm ${
                  m.role === 'user'
                    ? 'ml-8 bg-[#113D2F] text-white'
                    : 'mr-4 border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-foreground)]'
                }`}
              >
                <p className="leading-relaxed">{m.text}</p>

                {m.role === 'assistant' && m.suggestedAction && !m.actionApplied && (
                  <div className="mt-3">
                    <button
                      type="button"
                      disabled={confirmingId === m.id}
                      onClick={() => handleConfirmAction(m.id, m.suggestedAction!)}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[var(--color-primary)] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[var(--color-secondary)] disabled:opacity-60"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{confirmingId === m.id ? 'Applying...' : m.suggestedAction.label}</span>
                    </button>
                  </div>
                )}

                {m.actionApplied && (
                  <div className="mt-2 inline-flex items-center gap-1.5 rounded-md bg-[#E8F3EE] px-2.5 py-1 text-xs font-medium text-[#113D2F]">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{m.actionApplied}</span>
                  </div>
                )}

                {m.role === 'assistant' && m.source && (
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-[var(--color-muted-foreground)]">
                    <span>{SOURCE_LABELS[m.source] ?? m.source}</span>
                    {m.toolExecuted && <span>· Tool: {m.toolExecuted}</span>}
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="mt-4 flex flex-wrap gap-1.5 border-t border-[var(--color-border)] pt-3">
            {QUICK_PROMPTS.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => setInput(q)}
                className="rounded-full border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-1 text-xs font-medium hover:bg-[#EDF3EF]"
              >
                {q}
              </button>
            ))}
          </div>

          <form onSubmit={handleSend} className="mt-3 flex gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask in English or Hindi (e.g. 'We are running low on milk')..."
              aria-label="Ask household assistant"
              className="min-h-[44px] flex-1 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] px-3.5 py-2 text-sm"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[var(--color-primary)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--color-secondary)] disabled:opacity-60"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              <span>{sending ? 'Running...' : 'Send'}</span>
            </button>
          </form>
        </section>

        {/* Browser AI + Semantic Search Panel */}
        <aside className="min-w-0 space-y-6 lg:col-span-5">
          <div className="ledger-panel space-y-4 p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Cpu className="h-4 w-4 text-[var(--color-primary)]" aria-hidden="true" />
                <h2 className="font-[family-name:var(--font-display)] text-lg font-semibold">
                  On-Device AI Options
                </h2>
              </div>
              <StatusPill label="Free & Private" tone="success" />
            </div>
            <p className="text-xs leading-relaxed text-[var(--color-muted-foreground)]">
              Optionally download open-weight models into your browser cache. Everything works instantly even without downloading them.
            </p>

            {/* MiniLM */}
            <div className="ledger-row p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold">all-MiniLM-L6-v2 (Semantic Search)</div>
                  <div className="text-[11px] text-[var(--color-muted-foreground)]">{miniLmState.message}</div>
                </div>
                <button
                  type="button"
                  disabled={miniLmState.status === 'loading' || miniLmState.status === 'ready'}
                  onClick={() => loadSemanticMatcher(setMiniLmState)}
                  className="min-h-[34px] shrink-0 rounded-lg bg-[var(--color-primary)] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60"
                >
                  {miniLmState.status === 'ready'
                    ? 'Ready'
                    : miniLmState.status === 'loading'
                    ? `${miniLmState.progressPct}%`
                    : 'Load (~23MB)'}
                </button>
              </div>
              {miniLmState.status === 'loading' && (
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E5EAE4]">
                  <div className="h-full bg-[var(--color-primary)]" style={{ width: `${miniLmState.progressPct}%` }} />
                </div>
              )}
            </div>

            {/* Qwen2.5 */}
            <div className="ledger-row p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold">Qwen2.5-0.5B-Instruct (Reply Enhancer)</div>
                  <div className="text-[11px] text-[var(--color-muted-foreground)]">{qwenState.message}</div>
                </div>
                <button
                  type="button"
                  disabled={qwenState.status === 'loading' || qwenState.status === 'ready'}
                  onClick={() => loadInstructModel(setQwenState)}
                  className="min-h-[34px] shrink-0 rounded-lg border border-[var(--color-border)] bg-white px-3 py-1.5 text-xs font-semibold disabled:opacity-60"
                >
                  {qwenState.status === 'ready'
                    ? 'Ready'
                    : qwenState.status === 'loading'
                    ? `${qwenState.progressPct}%`
                    : 'Load (~350MB)'}
                </button>
              </div>
              {qwenState.status === 'loading' && (
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E5EAE4]">
                  <div className="h-full bg-[#C87A19]" style={{ width: `${qwenState.progressPct}%` }} />
                </div>
              )}
            </div>
          </div>

          <div className="ledger-panel space-y-3 p-5">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#8F4F08]" aria-hidden="true" />
              <h2 className="font-[family-name:var(--font-display)] text-lg font-semibold">
                Semantic Kirana Finder
              </h2>
            </div>
            <form onSubmit={handleSemanticSearch} className="flex gap-2">
              <input
                type="text"
                value={semanticQuery}
                onChange={(e) => setSemanticQuery(e.target.value)}
                placeholder="e.g. 'high protein breakfast' or 'roti flour'"
                aria-label="Semantic product search"
                className="min-h-[40px] flex-1 rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-1.5 text-xs"
              />
              <button
                type="submit"
                className="inline-flex min-h-[40px] items-center gap-1 rounded-lg bg-[var(--color-primary)] px-3.5 py-1.5 text-xs font-semibold text-white"
              >
                <Search className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Match</span>
              </button>
            </form>
            {semanticSource && (
              <div className="text-[11px] text-[var(--color-muted-foreground)]">
                Engine: <strong className="text-[var(--color-foreground)]">{SOURCE_LABELS[semanticSource] ?? semanticSource}</strong>
              </div>
            )}
            <div className="space-y-2">
              {semanticResults.map((item) => (
                <div key={item.id} className="ledger-row flex items-center justify-between gap-2 p-2.5 text-xs">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <ProductThumb name={item.name} category={item.category} size="sm" />
                    <div className="min-w-0">
                      <div className="truncate font-semibold">{item.name}</div>
                      <div className="text-[var(--color-muted-foreground)]">
                        {item.brand} · {item.unit_label}
                      </div>
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="tabular-ledger font-bold text-[var(--color-primary)]">
                      {formatInr(item.selling_price_paise)}
                    </div>
                    <div className="tabular-ledger text-[10px] text-[var(--color-muted-foreground)]">
                      score {item.score.toFixed(2)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <details className="ledger-panel p-5">
            <summary className="flex cursor-pointer items-center justify-between gap-2 list-none">
              <span className="font-[family-name:var(--font-display)] text-base font-semibold">
                For judges &amp; developers — NitroStack MCP
              </span>
              <StatusPill label="Bearer Auth Enforced" tone="success" />
            </summary>
            <div className="mt-3 space-y-2.5">
              <p className="text-xs leading-relaxed text-[var(--color-muted-foreground)]">
                Connect NitroStudio or an MCP client over SSE using your personal session token (`MCP_DEMO_MODE=false` enforced; no shared privileged credentials exposed).
              </p>
              <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 font-mono text-[11px] break-all">
                {liveMcpSseUrl}
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard.writeText(liveMcpSseUrl);
                    setMcpCopied('url');
                    setTimeout(() => setMcpCopied(null), 2000);
                  }}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[var(--color-border)] bg-white px-3 py-1.5 text-xs font-semibold hover:bg-[#EDF3EF]"
                >
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{mcpCopied === 'url' ? 'Copied Endpoint' : 'Copy MCP SSE URL'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopySessionBearer}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[var(--color-primary)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--color-secondary)]"
                >
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{mcpCopied === 'token' ? 'Copied Session Token' : 'Copy My Session Token'}</span>
                </button>
              </div>
            </div>
          </details>
        </aside>
      </div>
    </AppShell>
  );
}
