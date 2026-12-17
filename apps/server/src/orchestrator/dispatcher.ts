import crypto from 'node:crypto';
import { PROTOCOL_VERSION } from '@looby/shared';
import type { LoobyTaskRequest, RiskLevel, RoomMessage } from '@looby/shared';
import type { AgentRecord, RoomRecord } from '../store/memory-store.js';
import { buildContextSlice } from './context-slice.js';

export interface ParsedTrigger {
  invokedBy: 'looby' | 'agent_mention';
  targetAgentIds: string[];
  cleanedPrompt: string;
}

export type DispatchPlanResult =
  | {
      ok: true;
      batchId: string;
      riskLevel: RiskLevel;
      requests: LoobyTaskRequest[];
      skippedCooldownAgents: string[];
    }
  | {
      ok: false;
      code: 'NOT_TRIGGERED' | 'BUDGET_PAUSED' | 'DUPLICATE' | 'COOLDOWN' | 'NO_AGENTS';
      reason: string;
    };

const HIGH_RISK_PATTERN =
  /\b(delete|drop\s+table|transfer|payment|wire|password|credential|rm\s+-rf|deploy\s+prod|execute\s+shell)\b/i;
const MEDIUM_RISK_PATTERN = /\b(send\s+email|publish|broadcast|secret|private|credentials|config)\b/i;

export function inferRiskLevel(prompt: string, explicitRisk?: RiskLevel): RiskLevel {
  if (explicitRisk) return explicitRisk;
  if (HIGH_RISK_PATTERN.test(prompt)) return 'high';
  if (MEDIUM_RISK_PATTERN.test(prompt)) return 'medium';
  return 'low';
}

