# GharPilot AI — UI/UX Visual Direction & Immersive 3D Landing Concept

---

## 1. Visual Identity & Critique Against Generic AI Defaults

### 1.1 Palette Evaluation & Choice
We evaluated two candidate identities:
1. **Option A (UI/UX Pro Max Default Match):** Emerald Mint (`#059669`) + Mint Wash (`#ECFDF5`) + Food Amber (`#D97706`). *Critique:* Clean and accessible, but reads close to generic fintech/wellness SaaS templates.
2. **Option B (Chosen — "Botanical Pantry & Ledger"):** A refined, grounded Indian household aesthetic inspired by brass pantry canisters, fresh curry leaves, and crisp cotton ledger paper—explicitly avoiding muddy `#F4F1EA` + terracotta `#D97757` AI clichés while delivering high contrast and editorial character:

| Token | Hex | CSS Variable | Role & Contrast |
|---|---|---|---|
| **Forest Canopy** | `#113D2F` | `--color-primary` | Primary brand, deep editorial surface, primary CTAs (`#FFFFFF` on `#113D2F` = 12.1:1 AAA) |
| **Cardamom Leaf** | `#1E6B52` | `--color-secondary` | Interactive hover, positive stock/within-budget badges |
| **Warm Rice Paper** | `#FAF8F3` | `--color-background` | Main canvas (crisp warm off-white, zero eye strain) |
| **Pure Ledger** | `#FFFFFF` | `--color-card` | Elevated interactive panels with `1px solid #DCE5DF` hairline borders (no heavy drop shadows) |
| **Primary / Accents** | `#113D2F` / `#C87A19` | Primary CTA `#113D2F`; amber border/icon `#C87A19`; small amber text `#9A5B0D` (or `#131D19` on `#FEF3C7` pill) for `>= 4.5:1` WCAG AA |
| **Charcoal Ink** | `#131D19` | `--color-foreground` | Primary body copy (`> 14:1` contrast on `#FAF8F3`) |
| **Slate Herb** | `#4A5D55` | `--color-muted-foreground` | Secondary metadata, unit labels, delivery slots (`> 5.8:1` contrast) |
| **Chilli Crimson** | `#B91C1C` | `--color-destructive` | Over-budget guardrail lock, rejected/out-of-stock states |

*Dark Mode (for NitroStudio / NitroChat Widgets & Optional App Theme):* Deep Pantry Obsidian (`#0C1612`), Card Surface (`#13221C`), Mint Leaf Primary (`#34D399`), Warm Bone Text (`#F2F5F3`), Hairline Border (`#21382F`).

### 1.2 Typography & Layout Discipline
- **Display Font:** `Fraunces` (Variable optical-size serif, weights 500–700) — used **only** for editorial hero statements, onboarding welcome headers, and key section titles.
- **UI & Body Font:** `Plus Jakarta Sans` (weights 400–700) — crisp, geometric readability at `16px` base, `1.5` line-height, `< 75ch` prose width.
- **Numbers & Currency:** `JetBrains Mono` / `font-variant-numeric: tabular-nums` — every `₹` amount, unit weight (`5 kg`, `500 ml`), and countdown (`3 days left`) aligns cleanly in columns.
- **Anti-Slop Rules (`frontend-design` + `unslop`):**
  - Zero emoji icons in UI chrome (use crisp `lucide-react` SVGs with `aria-hidden="true"`).
  - Zero `ALL-CAPS TRACKED EYEBROWS` or `WORD — fragment` clichés above every card.
  - Zero generic purple/blue gradients or bouncing badges.
  - Every card/widget uses distinct hierarchy: primary figure, deterministic reason tag, and 1 clear action.

---

## 2. Screen Inventory & Information Architecture

