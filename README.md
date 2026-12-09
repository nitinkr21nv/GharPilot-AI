# GharPilot AI

**Set Once. Stay Stocked.**

GharPilot AI is an **MCP-powered household essentials replenishment and deterministic budget-optimization platform** built with the official **NitroStack TypeScript SDK** (`@nitrostack/core`, `@nitrostack/cli`, `@nitrostack/widgets`), **Next.js App Router** (`web/`), **Three.js / React Three Fiber**, **Supabase Postgres + RLS**, and **free open-weight AI inference** (with zero mandatory paid AI API keys).

---

## Live Deployment & Demo Status

> Deployment approval is requested in Milestone 5 before public publishing.

- **Consumer & Merchant Web App (Vercel):** Pending Milestone 5 deployment (`Root Directory: web/`)
- **NitroStack MCP Server (NitroCloud):** Pending Milestone 5 deployment (`Node >=20`, Streamable HTTP `/mcp` & SSE `/sse`)
- **Simulated Merchant Disclaimer:** Local kirana catalogs, inventory counts, and pay-on-delivery orders use **simulated demonstration data and transactions** in Supabase. GharPilot AI does not scrape third-party grocery apps or execute real financial charges.

---

## Problem Statement

Households repeatedly rebuild virtually identical 15–35 item grocery carts every week while facing:
- **Cart fatigue** and manual barcode-tracking drop-off.
- **Discontinued scheduled staple subscriptions** (`bbDaily` shutdown across 18 cities) and **quick-commerce drip fees**.
- **Budget blindness**, where unguarded carts overshoot monthly grocery limits.

GharPilot AI bridges **consumer household preferences, deterministic budget math, and local kirana inventory** through **Model Context Protocol (MCP)** so AI assistants (`NitroChat`, `ChatGPT`, `Claude`) and a dedicated web portal coordinate scheduled essentials replenishment without ever breaking household spending caps.

---

## System Architecture

```text
+-------------------------------------------------------------------+
|  AI Clients (NitroChat / NitroStudio / ChatGPT Developer Mode)    |
|  MCP over STDIO (dev) or Streamable HTTP / SSE (production)       |
+---------------------------------+---------------------------------+
                                  |
                                  v
+-------------------------------------------------------------------+
|  NitroStack MCP Server (Repo Root — Node 20, @nitrostack/core)    |
|  16 @Tool handlers | 4 Domain @Resource URIs | 4 @Prompt templates|
|  4 Interactive @nitrostack/widgets UIs | Guards & Audit Logging   |
+---------------------------------+---------------------------------+
                                  |
                  Shared Pure-TS Domain Engine (src/domain/)
                  - Integer-paise math & 3-phase budget optimizer
                  - EMA burn-rate consumption model & EN/HI NL parser
                                  |
                                  v
+-------------------------------------------------------------------+
|  Supabase Postgres 17 + Auth + RLS (Isolated: gharpilot-ai)       |
|  Atomic SECURITY DEFINER RPCs: place_approved_order,              |
|  merchant_update_order, cancel_order, clone_demo_household_for_user|
+---------------------------------^---------------------------------+
                                  |
+---------------------------------+---------------------------------+
|  Next.js App Router Web App (web/ — Deployed on Vercel)           |
|  - / (Immersive Three.js / R3F / GSAP 3D Pantry Landing)          |
|  - /app (Consumer Command Center, Basket, Calendar, Insights, AI) |
|  - /merchant (Simulated Kirana Queue, Partial Adjust & Inventory) |
|  - /api/cron/replenish (CRON_SECRET-guarded scheduled basket prep)|
+-------------------------------------------------------------------+
```

---

## NitroStack MCP Surface

GharPilot AI centers the official NitroStack TypeScript SDK at the repository root:

### 16 Verified `@Tool` Handlers
- **Catalogue:** `search_merchant_catalogue`
- **Household & Replenishment:** `get_household_profile`, `update_household_preferences`, `get_purchase_history`, `estimate_consumption`, `schedule_replenishment`, `pause_replenishment`
- **Smart Basket & Budget Optimizer:** `generate_smart_basket`, `optimize_basket_budget`, `modify_basket`, `approve_basket`
- **Atomic Orders & Fulfillment:** `place_approved_order`, `track_order`, `merchant_update_order`
- **Budget & Spending Insights:** `get_remaining_budget`, `get_spending_insights`

### 4 Domain `@Resource` Templates (+ Built-in Widget & Health Resources)
- `merchant://{merchantId}/catalogue` — Live kirana SKUs, prices (INR/paise), and stock availability
- `household://{householdId}/profile` — Household size, dietary rules, budget caps, and vacation window (`HouseholdAuthGuard`)
- `household://{householdId}/pantry` — Essentials list with EMA cycle estimates (`HouseholdAuthGuard`)
- `order://{orderId}/receipt` — Itemized order receipt, delivery fee, and fulfillment state (`HouseholdAuthGuard`)
- `health://checks` — Runtime and Supabase connectivity health probe (`SystemHealthCheck`)

