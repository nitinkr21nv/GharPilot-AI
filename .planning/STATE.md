# GharPilot AI — Project State

- **Last Updated:** 2026-12-09 (Release Freeze)
- **Verified Application Code Commit:** `49b8272` (`main`)
- **Rollback Checkpoints:** `8dc7319` (currently Live NitroCloud `v3`), `4607bda` (visual polish release)
- **Supabase Project (Isolated):** `gharpilot-ai` (`thgqvprdirywiibscpnt`)
- **Verified Infrastructure State:**
  - **Vercel Production (`49b8272`):** `https://gharpilot-ai.vercel.app` (`● Ready`, all desktop & mobile routes verified read-only, `0` console errors, `0` broken images, cron `401` guard).
  - **NitroCloud MCP (`/sse`):** `https://gharpilot-ai-6b18d82b-nitin-kumar-quadai.app.nitrocloud.ai/sse` (`v3` / `8dc7319` Live (`mcpLive: true`), `/mcp/health` `200 OK`, `16` tools, `4` prompts, `11` resources, unauth denied, Bearer JWT auth + reconnection verified).
  - **NitroCloud Platform Deploy Blocker (`v4–v7`):** GitHub builds `v4` (`47d3a3d`), `v5` (`4607bda`), `v6` (`49b8272`), and manual redeploy `v7` (`49b8272` — built cleanly and started `16 tools, 4 resources, 4 prompts, Mode: UNIVERSAL`) all failed at **Step 4 of 4: Deploying your MCP App to NitroStack Cloud** (platform deployment control-plane issue, independent of code since docs-only `v4` also failed Step 4). Local `49b8272` verification confirmed `2025-06-18` `POST /mcp` (`200`), `25s` `/sse` keep-alive, `text/html;profile=mcp-app` + `_meta.ui`, compact basket output, and reconciled `₹0` swap savings / `₹424`/`₹749` deferred breakdown (`18/18` unit tests passing).
  - **Hosted NitroChat UI:** `https://nitrochat-gharpilot-ai-chat-6b18da9b-nitin-kumar-quadai.app.nitrocloud.ai` (`FAIL`, `chatLive: false` — `"Chat deployment failed — Request failed with status code 502"`, `/embed` pending, `/api/config` timeout; previously OpenBao `403`).
  - **Widget Host Rendering:** `NOT VERIFIED` programmatically inside NitroStudio desktop (`com.nitrostack.studio`, 30-item canvas limit vs 31 server items) or blocked NitroChat; widget HTML bundles (`153KB–158KB`) verified via `resources/read` and local `text/html;profile=mcp-app`.
- **Remaining Mandatory User Actions:**
  - Run local MCP (`npm start`) OR manually verify widget rendering in NitroStudio desktop (`HTTP/SSE` `/sse` + `/app/assistant` `"Copy My Session Token"`).
  - Record under-3-minute demo video, publish required X post (`@nitrostackai`), and submit competition form.
