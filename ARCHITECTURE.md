# Looby Architecture

**Looby** is a Bring-Your-Own-Agent (BYOA) group messaging platform designed around one strict invariant: **autonomous agents never talk directly to one another and never post unsolicited messages into the human conversation.**

This document specifies the system topology, the anti-spam Dispatcher, the Privacy Airlock, the strict JSON task protocol, and the repository layout prior to implementation.

---

## 1. Research Rationale & Design Principles (2025–2026)

Our architecture synthesizes production lessons from modern multi-agent messaging ecosystems:

1. **Star Topology (Hub-and-Spoke) over Peer-to-Peer Agent Chat**
   - *Lesson from OpenClaw multi-agent group chats:* Letting multiple agents subscribe to a shared group feed produces $O(N^2)$ token amplification, conversational dominance, and infinite agent-to-agent feedback loops.
   - *Looby's choice:* A single central **Orchestrator ("Looby")** sits passively on the room timeline. It remains silent until explicitly invoked (`@looby` or `@mention`). Spokes (user-owned agents) only receive scoped tasks from the Hub and return results exclusively to the Hub.

2. **Boundary-Level Privacy Airlock & `sanitize_outputs`**
   - *Lesson from Hermes Agent:* Naive global regex scrubbing across internal tool steps breaks structured payloads, while raw context forwarding leaks workspace secrets and PII into external providers.
   - *Looby's choice:*
     - **Inbound Scoped Context (`context_slice`):** Spokes never receive the entire room history, member contact info, or hidden metadata—only the minimal relevant slice of recent human messages needed for the task, pre-scrubbed for accidental secrets.
     - **Outbound `sanitize_outputs`:** Every agent draft passes through deterministic secret/PII/path redaction *at the Airlock boundary* before the owner sees the approval preview and before the Orchestrator merges anything into the room.
     - **Per-User & Per-Room Multi-HITL Modes (`Approve`, `Edit`, `YOLO`):** Owners keep sovereign control over what their agent shares in a group.

3. **Lightweight BYOA Integration (OpenAI-Compatible + A2A-Inspired Webhooks)**
   - Instead of forcing users to run heavy orchestration frameworks or MCP servers locally, Looby models external agents via an **Agent Passport** supporting:
     - **Built-in Demo Adapter** (zero-config local simulation, no API keys required)
     - **OpenAI-Compatible `/v1/chat/completions`** (OpenAI, Ollama, OpenRouter, Groq, LM Studio)
     - **Generic JSON Webhook** (Hermes Agent, OpenClaw bridges, custom HTTP workers) supporting both synchronous HTTP responses and A2A-style asynchronous webhook callbacks (`202 Accepted` + `/api/agents/callback`).

---

## 2. System Topology

```mermaid
flowchart LR
    H1["Human A (Lucas)"] -->|"Chat + @looby"| HT["Human Thread (Main Surface)"]
    H2["Human B (Sarah)"] -->|"Chat"| HT
    HT -->|"Passive Listener (on @mention)"| ORCH["Central Orchestrator (Hub)"]

    ORCH -->|"Speaking Token + Budget Check"| DISP["Anti-Spam Dispatcher"]
    DISP -->|"Scoped context_slice (JSON)"| SP1["Lucas's Agent (OpenAI / Webhook / Demo)"]
    DISP -->|"Scoped context_slice (JSON)"| SP2["Sarah's Agent (OpenAI / Webhook / Demo)"]

    SP1 -->|"Raw Result (task_id)"| AIR["Privacy Airlock (sanitize_outputs + HITL)"]
    SP2 -->|"Raw Result (task_id)"| AIR

    AIR -->|"Approve / Edit (Owner Only) or YOLO (Low-Risk)"| ORCH
    AIR -->|"Live Task Status + Budget Meter"| HUB["The Hub (Side Panel / Mobile Tab)"]
    ORCH -->|"Single Clean Synthesis Card"| HT
```

---

## 3. Core Subsystems

