# GharPilot AI — Complete Technical Architecture, DB Schema, MCP Design & Algorithms

---

## 1. Selected Stack & System Boundaries

### 1.1 Recommended Stack (Verified Compatibility)
| Layer | Choice | Rationale |
|---|---|---|
| **MCP Server (Core Competition Artifact)** | **Official NitroStack TypeScript SDK** (`@nitrostack/core` ^1.1.3, `@nitrostack/cli`, `@nitrostack/widgets`, `zod`, `reflect-metadata`) | Mandatory per competition rules; compiles to `dist/` running on **Node 20** in **NitroCloud**; exposes Tools, Resources, Prompts, Guards, Tasks, and inline Next.js React Widgets (`src/widgets/`). |
| **Consumer + Merchant Web App & 3D Landing** | **Next.js (App Router, TypeScript)** + **Tailwind CSS** + **shadcn/ui** + **Three.js / `@react-three/fiber` / `@react-three/drei` / `gsap` / `lenis`** | Best fit for SSR landing SEO + dynamic authenticated Consumer (`/app`) and Merchant (`/merchant`) dashboards + API routes (`/api/*`) + seamless deployment on **Vercel**. Shares TypeScript domain logic (`packages/domain` or `shared` deterministic engine). |
| **Database, Auth & Realtime** | **Supabase** (Brand-new isolated project, e.g. `gharpilot-ai`; NEVER touch existing `promptwars-hackathon`) | Postgres 17 with RLS on every public table, Supabase Auth (email/magic-link + demo guest switch cleanly scoped), Realtime order status updates for Consumer & Merchant dashboards. |
| **AI Reasoning Layer** | **Google Gemini API** (free-tier verified Flash model via `@google/genai`, strictly server-side) | Used ONLY where NL intelligence adds value: parsing natural-language household requirements, explaining basket choices, suggesting culturally relevant swaps, and summarizing consumption trends. |
| **Background Scheduler** | **Vercel Cron / Supabase `pg_cron` -> Next.js/Backend Webhook** | Runs outside the stateless MCP server to scan due `replenishment_schedules`, call the shared deterministic `generateSmartBasket()` service, and insert `awaiting_approval` notifications. |

### 1.2 Monorepo / Workspace Topology (On D:)
```text
d:\Hackathon\NitroStack\GharPilot-AI\   # Repo Root = NitroStack MCP Server (NitroStudio & NitroCloud Auto-Deploy)
├── .nvmrc                              # 20 (matches NitroCloud Docker Node 20 runtime)
├── .planning/                          # Continuity, specs, ADRs, roadmap
├── package.json                        # Root NitroStack package (@nitrostack/core, @nitrostack/cli, engines >=20)
├── tsconfig.json                       # Targets ES2022 / NodeNext -> outputs dist/index.js
├── src/
│   ├── index.ts                        # reflect-metadata + AppModule bootstrap
│   ├── app.module.ts                   # @McpApp + @Module
│   ├── domain/                         # Pure-TS deterministic engines (consumption, budget optimizer, pricing, Zod schemas)
│   ├── common/                         # Guards (HouseholdAuthGuard, MerchantAuthGuard), LoggingInterceptor, Supabase client
│   ├── modules/                        # household/, catalogue/, basket/, orders/, insights/, health/
│   └── widgets/                        # @nitrostack/widgets Next.js UI (smart-basket, budget-meter, order-tracker, calendar)
├── web/                                # Next.js App Router Web App + 3D Landing + Consumer & Merchant Portals (Vercel Root Directory = web)
└── supabase/
    └── migrations/                     # Versioned SQL migrations + RLS policies + SECURITY DEFINER RPCs + seed data
```
> **Why Repo Root for MCP Server + `web/` for Next.js?**
> NitroCloud GitHub auto-deploy (`NitroStack_Studio_Handbook.pdf` p.14) only accepts a Repository + Branch (no subdirectory option), and NitroStudio validates `package.json`, `src/index.ts`, and `@nitrostack/core` at the project root. Putting the NitroStack server at repo root guarantees zero-friction NitroStudio & NitroCloud GitHub auto-deploy, while Vercel natively builds `web/` via `Root Directory = web` and shares `../src/domain/` pure TypeScript logic.

