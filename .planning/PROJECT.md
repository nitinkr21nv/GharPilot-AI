# GharPilot AI — Project Overview, Competition Analysis & Risk Register

> **Tagline:** Set Once. Stay Stocked.
> **Original Product Reimagined:** BigBasket (and the traditional repetitive grocery-shopping & bbDaily replenishment workflow)
> **Development Mode:** Mode 4 — Extended Hackathon (Multi-day NitroStack "MCP to the Moon" Buildathon, Solo Track)
> **Status:** Phase 1 — Planning & Architecture Complete (Pending User Review)

---

## 1. Competition Rules & Requirements Analysis

Source documents inspected in `references/`:
- `references/Buildathon Guidebook.pdf`
- `references/Hackathons_Do's&Don'ts.pdf`
- `references/NitroStack_Studio_Handbook.pdf`
- `references/nitrostack_resources.pdf`
- Official docs verified via web search: `nitrostack.ai/sdk`, `nitrostack.ai/studio`, `nitrostack.ai/cloud`, `nitrostack.ai/nitrochat`, `docs.nitrostack.ai`

### 1.1 Official Problem Statement & Focus
- **Core Mandate:** Either **Path 1: MCPify an Existing Product** (take a well-known product people already understand and reimagine **one specific workflow** inside it using MCP) or **Path 2: Open Innovation** (start with a real problem where MCP enables a new solution).
- **GharPilot AI Alignment:** Path 1 — reimagining **BigBasket / traditional repetitive grocery replenishment** into an autonomous, budget-aware household essentials & local kirana coordination workflow powered by MCP.
- **Six Official Hackathon Tracks:** Per `Hackathons_Do's&Don'ts.pdf` (p.2), submissions must align with one of the six official tracks. Public NitroStack hackathon track listings enumerate: (1) BFSI & FinTech, (2) Education & Research, (3) Enterprise AI & Workplace Automation, (4) HealthTech & Life Sciences, (5) Manufacturing & Industry 4.0, and (6) **Open Innovation** (primary track for GharPilot AI; secondary alignment with **BFSI & FinTech** via deterministic household grocery budget control). *Assumption to verify:* Confirm the exact track dropdown labels in the cohort's Discord `#hackathon-guide` / Submission Portal.

### 1.2 Eligibility & Development Rules
- **Team Size:** Strictly **solo hackathon** (`Buildathon Guidebook.pdf`, p.9).
- **Mandatory SDK:** Build the MCP server exclusively using the **official NitroStack TypeScript SDK (`@nitrostack/core` + `@nitrostack/cli` + `@nitrostack/widgets`)**. Using unsupported MCP frameworks or Python SDK for NitroCloud deployment is disallowed (`Hackathons_Do's&Don'ts.pdf`, p.4).
- **Node.js Runtime Constraint:** NitroStudio requires Node.js 18+ (20.x recommended); **NitroCloud Docker containers run Node 20 internally** (`NitroStack_Studio_Handbook.pdf`, p.1). Local machine currently runs Node `v26.13.1`, so we will include `.nvmrc` (`20`), target Node 20 in `tsconfig.json`/`engines`, and verify compilation under Node 20 compatibility via `npm run build` -> `dist/index.js`.
- **Pre-existing Code & AI Usage Rules:**
  - Use AI tools responsibly for debugging, refactoring, prompt optimization, and testing; do not blindly copy-paste unverified code (`Hackathons_Do's&Don'ts.pdf`, p.3 & p.5).
  - Understand every piece of code included in the repository.
  - Mock/demonstration data is explicitly permitted where real external partner APIs are unavailable (`Buildathon Guidebook.pdf`, p.3), provided it is clearly labeled and not misrepresented as live third-party integrations.
- **Security & Repo Hygiene:**
  - Repository must remain **public** until judging is complete.
  - Never commit `.env`, API keys, access tokens, credentials, or `node_modules`.
  - Keep `main` branch stable, tested, and deployable at all times.

