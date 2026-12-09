# GharPilot AI — Implementation Roadmap, Testing, Deployment & Pitch Strategy

---

## 1. Implementation Roadmap (Adapted to 5-Day Buildathon Cadence)

> Note: Guidebook references a **5-day buildathon schedule** (`Buildathon Guidebook.pdf` p.10). Dates below are structured as Milestones M1–M5 so you can execute sequentially regardless of exact cohort cutoff hours.

### Milestone 1 — Foundation, Supabase Isolation & NitroCloud Hello-World (Day 1)
- [x] **M1.1** Confirm NitroCloud access & provisional `Open Innovation` track (exact cohort deadline pending Discord confirmation).
- [x] **M1.2** Create a **brand-new isolated Supabase project** (`gharpilot-ai`, `thgqvprdirywiibscpnt`); `promptwars-hackathon` untouched.
- [x] **M1.3** Apply foundational SQL migration (`202612080001_foundation.sql`) + RLS policies + `handle_new_user()` trigger + seeded demo kirana & 8 staple SKUs (0 Security Advisor lints).
- [x] **M1.4** Scaffold the NitroStack MCP server **at repo root** (`@nitrostack/core` + `@nitrostack/cli@1.1.3`) with `.nvmrc` (`20`), `package.json` `engines >=20`, minimal `search_merchant_catalogue` tool, and `web/` Next.js frontend.
- [x] **M1.5** Verify local MCP execution (`dist/index.js`), `nitrostack-cli build` (`dist/` + `src/widgets/out/`), `nitrostack-cli pack --dry-run`, `web/` production build, and live SSR Supabase connectivity. *(Live NitroCloud push queued for start of Milestone 2.)*
- **Verification Gate:** `npm run build` succeeds cleanly; NitroCloud shows `Live` status; `health://checks` passes.

### Milestone 2 — Core MCP Server, Deterministic Engines & Widgets (Day 2)
- [x] **M2.1** Implement full 12-table Supabase schema + RLS policies + atomic `SECURITY DEFINER` RPCs (`place_approved_order`, `merchant_update_order`, `cancel_order`) + `src/domain/` deterministic consumption EMA & 3-phase integer-paise budget optimizer + all 16 `@Tool` handlers.
- [x] **M2.2** Implement `@UseGuards` (`HouseholdAuthGuard`, `MerchantAuthGuard`), `AuditLoggingInterceptor`, and Postgres RLS/idempotency isolation verification.
- [x] **M2.3** Implement 5 domain `@Resource` URIs and 4 `@Prompt` templates; add `taskSupport: 'optional'` on consumption/optimization/insights tools.
- [x] **M2.4** Build priority interactive `@nitrostack/widgets` React components (`smart-basket`, `budget-meter`). *(Remaining `order-tracker` & `replenishment-calendar` widgets scheduled for Milestone 3.)*
- [x] **M2.5** Wire optional Gemini API integration (NL preference extraction + spending narrative) with Zod validation and deterministic fallback.
- **Verification Gate:** Every tool, resource, prompt, and widget tested individually in **NitroStudio** AND end-to-end in **NitroChat / ChatGPT Developer Mode**.

### Milestone 3 — Consumer & Merchant Web Application (`apps/web`) (Day 3)
- [x] **M3.1** Scaffold Next.js App Router inside `web/` (Tailwind + shadcn/ui + "Botanical Pantry & Ledger" design tokens; Vercel Root Directory = `web`).
- [x] **M3.2** Build Supabase Auth + `/api/auth/demo` server route + `clone_demo_household_for_user` RPC (`202612080005`) + `202612080006` + `provision-demo-auth.mjs` + `/onboarding`.
- [x] **M3.3** Build Consumer `/app` (`/app`, `/app/calendar`, `/app/orders`, `/app/insights`, `/app/assistant`) + modular free AI (`src/common/ai.ts`, `src/domain/nl-parser.ts`, optional browser ONNX `web/src/lib/browser-ai.ts` with EN/HI deterministic fallback) + all 4 NitroStack MCP widgets (`smart-basket`, `budget-meter`, `order-tracker`, `replenishment-calendar`).
- [x] **M3.4** Build `/merchant` Portal (`/merchant` + `/api/merchant` calling `merchant_update_order` RPC for Confirm/Partial-Adjust/Reject/Status Progression, Inventory Price/Stock Editor & CRUD, Merchant Analytics).
- [x] **M3.5** Add background scheduled replenishment endpoint (`/api/cron/replenish` + `web/vercel.json`) running with `next_run_at <= now() + 24h` lookahead + in-app notifications + RLS-scoped `GET /api/orders`.
- **Verification Gate:** Production Next.js build (`21/21`), unauth/auth HTTP gates, `CRON_SECRET` cron auth (`401`/`200`), isolated Consumer Demo -> Merchant Confirm/Pack -> Consumer Live Order Tracking E2E (`GP-1004`), cross-visitor isolation, root unit/guard tests (`17/17`), authenticated MCP STDIO suite (`verify-mcp-auth.mjs`), and Postgres RPC/E2E (`6/6`) passed. (Public email `/signup` remains limited by Supabase default SMTP rate limits.)