### 1.3 System Boundary & Data Flow Diagram
```text
[AI Clients: NitroChat / ChatGPT / Claude / NitroStudio]
        │  (MCP over Streamable HTTP / SSE + OAuth/API-Key/Scoped Token)
        ▼
┌──────────────────────────────────────────────────────────┐
│  NitroCloud: Repo Root MCP Server (@nitrostack/core)     │
│  Guards -> Middleware -> Interceptors -> Pipes -> Tools  │
│  + Resources + Prompts + @Widget React Components        │
└──────────────────────────┬───────────────────────────────┘
                           │ Calls shared src/domain/ engine
                           ▼
┌──────────────────────────────────────────────────────────┐
│  Supabase Postgres 17 (Isolated Project: gharpilot-ai)   │
│  RLS Enabled on ALL public tables + SECURITY DEFINER RPCs│
│  Tables: households, pantry_items, merchants, products,  │
│  schedules, smart_baskets, orders, budget_ledger, logs   │
└──────────────────────────▲───────────────────────────────┘
                           │
        ┌──────────────────┴──────────────────┐
        │                                     │
┌───────┴────────────────┐         ┌──────────┴───────────┐
│ Vercel: web/           │         │ Vercel Cron / Worker │
│ - 3D Landing (/)       │         │ - Scans due cycles   │
│ - Consumer App (/app)  │         │ - Creates awaiting   │
│ - Merchant (/merchant) │         │   approval baskets   │
└────────────────────────┘         └──────────────────────┘
```

---

## 2. Database Schema (Supabase Postgres 17)

Every public table uses `uuid primary key default gen_random_uuid()`, `created_at timestamptz not null default now()`, `updated_at timestamptz not null default now()`, explicit `ON DELETE` foreign keys, indexes on hot columns, and **Row-Level Security (RLS) enabled**.

### 2.1 Core Tables & Triggers
0. **Signup Trigger (`handle_new_user`) & Order Sequence (`gp_order_seq`):**
   - `CREATE SEQUENCE IF NOT EXISTS public.gp_order_seq START 1001;` (generates human-readable `'GP-' || nextval('public.gp_order_seq')`).
   - `CREATE FUNCTION public.handle_new_user()` (`SECURITY DEFINER`) attached `AFTER INSERT ON auth.users` inserts a corresponding `public.profiles` row (`id = new.id`, `role = coalesce(new.raw_user_meta_data->>'role', 'consumer')`, `full_name = coalesce(new.raw_user_meta_data->>'full_name', 'Household User')`).
1. **`profiles`**
   - `id uuid PK references auth.users(id) on delete cascade`
   - `role text not null check (role in ('consumer','merchant','admin')) default 'consumer'`
   - `full_name text not null`, `phone text`, `created_at`, `updated_at`
2. **`households`**
   - `id uuid PK`, `owner_id uuid not null references profiles(id) on delete cascade`
   - `name text not null` (e.g., `"Sharma Family"`)
   - `member_count int not null check (member_count between 1 and 20) default 2`
   - `dietary_preferences text[] not null default '{}'` (e.g., `{'vegetarian','low-sugar'}`)
   - `brand_preferences jsonb not null default '{}'` (e.g., `{"tier":"value_or_preferred","avoid_brands":[]}`)
   - `monthly_budget_paise bigint not null check (monthly_budget_paise >= 0)` *(Store money as integer **paise** to eliminate floating-point rounding bugs!)*
   - `cycle_budget_paise bigint not null check (cycle_budget_paise >= 0)`
   - `timezone text not null default 'Asia/Kolkata'`
   - `default_merchant_id uuid references merchants(id) on delete set null`
   - `delivery_address jsonb not null default '{}'`
   - `vacation_start date`, `vacation_end date`
   - `is_demo boolean not null default false`
3. **`merchants`**
   - `id uuid PK`, `owner_id uuid not null references profiles(id) on delete cascade`
   - `store_name text not null`, `locality text not null`, `city text not null default 'Bengaluru'`
   - `delivery_fee_paise int not null default 0`, `free_delivery_above_paise int not null default 49900`
   - `min_order_paise int not null default 19900`, `is_active boolean not null default true`
   - `sheet_sync_url text`, `last_synced_at timestamptz`
   - `ondc_metadata jsonb not null default '{}'` *(Future Phase 2 readiness: `fssai_no`, `gstin`, `serviceability_radius_km`)*