### 4 `@Prompt` Templates
- `weekly_replenishment_copilot`
- `budget_rescue_advisor`
- `household_onboarding_extractor`
- `kirana_stockout_resolver`

### 4 Interactive Domain `@Widget` UIs (`src/widgets/app/`)
- `smart-basket` (`ui://widget/next-smart-basket.html`) — Item adjustments, swap explanations, idempotent order approval
- `budget-meter` (`ui://widget/next-budget-meter.html`) — Monthly budget utilization and category breakdown
- `order-tracker` (`ui://widget/next-order-tracker.html`) — Live consumer/merchant order status tracking
- `replenishment-calendar` (`ui://widget/next-replenishment-calendar.html`) — Cycle scheduling and vacation pause controls

---

## Free AI & Deterministic Intelligence Design

- **Zero Paid AI API Keys:** Gemini, OpenAI, and Claude keys are **not required**.
- **100% Deterministic Core (`src/domain/`):**
  - All currency math uses **integer paise** (`100 paise = ₹1`) to prevent floating-point drift.
  - Three-phase optimizer swaps high-margin packs for value brands, downsizes flexible items, and defers optional staples while **protecting `must_have` essentials**.
  - Consumption uses Exponential Moving Average (EMA) intervals (`0.7 * prev + 0.3 * observed`) plus 1-tap *Low / Plenty* user calibration rather than manual barcode scanning.
  - Idempotency keys (`place_approved_order`) prevent duplicate orders on retries.
- **Open-Weight Browser & Optional Server Inference:**
  - `Xenova/all-MiniLM-L6-v2` (client-side ONNX via `@huggingface/transformers`) powers semantic staple search inside `/app/assistant`, falling back to deterministic keyword scoring when unloaded.
  - `onnx-community/Qwen2.5-0.5B-Instruct` (`q4` ONNX) is wired as an opt-in browser explanation enhancer (`Load Qwen2.5-0.5B`), automatically falling back to the bilingual English/Hindi deterministic engine (`deterministic_fallback`).
  - `HF_API_TOKEN` (Hugging Face Inference Router) is strictly optional on the server.

---

## Technology Stack

- **MCP Backend:** NitroStack SDK (`@nitrostack/core`, `@nitrostack/cli`, `@nitrostack/widgets`), TypeScript 5.7, Zod, Node 20 (`engines >=20.0.0`, `.nvmrc = 20`)
- **Frontend:** Next.js 15 App Router, React 19, TypeScript, Tailwind CSS 4, Lucide React
- **3D & Motion:** Three.js, `@react-three/fiber`, `@react-three/drei`, GSAP (`ScrollTrigger`), Lenis (with `aria-hidden="true"` canvas, WebGL error boundary, and `prefers-reduced-motion` SVG fallback)
- **Database & Auth:** Supabase Postgres 17, Row-Level Security (RLS), `@supabase/ssr`
- **AI / ML:** `@huggingface/transformers` (`Xenova/all-MiniLM-L6-v2`, opt-in `onnx-community/Qwen2.5-0.5B-Instruct`) + deterministic bilingual EN/HI parser

---

## Local Setup

### Prerequisites
- Node.js `>=20.0.0` (Node 20 recommended for NitroCloud parity)
- A Supabase project initialized with migrations in `supabase/migrations/`

### 1. Install Dependencies
```bash
npm install
npm --prefix src/widgets install
npm --prefix web install
```

### 2. Configure Environment Variables (Never Commit Real Secrets)
Copy `.env.example` to `.env` (repo root) and `web/.env.example` to `web/.env.local`.

**Root `.env` (MCP Server):**
| Variable | Purpose |
|---|---|
| `NODE_ENV` | `development` (`stdio`) or `production` (`dual`/`http`) |
| `MCP_TRANSPORT_TYPE` | `stdio` locally; `http` on NitroCloud |
| `HOST` / `PORT` | Server bind host (`0.0.0.0` in production) and port (`3000`) |
| `ENABLE_CORS` | `true` for remote HTTP/SSE clients |
| `SUPABASE_URL` / `SUPABASE_ANON_KEY` | Supabase project URL and publishable/anon key |
| `SUPABASE_SECRET_KEY` | Server-only Supabase secret (`sb_secret_...`; legacy `SUPABASE_SERVICE_ROLE_KEY` also supported) |
| `MCP_DEMO_MODE` | `false` in production; `true` enables seeded RLS demo session lookup |
| `DEMO_CONSUMER_EMAIL` / `DEMO_CONSUMER_PASSWORD` | Provisioned consumer demo identity (server-only) |
| `DEMO_MERCHANT_EMAIL` / `DEMO_MERCHANT_PASSWORD` | Provisioned merchant demo identity (server-only) |
| `HF_API_TOKEN` / `HF_MODEL_ID` | Optional Hugging Face router key and model override |