### 1.3 Mandatory Submission, Deployment & Social Requirements
| Requirement | Specific Mandate | Verification Source |
|---|---|---|
| **NitroCloud Deployment** | Deploy MCP server to NitroCloud using the **organizer-provided account**; test live `{serviceUrl}/sse` URL before submitting | `Hackathons_Do'ts` p.2–4, `Studio Handbook` p.13–17 |
| **GitHub Repo + Sample Apps** | Public GitHub repo with clear `README.md` (overview, install, env vars, architecture, usage) + submit project to official NitroStack **Sample Apps** GitHub repo | `Hackathons_Do's&Don'ts.pdf` p.2–4 |
| **Demo Video** | **Under 3 minutes** covering problem statement, solution, and live working demonstration | `Buildathon Guidebook.pdf` p.7; `Do's&Don'ts` p.4 |
| **Mandatory Social Posts** | Post project on **LinkedIn**, **X (`@nitrostackai`)**, and **YouTube (`@nitrostackai`)**; tag official NitroStack handles in all 3 posts; include all 3 URLs in submission | `Buildathon Guidebook.pdf` p.7–9 |
| **Community Participation** | Follow NitroStack on X, LinkedIn, YouTube; join **MCP to the Moon Discord**; cooperate with social media team if approached | `Buildathon Guidebook.pdf` p.7–10; `Do's&Don'ts` p.4 |
| **Deadline** | Guidebook outlines a **5-day buildathon cadence** (`Buildathon Guidebook.pdf` p.10); exact cutoff timestamp depends on the active cohort | Confirm exact date/time in Discord `#announcements` |

---

## 2. Problem Validation

### 2.1 The Core Pain
Indian urban and semi-urban households manage two incompatible worlds for everyday essentials:
1. **Repetitive Manual Reordering ("Cart Fatigue"):** Every week, households rebuild virtually identical 15–35 item baskets (milk, curd, atta, dal, cooking oil, eggs, detergent) across BigBasket, Blinkit, Zepto, or Instamart.
2. **Broken Subscriptions & Budget Blindness:**
   - **BigBasket discontinued `bbDaily`** across 18 cities due to unit-economics friction, leaving millions without an automated morning essentials workflow (Businessworld, 2026).
   - Remaining dairy/grocery subscription apps (Country Delight, Milkbasket) suffer from **locked prepaid wallets**, **rigid midnight cut-offs**, **drip pricing** (handling/delivery/packaging micro-fees on small daily baskets), and **zero awareness of household inventory or monthly budget limits**.
   - **Quick-commerce apps** (Blinkit, Zepto, Swiggy Instamart) optimize for 10-minute impulse delivery—penalizing small routine orders with surge/handling fees and lacking multi-week consumption forecasting, budget guardrails, or shelf-life visibility (Fortune India / FSSAI scrutiny, 2025–2026).
   - **Inventory trackers** (Grocy, Pantry Check, NoWaste) require exhausting manual barcode scanning of every item bought and consumed, causing high user abandonment within weeks.
   - **Budget trackers** (Splitwise, YNAB, Axio/Walnut) are either paywalled/capped (Splitwise 4 expenses/day limit), lack Indian bank/UPI automation (YNAB), or act as single-user SMS loan-pushers (Axio) with no link back to the grocery cart.

### 2.2 Why MCP Is Essential (Not Cosmetic)
> **Two-Sentence MCP Thesis (for Judges):**
> Grocery planning fails today because household preferences, budget guardrails, consumption history, and local store stock live in disconnected silos that require human copy-pasting every week. **MCP turns a household's pantry rules, budget limits, and kirana inventory into standardized, guarded tools and rich interactive widgets** so any AI client (NitroChat, ChatGPT, Claude) or scheduled autopilot can inspect remaining budget, forecast run-out dates, negotiate substitutions, and generate an idempotent, user-approved order without ever breaking budget caps.

---

## 3. Unique Value Proposition (UVP)

**"Set Once. Stay Stocked — Within Budget, Through Your Local Kirana."**