4. **`merchant_products`**
   - `id uuid PK`, `merchant_id uuid not null references merchants(id) on delete cascade`
   - `sku text not null`, `name text not null`, `brand text not null`, `category text not null`
   - `unit_label text not null` (e.g., `"5 kg"`, `"1 L"`), `unit_grams_or_ml int not null`
   - `mrp_paise int not null check (mrp_paise >= 0)`, `selling_price_paise int not null check (selling_price_paise >= 0)`
   - `stock_qty int not null default 0 check (stock_qty >= 0)`, `is_available boolean not null default true`
   - `dietary_tags text[] not null default '{}'`
   - `substitute_group text` (e.g., `'whole_wheat_atta'`, `'toor_dal'`, `'milk_toned'`) — enables deterministic same-group swaps!
   - `unique (merchant_id, sku)`
5. **`household_essentials`** (Configured pantry staples)
   - `id uuid PK`, `household_id uuid not null references households(id) on delete cascade`
   - `preferred_product_id uuid references merchant_products(id) on delete set null`
   - `canonical_name text not null`, `category text not null`, `substitute_group text`
   - `default_qty int not null default 1 check (default_qty >= 1)`
   - `base_cycle_days int not null default 14 check (base_cycle_days between 1 and 180)`
   - `ema_cycle_days numeric(6,2) not null default 14.00`
   - `priority text not null check (priority in ('must_have','flexible','optional')) default 'must_have'`
   - `last_confirmed_order_at timestamptz`, `next_due_at timestamptz`
   - `user_stock_signal text check (user_stock_signal in ('normal','low','plenty')) default 'normal'`
   - `is_paused boolean not null default false`
6. **`replenishment_schedules`**
   - `id uuid PK`, `household_id uuid not null references households(id) on delete cascade`
   - `cadence text not null check (cadence in ('daily','twice_weekly','weekly','biweekly','monthly')) default 'weekly'`
   - `preferred_day_of_week int check (preferred_day_of_week between 0 and 6)`
   - `preferred_slot text not null default '07:00-09:00'`
   - `next_run_at timestamptz not null`, `is_active boolean not null default true`
7. **`smart_baskets`**
   - `id uuid PK`, `household_id uuid not null references households(id) on delete cascade`
   - `merchant_id uuid not null references merchants(id) on delete restrict`
   - `schedule_id uuid references replenishment_schedules(id) on delete set null`
   - `cycle_key text not null` (e.g. `'sched:<schedule_id>:<YYYY-MM-DD>'` for scheduled runs or `'adhoc:<uuid>'` for manual runs—prevents collisions across daily/weekly cadences and allows regenerating after `'skipped'`)
   - `status text not null check (status in ('draft','awaiting_approval','approved','converted_to_order','skipped','expired')) default 'draft'`
   - `subtotal_paise bigint not null`, `delivery_fee_paise bigint not null default 0`, `total_paise bigint not null`
   - `budget_cap_paise bigint not null`, `estimated_savings_paise bigint not null default 0`
   - `optimization_notes jsonb not null default '[]'`
   - `approved_at timestamptz`
   - `unique (household_id, cycle_key)` *(Unique partial/active cycle protection; skipped baskets can transition or use revision suffix if user explicitly re-runs)*
8. **`smart_basket_items`**
   - `id uuid PK`, `basket_id uuid not null references smart_baskets(id) on delete cascade`
   - `essential_id uuid references household_essentials(id) on delete set null`
   - `product_id uuid not null references merchant_products(id) on delete restrict`
   - `qty int not null check (qty >= 1)`, `unit_price_paise int not null`, `line_total_paise bigint not null`
   - `priority text not null`, `reason text not null`, `was_substituted boolean not null default false`, `original_product_id uuid`
9. **`orders`**
   - `id uuid PK`, `order_number text not null unique`
   - `household_id uuid not null references households(id) on delete restrict`
   - `merchant_id uuid not null references merchants(id) on delete restrict`
   - `basket_id uuid not null unique references smart_baskets(id) on delete restrict` *(1-to-1 lock prevents 2 orders from 1 basket)*
   - `idempotency_key text not null unique`
   - `status text not null check (status in ('pending_merchant','confirmed','partially_adjusted','rejected','packed','out_for_delivery','delivered','cancelled')) default 'pending_merchant'`
   - `subtotal_paise bigint not null`, `delivery_fee_paise bigint not null`, `total_paise bigint not null`
   - `payment_mode text not null default 'pay_on_delivery_demo'`
   - `merchant_note text`, `confirmed_at timestamptz`, `delivered_at timestamptz`
10. **`order_items`** (Immutable price snapshot at order time)
    - `id uuid PK`, `order_id uuid not null references orders(id) on delete cascade`
    - `product_id uuid not null references merchant_products(id) on delete restrict`
    - `product_name_snapshot text not null`, `unit_snapshot text not null`
    - `qty int not null check (qty >= 1)`, `unit_price_paise int not null`, `line_total_paise bigint not null`
    - `fulfillment_status text not null check (fulfillment_status in ('pending','available','unavailable','substituted')) default 'pending'`
