# GharPilot AI — Timed Demo Script, Judge Walkthrough & Q&A

- **Target Pitch & Demo Duration:** `2 minutes 45 seconds` (~380 words spoken at ~135–140 WPM, under the strict 3-minute hackathon limit)
- **Live App:** https://gharpilot-ai.vercel.app
- **Live MCP `/sse`:** https://gharpilot-ai-6b18d82b-nitin-kumar-quadai.app.nitrocloud.ai/sse
- **GitHub:** https://github.com/nitinkr21nv/GharPilot-AI

---

## 1. Live Demo Script (`2:45`)

### `0:00 – 0:25` | Hook & Problem
- **Visual:** Show Slide 1 -> Live Landing Page `/` (`1440px` editorial pantry hero, live Smart Basket preview, and neighbourhood kirana showcase).
- **Narration:** *"Every weekend, millions of households rebuild the exact same 20-item grocery cart on BigBasket or quick commerce. `bbDaily` shut down across 18 cities, quick-commerce apps add handling and surge fees on routine staples, and unguarded carts quietly blow past monthly budgets. I built **GharPilot AI — Set Once, Stay Stocked** — using the official NitroStack TypeScript MCP SDK."*

### `0:25 – 0:55` | Landing -> Isolated Consumer Demo (`/` -> `/login` -> `/app`)
- **Visual:** Click **Try GharPilot** -> **Consumer Demo** (`Personal Demo`) -> `/app` (**Overview**, **My Pantry**, **Your Smart Basket**), then click **Build My Grocery Basket**.
- **Narration:** *"GharPilot tracks staple burn rates using household size, confirmed purchase intervals, and one-tap Low or Plenty signals — zero manual barcode scanning. Every calculation runs deterministically in integer paise. Look at our upcoming basket: it flags staples running low, protects must-have essentials, and swaps luxury packs for value brands when a cap tightens."*

### `0:55 – 1:35` | Bilingual Kitchen Assistant, ONNX Search & MCP Session (`/app/assistant`)
- **Visual:** Open `/app/assistant`, run **all-MiniLM-L6-v2** search (`"roti flour"`), type `"We are running low on milk"`, click confirmation button, expand **For judges & developers — NitroStack MCP** -> highlight **Copy My Session Token** + NitroCloud `/sse`.
- **Narration:** *"GharPilot runs with zero paid AI API keys. Clients can load Apache-2.0 all-MiniLM-L6-v2 locally in the browser for semantic matching or use our bilingual English and Hindi assistant via Next.js `/api/assistant` to trigger confirmed state updates. Separately, our NitroStack MCP server exposes 16 guarded tools, 4 domain resource templates, 4 prompts, and 4 compiled `@nitrostack/widgets` HTML bundles over `/sse`, enforcing strict Bearer JWT + Postgres RLS isolation."*

### `1:35 – 2:20` | Two-Sided Kirana Fulfillment (`/app` -> `/merchant` -> `/app/orders`)
- **Visual:** Click **Approve & Place Order** in `/app` -> switch to `/login` **Merchant Demo** -> open `/merchant` -> confirm or partially adjust an item -> **Mark Packed** -> **Delivered** -> switch back to Consumer `/app/orders`.
- **Narration:** *"Instead of scraping quick-commerce apps or placing unauthorized real charges, GharPilot connects to a simulated local kirana portal backed by atomic Postgres RPCs and idempotency keys. When the kirana accepts, marks an item out of stock, and delivers, inventory restores and budget ledger refunds reconcile automatically."*

### `2:20 – 2:45` | Cloud Architecture & Wrap
- **Visual:** Show NitroCloud Live console (`Live` status + `/mcp/health`) + Slide 10.
- **Narration:** *"Deployed live on Vercel and NitroCloud with isolated Supabase RLS, verified end-to-end from MCP SSE to mobile browser. GharPilot AI — Set Once. Stay Stocked."*

---

## 2. Backup Plan (If Live Wi-Fi or Browser Session Lags)
1. **Localhost Fallback:** Run `npm --prefix web run dev` (`http://localhost:3005`) backed by the same Supabase `gharpilot-ai` instance or local Next.js production server (`npm --prefix web run start`).
2. **Offline Screenshots:** Fall back directly to optimized WebP screenshots in `docs/screenshots/` (`landing-hero.webp`, `landing-catalogue.webp`, `consumer-dashboard.webp`, `spending-insights.webp`, `kitchen-assistant.webp`, `merchant-portal.webp`, `landing-mobile.webp`) and `submission/GharPilot-AI-Pitch-Deck.pptx`.
3. **MCP Terminal Fallback:** Show `verify-nitrocloud-mcp.mjs` JSON output proving live `16 tools`, `4 widget HTMLs`, Bearer auth denial (`MCP_DEMO_MODE=false`), and placed order receipt over `/sse`.

---

## 3. Expected Jury Q&A (Grounded Facts Only)

- **Q: Why do you need MCP instead of ordinary REST APIs?**
  - **A:** Household pantry state, budget guardrails, and store stock belong to the user's household context, not just a single web frontend. Exposing them as NitroStack `@Tool`s, `@Resource`s, `@Prompt`s, and `@Widget`s lets any MCP host (NitroStudio, ChatGPT Developer Mode, Claude, or custom clients) query remaining budget, trigger deterministic swaps, and approve idempotent orders using the exact same `src/domain` engine and Supabase RLS Bearer policies.
- **Q: How do you prevent LLM math hallucinations or accidental auto-orders?**
  - **A:** No AI model computes totals, quantities, delivery cliffs, or swaps. All arithmetic uses deterministic integer paise in `src/domain/budget-optimizer.ts` and `src/domain/consumption.ts`. `place_approved_order` requires an explicit basket `approved` state, checks a unique `idempotency_key` inside Postgres, and `authorized_autopilot` enforces `auto_place_enabled`, `auto_authorized_at`, and `auto_place_max_paise`.
- **Q: Do you call real Blinkit/BigBasket/Zepto APIs or process real payments?**
  - **A:** No. Participating kiranas, product catalogs, and pay-on-delivery orders are explicitly simulated inside Supabase so zero unauthorized scraping or real financial charges happen. Schema `merchants.ondc_metadata` prepares for certified ONDC Retail v1.2 integration post-hackathon.
- **Q: Why did you replace Gemini API with client-side ONNX + deterministic fallback?**
  - **A:** Keeping the app 100% free-tier compatible without paid AI keys eliminates API quota/billing lock-in while ensuring the public deployment remains responsive even offline or when heavyweight local models are not loaded.