| Route / Surface | Purpose & Key Elements |
|---|---|
| **`/` (Immersive 3D Landing Page)** | Editorial hero + interactive 3D Pantry Canvas ("Set Once. Stay Stocked."), 4-chapter scroll story (Pantry Fatigue -> Consumption Engine -> Budget Guardrail -> Local Kirana Loop), live interactive "Test Budget Guard" mini-sandbox, CTA to Consumer Demo & Merchant Portal. |
| **`/onboarding` (4-Step Household Setup)** | Step 1: Household name & size (`1–10+`); Step 2: Dietary & brand preferences; Step 3: Monthly & cycle budget (`₹`) + delivery cadence; Step 4: Choose Participating Kirana + seed Starter Pantry -> instant first Smart Basket! |
| **`/app` (Consumer Command Center)** | Budget Health Bar (`spent / remaining / days left`), **Upcoming Smart Basket** (with `Approve & Order`, `+/-`, `Swap`, `Skip`), Run-Out Radar (items due in `<= 3` days with 1-tap `Still Plenty` / `Finished Early` calibration), Vacation Mode toggle. |
| **`/app/calendar` (Replenishment Calendar)** | Monthly/weekly delivery timeline, pause dates, cycle frequency toggles (`Daily`, `Weekly`, `Biweekly`, `Monthly`). |
| **`/app/orders` (Live Order Tracking)** | Active & past kirana orders with step-by-step state (`Pending Kirana` -> `Confirmed` -> `Packed` -> `Out for Delivery` -> `Delivered`), itemized fulfillment, and substitution history. |
| **`/app/assistant` (AI + MCP Copilot)** | Embedded chat surface in `web/` that calls server-side MCP/domain endpoints and renders native `web/` React basket/budget/order cards sharing `src/domain` types (mirrors NitroChat UX without requiring an external MCP iframe bridge). |
| **`/merchant` (Kirana Merchant Portal)** | Order Queue (New / Active / Completed) with 1-tap Confirm / Mark Unavailable / Advance Status; Live Inventory Table (inline price & stock edit, toggle in-stock, CSV / Sheet sync). |
| **Widget Location (`src/widgets/` at repo root):** 4 self-contained `@nitrostack/widgets` Next.js components (`smart-basket`, `budget-meter`, `order-tracker`, `replenishment-calendar`) matching the exact light/dark token palette. `smart-basket` binds deterministic idempotency keys (`order:${basket.id}:${basket.approved_at}`) in `useWidgetState()` so double-clicks never double-submit. |

All views tested across **`375×812`** (mobile, bottom nav `<= 5` tabs, `44×44px` tap targets), **`768×1024`** (tablet), and **`1440×900`** (desktop).

---

## 3. Immersive 3D Landing Page Concept (`immersive-web-design`)

### 3.1 Creative Direction: *"The Living Pantry Carousel"*
Rather than abstract floating spheres, the 3D scene visualizes the exact transformation GharPilot AI brings to an Indian kitchen:
- **Hero Stage (Right/Center behind/beside crisp DOM typography):** A tactile, stylized low-poly **Woven Basket / Copper-Trimmed Pantry Tray** surrounded by floating, softly rotating household staples (an *Atta Sack*, *Glass Milk Bottle*, *Brass Ghee Jar*, *Dal Canister*, *Olive/Mustard Oil Bottle*) sculpted cleanly in Three.js / React Three Fiber with warm studio lighting and subtle floating physics.
- **Scroll-Driven 4-Act Storytelling (GSAP `ScrollTrigger` + `Lenis`):**
  1. **Act 1 — Set Once (Hero):** Staples orbit loosely around the household profile card; scrolling gently pulls them into an organized pantry grid.
  2. **Act 2 — Smart Consumption:** Subtle radial rings count down days remaining on milk vs. rice vs. oil (`DOM overlay` synced via scroll progress, keeping all text in accessible semantic HTML).
  3. **Act 3 — Budget Guardrail:** When a luxury item enters the tray, a crisp visual swap smoothly replaces it with a value pack inside the woven basket while the DOM `₹` budget meter stays green.
  4. **Act 4 — Kirana Doorstep Loop:** The basket seals cleanly and glides forward toward a stylized neighborhood kirana storefront card -> CTA buttons (`Launch Household App`, `Try in NitroChat`, `Merchant Portal`).

### 3.2 Strict Performance, Mobile & Accessibility Guardrails
1. **LCP & Lazy Loading:** Hero headline, CTA buttons, and static SVG/CSS woven-basket illustration render **immediately in SSR HTML** (`< 1.0s` LCP). The R3F `<Canvas>` mounts inside `React.lazy` + `Suspense` + WebGL `ErrorBoundary`, with `aria-hidden="true"` on the `<Canvas>` wrapper so screen readers stay focused on semantic DOM content.
2. **Poly & Draw-Call Budget:** Procedural Three.js geometries + instanced accents (`< 12,000` triangles total, zero external unverified/bloated `.glb` megabytes, or lightweight Draco assets only if custom-authored/CC0 verified).
3. **Frame & GPU Hygiene:**
   - `dpr={[1, 2]}` on desktop, clamped to `[1, 1.5]` on mobile.
   - `frameloop="demand"` or `IntersectionObserver` pause whenever the 3D canvas scrolls off-screen.
   - Zero React `setState` inside `useFrame`—animate strictly via `THREE.Group` refs and `delta`.
   - Dispose all geometries, materials, and textures on unmount.
4. **Reduced Motion & No-WebGL Fallback:**
   - Check `window.matchMedia('(prefers-reduced-motion: reduce)')` and WebGL context availability.
   - When active/unavailable, disable `Lenis` smooth-scroll + `GSAP ScrollTrigger` pinning and render a crisp **editorial 2D SVG/CSS layered illustration** of the Pantry Basket with static clear layout—zero broken canvases, zero scroll hijacking.
5. **Accessible Navigation:** Every headline, nav link, pricing/feature step, and CTA lives in **real semantic DOM**, never trapped inside `<canvas>`. `OrbitControls` disabled on scroll to preserve natural page scrolling.