11. **`budget_ledger`** (Append-only financial audit log per household/month)
    - `id uuid PK`, `household_id uuid not null references households(id) on delete cascade`
    - `order_id uuid references orders(id) on delete set null`
    - `month_key text not null` (e.g., `'2026-12'`)
    - `entry_type text not null check (entry_type in ('order_debit','order_refund','manual_adjustment'))`
    - `amount_paise bigint not null`, `description text not null`
12. **`notifications`** & **`mcp_audit_logs`**
    - `notifications`: `id uuid PK default gen_random_uuid()`, `user_id uuid not null references profiles(id) on delete cascade`, `household_id uuid references households(id) on delete cascade`, `type text not null check (type in ('basket_ready','budget_alert','order_update','vacation_info'))`, `title text not null`, `body text not null`, `read_at timestamptz`, `created_at timestamptz not null default now()`
    - `mcp_audit_logs`: `id uuid PK default gen_random_uuid()`, `request_id text not null`, `actor_id uuid references profiles(id) on delete set null`, `tool_name text not null`, `status text not null check (status in ('success','error','denied'))`, `duration_ms int not null check (duration_ms >= 0)`, `error_code text`, `metadata jsonb not null default '{}'`, `created_at timestamptz not null default now()`

### 2.2 Complete Supabase RLS Policy Matrix & Demo Auth Flow
- **Every public table has `ALTER TABLE ... ENABLE ROW LEVEL SECURITY;`.**
- **`profiles`**: `SELECT`/`UPDATE` only where `(select auth.uid()) = id` (`INSERT` handled solely by `handle_new_user()` trigger).
- **`households`**: `SELECT`/`INSERT`/`UPDATE`/`DELETE` where `(select auth.uid()) = owner_id`.
- **`household_essentials` & `replenishment_schedules`**: `SELECT`/`INSERT`/`UPDATE`/`DELETE` where `exists (select 1 from households h where h.id = household_id and h.owner_id = (select auth.uid()))`.
- **`smart_baskets` & `smart_basket_items`**: `SELECT`/`INSERT`/`UPDATE`/`DELETE` for household owner (`h.owner_id = (select auth.uid())`), using `status in ('draft','awaiting_approval')` check on direct client updates; transitions to `'converted_to_order'` happen inside `SECURITY DEFINER` RPCs.
- **`merchants` & `merchant_products`**: `SELECT` allowed to `authenticated` (and `anon` for public landing catalog preview where `is_active = true`); `INSERT`/`UPDATE`/`DELETE` restricted to `merchants.owner_id = (select auth.uid())`.
- **`orders` & `order_items`**: `SELECT` allowed to household owner OR merchant owner (`m.owner_id = (select auth.uid())`); **direct client `INSERT`/`UPDATE`/`DELETE` denied**—all order creation & state changes go through `SECURITY DEFINER` Postgres RPCs (`place_approved_order`, `merchant_update_order`, `cancel_order`) that verify ownership/role inside SQL.
- **`budget_ledger`**: `SELECT`-only for household owner; **no direct `INSERT`/`UPDATE`/`DELETE` by authenticated clients** (prevents forging `'order_refund'` rows; written exclusively by `SECURITY DEFINER` RPCs / `service_role`).
- **`notifications`**: `SELECT`/`UPDATE` (`read_at` only) where `(select auth.uid()) = user_id`.
- **`mcp_audit_logs`**: `SELECT`-only where `(select auth.uid()) = actor_id`; written solely by MCP server via `service_role`.
- **Demo Persona Switcher (`/api/auth/demo`):** Rather than weakening RLS, `/api/auth/demo` signs into seeded Supabase Auth demo accounts (*Priya Sharma — Consumer* and *Ramesh Gupta — Merchant*, whose households have `is_demo = true`) server-side and sets standard Supabase Auth cookies so `(select auth.uid())` RLS applies identically in demo and real accounts.
- `service_role` key stays **strictly server-side** (never bundled into Next.js client JS or React widgets). When NitroStack MCP server executes, it validates `ctx.auth.subject` and passes `p_actor_id` into ownership-checked RPCs.

---

## 3. NitroStack MCP Architecture (Repo Root `src/`)

