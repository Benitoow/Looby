# AGENTS.md

Guidance for AI coding agents working in the **Looby** repository.

## Project Overview

**Looby** is an open-source Bring-Your-Own-Agent (BYOA) group chat application written **primarily in Go** with a thin React/Vite Dual-Surface frontend:

- `cmd/looby` & `internal/` (**Go primary core & backend**):
  - `internal/protocol`: Strict `looby.v1` JSON protocol structs and validation helpers.
  - `internal/sanitize`: Deterministic boundary redaction (`SanitizeOutputs`), covering OpenCode (`oc_sk_`), OpenRouter (`sk-or-v1-`), OpenAI/Anthropic/GitHub/Google keys, bearer tokens, emails, local paths, connection URIs, and private IPs.
  - `internal/store`: Thread-safe `LoobyStore`, empty-by-default rooms (no seeded starter messages), optional JSON snapshot persistence, and Zero-Leak viewer projections (`ProjectRoomForViewer`, `ProjectTaskForViewer`).
  - `internal/orchestrator`: Hub-and-Spoke `Orchestrator`, Anti-Spam `Dispatcher` (`PlanDispatch`, single-use `SpeakingTokenLeases`), `BuildContextSlice`, and Privacy `Airlock` (`EvaluateAgentOutput`, `ApplyOwnerDecision`).
  - `internal/adapters`: `OpenAICompatAdapter` (**OpenCode Go**, **OpenRouter**, **OpenAI / Ollama**), `WebhookAdapter` (Hermes / OpenClaw, sync `200` + async `202` callbacks), and `DemoAdapter`.
  - `internal/server`: Go `net/http` REST API, Gorilla WebSocket hub (`WsHub`), and optional static SPA hosting (`apps/web/dist`).
- `packages/shared` (`@looby/shared`): Shared TypeScript types and client-side live redaction preview (`sanitizeOutputs`).
- `apps/web` (`@looby/web`): Vite + React 19 + Tailwind CSS v4 Dual-Surface UI (`HumanThread`, `HubSidebar`, bottom-left `SettingsModal`, simplified `AgentPassportModal`) with French/English UI localization (`src/lib/i18n.ts`).

## Non-Negotiable Architecture Invariants

1. **Hub-and-Spoke Isolation:** Agents NEVER communicate directly with other agents and NEVER post unsolicited messages to the Human Thread. Only human-authored messages containing `@looby` or an enabled `@agent-handle` may trigger a dispatch.
2. **Speaking-Token Enforcement:** Every dispatched task issues a single-use `speaking_token` in `room.SpeakingTokenLeases`. Unsolicited, forged, or replayed results MUST be rejected.
3. **Zero-Leak Viewer Projection:** Never expose `APIKey`, `WebhookSecret`, or `RawOutput` over REST or WebSockets. Always project room/task payloads through `ProjectRoomForViewer` / `ProjectTaskForViewer`.
4. **Boundary Sanitization:** Inbound `context_slice` messages and outbound agent drafts (including owner edits in `edit` mode) MUST run through `SanitizeOutputs`.
5. **Risk-Gated YOLO:** `yolo` mode may auto-approve ONLY when `task.RiskLevel == "low"` and `!HasHighSeverityLeak`. Higher risk or high-severity secret detections MUST downgrade to `awaiting_approval`.
6. **Group Token Budget Auto-Pause:** Once `UsedTokens >= LimitTokens`, dispatching MUST pause automatically until the limit is raised or reset.
7. **Empty-by-Default Rooms:** Demo rooms MUST start with zero seeded chat messages (`Messages: []`).

## Language & Security Policy

- **Repository strictly in English:** All source code, identifiers, comments, tests, commit messages (Conventional Commits), documentation, GitHub issues, PRs, and release notes MUST be written in English.
- **UI Localization:** End-user UI strings live in `apps/web/src/lib/i18n.ts` (`fr` default, `en` toggle).
- **Never commit real API keys:** Live provider tests (such as `TestLiveOpenCodeGo`) MUST read keys strictly from environment variables (`OPENCODE_TEST_KEY`).

## Commands

```bash
go test -v ./...     # Run all Go unit and E2E tests
go run ./cmd/looby   # Start Go backend (:3001) and serve built SPA if present
npm run dev          # Start Go backend (:3001) + Vite frontend (:5173)
npm run typecheck    # Typecheck TypeScript workspaces
npm test             # Run Go tests + shared sanitizer tests
npm run build        # Compile Go binary (bin/looby) + web production bundle
```

*(On Windows PowerShell with restricted script execution, invoke `npm.cmd` instead of `npm`.)*
