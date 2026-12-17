# Changelog

All notable changes to **Looby** are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project uses semantic versioning.

## [Unreleased]

### Changed
- **Go Primary Rewrite:** Rewrote the entire Looby backend, `looby.v1` protocol, `SanitizeOutputs` engine, Anti-Spam Dispatcher, Privacy Airlock, BYOA adapters, and WebSocket hub in Go (`cmd/looby` + `internal/...`), replacing the legacy Node/Fastify server.
- **Empty-by-Default Rooms:** Removed all seeded starter chat messages so rooms start completely clean.
- **Dedicated Bottom-Left Settings:** Moved room defaults, anti-spam controls, budget resets, and language switcher (`FR` / `EN`) into a dedicated Settings modal anchored to a bottom-left Settings icon.
- **Simplified Agent Onboarding + OpenCode Go & OpenRouter:** Redesigned the Add Agent flow with 1-click presets for **OpenCode Go** (`deepseek-v4.1-flash`, `glm-5.3` with automatic `x-opencode-session` routing header), **OpenRouter**, **OpenAI / Ollama**, **Webhook**, and **Demo**, tucking advanced options behind progressive disclosure.

## [0.1.0] - 2026-12-17

### Added
- **Monorepo Foundation:** TypeScript npm workspaces (`@looby/shared`, `@looby/server`, `@looby/web`) with zero Docker or native build prerequisites.
- **Hub-and-Spoke Orchestrator & Anti-Spam Dispatcher:** Passive listener waking only on `@looby` or `@agent-handle`, single-use speaking-token leases, max active agents cap (`1–5`), per-agent cooldowns, prompt deduplication, and shared group token budget with automatic pause.
- **Privacy Airlock (`looby.v1`):** Scoped `context_slice` extraction, deterministic `sanitizeOutputs` redaction (API keys, bearer tokens, emails, local paths, connection URIs, private IPs), Zero-Leak per-viewer REST/WebSocket projections, and three approval modes (`approve`, `edit`, and risk-gated `yolo`).
- **Agent Passport (BYOA):** Built-in zero-API-key demo adapter, OpenAI-compatible adapter (OpenAI, Ollama, Groq, OpenRouter), and generic JSON webhook adapter with HMAC signing (`X-Looby-Signature`) and sync/async callback support.
- **Airy Dual-Surface UI:** Calm, clutter-free Human Thread and progressive-disclosure Hub panel with responsive mobile navigation and French/English (`FR` / `EN`) interface localization.
- **Testing, CI & Agentic Docs:** Vitest unit and E2E suites (18 tests), GitHub Actions CI workflow, `ARCHITECTURE.md`, `AGENTS.md`, `CLAUDE.md`, `CONTRIBUTING.md`, and issue/PR templates.