### 3.1 Auth & Security Guards (`@UseGuards`) — Dual-Mode Handshake
- **Mode A — Production / OAuth 2.1 (`OAuthGuard` / `JwtGuard`):** Follows NitroStack's `typescript-oauth` pattern validating Supabase Auth JWTs (via `SUPABASE_JWT_SECRET` / JWKS endpoint) so `ctx.auth.subject === auth.users.id` and `ctx.auth.role` maps to consumer/merchant permissions.
- **Mode B — Judging & NitroStudio Demo Mode (`ScopedDemoGuard`):** When connecting via NitroChat / ChatGPT `No Auth` during live hackathon evaluation (or NitroStudio local STDIO), if `MCP_DEMO_MODE === 'true'` and no user Bearer JWT is present, `ScopedDemoGuard` binds `ctx.auth.subject = DEMO_CONSUMER_USER_ID` **strictly restricted to records where `households.is_demo = true`** (and `ApiKeyGuard` for merchant demo actions). Real user records are never accessible in demo mode.
- **Pipeline:** `Guard -> LoggingMiddleware -> Idempotency/ResponseInterceptor -> Zod Input Pipe -> Tool Handler -> ExceptionFilter`.

### 3.2 Complete MCP Tool Inventory (15 Core + 1 Merchant Tool) & Error Codes
All monetary values returned in both **paise (exact integer)** and **formatted INR (`₹`)**; all inputs validated via **Zod**.

**Standardized Error Envelope:** `{ error: { code, message, details? } }`
- `ERR_UNAUTHORIZED` — Missing/invalid token or demo guard scope violation
- `ERR_BUDGET_EXCEEDED` — `must_have` items exceed `effective_cap_paise` without `allow_budget_override`
- `ERR_MIN_ORDER_NOT_MET` — Basket subtotal `< merchant.min_order_paise`
- `ERR_STOCK_INSUFFICIENT` — Requested quantity exceeds live `merchant_products.stock_qty`
- `ERR_PRICE_CHANGED` — Live catalog price changed since draft; basket refreshed for re-approval
- `ERR_BASKET_ALREADY_ORDERED` — Basket already `converted_to_order` with a different `idempotency_key`
- `ERR_VACATION_ACTIVE` — Household is currently within `vacation_start..vacation_end`

**Key Input Contracts for Mutating Tools:**
- `modify_basket`: `{ basket_id, action: 'set_qty' | 'add_item' | 'remove_item' | 'swap_product' | 'skip_item', product_id, qty?, replacement_product_id? }`
- `pause_replenishment`: `{ household_id, scope: 'household_vacation' | 'essential_item', start_date?, end_date?, essential_id?, resume?: boolean }`
- `merchant_update_order`: `{ order_id, action: 'confirm' | 'partial_adjust' | 'reject' | 'pack' | 'out_for_delivery' | 'deliver', unavailable_product_ids?: string[], merchant_note?: string }`