### Milestone 4 — Immersive 3D Landing Page, Polish & Rigorous QA (Day 4)
- [x] **M4.1** Implement design system + custom SVG product imagery (`web/public/products/*.svg`) + Consumer/Merchant UI redesign + `/` 3D Pantry Landing Page (`Three.js`, `@react-three/fiber`, `@react-three/drei`, `gsap` `ScrollTrigger`, `lenis`) with `aria-hidden="true"` canvas, WebGL/reduced-motion fallbacks, and live budget-cap simulator (compiled in `web/` `task-1011`).
- [x] **M4.2** Run root unit/guard suite (`17/17`) + isolated authenticated MCP integration suite (`verify-mcp-auth.mjs` across 16 tools, 11 resources, 4 prompts, 4 widgets, idempotency, RBAC guards).
- [x] **M4.3** Run full consolidated Playwright QA suite (`qa-non-destructive.mjs`, `qa-scheduler-local.mjs`, `qa-isolated-e2e.mjs`) verifying `375x812` `/` fix, redesigned `/app`, `/merchant`, `/app/assistant`, `/app/orders`, `/app/calendar`, `/app/insights`, `/onboarding`, browser `Xenova/all-MiniLM-L6-v2` inference + EN/HI deterministic fallback, WebGL & `prefers-reduced-motion` fallbacks, keyboard focus, zero overflow/broken images/5xx errors, isolated cleanup, and Desktop/Mobile screenshots.
- [x] **M4.4** Complete Batch F deployment prep (`src/index.ts` `0.0.0.0` production host bind, `npm run pack:check`, Node `>=20` engines/tsconfig, `.gitignore` + secret hygiene, Supabase security/performance advisor review, Vercel Hobby & NitroCloud configuration check — paused cleanly at Consolidated Public Deployment Approval Gate).
- **Verification Gate:** **PASSED** (`npm test` 17/17; `verify-mcp-auth.mjs` PASS across 16 tools, 11 resources, 4 prompts, 4 widgets; `qa-non-destructive.mjs` PASS across 10 viewports; `qa-scheduler-local.mjs` PASS; `qa-isolated-e2e.mjs` PASS with 13 routes/viewports & guaranteed isolated cleanup; `web/` Next.js build 21/21; `npm run pack:check` 123 files).

### Milestone 5 — Live Cloud Deployment, NitroChat Verification & Submission Materials (Day 5)
- [x] **M5.1** Request ONE consolidated user approval and deploy **NitroStack MCP server** (NitroCloud, Node 20, `/sse` HTTP+SSE, `MCP_DEMO_MODE=false`) + **Next.js web app** (Vercel `gharpilot-ai`, `Root Directory = web`, daily Hobby Cron `/api/cron/replenish`) + configure **Supabase Auth Redirect URLs** on `gharpilot-ai` (`thgqvprdirywiibscpnt`).
- [x] **M5.2** Verify live NitroCloud `/sse` & `/mcp/health` endpoints (`verify-nitrocloud-mcp.mjs`: 16 tools, 11 resource entries, 4 prompts, all 4 `ui://widget/next-*.html` widgets, unauth denial, Bearer order lifecycle) + live NitroChat SSE connection *(platform OpenBao `403` gateway secret sync error documented honestly)* + live Vercel E2E (`verify-prod-live.mjs`).
- [x] **M5.3** Finalize `README.md`, `LICENSE`, `submission/GharPilot-AI-Pitch-Deck.pptx` (10 slides via `python-pptx`), `submission/DEMO-SCRIPT-AND-QA.md`, `.planning/SUBMISSION.md`, and live judge demo Bearer token copy helper on `/app/assistant`.
- [ ] **M5.4** User-owned actions: Record & upload **< 3 minute Demo Video**, publish mandatory **YouTube**, **X (`@nitrostackai`)**, and **LinkedIn (`@nitrostack-ai`)** posts, and submit via official NitroStack Cloud Submission Portal + Sample Apps repo.

