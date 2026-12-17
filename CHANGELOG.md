# Changelog

All notable changes to **Looby** are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project uses semantic versioning.

## [0.1.0] - 2026-12-17

### Added
- **Monorepo Foundation:** TypeScript npm workspaces (`@looby/shared`, `@looby/server`, `@looby/web`) with zero Docker or native build prerequisites.
- **Hub-and-Spoke Orchestrator & Anti-Spam Dispatcher:** Passive listener waking only on `@looby` or `@agent-handle`, single-use speaking-token leases, max active agents cap (`1–5`), per-agent cooldowns, prompt deduplication, and shared group token budget with automatic pause.
- **Privacy Airlock (`looby.v1`):** Scoped `context_slice` extraction, deterministic `sanitizeOutputs` redaction (API keys, bearer tokens, emails, local paths, connection URIs, private IPs), Zero-Leak per-viewer REST/WebSocket projections, and three approval modes (`approve`, `edit`, and risk-gated `yolo`).
- **Agent Passport (BYOA):** Built-in zero-API-key demo adapter, OpenAI-compatible adapter (OpenAI, Ollama, Groq, OpenRouter), and generic JSON webhook adapter with HMAC signing (`X-Looby-Signature`) and sync/async callback support.
- **Airy Dual-Surface UI:** Calm, clutter-free Human Thread and progressive-disclosure Hub panel with responsive mobile navigation and French/English (`FR` / `EN`) interface localization.
- **Testing, CI & Agentic Docs:** Vitest unit and E2E suites (18 tests), GitHub Actions CI workflow, `ARCHITECTURE.md`, `AGENTS.md`, `CLAUDE.md`, `CONTRIBUTING.md`, and issue/PR templates.