| # | Tool Name | Auth Guard | `taskSupport` | `@Widget` Binding | Responsibility & Determinism |
|---|---|---|---|---|---|
| 1 | `get_household_profile` | Household | `forbidden` | — | Fetch household size, dietary rules, brand prefs, monthly budget, vacation window, default kirana. |
| 2 | `update_household_preferences` | Household | `forbidden` | — | Update member count, dietary tags, monthly/cycle budget, or delivery slot. |
| 3 | `get_purchase_history` | Household | `forbidden` | — | Return confirmed/delivered orders and item frequency intervals. |
| 4 | `estimate_consumption` | Household | `optional` | — | Deterministic burn-rate calculation across all `household_essentials`; flags `due_soon` / `overdue`. |
| 5 | `get_remaining_budget` | Household | `forbidden` | `budget-meter` | Computes `monthly_budget - sum(order_debits) + refunds`, days left in month, safe cycle cap. |
| 6 | `search_merchant_catalogue` | Public/Auth | `forbidden` | — | Search real `merchant_products` by keyword, category, dietary tag, max price, and in-stock status. |
| 7 | `generate_smart_basket` | Household | `optional` | `smart-basket` | Combines `estimate_consumption` + `search_merchant_catalogue` + `get_remaining_budget` to create/refresh `draft` basket; respects vacation mode. |
| 8 | `optimize_basket_budget` | Household | `optional` | `budget-meter` | Deterministic greedy/priority optimizer: swaps cheaper `substitute_group` SKUs or trims `optional` -> `flexible` items until `total <= budget_cap`. |
| 9 | `schedule_replenishment` | Household | `forbidden` | `replenishment-calendar` | Create/update cadence (`daily`/`weekly`/`biweekly`/`monthly`) and delivery slot; calculates `next_run_at`. |
| 10 | `approve_basket` | Household | `forbidden` | `smart-basket` | Verifies basket is `draft`/`awaiting_approval`, recalculates live merchant prices & budget cap, marks `approved` with timestamp. |
| 11 | `modify_basket` | Household | `forbidden` | `smart-basket` | Add/remove item, update qty, swap substitute SKU, or skip an item for current cycle; recalculates totals deterministically. |
| 12 | `place_approved_order` | Household | `forbidden` | `order-tracker` | Requires `basket.status === 'approved'` + `idempotency_key`. Invokes atomic `place_approved_order` RPC: checks idempotency first, locks basket & sorted stock `FOR UPDATE`, creates `orders` + `order_items`, debits `budget_ledger`. *(EMA updates later upon merchant `confirmed` / `delivered`.)* |
| 13 | `track_order` | Household | `forbidden` | `order-tracker` | Live order status, item availability, merchant notes, and delivery stage. |
| 14 | `pause_replenishment` | Household | `forbidden` | `replenishment-calendar` | Sets `vacation_start`/`vacation_end` (in `household.timezone`), marks overlapping `awaiting_approval` baskets `'skipped'`, shifts `next_due_at` & `next_run_at`, or pauses a single essential item. |
| 15 | `get_spending_insights` | Household | `optional` | `budget-meter` | Deterministic spend by category, budget adherence %, substitution savings, plus optional Gemini narrative summary. |
| 16 | `merchant_update_order` | Merchant | `forbidden` | `order-tracker` | Invokes atomic `merchant_update_order` RPC to confirm, partially adjust (restoring stock & posting idempotent `'order_refund'`), reject, or advance delivery status. |

### 3.3 MCP Resources (`@Resource`) — 5 Context Endpoints
1. `household://{householdId}/profile` — JSON profile, dietary tags, active budget rules
2. `household://{householdId}/pantry` — JSON essentials list with `ema_cycle_days` & `days_remaining`
3. `merchant://{merchantId}/catalogue` — Live JSON inventory, prices, stock status
4. `order://{orderId}/receipt` — Immutable itemized order snapshot & fulfillment status
5. `health://checks` — Built-in NitroStack `HealthModule` vitality check

### 3.4 MCP Prompts (`@Prompt`) — 4 Reusable Agent Workflows
1. `weekly_replenishment_copilot` — Guides agent: check vacation status -> `get_remaining_budget` -> `generate_smart_basket` -> if over budget run `optimize_basket_budget` -> present `smart-basket` widget for human approval (never auto-place order).
2. `budget_rescue_advisor` — Explains price hikes, proposes high-value `substitute_group` swaps while preserving `must_have` nutrition staples.
3. `household_onboarding_extractor` — Converts natural-language family description into structured `update_household_preferences` + starter essentials args.
4. `kirana_stockout_resolver` — Handles merchant partial-availability alerts by finding in-stock dietary-compliant alternatives.

### 3.5 Interactive NitroStack React Widgets (`src/widgets/` via `@nitrostack/widgets`)
Built using `useWidgetSDK()` (`isReady`, `getToolOutput<T>()`, `callTool()`, `sendFollowUpMessage()`) and `useWidgetState()`:
1. **`smart-basket`**: Interactive basket card list with +/- qty steppers (`callTool('modify_basket')`), substitute swap chips, budget progress bar, and explicit **Approve & Order** button (`callTool('approve_basket')` -> `callTool('place_approved_order')`).
2. **`budget-meter`**: Visual INR monthly budget gauge, category spend breakdown, and 1-click **Auto-Optimize to Budget** trigger (`callTool('optimize_basket_budget')`).
3. **`order-tracker`**: Live timeline (`Pending Kirana` -> `Confirmed` -> `Packed` -> `Out for Delivery` -> `Delivered`), itemized availability badges, and refresh trigger (`callTool('track_order')`).
4. **`replenishment-calendar`**: Upcoming 14-day schedule view, vacation toggle, and 1-click Skip Next Delivery (`callTool('pause_replenishment')`).

---

## 4. Deterministic Algorithms & Hybrid AI Boundary