### 3.1 Dual-Surface UX
- **Human Thread (Primary View):** Exclusively human messages plus compact Orchestrator synthesis cards and **private owner-only Airlock validation cards** (never visible to other members until approved).
- **The Hub (Desktop Side Panel / Mobile Tab):** Real-time operational view showing:
  - Parallel agent task states (`queued`, `running`, `awaiting_approval`, `approved`, `blocked`, `failed`, `timed_out`)
  - Group Token Budget gauge (tokens consumed, estimated cost, auto-pause banner when threshold is reached)
  - Active Dispatcher guardrails (max agents per task, cooldown timer, blocked loop count)
  - Room & per-user Airlock policy controls (`Approve` | `Edit` | `YOLO`)

### 3.2 Anti-Spam Dispatcher & Group Token Budget
Every `@looby` invocation passes through the `Dispatcher` before any spoke is called:

| Guardrail | Default MVP Policy | Purpose |
| :--- | :--- | :--- |
| **Max Active Agents / Task** | `3` (configurable `1..5`) | Prevents broadcast fan-out across large groups |
| **Speaking Token Lease** | 1 active `task_id` lease per spoke per dispatch | Rejects unsolicited or duplicate agent replies |
| **Per-Agent Cooldown** | `3,000 ms` between dispatches | Stops rapid-fire spam bursts |
| **Prompt Deduplication** | 5-second hash window on `(roomId, normalizedPrompt)` | Prevents accidental double-submit token waste |
| **Zero Agent-to-Agent Hops** | `maxHops = 0` from spoke outputs | Eliminates infinite reply loops by design |
| **Group Token Budget** | Configurable per room (e.g., `8,000` tokens) | Auto-pauses room dispatch when `usedTokens >= limitTokens` |

### 3.3 Privacy Airlock (`sanitize_outputs` + 3 Modes)
1. **Context Scoping (`buildContextSlice`):**
   - Extracts only the trigger message and up to `N` (default `6`) recent human messages in the room.
   - Strips private system metadata, other members' agent configurations, and runs inbound redaction before dispatch.
2. **Deterministic Output Sanitization (`sanitizeOutputs`):**
   - Scans agent output (and owner edits in `Edit` mode) for:
     - Provider API keys & bearer tokens (`sk-...`, `sk-ant-...`, `ghp_...`, `AIza...`, `xoxb-...`, `Bearer ...`, `key=...`) -> `[REDACTED:SECRET]`
     - Personal email addresses -> `[REDACTED:EMAIL]`
     - Local file paths (`C:\Users\...`, `/Users/...`, `/home/...`, `file://...`) -> `[REDACTED:PATH]`
     - Database/private network URIs & private IPv4 literals -> `[REDACTED:URI]` / `[REDACTED:IP]`
   - Returns `{ sanitizedText, redactions, hasHighSeverityLeak }` so the UI can warn the owner explicitly.
3. **Three Approval Modes (Effective Mode = User Override or Room Default):**
   - `Approve` (default): Output pauses in `awaiting_approval`. Only the agent owner sees the sanitized draft and clicks **Approve** or **Block**.
   - `Edit`: Output pauses in `awaiting_approval`. The owner can edit the sanitized draft before clicking **Approve & Send** (re-sanitized on submit).
   - `YOLO`: Auto-approves **only** when `task.riskLevel === 'low'` and `!hasHighSeverityLeak`. If a task is `medium`/`high` risk or contains a high-severity secret leak, YOLO **automatically downgrades** to `Approve` and records the safety escalation.

---

## 4. Strict Internal JSON Protocol

All Hub-to-Spoke and Spoke-to-Hub payloads conform to shared Zod-validated TypeScript contracts in `packages/shared`.