export function parseOrchestratorTrigger(content: string, agents: AgentRecord[]): ParsedTrigger | null {
  const enabledAgents = agents.filter((a) => a.enabled);
  const mentionsLooby = /(^|\s)@looby\b/i.test(content);

  const mentionedAgents = enabledAgents.filter((agent) => {
    const escaped = agent.handle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(^|\\s)@${escaped}\\b`, 'i').test(content);
  });

  if (!mentionsLooby && mentionedAgents.length === 0) {
    return null;
  }

  const targetAgents = mentionedAgents.length > 0 ? mentionedAgents : enabledAgents;
  let cleanedPrompt = content.replace(/(^|\s)@looby\b/gi, ' ').trim();
  for (const agent of mentionedAgents) {
    const escaped = agent.handle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    cleanedPrompt = cleanedPrompt.replace(new RegExp(`(^|\\s)@${escaped}\\b`, 'gi'), ' ');
  }
  cleanedPrompt = cleanedPrompt.replace(/\s+/g, ' ').trim() || content.trim();

  return {
    invokedBy: mentionsLooby ? 'looby' : 'agent_mention',
    targetAgentIds: targetAgents.map((a) => a.id),
    cleanedPrompt,
  };
}

function hashPrompt(roomId: string, prompt: string): string {
  const normalized = prompt.trim().toLowerCase().replace(/\s+/g, ' ');
  return crypto.createHash('sha256').update(`${roomId}:${normalized}`).digest('hex');
}

export function recordAgentCooldown(room: RoomRecord, agentId: string, nowMs = Date.now()): void {
  const agent = room.agents.find((a) => a.id === agentId);
  if (agent) {
    agent.cooldownUntilMs = nowMs + room.dispatcherPolicy.cooldownMs;
  }
}

export function validateSpeakingToken(room: RoomRecord, taskId: string, speakingToken: string): boolean {
  const leasedToken = room.speakingTokenLeases?.[taskId];
  if (leasedToken) {
    if (leasedToken !== speakingToken) return false;
    const task = room.tasks.find((t) => t.taskId === taskId);
    if (!task) return true;
    return task.status === 'queued' || task.status === 'running';
  }
  const task = room.tasks.find((t) => t.taskId === taskId);
  if (!task || task.speakingToken !== speakingToken) return false;
  return task.status === 'queued' || task.status === 'running';
}

export function revokeSpeakingToken(room: RoomRecord, taskId: string): void {
  if (room.speakingTokenLeases) {
    delete room.speakingTokenLeases[taskId];
  }
}

export function planDispatch(
  room: RoomRecord,
  triggerMessage: RoomMessage,
  nowMs = Date.now(),
  explicitRisk?: RiskLevel,
): DispatchPlanResult {
  // Loop guard: non-human messages can never trigger a secondary dispatch
  if (triggerMessage.kind !== 'human') {
    room.blockedLoopsCount += 1;
    return {
      ok: false,
      code: 'NOT_TRIGGERED',
      reason: 'Anti-loop invariant: only human messages can invoke the orchestrator.',
    };
  }

  const parsed = parseOrchestratorTrigger(triggerMessage.content, room.agents);
  if (!parsed) {
    return {
      ok: false,
      code: 'NOT_TRIGGERED',
      reason: 'Message did not invoke @looby or an agent handle.',
    };
  }

  if (room.tokenBudget.paused || room.tokenBudget.usedTokens >= room.tokenBudget.limitTokens) {
    room.tokenBudget.paused = true;
    room.tokenBudget.pausedReason =
      room.tokenBudget.pausedReason ?? 'Group token budget limit reached. Increase or reset budget in The Hub.';
    return {
      ok: false,
      code: 'BUDGET_PAUSED',
      reason: room.tokenBudget.pausedReason,
    };
  }

  // Deduplication window guard
  const promptHash = hashPrompt(room.id, parsed.cleanedPrompt);
  room.recentPrompts = room.recentPrompts.filter(
    (entry) => nowMs - entry.createdAtMs < room.dispatcherPolicy.dedupeWindowMs,
  );
  if (room.recentPrompts.some((entry) => entry.hash === promptHash)) {
    room.blockedSpamCount += 1;
    return {
      ok: false,
      code: 'DUPLICATE',
      reason: 'Duplicate prompt suppressed by anti-spam window.',
    };
  }

  if (parsed.targetAgentIds.length === 0) {
    return {
      ok: false,
      code: 'NO_AGENTS',
      reason: 'No enabled agents in this room. Connect an agent via Agent Passport first.',
    };
  }

  // Cooldown filtering & speaking-token cap (maxAgentsPerTask, 1..5)
  const cap = Math.min(5, Math.max(1, room.dispatcherPolicy.maxAgentsPerTask));
  const skippedCooldownAgents: string[] = [];
  const eligibleAgents: AgentRecord[] = [];

  for (const agentId of parsed.targetAgentIds) {
    const agent = room.agents.find((a) => a.id === agentId && a.enabled);
    if (!agent) continue;
    if (agent.cooldownUntilMs && agent.cooldownUntilMs > nowMs) {
      skippedCooldownAgents.push(agent.name);
      continue;
    }
    eligibleAgents.push(agent);
    if (eligibleAgents.length >= cap) break;
  }

  if (eligibleAgents.length === 0) {
    room.blockedSpamCount += 1;
    return {
      ok: false,
      code: 'COOLDOWN',
      reason: `All target agents are cooling down (${skippedCooldownAgents.join(', ')}). Wait a moment before re-invoking.`,
    };
  }

  room.recentPrompts.push({ hash: promptHash, createdAtMs: nowMs });

  const batchId = `bat_${crypto.randomBytes(5).toString('hex')}`;
  const riskLevel = inferRiskLevel(parsed.cleanedPrompt, explicitRisk);
  const contextSlice = buildContextSlice(room, triggerMessage);

  const requests: LoobyTaskRequest[] = eligibleAgents.map((agent) => ({
    protocol_version: PROTOCOL_VERSION,
    task_id: `tsk_${crypto.randomBytes(5).toString('hex')}`,
    room_id: room.id,
    agent_id: agent.id,
    speaking_token: `spk_${crypto.randomBytes(12).toString('hex')}`,
    risk_level: riskLevel,
    context_slice: contextSlice,
    expected_output: {
      format: 'markdown_concise',
      language: 'match_thread',
      instructions: `Contribute concisely from your specialty (${agent.specialty}). Do not address other agents.`,
    },
    status: 'dispatched',
  }));

  if (!room.speakingTokenLeases) {
    room.speakingTokenLeases = {};
  }
  for (const req of requests) {
    room.speakingTokenLeases[req.task_id] = req.speaking_token;
  }

  return {
    ok: true,
    batchId,
    riskLevel,
    requests,
    skippedCooldownAgents,
  };
}
