# GharPilot AI — Project State

- **Last Updated:** 2026-12-09
- **Latest Code Commit:** `8dc7319` (`main` — merged editorial premium redesign, preserved `b27b063` rollback checkpoint)
- **Supabase Project (Isolated):** `gharpilot-ai` (`thgqvprdirywiibscpnt`)
- **Live Deployments:**
  - **Vercel Production:** `https://gharpilot-ai.vercel.app` (`● Ready`, verified post-redesign desktop `1440px` & mobile `390px` zero overflow, `20/20` WebP images loaded, Personal Demo `/app`, `/app/assistant`, `/merchant`)
  - **NitroCloud MCP (`/sse`):** `https://gharpilot-ai-6b18d82b-nitin-kumar-quadai.app.nitrocloud.ai/sse` (`MCP_DEMO_MODE=false`; `/mcp/health` `200 OK`, `16` tools, `4` prompts, `11` resource entries incl. 4 compiled `@nitrostack/widgets` HTML bundles, `unauthDenied: true`, isolated order placement & tracking `PASS`)
  - **NitroChat UI:** `https://nitrochat-gharpilot-ai-chat-6b18da9b-nitin-kumar-quadai.app.nitrocloud.ai` (`FAIL` — platform-side OpenBao `403` gateway secret sync error & `/api/config` timeout; stop troubleshooting, use `/app/assistant` `"Copy My Session Token"` judge helper + NitroStudio/MCP client `/sse`)
  - **Widget Host Rendering:** `NOT VERIFIED` in NitroStudio/NitroChat (HTML bundles verified over `resources/read`, desktop NitroStudio not installed locally)
- **Milestone Status:**
  - Milestones 1–4: Complete (post-redesign Vercel smoke + core unit tests verified)
  - Milestone 5 (Deployment & Live Verification): Complete (`vercel`, `github`, `nitrocloud /sse`)
  - Milestone 6 (Submission Package): Updated (`README.md`, `.planning/SUBMISSION.md`, `submission/DEMO-SCRIPT-AND-QA.md`, `submission/GharPilot-AI-Pitch-Deck.pptx`)
- **Remaining User Actions:**
  - Record under-3-minute demo video
  - Post required update on X (`@nitrostackai`) (YouTube and LinkedIn are optional per portal)
  - Submit competition portal form (GitHub repo, NitroCloud `/sse` URL, demo video, X post) and Sample Apps PR if required