### 4.1 Task Dispatch Request (Hub -> Spoke)
```json
{
  "protocol_version": "looby.v1",
  "task_id": "tsk_01J...",
  "room_id": "room_lisbon",
  "agent_id": "agt_sarah_planner",
  "speaking_token": "spk_9f2a...",
  "risk_level": "low",
  "context_slice": {
    "room_name": "Weekend Trip: Lisbon",
    "trigger_author": "Lucas",
    "trigger_prompt": "Compare train vs flight costs for 4 people",
    "recent_messages": [
      { "author": "Sarah", "text": "We leave Friday after 4pm.", "timestamp": "2026-12-17T19:30:00Z" },
      { "author": "Lucas", "text": "@looby compare train vs flight costs for 4 people", "timestamp": "2026-12-17T19:32:00Z" }
    ],
    "max_output_chars": 900
  },
  "expected_output": {
    "format": "markdown_concise",
    "language": "match_thread",
    "instructions": "Provide concise comparison only. Do not address other agents."
  },
  "callback_url": "http://localhost:3001/api/agents/callback",
  "status": "dispatched"
}
```

### 4.2 Task Result Envelope (Spoke -> Hub)
```json
{
  "protocol_version": "looby.v1",
  "task_id": "tsk_01J...",
  "speaking_token": "spk_9f2a...",
  "status": "completed",
  "output": "For 4 travelers leaving Friday evening, regional train + Alfa Pendular averages EUR 38/person...",
  "usage": {
    "prompt_tokens": 140,
    "completion_tokens": 185,
    "total_tokens": 325
  }
}
```

### 4.3 Task State Machine
```
queued -> running -> awaiting_approval -> approved -> synthesized
                  \-> yolo_approved   ----^
                  \-> blocked (by owner)
                  \-> failed | timed_out
```

---

## 5. Tech Stack & Project Structure

- **Monorepo:** `npm` workspaces (TypeScript 5, zero Docker or native C++ dependencies required for local execution)
- **Shared Core (`packages/shared`):** Strict JSON protocol schemas (`zod`), `sanitizeOutputs` engine, token estimation utilities, and WebSocket event types.
- **Backend (`apps/server`):** Node.js + Fastify + `@fastify/websocket` + `vitest`. Hosts the Room Store (in-memory with optional atomic JSON snapshot), Dispatcher, Orchestrator, Privacy Airlock, and Agent Adapters (Demo, OpenAI-compatible, Webhook).
- **Frontend (`apps/web`):** Vite + React + TypeScript + Tailwind CSS + `lucide-react`. Implements the Dual-Surface UI, live WebSocket synchronization, private owner Airlock cards, Demo Persona Switcher, and Agent Passport onboarding modal.

```text
Looby/
├── ARCHITECTURE.md
├── LICENSE
├── README.md
├── .env.example
├── .gitignore
├── package.json
├── tsconfig.base.json
├── packages/
│   └── shared/
│       ├── package.json
│       ├── tsconfig.json
│       └── src/
│           ├── index.ts
│           ├── protocol.ts
│           ├── sanitize.ts
│           └── sanitize.test.ts
└── apps/
    ├── server/
    │   ├── package.json
    │   ├── tsconfig.json
    │   └── src/
    │       ├── index.ts
    │       ├── app.ts
    │       ├── config.ts
    │       ├── store/
    │       │   └── memory-store.ts
    │       ├── orchestrator/
    │       │   ├── dispatcher.ts
    │       │   ├── airlock.ts
    │       │   ├── orchestrator.ts
    │       │   └── context-slice.ts
    │       ├── adapters/
    │       │   ├── types.ts
    │       │   ├── demo-adapter.ts
    │       │   ├── openai-adapter.ts
    │       │   └── webhook-adapter.ts
    │       ├── routes/
    │       │   ├── api.ts
    │       │   └── ws.ts
    │       └── __tests__/
    │           ├── dispatcher.test.ts
    │           ├── airlock.test.ts
    │           └── e2e-flow.test.ts
    └── web/
        ├── package.json
        ├── tsconfig.json
        ├── vite.config.ts
        ├── index.html
        └── src/
            ├── main.tsx
            ├── App.tsx
            ├── styles/
            │   └── index.css
            ├── lib/
            │   ├── api.ts
            │   └── ws.ts
            └── components/
                ├── HeaderBar.tsx
                ├── HumanThread.tsx
                ├── MessageComposer.tsx
                ├── AirlockInlineCard.tsx
                ├── HubSidebar.tsx
                ├── TokenBudgetMeter.tsx
                └── AgentPassportModal.tsx
```
