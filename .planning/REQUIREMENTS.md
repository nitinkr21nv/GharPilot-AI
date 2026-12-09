# GharPilot AI — Product Requirements Document (PRD), Personas & Feature Matrix

---

## 1. Product Vision & Goals

**Vision:** Eliminate repetitive weekly grocery planning and budget creep for households by creating an intelligent, budget-enforcing autopilot that connects household consumption patterns directly to a trusted neighborhood kirana merchant via Model Context Protocol (MCP).

### Goals & Success Signals (Hackathon Verifiable)
| Goal | Verifiable Success Criterion |
|---|---|
| Eliminate repetitive cart-building | A configured household generates a personalized, in-budget smart basket for its upcoming cycle in **< 3 seconds** via UI or MCP chat. |
| Prevent monthly grocery overspending | Deterministic budget optimizer **never** approves a basket exceeding the remaining cycle/monthly budget without explicit user override or item substitution. |
| Prevent duplicate / accidental orders | Idempotency key + active-cycle lock guarantees retrying `place_approved_order` never creates a second merchant order. |
| Real two-sided merchant loop | Every approved consumer basket creates a persisted Supabase order visible immediately in the Merchant Dashboard for Confirm / Partial-Adjust / Reject actions. |
| Deep NitroStack MCP interoperability | All 15 MCP tools, 5 resources, 4 prompts, and 4 widgets execute cleanly in NitroStudio, NitroCloud, and NitroChat/ChatGPT. |

### Explicit Non-Goals (Scope Discipline)
- No unauthorized scraping or unofficial ordering against Blinkit, Zepto, BigBasket, or Swiggy Instamart APIs.
- No real money movement or live payment gateway settlement (orders settle via simulated Pay-on-Delivery / UPI Reference demo mode).
- No IoT smart-fridge hardware or continuous kitchen camera surveillance.
- No fabricated ML accuracy claims (e.g., "99% prediction accuracy").

---

## 2. User Personas & Journeys

### Persona A: Priya Sharma — Working Parent Managing a 4-Person Household (Primary Consumer)
- **Context:** Lives in Bengaluru/Pune with spouse, 1 child, and 1 elderly parent. Monthly grocery budget: **₹14,000**. Orders staples weekly + dairy every 2–3 days.
- **Pain:** Exhausted by rebuilding the same BigBasket/Blinkit cart every Sunday while impulse add-ons and hidden fees push spending to ₹17,500+. Hates discovering out-of-stock atta on Tuesday morning.
- **Journey:**
  1. **Set Once:** Completes 4-step Household Onboarding (4 members, vegetarian + diabetic-friendly preference for parent, ₹14,000/month cap, Sunday morning delivery cadence, preferred local kirana).
  2. **Smart Basket & Budget Guard:** On Friday evening (or via NitroChat: *"Prepare my Sunday essentials within ₹3,200"*), GharPilot runs `generate_smart_basket` + `optimize_basket_budget`. Because saffron/ghee pushed total to ₹3,480, it proposes swapping 1L organic ghee for 500ml or store-brand saving ₹310.
  3. **1-Tap Tweak & Approve:** Priya swaps 1 item, pauses milk for a 3-day weekend trip (`vacation_mode`), and clicks **Approve & Place Order**.
  4. **Track & Learn:** Receives confirmation when Ramesh Kirana accepts the order; her correction ("we still have half a bag of Basmati rice") adjusts the rice burn-rate window automatically.

### Persona B: Aarav Mehta — Solo / Dual-Income Young Professional (Chat-First User)
- **Context:** Lives in a shared 2BHK flat in Hyderabad. Monthly essentials budget: **₹5,500**. Lives inside ChatGPT / NitroChat during workdays.
- **Pain:** Doesn't want another grocery app to maintain; forgets basics like detergent, oats, and coffee until they run out.
- **Journey:**
  1. Connects his household profile to NitroChat / ChatGPT via NitroStack MCP.
  2. Types: *"Check what's running low this week, keep it under ₹1,200, and include high-protein breakfast staples."*
  3. Interactive NitroStack **Smart Basket Widget** renders directly in chat; Aarav clicks **Approve** inside the widget (`callTool('approve_basket')`) -> order dispatches to merchant.

### Persona C: Ramesh Gupta — Neighborhood Kirana Store Owner (Merchant)
- **Context:** Runs *Gupta Fresh & Staples* serving 120 apartment households within 2 km. Uses a smartphone or counter tablet.
- **Pain:** Loses repeat staples revenue to 10-minute dark stores because customers don't want to call/WhatsApp long lists manually; struggles with out-of-stock mismatches.
- **Journey:**
  1. Logs into `/merchant` Dashboard (protected by merchant role RLS).
  2. Updates stock/prices for 35 staple SKUs (or imports from CSV/Google Sheet sync) — marks *Aashirvaad Atta 10kg* out of stock.
  3. Sees Priya's incoming scheduled order (`#GP-1042`), confirms available items, flags 1 substitution suggestion if needed, and advances status: `pending_merchant` -> `confirmed` -> `out_for_delivery` -> `delivered`.

---

## 3. Prioritized Feature List (with Acceptance Criteria)

