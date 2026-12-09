# GharPilot AI — Competition Submission Guide (Milestone 6)

## 1. Live Submission Links
- **GitHub Public Repository:** https://github.com/nitinkr21nv/GharPilot-AI
- **Vercel Live Web App:** https://gharpilot-ai.vercel.app
- **NitroCloud Live MCP Endpoint (`/sse`):** https://gharpilot-ai-6b18d82b-nitin-kumar-quadai.app.nitrocloud.ai/sse
- **NitroCloud Health Check:** https://gharpilot-ai-6b18d82b-nitin-kumar-quadai.app.nitrocloud.ai/mcp/health
- **NitroCloud App Console:** https://cloud.nitrostack.ai/apps/6b18d82bd0155887aed7edc9
- **Hosted NitroChat Surface:** https://nitrochat-gharpilot-ai-chat-6b18da9b-nitin-kumar-quadai.app.nitrocloud.ai *(listed all 16 tools & 4 prompts over `/sse`; LLM turns currently blocked by platform OpenBao `403` secret sync error & `/api/config` timeout)*
- **Demo Video (<= 3 min, required on portal):** *Pending user screen recording & upload*
- **Required Social Post (portal):** X (`@nitrostackai`) — *Pending user recording/posting*
- **Optional Social Posts (portal):** YouTube (`@nitrostackai`), LinkedIn (`@nitrostack-ai`) — *Optional per competition portal*

## 2. Authenticated Judge Demonstration (`MCP_DEMO_MODE=false`)
1. Open https://gharpilot-ai.vercel.app and click **Try GharPilot** -> **Consumer Demo** (creates an isolated Personal Demo household via `clone_demo_household_for_user`).
2. Visit https://gharpilot-ai.vercel.app/app/assistant, expand **For judges & developers — NitroStack MCP**, and click **Copy My Session Token** (exposes ONLY your active visitor session token, zero server secrets).
3. Connect **NitroStudio** (`Add Server -> Other Project -> HTTP/SSE`, URL `https://gharpilot-ai-6b18d82b-nitin-kumar-quadai.app.nitrocloud.ai/sse`, Auth = `Bearer Token`) or any MCP client to execute all 16 tools, 4 domain resource templates, 4 prompts, and read the 4 interactive widget resources (`ui://widget/next-*.html`). *(Note: live iframe widget rendering inside NitroStudio/NitroChat was not verified locally.)*
4. Open https://gharpilot-ai.vercel.app/login in another window and click **Merchant Demo** to watch real two-sided simulated kirana fulfillment & refunds.

## 3. Pitch Presentation & Script Assets
- Editable 10-slide 16:9 PowerPoint deck: `submission/GharPilot-AI-Pitch-Deck.pptx`
- Timed `2:45` Demo Script, Backup Plan & Jury Q&A: `submission/DEMO-SCRIPT-AND-QA.md`

## 4. Social Post Templates (Attach Demo Video Clip/URL Before Posting)
- **X (`@nitrostackai` — Required):** Built **GharPilot AI** (*Set Once. Stay Stocked.*) for the `@nitrostackai` Buildathon! An MCP-powered household essentials replenishment & deterministic INR budget optimizer with 16 `@Tool`s, 4 `@Widget`s, an editorial pantry web app, and a live simulated Kirana portal. Live App: https://gharpilot-ai.vercel.app | Repo: https://github.com/nitinkr21nv/GharPilot-AI
- **LinkedIn (`@nitrostack-ai` — Optional):** Excited to share **GharPilot AI** (*Set Once. Stay Stocked.*), built for the NitroStack Buildathon (`@nitrostack-ai`). Reimagining weekly grocery cart fatigue and discontinued daily essentials subscriptions by combining `@nitrostack/core` MCP tools & React `@nitrostack/widgets` with deterministic integer-paise budget guardrails, no-barcode EMA burn estimation, Supabase RLS, editorial grocery design, and a two-sided local kirana portal. Live demo: https://gharpilot-ai.vercel.app | Code: https://github.com/nitinkr21nv/GharPilot-AI