### 4.1 Deterministic Consumption Estimation Algorithm
For each `household_essentials` item $i$:
1. **Family-Size Baseline & Initialization:** When no confirmed history exists, effective cycle $C_0 = \text{base\_cycle\_days} \times \left(\frac{2}{\max(1, \text{member\_count})}\right)^{0.65}$ (sub-linear scaling reflects shared cooking efficiencies in larger households), clamped to $[2, 120]$ days.
   - If `last_confirmed_order_at IS NULL`, initialize `next_due_at = now() + C_0` (or `now()` when user opts to populate their initial onboarding basket immediately).
   - If `member_count` changes from $M_{\text{old}}$ to $M_{\text{new}}$, rescale `ema_cycle_days` proportionally by $(M_{\text{old}}/M_{\text{new}})^{0.65}$ clamped to $[2, 120]$.
2. **Confirmed Interval Calibration (EMA):** Strictly upon merchant `confirmed` (or `delivered` if not already updated for that order), observed interval $\Delta t = \text{days}(t_{\text{new}} - t_{\text{prev}})$ updates:
   $$\text{ema\_cycle\_days}_{\text{next}} = 0.7 \times \text{ema\_cycle\_days}_{\text{curr}} + 0.3 \times \text{clamp}(\Delta t, 1, 180)$$
3. **1-Tap User Calibration Adjustment:**
   - `'low'` ("finished early"): halves current remaining days and reduces `ema_cycle_days` by `15%`.
   - `'plenty'` ("still half full"): adds `0.5 * ema_cycle_days` to `next_due_at` and increases `ema_cycle_days` by `15%`.
4. **Due Window, `recommended_qty` & Urgency Score:**
   - $\text{days\_remaining} = \text{ceil}((t_{\text{due}} - t_{\text{now}}) / 86400\text{s})$.
   - Item enters Smart Basket if `not is_paused` and `days_remaining <= lookahead_days` (default `3` days before next delivery slot).
   - `recommended_qty`: $\text{clamp}(\text{round}(\text{default\_qty} \times \max(1, \text{cadence\_days} / \text{ema\_cycle\_days})), 1, 10)$ (e.g., if milk has a 2-day cycle on a 7-day weekly basket, or defaults to `default_qty` for weekly staples).
   - $\text{urgency\_score} = \text{priority\_weight} \times (1 + \max(0, -\text{days\_remaining}) \times 0.25)$, where `must_have = 3`, `flexible = 2`, `optional = 1`.

### 4.2 Deterministic Budget Optimization Algorithm
Define `effective_cap_paise = min(cycle_budget_paise, remaining_monthly_budget_paise)`. Given candidate basket items:
1. **Exact Total & Minimum Order Check:** Recompute `subtotal = sum(qty * selling_price_paise)` + `delivery_fee` (`0` if `subtotal >= free_delivery_above_paise`, else `merchant.delivery_fee_paise`). Check `subtotal >= merchant.min_order_paise` (if below, add highest-urgency due item or return `ERR_MIN_ORDER_NOT_MET`).
2. If `total <= effective_cap_paise`: return basket unchanged (`status: 'within_budget'`).
3. **Phase A1 — Value Brand Swaps (Lower Unit Price & Lower/Equal Pack Price):**
   - Find in-stock `merchant_products` in the same `substitute_group` matching `dietary_preferences` with lower unit price (`selling_price_paise / unit_grams_or_ml`) AND `alt.selling_price_paise < current.selling_price_paise`. Sort by highest total savings and apply greedily, recomputing `subtotal + delivery_fee` after each mutation!
4. **Phase A2 — Pack-Size Downsize (Lower Out-of-Pocket Pack Price):**
   - If still `> effective_cap_paise`, search same `substitute_group` for smaller in-stock pack sizes where `alt.selling_price_paise < current.selling_price_paise` (explicitly noting unit-price trade-off in `optimization_notes` for transparency). Recompute `subtotal + delivery_fee` after each swap.