---

## 2. Testing & Security Strategy

### 2.1 Automated Testing Matrix
| Test Layer | Tooling | Specific Cases Covered |
|---|---|---|
| **Unit Tests** | Vitest (`src/domain`) | EMA consumption update; family-size scaling; `recommended_qty` formula; budget optimizer Phase A1/A2/B/C; `must_have` protection; `min_order_paise` check; delivery fee cliff (`₹498.99` vs `₹499.00`); paise integer arithmetic. |
| **Integration / Concurrency Tests** | Vitest + Test Supabase | Calling `place_approved_order` twice concurrently with same `idempotency_key` -> 1 order; calling with new `idempotency_key` on already-ordered basket -> returns `ERR_BASKET_ALREADY_ORDERED` cleanly; `merchant_update_order` partial adjustment -> restores stock, recalculates delivery fee, posts idempotent `order_refund`; `approve_basket` when `must_have` exceeds budget without override -> `ERR_BUDGET_EXCEEDED`. |
| **Authorization & RLS Tests** | Supabase client tests | Consumer A cannot read/mutate Consumer B's household, basket, or orders; Consumer cannot confirm orders in `/merchant`; unauthenticated request fails guard. |
| **MCP Protocol Tests** | NitroStudio + Automated HTTP/SSE smoke script | Validate `tools/list`, `resources/list`, `prompts/list`, Zod schema rejection on malformed args, and widget template resolution. |
| **E2E Browser & Mobile Tests** | Playwright + Chrome DevTools | Onboarding -> Smart Basket -> Budget Swap -> Approve -> Merchant Confirm -> Delivered on `1440×900` and `375×812`; WebGL disabled fallback test; `prefers-reduced-motion` test; WCAG AA contrast & keyboard tab order check. |

### 2.2 Security Checklist
- RLS enabled on 100% of public Postgres tables; verified via Supabase Advisor (`get_advisors`).
- `SUPABASE_SERVICE_ROLE_KEY` and `GEMINI_API_KEY` kept strictly in server env (NitroCloud secrets + Vercel env vars); never prefixed with `NEXT_PUBLIC_`.
- Prompt-injection hygiene: user NL strings passed to Gemini are strictly isolated as data and parsed outputs are re-validated through Zod schemas + deterministic catalog lookups before touching DB state.
- `.gitignore` excludes `.env*`, `node_modules`, `.next`, `dist`, and local scratch caches.

---

## 3. Deployment Strategy

1. **NitroCloud (MCP Server — Repo Root):**
   - Connect GitHub repo `main` branch (or deploy from `nitrostack-cli pack` / NitroStudio) using the **organizer-provided NitroCloud account**.
   - Root `package.json` specifies `"engines": { "node": ">=20.0.0" }` + `.nvmrc` (`20`); `npm run build` compiles `dist/index.js` + `src/widgets/out/`; `src/index.ts` binds `0.0.0.0` in `production`.
   - Configure NitroCloud env vars: `NODE_ENV=production`, `MCP_TRANSPORT_TYPE=http`, `HOST=0.0.0.0`, `PORT=3000`, `ENABLE_CORS=true`, `NITROSTACK_APP_MODE=openai`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SECRET_KEY`, `MCP_DEMO_MODE`, `DEMO_CONSUMER_EMAIL`, `DEMO_CONSUMER_PASSWORD`, `DEMO_MERCHANT_EMAIL`, `DEMO_MERCHANT_PASSWORD`.
   - Verify live `{serviceUrl}/sse` and `{serviceUrl}/mcp` endpoints in **NitroStudio** and **NitroChat** / **ChatGPT Developer Mode**.
2. **Vercel (Web App — `web/` Root Directory):**
   - Deploy Next.js app to Vercel (`nitinkr21nvs-projects`, Hobby tier) with Root Directory = `web`, setting `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, server-only `SUPABASE_SECRET_KEY`, `CRON_SECRET`, `DEMO_CONSUMER_EMAIL`, `DEMO_CONSUMER_PASSWORD`, `DEMO_MERCHANT_EMAIL`, `DEMO_MERCHANT_PASSWORD`, and optional `MCP_SERVER_URL`.
   - Vercel Hobby Cron (`/api/cron/replenish` via `web/vercel.json`) runs once daily (`0 1 * * *` UTC = 06:30 IST; Hobby plan limits crons to once-daily with flexible dispatch window). Wait for post-deploy trigger check or authorized `CRON_SECRET` test before claiming live scheduled execution.
   - Add deployed Vercel production URL (`https://<project>.vercel.app/**`) to Supabase Auth **Site URL** and **Redirect URLs** on `gharpilot-ai`.
