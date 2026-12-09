# GharPilot AI — Architecture Decision Records (ADRs)

## ADR-001: Root NitroStack MCP Server + `web/` Next.js App Sharing `src/domain/`
- **Context:** NitroCloud GitHub auto-deploy (`NitroStack_Studio_Handbook.pdf` p.14) only accepts a Repository and Branch (no subdirectory option), and NitroStudio/NitroCloud expect `package.json`, `src/index.ts`, and `@nitrostack/core` at the repository root. Meanwhile, Vercel natively supports configuring `Root Directory = web/` for our Consumer/Merchant/3D Next.js application.
- **Decision:** Place the **NitroStack TypeScript MCP server at the repository root** (`package.json`, `src/index.ts`, `src/app.module.ts`, `src/modules/`, `src/widgets/`, `src/domain/`), and place the Next.js App Router web app in **`web/`** (configured in Vercel with Root Directory `web/`, importing pure-TS domain modules cleanly or syncing via build step).
- **Consequences:** 100% compatibility with NitroStudio local inspection, `.zip` upload, and NitroCloud GitHub auto-deploy at repo root, while Vercel deploys `web/` independently with zero business-logic duplication.

## ADR-002: Integer Paise Arithmetic for All Monetary Values
- **Context:** JavaScript IEEE-754 floating-point math causes precision errors (e.g., `0.1 + 0.2 !== 0.3`), unacceptable in deterministic budget caps and order totals.
- **Decision:** Store and compute all prices, fees, budgets, and ledger entries as integer `paise` (`bigint` in Postgres, `number` integer in TypeScript), formatting to `₹` only at presentation boundaries.
- **Consequences:** Guaranteed exact equality in budget checks, delivery fee thresholds, and ledger reconciliation.

## ADR-003: Supabase-Backed Local Kirana Portal Over Unofficial Quick-Commerce Scraping or Premature ONDC
- **Context:** Blinkit, Zepto, BigBasket, and Instamart offer no public consumer ordering APIs; ONDC requires legal KYC, FSSAI/GSTIN verification, and formal UAT conformance testing.
- **Decision:** Build a genuine two-sided local kirana inventory and order-management portal in Supabase (with optional Google Sheets CSV import) and design `merchants.ondc_metadata` + order states cleanly for future Beckn Retail v1.2 adaptation.
- **Consequences:** Real end-to-end persistence and merchant interaction during the hackathon without violating platform terms or fabricating third-party integrations.

## ADR-004: Hybrid Intelligence (Deterministic Core + Gemini NL Layer)
- **Context:** Pure LLM math hallucinates quantities, totals, and budget limits; pure rules feel rigid for conversational onboarding and explanations.
- **Decision:** Use deterministic TypeScript algorithms for consumption EMA, budget optimization, pricing, scheduling, approval gates, and idempotency; use Gemini Flash (with Zod validation + rule fallback) exclusively for NL preference extraction, swap rationale, and narrative insights.
- **Consequences:** Zero budget/math hallucinations while preserving natural conversational UX inside NitroChat/ChatGPT.

## ADR-005: Brand-New Isolated Supabase Project (`gharpilot-ai`)
- **Context:** Existing Supabase account contains `promptwars-hackathon` (`ldngtlexkqaavbncvwat`).
- **Decision:** Never inspect, migrate, or write to `promptwars-hackathon`. Provision a fresh isolated Supabase project for GharPilot AI (or dedicated local Postgres/Supabase branch during pre-provision testing).
- **Consequences:** Complete data isolation and zero risk to previous hackathon projects.