### Phase 1 — Essential MVP (Must Ship & Verify End-to-End)
| ID | Feature | Acceptance Criteria (Given / When / Then) |
|---|---|---|
| **MVP-01** | **Household Onboarding & Profile** | *Given* a new user, *when* they set family size, dietary tags, brand preference, monthly budget (₹), and delivery cadence, *then* a `households` record is saved in Supabase with RLS enforcing owner-only access. |
| **MVP-02** | **Essential Pantry & Cycle Config** | *Given* a household, *when* they add staple items (or pick from starter template), *then* each item stores base quantity, normal cycle days, priority (`must_have` / `flexible` / `optional`), and `last_ordered_at`. |
| **MVP-03** | **Merchant Catalogue (Supabase + CSV/Sheet Seed)** | *Given* a participating kirana store, *when* products, unit sizes, prices, and `stock_qty`/`is_available` are updated, *then* both the Web App and MCP `search_merchant_catalogue` reflect live data immediately. |
| **MVP-04** | **Deterministic Consumption Estimator** | *Given* household size, product cycle, confirmed purchase intervals, and user feedback (`finished_early` / `still_plenty`), *when* `estimate_consumption` runs, *then* it computes `days_remaining`, `urgency_score`, and `recommended_qty` deterministically with transparent reasoning. |
| **MVP-05** | **Smart Basket Generator & Budget Optimizer** | *Given* upcoming items and remaining monthly budget, *when* `generate_smart_basket` + `optimize_basket_budget` execute, *then* total cost stays `<= remaining_budget` (or explicitly flags `over_budget_unresolvable` if `must_have` items alone exceed budget) and outputs actionable swap/trim suggestions. |
| **MVP-06** | **Human-in-the-Loop Basket Approval, Modify, Skip/Postpone** | *Given* a `draft` / `awaiting_approval` basket, *when* the user modifies quantities, swaps an alternative, skips an item, or postpones the cycle, *then* totals recalculate deterministically before `approve_basket` transitions state. |
| **MVP-07** | **Idempotent Order Placement & Duplicate Prevention** | *Given* an approved basket and `idempotency_key`, *when* `place_approved_order` is invoked (even twice concurrently), *then* exactly ONE merchant order is created, budget ledger is debited once, and retries return the existing order. |
| **MVP-08** | **Vacation Mode / Pause Replenishment** | *Given* active schedules, *when* user activates `pause_replenishment(start_date, end_date)`, *then* scheduler skips auto-basket generation during that window and shifts next due dates cleanly. |
| **MVP-09** | **Merchant Dashboard & Order Lifecycle** | *Given* an authenticated merchant, *when* viewing incoming orders, *then* they can `confirm`, `reject` (with reason), `propose_item_unavailable`, or advance delivery status (`packed` -> `out_for_delivery` -> `delivered`), updating consumer tracking in real time. |
| **MVP-10** | **NitroStack MCP Server + Widgets + Guards** | *Given* NitroStudio / NitroChat / ChatGPT, *when* connected to the deployed NitroCloud MCP server, *then* all 15 tools, 5 resources, 4 prompts, and 4 interactive React widgets work end-to-end with guard enforcement. |
| **MVP-11** | **Budget & Spending Insights Dashboard** | *Given* confirmed/delivered orders and monthly cap, *when* user opens Budget Dashboard or calls `get_spending_insights`, *then* they see spent vs. remaining budget, category breakdown, savings from substitutions, and upcoming projected spend. |
| **MVP-12** | **3D Immersive Landing Page + Responsive App Shell** | *Given* desktop or mobile visitor, *when* visiting `/`, *then* they experience the R3F 3D pantry showcase with smooth fallback for reduced-motion/no-WebGL, and can enter the Consumer/Merchant app cleanly on 375px–1440px screens. |

### Phase 2 — Advanced Features (Post-Core Polish if Time Permits)
| ID | Feature | Value |
|---|---|---|
| **ADV-01** | **Background Replenishment Scheduler (Cron / Edge Trigger)** | Automated daily check (`pg_cron` or Vercel Cron calling backend service) that creates `awaiting_approval` baskets 24h before scheduled delivery + creates in-app/email reminder notifications. |
| **ADV-02** | **Google Sheets Live Merchant Sync Adapter** | Optional Google Sheets public/service-account CSV sync button in Merchant Dashboard so a real kirana can edit inventory in a familiar spreadsheet and click "Sync Catalogue". |
| **ADV-03** | **Multi-Merchant Price Comparison** | Compare the generated basket across 2–3 seeded/local participating kirana catalogs where real SKU mappings exist, showing total basket savings (never fabricated). |
| **ADV-04** | **Natural-Language Onboarding & Pantry Import** | Paste a family description or typical monthly grocery text in MCP chat -> Gemini extracts structured pantry items + dietary rules into Zod-validated records. |
| **ADV-05** | **Quick 1-Tap Pantry Calibration Feedback** | "Still Half Full" / "Finished Early" buttons on Consumer Dashboard that adjust item `ema_cycle_days` with visible rationale. |

### Phase 3 — Future Roadmap (Post-Hackathon)
- **FUT-01:** Certified **ONDC Seller/Buyer Node (Beckn Protocol Retail v1.2)** integration after KYC/FSSAI/UAT conformance.
- **FUT-02:** WhatsApp Business & UPI Intent deep-link notifications for low-bandwidth tier-2/3 households.
- **FUT-03:** Bill/Receipt OCR upload (Gemini Vision) to auto-log offline kirana purchases into household consumption history.
- **FUT-04:** Shared multi-member household logins (parents + spouse approving the same basket).