3. **GitHub & Sample Apps Repo:**
   - Public repo on `main` branch (after user approval) with clean commit history, `README.md`, architecture diagram, `.env.example`, and submission to the official NitroStack Sample Apps repo.

---

## 4. Pitch & Demonstration Strategy

### 4.1 Editable Pitch Deck Outline (10 Slides — `python-pptx` in Milestone 5)
1. **Title & Hook:** *GharPilot AI — Set Once. Stay Stocked.* (Reimagining BigBasket & Weekly Grocery Replenishment with MCP)
2. **The Problem:** Cart fatigue, bbDaily's shutdown across 18 cities, quick-commerce drip fees, and why trackers like Grocy fail ("the barcode tax").
3. **Target Users:** Busy households (Priya), chat-first professionals (Aarav), and neighborhood kiranas losing repeat orders (Ramesh).
4. **Competitor Gap Matrix:** Why BigBasket/Blinkit/Subscribe&Save/Splitwise/Grocy all miss the closed-loop budget-enforced replenishment sweet spot.
5. **The Solution & Why MCP:** How NitroStack MCP turns pantry state, deterministic budget math, and kirana inventory into universal agent tools + interactive widgets.
6. **Architecture Deep-Dive:** Hybrid Intelligence (Deterministic Paise Ledger + Gemini NL) + NitroStack SDK (`@Tool`, `@Resource`, `@Prompt`, `@Widget`, `@UseGuards`, Tasks) + Supabase RLS + Vercel.
7. **Live Demo Flow:** Onboarding -> Smart Basket & Budget Swap -> Interactive NitroChat Widget Approval -> Live Kirana Merchant Confirmation.
8. **Technical Innovation:** EMA consumption calibration without barcodes, 3-phase deterministic budget optimizer, atomic idempotency keys.
9. **Business Model, Feasibility & ONDC Roadmap:** Kirana SaaS/order fee alignment (no dark-pattern drip fees) -> future Beckn/ONDC Retail v1.2 adapter.
10. **Impact & Next Steps:** Honest metrics (zero fabricated numbers), live URLs, GitHub + NitroCloud links.

### 4.2 Under-3-Minute Demo Video Script Structure (`2:45` Target)
- **`0:00–0:25` Problem & Hook:** Quick real-world relatable hook — rebuilding the same 20-item grocery cart every week + bbDaily gone + monthly budget creeping up.
- **`0:25–0:45` 3D Landing & Onboarding:** Show the 3D Pantry Landing (`/`) -> 10-second snapshot of household profile (`₹14,000/mo` cap, 4 members, vegetarian, Ramesh Kirana).
- **`0:45–1:40` The MCP Magic (NitroChat / ChatGPT + Widgets):** Ask AI *"Check what's running low this week and build my basket under ₹2,500."* Show tool calls firing -> interactive `smart-basket` & `budget-meter` widgets rendering inline -> deterministic swap saving ₹280 -> click **Approve & Order** inside the widget.
- **`1:40–2:20` Two-Sided Real Kirana Loop:** Switch to `/merchant` -> new order `#GP-1042` appears live -> Ramesh confirms & marks *Out for Delivery* -> Consumer `/app/orders` updates in real time -> show duplicate-order prevention / vacation mode briefly.
- **`2:20–2:45` Architecture & Wrap:** Flash NitroStudio tool/resource inspector + NitroCloud Live deployment -> *"GharPilot AI: Set Once. Stay Stocked."*

### 4.3 Mandatory Social & Submission Checklist
- [ ] YouTube demo video uploaded (< 3:00, unlisted/public per portal rules) tagging `@nitrostackai`.
- [ ] X (Twitter) post with short demo clip + tags (`@nitrostackai`) + live NitroChat/repo link.
- [ ] LinkedIn post with architecture story + demo clip + official NitroStack LinkedIn page tag (verify exact LinkedIn URL from `Buildathon Guidebook.pdf` p.7) + repo link.
- [ ] Submission submitted via official **NitroStack Cloud Dashboard** (organizer account) + **Sample Apps GitHub repo**.
