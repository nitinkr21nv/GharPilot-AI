# GharPilot AI — Project State

- **Current Phase:** Milestone 5 Complete & Verified Live; Milestone 6 Submission Assets Prepared (Awaiting User Video Recording, Social Posts & Portal Submit)
- **Live Production URLs:**
  - **GitHub Public Repo:** https://github.com/nitinkr21nv/GharPilot-AI
  - **Vercel Web App:** https://gharpilot-ai.vercel.app (`prj_kiISHbnvHUVFH3vHOfCmDU2CUxye`, `Root Directory = web`, Node `20.x`, preview-only SSO protection)
  - **NitroCloud App:** https://cloud.nitrostack.ai/apps/6b18d82bd0155887aed7edc9 (`6b18d82bd0155887aed7edc9`, linked to `nitinkr21nv/GharPilot-AI` `main`)
  - **NitroCloud MCP `/sse`:** https://gharpilot-ai-6b18d82b-nitin-kumar-quadai.app.nitrocloud.ai/sse (`MCP_DEMO_MODE=false`)
  - **NitroCloud `/mcp/health`:** https://gharpilot-ai-6b18d82b-nitin-kumar-quadai.app.nitrocloud.ai/mcp/health (`200 OK`)
  - **NitroChat Surface:** https://nitrochat-gharpilot-ai-chat-6b18da9b-nitin-kumar-quadai.app.nitrocloud.ai *(connects cleanly over `/sse` with all 16 tools & 4 prompts; LLM turn blocked by NitroCloud OpenBao `403` gateway secret sync)*
  - **Supabase Auth (`thgqvprdirywiibscpnt`):** Site URL `https://gharpilot-ai.vercel.app`, Redirect URLs `https://gharpilot-ai.vercel.app/**` & `http://localhost:3005/**`.
- **Verified Live Cloud Checks:**
  - **NitroCloud MCP (`verify-nitrocloud-mcp.mjs`):** `ok: true`, `16` tools, `4` prompts, `11` resource entries (`4` domain templates + all `4` `ui://widget/next-*.html` HTML bundles `153,587–157,680` bytes), `unauthDenied: true`, isolated Bearer order placement `GP-1022` -> `pending_merchant`, isolated temp DB cleanup.
  - **Vercel Production E2E (`verify-prod-live.mjs`):** `ok: true`, `1440px` & `375px` landing `0` overflow & `0` broken images (`canvasCount: 1`), unauth `/app -> /login` & `/api/cron/replenish` `401`, consumer `/api/merchant` `403`, live `Xenova/all-MiniLM-L6-v2` match + assistant action card, opt-in `Qwen2.5-0.5B-Instruct` progress UI & `deterministicFallbackActive`, isolated consumer-to-merchant `GP-1020` -> `delivered`, `375px` mobile `/app` & `/merchant`, verified cleanup (`remainingTestHouseholds: 0, remainingTestMerchants: 0`).
  - **Milestone 6 Deliverables:** [README.md](../README.md), [LICENSE](../LICENSE), [SUBMISSION.md](./SUBMISSION.md), [DEMO-SCRIPT-AND-QA.md](../submission/DEMO-SCRIPT-AND-QA.md), and editable 10-slide `submission/GharPilot-AI-Pitch-Deck.pptx`, plus Judge Session Bearer JWT copy card on `/app/assistant`.
- **Known Limitations & Remaining User Actions:**
  - NitroCloud hosted `POST /mcp` Streamable HTTP returned `500` during probe while `/sse` + `/mcp/messages` (`200`/`202`) passed full end-to-end SDK testing; NitroCloud `Redeploy & Re-sync` for NitroChat hit a platform OpenBao `403` error (`apiKeyConfigured: false`).
  - Local `NitroStudio` desktop app is not installed on this machine; `/app/assistant` includes a clean "Copy My Session Bearer JWT" panel so judges can test `MCP_DEMO_MODE=false` directly in NitroStudio / ChatGPT Developer Mode.
  - Vercel Hobby daily cron (`/api/cron/replenish` `0 1 * * *`) auth `401` is verified live; timed daily execution has not yet elapsed.
  - **User remaining actions:** Record `<3 min` demo video, upload to YouTube, post on X (`@nitrostackai`) & LinkedIn (`@nitrostack-ai`), and submit official form + Sample Apps repo.
