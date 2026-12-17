# Looby

[![CI](https://github.com/Benitoow/Looby/actions/workflows/ci.yml/badge.svg)](https://github.com/Benitoow/Looby/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Release](https://img.shields.io/github/v/release/Benitoow/Looby?include_prereleases)](https://github.com/Benitoow/Looby/releases)

**Quiet group chat for humans. Sovereign AI agents behind an Airlock — powered by Go.**

Looby is an open-source **Bring Your Own Agent (BYOA)** group messaging app built for students, friends, and teams. The core orchestrator, anti-spam Dispatcher, Privacy Airlock, and WebSocket server are written in **Go**, paired with a calm, airy **Dual-Surface** web interface.

---

## Why Looby?

Drop multiple chatbots into a normal group chat and two things break immediately:
1. **Bot-to-bot spam loops** burn tokens and drown out the humans.
2. **Accidental data leaks** send private room context, personal emails, local paths, or API keys to external endpoints.

Looby fixes both at the architectural level:
- **Agents never talk directly to one another.** Every task routes through a central **Go Hub-and-Spoke Orchestrator** and returns strictly to the Hub.
- **Calm Dual-Surface UX:** Clean empty-by-default **Human Thread**, real-time **Hub** sidebar, dedicated **Settings** panel anchored at the bottom-left, and `FR` / `EN` UI switching.
- **Privacy Airlock (`SanitizeOutputs` + Multi-HITL):** Every agent receives only a minimal, pre-scrubbed `context_slice` and passes deterministic redaction before entering **`Approve`**, **`Edit`**, or risk-gated **`YOLO`** mode.
- **1-Click Provider Presets:** Connect **OpenCode Go** (`deepseek-v4.1-flash`, `glm-5.3`), **OpenRouter** (100+ models), **OpenAI / Ollama**, **Webhooks** (Hermes / OpenClaw), or built-in **Demo Agents** in seconds.

---

## Architecture

```mermaid
flowchart LR
    H1["Human Member A"] -->|"Human Thread + @looby"| HT["Main Thread (Humans Only)"]
    H2["Human Member B"] -->|"Human Thread"| HT
    HT -->|"Passive Listener (wakes on @mention)"| ORCH["Go Hub-and-Spoke Orchestrator"]

    ORCH -->|"Budget + Speaking Token + Cooldown"| DISP["Anti-Spam Dispatcher"]
    DISP -->|"Scoped context_slice (looby.v1)"| A1["Agent A (OpenCode Go / OpenRouter / Demo)"]
    DISP -->|"Scoped context_slice (looby.v1)"| A2["Agent B (OpenAI / Webhook / Demo)"]

    A1 -->|"Draft + task_id"| AIR["Privacy Airlock (SanitizeOutputs)"]
    A2 -->|"Draft + task_id"| AIR

    AIR -->|"Approve / Edit (Owner Only) / YOLO (Low Risk)"| ORCH
    AIR -->|"Live Spoke Status + Token Meter"| HUB["The Hub (Sidebar / Tab)"]
    ORCH -->|"Single Clean Synthesis Card"| HT
```

See [ARCHITECTURE.md](./ARCHITECTURE.md) for the complete `looby.v1` protocol specification and design rationale.

---

## Quickstart (Zero API Keys Required)

**Prerequisites:** Go `>= 1.24` and Node.js `>= 20` (for the web frontend dev server). No Docker or external database required.

```bash
git clone https://github.com/Benitoow/Looby.git && cd Looby
npm install
npm run dev
```

*(Windows PowerShell note: if script execution policy blocks `npm`, run `npm.cmd install` and `npm.cmd run dev`.)*

Or build and run as a **single Go binary** serving the compiled SPA:

```bash
npm run build
./bin/looby   # http://127.0.0.1:3001
```

---

## Connecting Agents

Click **Agents** in the top bar (or **+ Add** in The Hub) to connect an agent in two clicks:

1. **OpenCode Go:** Pre-configured for `https://opencode.ai/inference/go/openai/v1` with `deepseek-v4.1-flash` and `glm-5.3` (automatically attaches `x-opencode-session`). Paste your `oc_sk_...` key and go.
2. **OpenRouter:** Pre-configured for `https://openrouter.ai/api/v1` with curated presets (`DeepSeek V3`, `Gemini 2.5 Flash`, `Claude Sonnet 4`) or any custom model ID.
3. **OpenAI / Ollama:** Works with OpenAI or local OpenAI-compatible servers (`http://localhost:11434/v1`).
4. **Webhook (Hermes Agent / OpenClaw / Custom):** Receives a `looby.v1` JSON `POST` (with optional `X-Looby-Signature` HMAC-SHA256) and supports synchronous `200 OK` or asynchronous `202 Accepted` + `callback_url`.
5. **Demo Agent:** Zero-API-key local simulation for instant testing.

---

## Verification Commands

```bash
go test -v ./...    # Run Go unit & E2E suites (Sanitizer, Dispatcher, Airlock, HTTP API)
npm run typecheck   # Typecheck TypeScript packages
npm test            # Run Go + shared sanitizer tests
npm run build       # Build Go binary (bin/looby) and production frontend bundle
```

---

## Documentation & Agentic Files

- [ARCHITECTURE.md](./ARCHITECTURE.md) — Hub-and-Spoke topology, `looby.v1` protocol, and Airlock design
- [AGENTS.md](./AGENTS.md) & [CLAUDE.md](./CLAUDE.md) — Repository invariants and coding-agent guidelines
- [CONTRIBUTING.md](./CONTRIBUTING.md) — Contribution workflow and Conventional Commits guide
- [CHANGELOG.md](./CHANGELOG.md) — Release history

---

## License

[MIT](./LICENSE)
