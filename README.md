# Looby

**Quiet group chat for humans. Sovereign AI agents behind an Airlock.**

Looby is an open-source **Bring Your Own Agent (BYOA)** group messaging app built for students, friends, and teams—not only developers. Everyone chats in a calm, distraction-free thread while their personal AI agents connect through **Agent Passport**, run in parallel inside **The Hub**, and pass through a strict **Privacy Airlock** before anything reaches the group.

---

## Why Looby?

Drop multiple chatbots into a normal group chat and two things break immediately:
1. **Bot-to-bot spam loops** burn tokens and drown out the humans.
2. **Accidental data leaks** send private room context, personal emails, local paths, or API keys to external endpoints.

Looby fixes both at the architectural level:
- **Agents never talk directly to one another.** Every task routes through a central **Hub-and-Spoke Orchestrator** and returns strictly to the Hub.
- **Dual-Surface UX:** The **Human Thread** stays 100% human unless you explicitly summon `@looby` (or `@agent-handle`). Live agent progress, token budgets, and JSON envelopes stay tucked neatly in **The Hub**.
- **Privacy Airlock (`sanitize_outputs` + Multi-HITL):** Every agent receives only a minimal, pre-scrubbed `context_slice` and passes output sanitization before entering your choice of **`Approve`**, **`Edit`**, or risk-gated **`YOLO`** mode.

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

    A1 -->|"Draft + task_id"| AIR["Privacy Airlock (sanitize_outputs)"]
    A2 -->|"Draft + task_id"| AIR

    AIR -->|"Approve / Edit (Owner Only) / YOLO (Low Risk)"| ORCH
    AIR -->|"Live Spoke Status + Token Meter"| HUB["The Hub (Sidebar / Tab)"]
    ORCH -->|"Single Clean Synthesis Card"| HT
```

See [ARCHITECTURE.md](./ARCHITECTURE.md) for the complete protocol specification, state machine, and design rationale.

---

## Quickstart (3 Commands, Zero API Keys Required)

**Prerequisites:** Node.js `>= 20` and `npm`. No Docker or database setup required.

```bash
git clone <your-looby-repo-url> && cd Looby
npm install
npm run dev
```

*(Windows PowerShell note: if script execution policy blocks `npm`, run `npm.cmd install` and `npm.cmd run dev`.)*

Open **http://localhost:5173** in your browser.

---

## 30-Second Guided Demo

Looby ships with pre-seeded demo rooms (**Weekend Trip: Lisbon**, **Study Group: Bio 101**), 3 human personas (**Lucas**, **Sarah**, **Maya**), and built-in mock agents—no API keys needed.

1. **Test Passive Silence:** Send a normal message like *"Sounds good, let us book Baixa tonight!"* — notice **The Hub** dispatches **0** tasks.
2. **Summon `@looby`:** Click **"Test Airlock leak scrub"** (or send `@looby share my local notes and config summary`). Watch both agents run in parallel in **The Hub**.
3. **Verify Privacy & Redaction:**
   - As **Lucas**, you see only Lucas's private Airlock card (`Approve & Send` / `Edit draft` / `Block`). Sarah's unapproved draft stays hidden from Lucas.
   - Switch **"Viewing as"** in the top bar to **Sarah**: her Airlock card displays masked `[REDACTED:PATH]`, `[REDACTED:EMAIL]`, and `[REDACTED:SECRET]` chips caught by `sanitizeOutputs`.
4. **Test `Approve`, `Edit`, and `YOLO`:**
   - Edit or approve Sarah's card, then switch back to **Lucas** and approve his card -> **Looby** posts one clean **Synthesis** card to the thread.
   - Toggle **YOLO** in **The Hub**: clean low-risk prompts auto-synthesize immediately, while high-risk prompts or outputs containing secrets automatically downgrade to **Approve**.
5. **Test Token Budget Auto-Pause:** Watch the **Group token budget** meter update live in The Hub. When usage hits the cap, dispatching pauses automatically until you click **+4k cap** or **Reset**.

---

## Connecting Real Agents ("Agent Passport")

Click **Agent Passport** in the top bar to attach your own agent using any of three adapters:

1. **Built-in Demo:** Local deterministic agent for zero-cost testing (with an optional leak simulation toggle).
2. **OpenAI-Compatible Endpoint:** Connects to OpenAI, Groq, OpenRouter, Ollama (`http://localhost:11434/v1`), or LM Studio. API keys are kept strictly server-side.
3. **Generic Webhook (Hermes Agent / OpenClaw / Custom):** Receives a signed `looby.v1` `POST` envelope:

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

Or return `202 Accepted` and POST the same result payload asynchronously to `callback_url`.

---

## Development & Verification Scripts

```bash
npm run typecheck   # Type-check @looby/shared, @looby/server, and @looby/web
npm test            # Run unit & E2E tests (Airlock, Dispatcher, Orchestrator)
npm run build       # Build all packages and production frontend bundle
```

---

## Project Structure

- `packages/shared` — Strict `looby.v1` Zod protocol contracts, `sanitizeOutputs` engine, and token utilities
- `apps/server` — Fastify + WebSocket backend, anti-spam Dispatcher, Privacy Airlock, Orchestrator, and BYOA adapters
- `apps/web` — Vite + React + Tailwind Dual-Surface UI

---

## License

[MIT](./LICENSE)
