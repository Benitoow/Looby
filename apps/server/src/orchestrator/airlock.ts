import { estimateCostUsd, sanitizeOutputs } from '@looby/shared';
import type { ApprovalMode } from '@looby/shared';
import type { AgentRecord, AgentTaskRecord, RoomRecord } from '../store/memory-store.js';

export function resolveApprovalMode(room: RoomRecord, agent: AgentRecord): ApprovalMode {
  return (
    agent.approvalModeOverride ??
    room.userApprovalOverrides[agent.ownerId] ??
    room.defaultApprovalMode
  );
}

export interface EvaluateOutputParams {
  room: RoomRecord;
  agent: AgentRecord;
  task: AgentTaskRecord;
  rawOutput: string;
  tokensUsed: number;
  latencyMs?: number;
}

/**
 * Runs boundary sanitization (`sanitizeOutputs`), records group token usage,
 * and applies the owner's/room's ApprovalMode (Approve, Edit, or risk-gated YOLO).
 */
export function evaluateAgentOutput(params: EvaluateOutputParams): AgentTaskRecord {
  const { room, agent, task, rawOutput, tokensUsed, latencyMs } = params;

  const sanitized = sanitizeOutputs(rawOutput);
  const mode = resolveApprovalMode(room, agent);
  const nowIso = new Date().toISOString();

  // Account tokens against shared group budget
  const safeTokens = Math.max(0, Math.round(tokensUsed));
  room.tokenBudget.usedTokens += safeTokens;
  room.tokenBudget.estimatedCostUsd = estimateCostUsd(room.tokenBudget.usedTokens);
  if (room.tokenBudget.usedTokens >= room.tokenBudget.limitTokens) {
    room.tokenBudget.paused = true;
    room.tokenBudget.pausedReason = `Group token budget reached (${room.tokenBudget.usedTokens} / ${room.tokenBudget.limitTokens} tokens).`;
  }

  task.rawOutput = rawOutput;
  task.sanitizedOutput = sanitized.sanitizedText;
  task.redactions = sanitized.redactions;
  task.hasHighSeverityLeak = sanitized.hasHighSeverityLeak;
  task.approvalModeApplied = mode;
  task.tokensUsed = safeTokens;
  task.estimatedCostUsd = estimateCostUsd(safeTokens);
  task.latencyMs = latencyMs;
  task.updatedAt = nowIso;

  if (mode === 'yolo') {
    if (task.riskLevel === 'low' && !sanitized.hasHighSeverityLeak) {
      task.status = 'yolo_approved';
      task.downgradedFromYolo = false;
      task.downgradeReason = undefined;
    } else {
      task.status = 'awaiting_approval';
      task.downgradedFromYolo = true;
      task.downgradeReason = sanitized.hasHighSeverityLeak
        ? 'YOLO downgraded to Approve: high-severity secret leak detected by Airlock.'
        : `YOLO downgraded to Approve: task risk level is "${task.riskLevel}".`;
    }
  } else {
    task.status = 'awaiting_approval';
    task.downgradedFromYolo = false;
    task.downgradeReason = undefined;
  }

  return task;
}

export interface OwnerDecisionParams {
  room: RoomRecord;
  taskId: string;
  actorUserId: string;
  decision: 'approve' | 'edit' | 'block';
  editedText?: string;
}

export function applyOwnerDecision(params: OwnerDecisionParams): AgentTaskRecord {
  const { room, taskId, actorUserId, decision, editedText } = params;
  const task = room.tasks.find((t) => t.taskId === taskId);
  if (!task) {
    throw new Error(`Task not found: ${taskId}`);
  }
  if (task.ownerId !== actorUserId) {
    throw new Error('Forbidden: only the agent owner can approve, edit, or block this output.');
  }
  if (task.status !== 'awaiting_approval') {
    throw new Error(`Task ${taskId} is already finalized with status "${task.status}".`);
  }

  const nowIso = new Date().toISOString();

  if (decision === 'block') {
    task.status = 'blocked';
    task.sanitizedOutput = undefined;
    task.updatedAt = nowIso;
    return task;
  }

  if (decision === 'edit') {
    const trimmed = editedText?.trim() ?? '';
    if (!trimmed) {
      throw new Error('Edited text cannot be empty when using Edit mode.');
    }
    const reSanitized = sanitizeOutputs(trimmed);
    task.sanitizedOutput = reSanitized.sanitizedText;
    task.redactions = reSanitized.redactions;
    task.hasHighSeverityLeak = reSanitized.hasHighSeverityLeak;
    task.status = 'approved';
    task.updatedAt = nowIso;
    return task;
  }

  task.status = 'approved';
  task.updatedAt = nowIso;
  return task;
}