**Web `web/.env.local` (Next.js App):**
| Variable | Purpose |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public Supabase URL & anon/publishable key |
| `SUPABASE_SECRET_KEY` | Server-only key for isolated demo household cloning (never `NEXT_PUBLIC_`) |
| `CRON_SECRET` | Bearer secret protecting `/api/cron/replenish` |
| `DEMO_CONSUMER_EMAIL` / `DEMO_CONSUMER_PASSWORD` | Provisioned demo consumer fallback credentials (server-only) |
| `DEMO_MERCHANT_EMAIL` / `DEMO_MERCHANT_PASSWORD` | Provisioned demo merchant credentials (server-only) |
| `MCP_SERVER_URL` | Deployed NitroCloud MCP endpoint URL |

### 3. Build & Run Locally
```bash
# Build NitroStack MCP server + 5 widgets
npm run build

# Run unit & domain tests
npm test

# Start Next.js web app (http://localhost:3005)
npm --prefix web run dev

# Inspect NitroStack packaging exclusions
npm run pack:check
```

---

## Demo Walkthrough

1. **Landing Page (`/`):** Explore the interactive 3D Pantry Carousel, scroll-driven replenishment story, and live monthly budget-cap simulator (`Try GharPilot Demo` / `Explore How It Works`).
2. **Consumer Demo (`/login` -> Consumer Demo):** Spawns an isolated ephemeral demo household cloned via `clone_demo_household_for_user` -> review low-stock staples, optimize the Smart Basket, toggle Vacation Mode or replenishment schedule, and place an approved order.
3. **Bilingual AI Copilot (`/app/assistant`):** Ask *"We are running low on milk"*, *"Prepare my basket under ₹1,200"*, or *"Kitna budget bacha hai?"* -> confirm the proposed database mutation card and run semantic product search via `Xenova/all-MiniLM-L6-v2`.
4. **Merchant Operations (`/login` -> Merchant Demo -> `/merchant`):** View incoming simulated kirana orders, accept/partially adjust/reject orders, edit SKU prices and stock counts, and advance delivery states (`confirmed` -> `packed` -> `out_for_delivery` -> `delivered`).

---

## Verified Local Checks & Honest Limitations

### Verified Pre-Deploy Checks
- **Unit & Guard Tests (`npm test`):** `17/17` passing (paise delivery threshold, 3-phase budget optimizer, EMA consumption estimation, bilingual EN/HI NL parser, auth guards, PG error mapping).
- **MCP Protocol & Auth (`verify-mcp-auth.mjs`):** `16` tools, `11` registered resource entries (4 domain templates + health + widget HTML), `4` prompts, `4` domain widgets verified with Supabase Bearer JWTs, cross-household isolation, role-escalation denial, idempotency retry protection, merchant fulfillment lifecycle, and cleanup.
- **Browser & Responsive QA (`qa-non-destructive.mjs`, `qa-isolated-e2e.mjs`, `qa-scheduler-local.mjs`):** Verified unauth `307`/`401` gates, `1440px`/`1280px`/`768px`/`390px`/`375px` viewports with zero horizontal overflow and zero broken images, WebGL + `prefers-reduced-motion` fallbacks, keyboard focus, `Xenova/all-MiniLM-L6-v2` live browser matching, isolated consumer-to-merchant partial-fulfillment & refund flows, and clean Next.js `21/21` route build (`web/`).

### Known Limitations
- **Simulated Merchant & Payment Ledger:** All kirana catalogs and pay-on-delivery/UPI references simulate local commerce; no real payments or external grocery APIs are called.
- **Public Email Signup Rate Limit:** `/signup` preserves Supabase email verification and uses Supabase Free-tier default SMTP, which enforces low hourly email rate limits during repeated signup bursts.
- **Supabase Auth Leaked Password Protection:** Disabled on Supabase Free tier (Pro plan feature).
- **Opt-In Local LLM Weights:** `onnx-community/Qwen2.5-0.5B-Instruct` (~350MB ONNX) is opt-in in the browser so first visits stay fast; headless QA verified `Xenova/all-MiniLM-L6-v2` live inference and deterministic fallback rather than downloading the 350MB generator weights.
- **Scheduled Cron Timing:** `web/vercel.json` configures once-daily `/api/cron/replenish` (`0 1 * * *`) matching Vercel Hobby limits; live cloud cron firing is verified after deployment.

---

## License

Released under the [MIT License](./LICENSE).