5. **Phase B — Priority-Based Quantity Trim / Deferral:**
   - If still over budget, trim `qty` down to `1` or defer items in strict reverse priority: `optional` (lowest urgency first) -> `flexible` -> **never auto-drop `must_have`**. Recompute `subtotal + delivery_fee` after every step (catching the `free_delivery_above_paise` cliff so a trim doesn't accidentally add delivery fee and increase total!).
6. **Phase C — Hard Safety Guardrail:**
   - If `must_have` items alone still exceed `effective_cap_paise`, return explicit `ERR_BUDGET_EXCEEDED` metadata (`requires_budget_override: true`, exact shortfall `₹`), and block `approve_basket` unless user passes `allow_budget_override: true` or removes an item manually.

### 4.3 Atomic Order RPCs, Idempotency & Merchant Refund Flows (`SECURITY DEFINER`)
1. **`place_approved_order(p_actor_id, p_basket_id, p_idempotency_key)`:**
   - **Step 1 (Idempotency Check First):** Query `orders WHERE idempotency_key = p_idempotency_key`. If found, verify `household.owner_id = p_actor_id` and `basket_id = p_basket_id` (mismatch raises `ERR_IDEMPOTENCY_CONFLICT`) and return the existing order immediately.
   - **Step 2 (Basket & Ownership Lock):** `SELECT ... FROM smart_baskets WHERE id = p_basket_id FOR UPDATE`, verify `household.owner_id = p_actor_id`. If `status = 'converted_to_order'`, raise `ERR_BASKET_ALREADY_ORDERED`. Require `status = 'approved'`.
   - **Step 3 (Live Price, Min-Order & Stock Lock):** Lock matching `merchant_products` rows `FOR UPDATE ORDER BY id` (deadlock-free deterministic lock order). Verify `is_available = true`, `stock_qty >= qty` (else `ERR_STOCK_INSUFFICIENT`), and live `selling_price_paise` matches basket snapshot (if changed, update basket back to `'awaiting_approval'` and return `ERR_PRICE_CHANGED`). Verify `subtotal >= min_order_paise`.
   - **Step 4 (Atomic Commit):** Generate `order_number = 'GP-' || nextval('gp_order_seq')`, insert `orders` (`status = 'pending_merchant'`) + `order_items`, decrement `merchant_products.stock_qty`, update `smart_baskets.status = 'converted_to_order'`, and insert `budget_ledger` (`entry_type = 'order_debit'`, `amount_paise = total_paise`).
2. **`merchant_update_order(p_actor_id, p_order_id, p_action, p_unavailable_product_ids, p_merchant_note)`:**
   - Verify `merchants.owner_id = p_actor_id`. Lock `orders` `FOR UPDATE`.
   - On `'confirm'`: set `status = 'confirmed'`, `confirmed_at = now()`, update `household_essentials.last_confirmed_order_at` & `ema_cycle_days`.
   - On `'partial_adjust'`: mark specified `order_items` `'unavailable'`, restore their `stock_qty`, recompute new `subtotal` & `delivery_fee_paise` (waiving extra delivery fee if merchant-caused shortfall pushed below free-delivery threshold), calculate `refund_paise = old_total - new_total`, update `orders` (`status = 'partially_adjusted'`), post idempotent `budget_ledger` `'order_refund'` (guarded by `UNIQUE(order_id, entry_type)` or deterministic ledger ref for adjustment), and update `ema_cycle_days` for fulfilled items.
   - On `'reject'` (or consumer `'cancel_order'` while `'pending_merchant'`): restore all `stock_qty`, post idempotent `'order_refund'` for full `total_paise`, insert consumer notification.

### 4.4 Hybrid AI Boundary (Gemini API)
- **AI DOES:** Natural-language preference extraction, explaining *why* an item was added or swapped in warm human language, suggesting recipe-aware substitutions when a kirana item is out of stock, and generating concise monthly spending narratives.
- **AI NEVER DOES:** Compute final prices, compute `remaining_budget`, override `must_have` rules silently, or bypass `approve_basket` / `idempotency_key`.

---

## 5. Merchant Integration Plan

1. **MVP Real Integration (Live Supabase Storefront + Portal):**
   - Seed 2 realistic neighborhood stores (*Gupta Fresh & Staples* and *Annapurna Organic Kirana*) with 40+ authentic Indian grocery SKUs (atta, rice, dals, dairy, oils, spices, tea/coffee, cleaning staples) with real unit weights, MRP, selling price, and stock counts.
   - Store owners log into `/merchant` to edit live prices/stock, import/export CSV, and accept/adjust/reject incoming GharPilot orders in real time.
2. **Google Sheets Sync Adapter (Phase 2 Stretch):**
   - Merchants who track inventory in Google Sheets can paste a published CSV/Sheet URL; a server-side parser validates headers (`sku, name, brand, category, unit_label, mrp, price, stock_qty`) with Zod and upserts `merchant_products`.
3. **Clear Honesty Labeling:**
   - UI and README explicitly label local kirana stores as **Participating Demo Kirana Stores backed by live Supabase persistence**, and explicitly state that Blinkit/Zepto/BigBasket ordering APIs are not used/invented.
   - Include an architectural **ONDC Beckn v1.2 Adapter Blueprint** (`search/select/init/confirm` mapping) for post-hackathon expansion.
