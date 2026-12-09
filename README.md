# GharPilot AI

**Set Once. Stay Stocked.**

An MCP-powered household essentials replenishment and deterministic grocery budget-optimization platform built with the official **NitroStack TypeScript SDK**, **Next.js App Router**, **Supabase Postgres + RLS**, and **zero-paid-key open-weight AI**.

![NitroStack MCP SDK](https://img.shields.io/badge/MCP-NitroStack%20TypeScript%20SDK-123D2B)
![Next.js 15](https://img.shields.io/badge/Frontend-Next.js%2015%20%2B%20React%2019-202A23)
![Supabase Postgres](https://img.shields.io/badge/Database-Supabase%20Postgres%20%2B%20RLS-1D5C42)
![Free AI](https://img.shields.io/badge/AI-Zero%20Paid%20API%20Keys-7A5406)
![License: MIT](https://img.shields.io/badge/License-MIT-DDE9D7)

![GharPilot AI Editorial Landing Hero](docs/screenshots/landing-hero.webp)

---

## Live Links

| Surface | URL | Status |
|---|---|---|
| **Web App (Vercel)** | [https://gharpilot-ai.vercel.app](https://gharpilot-ai.vercel.app) | Live (`Root Directory: web/`) |
| **NitroStack MCP Server (`/sse`)** | `https://gharpilot-ai-6b18d82b-nitin-kumar-quadai.app.nitrocloud.ai/sse` | Live (`MCP_DEMO_MODE=false`, Bearer JWT enforced) |
| **MCP Health Probe** | [https://gharpilot-ai-6b18d82b-nitin-kumar-quadai.app.nitrocloud.ai/mcp/health](https://gharpilot-ai-6b18d82b-nitin-kumar-quadai.app.nitrocloud.ai/mcp/health) | `200 OK` |
| **GitHub Repository** | [https://github.com/nitinkr21nv/GharPilot-AI](https://github.com/nitinkr21nv/GharPilot-AI) | Public (`MIT`) |
| **Hosted NitroChat UI** | `https://nitrochat-gharpilot-ai-chat-6b18da9b-nitin-kumar-quadai.app.nitrocloud.ai` | Blocked platform-side (`OpenBao 403` secret sync / `503` / timeout — see [Limitations](#known-limitations)) |
| **Demo Video (`<= 3 min`)** | *Pending user screen recording* | Walkthrough in [`submission/DEMO-SCRIPT-AND-QA.md`](submission/DEMO-SCRIPT-AND-QA.md) |

> **Simulated Merchant & Payment Disclaimer:** Local kirana storefronts, SKUs, stock counts, and pay-on-delivery orders use **simulated demonstration data** inside Supabase. GharPilot AI does not scrape BigBasket, Blinkit, Zepto, or Instamart APIs and does not execute real payments or commercial orders.

---

## Problem & Original Workflow Reimagined

Reimagining **BigBasket and repetitive weekly grocery-cart planning**:

- **Cart Rebuild Fatigue:** Households rebuild virtually identical 15–35 item staple baskets (atta, milk, dahi, paneer, dal, mustard oil, dishwash) every week.
- **Closed Subscriptions & Drip Fees:** Dedicated daily-essentials apps (`bbDaily` shutdown across 18 cities) left gaps, while quick commerce charges handling and surge fees on routine restocks.
- **Barcode Tax & Post-Checkout Budgets:** Pantry apps die when users stop scanning barcodes, and expense trackers alert families *after* money leaves the bank rather than guarding the basket beforehand.

### The GharPilot AI Solution
Configure family size, dietary rules, monthly INR spending guardrail, and essential priorities **once**:
1. **No-Barcode EMA Estimation:** Combines household size baselines, confirmed order cadence (`0.7 / 0.3` Exponential Moving Average), and 1-tap **Finished Early / Still Plenty** signals.
2. **Deterministic Integer-Paise 3-Phase Optimizer:** Computes delivery-fee thresholds and savings in exact integer paise (`100 paise = ₹1`), protecting `must_have` staples while swapping luxury brands for value packs or deferring optional items inside the budget cap.
3. **Human Approval & Two-Sided Kirana Loop:** Every basket waits for consumer approval (or explicitly capped autopilot), places an idempotent simulated order, and syncs live inventory/refund adjustments from the local merchant portal.

---

## System Architecture

External AI/MCP clients connect to the **NitroStack MCP server** (`src/index.ts`) over authenticated SSE (`/sse`). The Next.js web app (`web/`)—including the browser **Kitchen Assistant** (`/api/assistant`)—calls the shared deterministic domain engine (`src/domain/`) and Supabase Postgres directly via `@supabase/ssr` rather than invoking MCP over HTTP. Both entry points share identical pricing, consumption, and Postgres RLS enforcement.

```mermaid
flowchart TD
    Host["MCP Host / Judge Client<br/>(NitroStudio HTTP/SSE or MCP Client)"] -->|"SSE + Bearer JWT"| Mcp["NitroStack MCP Server<br/>(src/index.ts - Node 20)"]
    User["Consumer / Merchant Browser"] -->|"HTTPS"| Web["Next.js 15 App Router<br/>(web/ on Vercel)"]
    Cron["Vercel Daily Cron<br/>(/api/cron/replenish)"] -->|"Authorization: Bearer CRON_SECRET"| Web

    subgraph NitroStack["NitroStack TypeScript SDK (@nitrostack/core + @nitrostack/widgets)"]
        Mcp --> Guards["HouseholdAuthGuard &amp; MerchantAuthGuard<br/>(@UseGuards + LoggingInterceptor)"]
        Guards --> Tools["16 @Tool Handlers<br/>4 @Resource URIs + health://checks<br/>4 @Prompt Templates"]
        Tools --> Widgets["4 Compiled React @Widget HTMLs<br/>(ui://widget/next-*.html)"]
    end

    subgraph WebApp["Web Application &amp; Client AI"]
        Web --> Assistant["/api/assistant (Direct Next.js Route)<br/>Deterministic EN/HI Parser"]
        Web --> OnDevice["Browser ONNX (@huggingface/transformers)<br/>all-MiniLM-L6-v2 + opt-in Qwen2.5-0.5B"]
    end

    Tools --> Domain["Shared Pure-TS Domain Engine (src/domain/)<br/>Integer-Paise Optimizer + EMA Burn + NL Parser"]
    Web --> Domain
    Assistant --> Domain

    Mcp -->|"User-Scoped RLS Client"| Db[("Supabase Postgres 17 + Auth<br/>Isolated gharpilot-ai DB<br/>SECURITY DEFINER RPCs")]
    Web -->|"Cookie Session + RLS"| Db
```

---

## End-to-End Household & Kirana Workflow

```mermaid
flowchart LR
    S1["1. Set Up Household<br/>(Members, Dietary Rules,<br/>Monthly &amp; Weekly Cap)"] --> S2["2. Pantry Rhythm<br/>(EMA Burn + 1-Tap<br/>Low / Plenty Signals)"]
    S2 --> S3["3. Smart Basket<br/>(3-Phase Paise Optimizer:<br/>Swap, Downsize, Defer)"]
    S3 --> S4["4. Consumer Review<br/>(Adjust Qty, Approve,<br/>Idempotency Key)"]
    S4 --> S5["5. Simulated Order<br/>(Atomic place_approved_order<br/>RPC in Postgres)"]
    S5 --> S6["6. Kirana Portal<br/>(Confirm, Partial Out-of-Stock<br/>Auto-Refund, Dispatch)"]
    S6 --> S7["7. Delivery &amp; Ledger<br/>(Updated Order Status<br/>+ Monthly Spending)"]
```

---

## Visual Product Tour

<table>
  <tr>
    <td width="50%">
      <strong>Household Overview, Smart Basket &amp; My Pantry</strong><br/>
      <img src="docs/screenshots/consumer-dashboard.webp" alt="GharPilot AI consumer overview, smart basket optimization, and pantry signals" />
    </td>
    <td width="50%">
      <strong>Live Kirana Catalogue (Distinct Category Photography)</strong><br/>
      <img src="docs/screenshots/landing-catalogue.webp" alt="Live kirana catalogue showing separate photos for dahi, milk, paneer, herbal dishwash, lemon dishwash, atta, rice, and ghee" />
    </td>
  </tr>
  <tr>
    <td width="50%">
      <strong>Monthly Spending Analytics &amp; Guardrail Ledger</strong><br/>
      <img src="docs/screenshots/spending-insights.webp" alt="Spending insights showing monthly cap, category split, and savings" />
    </td>
    <td width="50%">
      <strong>Kitchen Assistant (EN/HI + Semantic Kirana Finder)</strong><br/>
      <img src="docs/screenshots/kitchen-assistant.webp" alt="Bilingual Kitchen Assistant with optional all-MiniLM-L6-v2 and Qwen2.5-0.5B browser models" />
    </td>
  </tr>
  <tr>
    <td width="65%">
      <strong>Simulated Kirana Merchant Operations Portal</strong><br/>
      <img src="docs/screenshots/merchant-portal.webp" alt="Merchant portal showing pending order queue, itemized stock photos, and confirm/reject actions" />
    </td>
    <td width="35%">
      <strong>Mobile Responsive Landing (390px)</strong><br/>
      <img src="docs/screenshots/landing-mobile.webp" alt="Mobile responsive GharPilot AI hero at 390px viewport" />
    </td>
  </tr>
</table>

> *Note: Live widget iframe rendering inside NitroStudio desktop or hosted NitroChat was not captured because NitroStudio is not installed on this workstation and hosted NitroChat LLM execution is currently blocked platform-side.*

---

## NitroStack SDK Integration (`@nitrostack/core` & `@nitrostack/widgets`)

The MCP server (`src/app.module.ts`) boots via `McpApplicationFactory.create(AppModule)` with `ConfigModule.forRoot()`, `SystemHealthCheck` (`health://checks`), structured logging interceptor, and strict fail-closed Bearer authentication (`MCP_DEMO_MODE=false` in production). Every protected handler uses `@UseGuards(HouseholdAuthGuard)` or `@UseGuards(MerchantAuthGuard)` to reconstruct a user-scoped Supabase client enforcing Postgres Row-Level Security.

### Complete MCP Surface

| Category | Names | Purpose |
|---|---|---|
| **Catalogue Tool (1)** | `search_merchant_catalogue` | Filter kirana SKUs by query, category, stock availability, and dietary tags |
| **Household & Schedule Tools (6)** | `get_household_profile`, `update_household_preferences`, `get_purchase_history`, `estimate_consumption`, `schedule_replenishment`, `pause_replenishment` | Profile preferences, pantry burn estimates, 1-tap replenishment cadence, and vacation pause windows |
| **Smart Basket Tools (4)** | `generate_smart_basket`, `optimize_basket_budget`, `modify_basket`, `approve_basket` | Deterministic cycle basket preparation, 3-phase budget optimization, quantity/swap edits, idempotency prep |
| **Order Tools (3)** | `place_approved_order`, `track_order`, `merchant_update_order` | Atomic order placement, live status timeline, merchant accept/partial-adjust/delivery with auto-refunds |
| **Budget & Insights Tools (2)** | `get_remaining_budget`, `get_spending_insights` | Monthly cap headroom and category ledger analytics |
| **Domain Resources (4 + Health)** | `merchant://{merchantId}/catalogue`, `household://{householdId}/profile`, `household://{householdId}/pantry`, `order://{orderId}/receipt`, `health://checks` | Guarded JSON/markdown state snapshots and runtime diagnostics |
| **MCP Prompts (4)** | `weekly_replenishment_copilot`, `budget_rescue_advisor`, `household_onboarding_extractor`, `kirana_stockout_resolver` | Structured assistant reasoning workflows anchored to real tools |
| **Interactive Widgets (4)** | `smart-basket` (`ui://widget/next-smart-basket.html`), `budget-meter` (`ui://widget/next-budget-meter.html`), `order-tracker` (`ui://widget/next-order-tracker.html`), `replenishment-calendar` (`ui://widget/next-replenishment-calendar.html`) | Next.js exported React UIs built via `@nitrostack/widgets` (`useWidgetSDK`, `useWidgetState`, `useTheme`) |

---

## Judge Quick-Start (Authenticated MCP & Two-Sided Demo)

Because `MCP_DEMO_MODE=false` is enforced on NitroCloud, unauthenticated MCP requests are rejected. Judges can test full authenticated MCP execution against an isolated Personal Demo household in 4 steps without any shared admin credentials:

1. Open **[https://gharpilot-ai.vercel.app](https://gharpilot-ai.vercel.app)** and click **Try GharPilot** -> **Consumer Demo** *(clones an isolated visitor sandbox via `clone_demo_household_for_user`)*.
2. Visit **[https://gharpilot-ai.vercel.app/app/assistant](https://gharpilot-ai.vercel.app/app/assistant)** and expand **For judges & developers — NitroStack MCP** at the bottom right.
3. Click **Copy MCP SSE URL** (`https://gharpilot-ai-6b18d82b-nitin-kumar-quadai.app.nitrocloud.ai/sse`) and **Copy My Session Token** *(exposes only your active visitor Bearer JWT—zero server keys)*.
4. In **NitroStudio** (`Add Server -> Other Project -> HTTP/SSE`, Auth = `Bearer Token`) or any SSE MCP client:
   - Run read-only tools like `get_household_profile`, `estimate_consumption`, `get_remaining_budget`, or `search_merchant_catalogue`.
   - Test `generate_smart_basket` -> `approve_basket` -> `place_approved_order`, then open **[https://gharpilot-ai.vercel.app/login](https://gharpilot-ai.vercel.app/login)** -> **Merchant Demo** to confirm and dispatch the simulated order.

---

## Local Setup & Environment Variables

### Prerequisites
- **Node.js `>= 20.0.0`** (matches NitroCloud runtime; `.nvmrc = 20`)
- An isolated **Supabase Postgres** project with migrations from [`supabase/migrations/`](supabase/migrations) applied

### Installation
```bash
npm install
npm --prefix src/widgets install
npm --prefix web install
```

### Configuration (Do Not Commit Real Values)
Copy `.env.example` -> `.env` (MCP server) and `web/.env.example` -> `web/.env.local` (Next.js app).

- **Root `.env` variable names:**
  `NODE_ENV`, `MCP_TRANSPORT_TYPE`, `NITROSTACK_APP_MODE` (`universal`), `HOST`, `PORT`, `ENABLE_CORS`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SECRET_KEY` *(or legacy `SUPABASE_SERVICE_ROLE_KEY`)*, `MCP_DEMO_MODE`, `DEMO_CONSUMER_EMAIL`, `DEMO_CONSUMER_PASSWORD`, `DEMO_MERCHANT_EMAIL`, `DEMO_MERCHANT_PASSWORD`, `HF_API_TOKEN` *(optional)*, `HF_MODEL_ID` *(optional)*.
- **Web `web/.env.local` variable names:**
  `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SECRET_KEY`, `CRON_SECRET`, `DEMO_CONSUMER_EMAIL`, `DEMO_CONSUMER_PASSWORD`, `DEMO_MERCHANT_EMAIL`, `DEMO_MERCHANT_PASSWORD`, `MCP_SERVER_URL`.

### Build & Run
```bash
npm run build                  # Compile NitroStack TypeScript server + 5 widget HTML bundles
npm test                       # Compile TS & run 18 unit/guard/domain tests
npm --prefix web run build     # Next.js TypeScript check, ESLint & 21-route production build
npm --prefix web run dev       # Start local web UI (http://localhost:3005)
```

---

## Security, Verification & Limitations

### Security Highlights
- **Row-Level Security + Guards:** Every user household table is protected by Postgres RLS; MCP tools enforce `@UseGuards(HouseholdAuthGuard)` and `@UseGuards(MerchantAuthGuard)` with `MCP_DEMO_MODE=false`.
- **Atomic RPCs & Idempotency:** `place_approved_order`, `merchant_update_order`, `cancel_order`, and `clone_demo_household_for_user` execute atomically inside `SECURITY DEFINER` Postgres functions using idempotency keys to block duplicate orders.
- **Zero Client Secrets:** `SUPABASE_SECRET_KEY` and `CRON_SECRET` never use `NEXT_PUBLIC_*` prefixes and are never logged or bundled client-side.

### Latest Verified Results
- **Unit, Domain & Guard Suite (`npm test`):** **18/18 passing** (paise delivery cliff, 3-phase budget optimizer + swap-then-deferral savings reconciliation, EMA cycle adaptation, bilingual EN/HI parser, zero-paid-key fallback, auth guards, PG error translator).
- **Web Production Build (`npm --prefix web run build`):** **21/21 routes** compiled, linted, and type-checked cleanly (`49b8272` live on Vercel).
- **Local Stabilized MCP Server Verification (`49b8272`):** Verified `version: "2025-06-18"` (`POST /mcp` returns `200` + session ID), `GET /sse` with `25s` `: keep-alive\n\n` frames and disabled HTTP socket timeout, `NITROSTACK_APP_MODE=universal` (`text/html;profile=mcp-app` + `_meta.ui.resourceUri` + `_meta['openai/outputTemplate']`), compact non-truncated basket output, and read-only authenticated tool execution.
- **Desktop & Mobile Read-Only Regression (`49b8272` Live Vercel):** Verified `/`, `/login`, `/app`, `/app/calendar`, `/app/orders`, `/app/insights`, `/app/assistant`, and `/merchant` at `1440px` and `390px` with `0` horizontal overflow, `0` console errors, `0` broken images, and `/api/cron/replenish` `401` guard.
- **Live NitroCloud `/sse` (`v3` / `8dc7319`):** Confirmed `/mcp/health` `200 OK`, unauthenticated rejection, Bearer JWT authentication, `16` tools, `4` prompts, `11` resources, repeated read-only execution (`get_household_profile`, `search_merchant_catalogue`, `get_remaining_budget`), and clean reconnection.

### Known Limitations
- **NitroCloud Step 4 Promotion & Hosted NitroChat (`FAIL` — Platform-Side Blockers):**
  - NitroCloud `v3` (`8dc7319`) remains **Live (Production)** (`mcpLive: true`), while subsequent builds (`v4` docs-only, `v5` polish, and `v6`/`v7` stabilization `49b8272` which initialized all `16 tools, 4 resources, 4 prompts, Mode: UNIVERSAL` inside the container) all failed at **Step 4: Deploying your MCP App to NitroStack Cloud** on NitroCloud's deployment plane. Because `v3` remains active on NitroCloud until Step 4 promotion succeeds, live NitroCloud still runs pre-`49b8272` code (`version: "2026-07-28"` where direct `POST /mcp` returns `500 -32603` and idle `/sse` lacks `25s` keep-alive pings beyond proxy timeouts).
  - Hosted NitroChat (`https://nitrochat-gharpilot-ai-chat-6b18da9b-nitin-kumar-quadai.app.nitrocloud.ai`) shows **Failed** (`chatLive: false`, `"Chat deployment failed — Request failed with status code 502"` on `/chat`, `/embed` pending, `/api/config` timeout, and prior OpenBao `403` secret sync error). External SSE MCP clients using `/app/assistant`'s **Copy My Session Token** work reliably.
- **Widget Host Rendering (`NOT VERIFIED` locally):** All 4 compiled `@nitrostack/widgets` HTML resources load via `resources/read`, while interactive iframe rendering inside NitroStudio desktop (`com.nitrostack.studio` UI, 30-item canvas display limit across 31 tools/resources/prompts) or hosted NitroChat has not been verified programmatically.
- **Optional Large Model & Timed Daily Cron (`NOT VERIFIED` live):** Opt-in `Qwen2.5-0.5B-Instruct` (~350MB browser download) and scheduled daily execution (`0 1 * * *` in `web/vercel.json`) rely on deterministic EN/HI fallback and manual/cron-secret triggers when not explicitly invoked.

---

## Future Roadmap
- **Beckn / ONDC Retail v1.2 Interoperability:** Populate `merchants.ondc_metadata` for live neighborhood kirana discovery and settlement.
- **WhatsApp / UPI Intent Approval Reminders:** Single-tap mobile approval prompts before replenishment cutoffs.
- **Shared Multi-Member Household Ledger:** Multi-user invites inside a single household pantry.

---

## License

Released under the [MIT License](LICENSE).
