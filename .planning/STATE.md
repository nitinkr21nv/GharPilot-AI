# GharPilot AI — Project State

- **Last Updated:** 2026-12-09
- **Rollback Checkpoints:** `47d3a3d` (pre-polish docs) and `8dc7319` (prior application release)
- **Supabase Project (Isolated):** `gharpilot-ai` (`thgqvprdirywiibscpnt`)
- **Live Deployments:**
  - **Vercel Production:** `https://gharpilot-ai.vercel.app`
  - **NitroCloud MCP (`/sse`):** `https://gharpilot-ai-6b18d82b-nitin-kumar-quadai.app.nitrocloud.ai/sse` (`MCP_DEMO_MODE=false`; `/mcp/health` `200 OK`, `16` tools, `4` prompts, `11` resource entries incl. 4 compiled `@nitrostack/widgets` HTML bundles, `unauthDenied: true`)
  - **NitroChat UI:** `https://nitrochat-gharpilot-ai-chat-6b18da9b-nitin-kumar-quadai.app.nitrocloud.ai` (`FAIL` — platform-side OpenBao `403` gateway secret sync error & `/api/config` timeout; stopped troubleshooting)
  - **Widget Host Rendering:** `NOT VERIFIED` in NitroStudio/NitroChat (HTML bundles verified over `resources/read`, desktop NitroStudio not installed locally)
- **Final Release Polish Completed (`release/final-competition-polish`):**
  - Distinct category & product WebP photography (`cat-dahi.webp`, `cat-milk.webp`, `cat-paneer.webp`, `cat-mustard-oil.webp`, `cat-ghee.webp`, `cat-lemon-dishwash.webp`, `cat-homecare.webp`, `cat-tea-coffee.webp`) unified across landing `resolveCategoryPhoto` and app-wide `ProductThumb`.
  - Lightweight CSS & `IntersectionObserver` motion (`globals.css`, `MotionReveal.tsx`, staggered hero entrance, basket entrance, budget bar width transition, banner entrance, full `prefers-reduced-motion` safety).
  - Visual showcase `README.md` with 2 Mermaid diagrams, 7 optimized screenshots in `docs/screenshots/*.webp`, verified NitroStack SDK inventory, and accurate `/api/assistant` vs MCP boundary documentation.
- **Remaining User Actions:**
  - Record under-3-minute demo video
  - Post required update on X (`@nitrostackai`) (YouTube and LinkedIn are optional per portal)
  - Submit official competition portal form (GitHub repo, NitroCloud `/sse` URL, demo video, X post) and Sample Apps PR if required
