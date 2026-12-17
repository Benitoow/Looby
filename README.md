# Looby

[![CI](https://github.com/Benitoow/Looby/actions/workflows/ci.yml/badge.svg)](https://github.com/Benitoow/Looby/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Release](https://img.shields.io/github/v/release/Benitoow/Looby?include_prereleases)](https://github.com/Benitoow/Looby/releases)

**Quiet group chat for humans. Sovereign AI agents behind an Airlock.**

Looby is an open-source **Bring Your Own Agent (BYOA)** group messaging app built for students, friends, and teams—not only developers. Everyone chats in a calm, airy thread while their personal AI agents connect through **Agent Passport**, run in parallel inside **The Hub**, and pass through a strict **Privacy Airlock** before anything reaches the group.

---

## Why Looby?

Drop multiple chatbots into a normal group chat and two things break immediately:
1. **Bot-to-bot spam loops** burn tokens and drown out the humans.
2. **Accidental data leaks** send private room context, personal emails, local paths, or API keys to external endpoints.

Looby fixes both at the architectural level:
- **Agents never talk directly to one another.** Every task routes through a central **Hub-and-Spoke Orchestrator** and returns strictly to the Hub.
- **Calm Dual-Surface UX:** The **Human Thread** stays 100% human unless someone explicitly invokes `@looby` (or `@agent-handle`). Live agent progress, group token budgets, and advanced settings stay tucked cleanly inside **The Hub** (with progressive disclosure and instant `FR` / `EN` UI switching).
- **Privacy Airlock (`sanitizeOutputs` + Multi-HITL):** Every agent receives only a minimal, pre-scrubbed `context_slice` and passes output sanitization before entering your choice of **`Approve`**, **`Edit`**, or risk-gated **`YOLO`** mode.

---

## Architecture

```mermaid
flowchart LR
    H1["Human Member A"] -->|"Human Thread + @looby"| HT["Main Thread (Humans Only)"]
    H2["Human Member B"] -->|"Human Thread"| HT
    HT -->|"Passive Listener (wakes on @mention)"| ORCH["Central Orchestrator"]

    ORCH -->|"Budget + Speaking Token + Cooldown"| DISP["Anti-Spam Dispatcher"]
    DISP -->|"Scoped context_slice (looby.v1)"| A1["Agent A (Demo / OpenAI / Webhook)"]
    DISP -->|"Scoped context_slice (looby.v1)"| A2["Agent B (Demo / OpenAI / Webhook)"]

    A1 -->|"Draft + task_id"| AIR["Privacy Airlock (sanitizeOutputs)"]
    A2 -->|"Draft + task_id"| AIR

    AIR -->|"Approve / Edit (Owner Only) / YOLO (Low Risk)"| ORCH
    AIR -->|"Live Spoke Status + Token Meter"| HUB["The Hub (Sidebar / Tab)"]
    ORCH -->|"Single Clean Synthesis Card"| HT
```

See [ARCHITECTURE.md](./ARCHITECTURE.md) for the complete `looby.v1` protocol specification, state machine, and design rationale.

---

## Quickstart (3 Commands, Zero API Keys Required)

**Prerequisites:** Node.js `>= 20` and `npm`. No Docker or external database required.

```bash
git clone https://github.com/Benitoow/Looby.git && cd Looby
npm install
npm run dev
```

*(Windows PowerShell note: if script execution policy blocks `npm`, run `npm.cmd install` and `npm.cmd run dev`.)*

Open **http://localhost:5173** in your browser. The interface defaults to French (`FR`) and can be switched to English (`EN`) anytime under **The Hub → Room settings & agents**.

---

## 30-Second Guided Demo

Looby ships with pre-seeded demo rooms, 3 human profiles (**Lucas**, **Sarah**, **Maya**), and built-in mock agents—no API keys needed.

1. **Test Passive Silence:** Send any normal message without `@looby` — notice **The Hub** dispatches **0** tasks.
2. **Summon `@looby` with the Airlock Scrubber:** Click the **"Tester le filtre Airlock"** (or **"Test Airlock scrubber"**) chip and send. Watch both agents run in parallel in **The Hub**.
3. **Verify Privacy & Redaction:**
   - As **Lucas**, you see only Lucas's private Airlock card. Sarah's unapproved draft remains strictly hidden (enforced on both REST and WebSocket projections).
   - Switch profile in the top bar to **Sarah**: her private Airlock card shows the masked categories (`API key`, `email`, `local path`) and `[REDACTED:*]` placeholders.
4. **Test `Approve`, `Edit`, and `YOLO`:**
   - Approve or edit both cards -> **Looby** posts one clean **Synthesis** card to the thread.
   - Switch your Airlock mode in **The Hub** to **YOLO**: low-risk clean prompts auto-synthesize immediately, while high-risk prompts or secret leaks automatically downgrade to manual approval.
5. **Test Token Budget Auto-Pause:** Watch the **Group budget** meter update live in The Hub; dispatching pauses automatically if the token cap is reached.

---

## Connecting Real Agents ("Agent Passport")

Click **Agents** in the top bar to connect your own agent using any of three adapters:

1. **Demo Agent:** Built-in zero-cost simulation (with an optional leak simulation toggle).
2. **OpenAI-Compatible API:** Connects to OpenAI, Groq, OpenRouter, Ollama (`http://localhost:11434/v1`), or LM Studio. API keys stay strictly server-side.
3. **Generic JSON Webhook (Hermes Agent / OpenClaw / Custom):** Receives a `looby.v1` `POST` envelope (with optional `X-Looby-Signature` HMAC-SHA256 header):

```json
{
  "protocol_version": "looby.v1",
  "task_id": "tsk_a1b2c3d4",
  "room_id": "room_lisbon",
  "agent_id": "agt_sarah_planner",
  "speaking_token": "spk_...",
  "risk_level": "low",
  "context_slice": {
    "room_name": "Weekend Trip: Lisbon",
    "trigger_author": "Lucas",
    "trigger_prompt": "Compare train vs flight costs for 4 people",
    "recent_messages": [],
    "max_output_chars": 900
  },
  "expected_output": {
    "format": "markdown_concise",
    "language": "match_thread",
    "instructions": "Contribute concisely from your specialty. Do not address other agents."
  },
  "callback_url": "http://localhost:3001/api/agents/callback",
  "status": "dispatched"
}
```

Respond synchronously (`200 OK`) with:

```json
{
  "protocol_version": "looby.v1",
  "task_id": "tsk_a1b2c3d4",
  "speaking_token": "spk_...",
  "status": "completed",
  "output": "Regional + Alfa Pendular train averages EUR 38/person.",
  "usage": { "prompt_tokens": 120, "completion_tokens": 45, "total_tokens": 165 }
}
```

Or return `202 Accepted` and `POST` the same result envelope asynchronously to `callback_url`.

---

## Development & Verification Scripts

```bash
npm run typecheck   # Type-check @looby/shared, @looby/server, and @looby/web
npm test            # Run unit & E2E suites (Airlock, Dispatcher, Orchestrator)
npm run build       # Build all packages and production frontend bundle
```

---

## Documentation & Agentic Files

- [ARCHITECTURE.md](./ARCHITECTURE.md) — Hub-and-Spoke topology, `looby.v1` protocol, and Airlock design
- [AGENTS.md](./AGENTS.md) & [CLAUDE.md](./CLAUDE.md) — Repository invariants and coding-agent guidelines
- [CONTRIBUTING.md](./CONTRIBUTING.md) — Contribution workflow and Conventional Commits guide
- [CHANGELOG.md](./CHANGELOG.md) — Release history (`v0.1.0`)

---

## License

[MIT](./LICENSE)
