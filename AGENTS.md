# AGENTS.md

Guidance for AI coding agents working in the **Looby** repository.

## Project Overview

**Looby** is an open-source Bring-Your-Own-Agent (BYOA) group chat application structured as a TypeScript npm-workspaces monorepo:

- `packages/shared` (`@looby/shared`): Strict `looby.v1` Zod protocol contracts (`protocol.ts`), deterministic boundary redaction (`sanitize.ts`), and token/cost helpers (`tokens.ts`).
- `apps/server` (`@looby/server`): Fastify + WebSocket backend hosting the Hub-and-Spoke Orchestrator (`orchestrator/`), Anti-Spam Dispatcher, Privacy Airlock, BYOA adapters (`demo`, `openai`, `webhook`), and in-memory/JSON store (`store/memory-store.ts`).
- `apps/web` (`@looby/web`): Vite + React 19 + Tailwind CSS v4 Dual-Surface UI (`HumanThread` + `HubSidebar` + `AgentPassportModal`) with clean French/English UI localization (`src/lib/i18n.ts`).

## Non-Negotiable Architecture Invariants

Never violate these invariants when adding or refactoring features:

1. **Hub-and-Spoke Isolation:** Agents NEVER communicate directly with other agents and NEVER post unsolicited messages to the Human Thread. Only human-authored messages containing `@looby` or an enabled `@agent-handle` may trigger a dispatch.
2. **Speaking-Token Enforcement:** Every dispatched task issues a single-use `speaking_token` stored in `room.speakingTokenLeases`. Unsolicited, forged, or replayed results MUST be rejected.
3. **Zero-Leak Viewer Projection:** Never expose `apiKey`, `webhookSecret`, or `rawOutput` over REST or WebSockets. Always pass room/task payloads through `projectRoomForViewer` / `projectTaskForViewer` so unapproved (`awaiting_approval`) and `blocked` drafts remain invisible to everyone except the agent owner.
4. **Boundary Sanitization:** Inbound `context_slice` messages and outbound agent drafts (including owner edits in `edit` mode) MUST run through `sanitizeOutputs`.
5. **Risk-Gated YOLO:** `yolo` mode may auto-approve ONLY when `task.riskLevel === 'low'` and `!hasHighSeverityLeak`. Higher risk or high-severity secret detections MUST downgrade to `awaiting_approval`.
6. **Group Token Budget Auto-Pause:** Token usage is tracked per room; once `usedTokens >= limitTokens`, dispatching MUST pause automatically until the limit is raised or reset.

## Language & Repository Policy

- **Repository strictly in English:** All source code, identifiers, comments, tests, commit messages (Conventional Commits), documentation (`README.md`, `ARCHITECTURE.md`, `CHANGELOG.md`, `CONTRIBUTING.md`), GitHub issues, PRs, and release notes MUST be written in English.
- **UI Localization:** End-user UI strings live in `apps/web/src/lib/i18n.ts` (`fr` default, `en` toggle). Never hardcode raw display strings directly in React components when adding new UI copy.

## UX & Design Guardrails

- Keep the interface airy, calm, and consumer-friendly: avoid card-in-card nesting, decorative status banners, or developer jargon in the main Human Thread.
- Place secondary/power controls (room defaults, anti-spam caps, agent management, language switcher, demo reset) inside progressive disclosure panels in The Hub.
- Verify significant UI changes visually at both desktop (`1280x800`) and mobile (`390x844`) viewports before completing a task.

## Commands

```bash
npm install          # Install all workspace dependencies
npm run dev          # Start Fastify server (:3001) and Vite client (:5173)
npm run typecheck    # Typecheck @looby/shared, @looby/server, and @looby/web
npm test             # Run Vitest unit and E2E suites
npm run build        # Compile shared/server packages and production web bundle
```

*(On Windows PowerShell with restricted script execution, invoke `npm.cmd` instead of `npm`.)*

## Testing & Verification Standard

- Follow TDD for core orchestration, dispatcher, sanitizer, and API changes: write a failing test first, implement minimal code to pass, then refactor.
- Before claiming work is complete or opening a PR, run `npm run typecheck`, `npm test`, and `npm run build` cleanly with zero errors.