1. **Zero-Friction Consumption Inference (No Barcode Tax):** Learns household burn rate from confirmed orders, household size/dietary profile, and quick 1-tap user corrections ("finished early" / "still half full") rather than demanding manual barcode scanning.
2. **Deterministic Budget Guardrails + Smart Substitution:** Never lets AI hallucinate prices or overspend. Exact INR math enforces monthly/cycle caps and proposes deterministic pack-size or brand/grade swaps (with clear unit-price savings) when a basket exceeds budget.
3. **Human-in-the-Loop Safety & Idempotency:** Scheduled replenishment generates a *Pending Approval* smart basket (`awaiting_approval`)—never charging money or dispatching an unapproved order silently, and preventing duplicate orders via idempotency keys and active-cycle locks.
4. **Real Local Kirana Integration (Not Fake Quick-Commerce APIs):** Connects directly to a live Supabase-backed local merchant portal (with optional Google Sheets CSV/sync support) where a participating kirana owner manages real prices, stock availability, and confirms/adjusts orders.
5. **Dual Surface Experience:** Works natively **inside AI chat (NitroChat / ChatGPT / NitroStudio)** via interactive `@nitrostack/widgets` AND via a **cinematic 3D + full-stack web app** for visual household setup, calendar scheduling, budget analytics, and merchant fulfillment.

---

## 4. Judging Criteria Alignment

| Judging Pillar | How GharPilot AI Maximizes Score |
|---|---|
| **1. Problem-Solution Fit & Impact** | Tackles universal household chore (weekly grocery planning + budget creep) exacerbated by bbDaily's shutdown and quick-commerce drip fees; clearly explains why MCP bridges AI reasoning + deterministic household/merchant state. |
| **2. Depth of MCP Integration** | Uses the full NitroStack TypeScript SDK surface: **15+ typed Zod `@Tool`s**, **5 parameterized `@Resource`s**, **4 domain `@Prompt`s**, **4 interactive `@Widget`s** (Smart Basket Review, Budget Optimizer, Order Tracker, Replenishment Calendar), **`@UseGuards`** (household & merchant RBAC), **MCP Tasks (`taskSupport: 'optional'`)** for full-pantry optimization, and **Interceptors** for audit logging & idempotency. |
| **3. Presentation & UX** | Editorial "Botanical Pantry & Ledger" design system, interactive Three.js/R3F 3D pantry-to-doorstep scroll story (with instant WebGL/reduced-motion fallbacks), clean consumer & merchant consoles, and a tight <3-minute live demo video. |

---

## 5. Risks & Fallback Plans

| Risk | Likelihood | Impact | Mitigation & Fallback |
|---|---|---|---|
| **NitroCloud deploy issues or Node 20 build mismatch** | Medium | High | Target `tsconfig.json` to Node 20 (`ES2022` / `NodeNext`), deploy a minimal hello-world skeleton to NitroCloud on **Day 1** (never wait till the end), and keep Docker/self-hosted verification ready as backup diagnostic. |
| **NitroChat credit limit exhausted during demo** | Medium | High | Explicitly recommended by `Buildathon Guidebook.pdf` p.9: connect the live NitroCloud `{serviceUrl}/sse` URL to **ChatGPT Developer Mode** or **Claude Desktop** early and keep a recorded live-run backup clip. |
| **3D WebGL hero hurts mobile FPS or Lighthouse score** | Medium | Medium | Lazy-load `<Canvas>` with `React.lazy` + `Suspense`, clamp `dpr={[1, 1.5]}`, use low-poly procedural/Draco geometry (<15k tris), honor `prefers-reduced-motion`, and ship a crisp static/SVG editorial hero fallback. |
| **AI (Gemini) rate limit or malformed JSON** | Low | Medium | Keep all core math (consumption burn rate, budget optimization, order totals, duplicate checks) 100% deterministic in TypeScript; use Gemini strictly for NL intent/preference parsing and explanation with Zod validation and graceful rule-based fallback. |
| **Scope creep across Consumer Web + 3D + MCP + Merchant** | High | High | Build in strict vertical slices: **Slice 1** (DB + NitroStack MCP + NitroStudio + NitroCloud deploy) -> **Slice 2** (Smart Basket + Budget Optimizer + Widgets) -> **Slice 3** (Consumer & Merchant Web App on Vercel) -> **Slice 4** (3D Landing Page + Polish + Tests). |
