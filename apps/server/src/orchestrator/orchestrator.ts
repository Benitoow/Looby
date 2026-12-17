import crypto from 'node:crypto';
import {
  estimateCostUsd,
  estimateTokens,
  type AirlockDecisionInput,
  type CreateMessageInput,
  type LoobyTaskResult,
  type RoomMessage,
  type SynthesisContributor,
  type TaskStatus,
} from '@looby/shared';
import type { AgentAdapter } from '../adapters/types.js';
import { DemoAgentAdapter } from '../adapters/demo-adapter.js';
import { OpenAiCompatibleAdapter } from '../adapters/openai-adapter.js';
import { WebhookAgentAdapter } from '../adapters/webhook-adapter.js';
import type { AgentRecord, AgentTaskRecord, LoobyStore, RoomRecord } from '../store/memory-store.js';
import { applyOwnerDecision, evaluateAgentOutput, resolveApprovalMode } from './airlock.js';
import { planDispatch, recordAgentCooldown, revokeSpeakingToken, validateSpeakingToken } from './dispatcher.js';

export interface OrchestratorEvents {
  onMessageCreated?: (room: RoomRecord, message: RoomMessage) => void;
  onTaskUpdated?: (room: RoomRecord, task: AgentTaskRecord) => void;
  onRoomSnapshot?: (room: RoomRecord) => void;
  onDispatcherBlocked?: (
    room: RoomRecord,
    payload: { reason: string; code: 'BUDGET_PAUSED' | 'COOLDOWN' | 'DUPLICATE' | 'NO_AGENTS' },
  ) => void;
}

const TERMINAL_OR_APPROVED_FOR_BATCH = new Set<TaskStatus>([
  'approved',
  'yolo_approved',
  'blocked',
  'synthesized',
  'failed',
  'timed_out',
]);

export class LoobyOrchestrator {
  private readonly demoAdapter: DemoAgentAdapter;
  private readonly openaiAdapter = new OpenAiCompatibleAdapter();
  private readonly webhookAdapter = new WebhookAgentAdapter();

  constructor(
    private readonly store: LoobyStore,
    private readonly publicBaseUrl: string,
    demoDelayMs = 320,
    private readonly events: OrchestratorEvents = {},
  ) {
    this.demoAdapter = new DemoAgentAdapter(demoDelayMs);
  }

  private getAdapter(agent: AgentRecord): AgentAdapter {
    switch (agent.adapterType) {
      case 'openai':
        return this.openaiAdapter;
      case 'webhook':
        return this.webhookAdapter;
      default:
        return this.demoAdapter;
    }
  }

  handleHumanMessage(roomId: string, input: CreateMessageInput): { message: RoomMessage; batchId?: string } {
    const room = this.store.getRoom(roomId);
    if (!room) throw new Error(`Room not found: ${roomId}`);

    const author = room.members.find((m) => m.id === input.authorId);
    if (!author) throw new Error(`User ${input.authorId} is not a member of ${roomId}`);

    const content = input.content.trim();
    if (!content) throw new Error('Message content cannot be empty.');

    const message: RoomMessage = {
      id: `msg_${crypto.randomBytes(5).toString('hex')}`,
      roomId: room.id,
      kind: 'human',
      authorId: author.id,
      authorName: author.name,
      authorColor: author.avatarColor,
      content,
      createdAt: new Date().toISOString(),
    };

    room.messages.push(message);
    this.store.persist();
    this.events.onMessageCreated?.(room, message);

    const nowMs = Date.now();
    const plan = planDispatch(room, message, nowMs, input.riskLevel);
    if (!plan.ok) {
      if (plan.code !== 'NOT_TRIGGERED') {
        this.events.onDispatcherBlocked?.(room, { code: plan.code, reason: plan.reason });
        this.events.onRoomSnapshot?.(room);

        if (plan.code === 'BUDGET_PAUSED' || plan.code === 'COOLDOWN' || plan.code === 'NO_AGENTS') {
          const notice: RoomMessage = {
            id: `msg_${crypto.randomBytes(5).toString('hex')}`,
            roomId: room.id,
            kind: 'system_notice',
            authorId: 'looby_orchestrator',
            authorName: 'Looby Dispatcher',
            content: plan.reason,
            createdAt: new Date().toISOString(),
          };
          room.messages.push(notice);
          this.store.persist();
          this.events.onMessageCreated?.(room, notice);
        }
      }
      return { message };
    }

    const tasks: AgentTaskRecord[] = plan.requests.map((req) => {
      const agent = room.agents.find((a) => a.id === req.agent_id)!;
      recordAgentCooldown(room, agent.id, nowMs);
      req.callback_url = `${this.publicBaseUrl}/api/agents/callback`;

      const nowIso = new Date().toISOString();
      const record: AgentTaskRecord = {
        taskId: req.task_id,
        batchId: plan.batchId,
        roomId: room.id,
        agentId: agent.id,
        agentName: agent.name,
        ownerId: agent.ownerId,
        ownerName: agent.ownerName,
        speakingToken: req.speaking_token,
        status: 'running',
        riskLevel: plan.riskLevel,
        approvalModeApplied: resolveApprovalMode(room, agent),
        downgradedFromYolo: false,
        contextSlice: req.context_slice,
        expectedOutput: req.expected_output,
        redactions: [],
        hasHighSeverityLeak: false,
        tokensUsed: 0,
        estimatedCostUsd: 0,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      room.tasks.push(record);
      this.events.onTaskUpdated?.(room, record);
      return record;
    });

    this.store.persist();
    this.events.onRoomSnapshot?.(room);

    // Execute spokes in parallel without blocking HTTP response
    void this.dispatchBatch(room, plan.requests, tasks);

    return { message, batchId: plan.batchId };
  }

  private async dispatchBatch(
    room: RoomRecord,
    requests: ReturnType<typeof planDispatch> extends infer R
      ? R extends { ok: true; requests: infer Q }
        ? Q
        : never
      : never,
    tasks: AgentTaskRecord[],
  ): Promise<void> {
    await Promise.allSettled(
      requests.map(async (req, idx) => {
        const task = tasks[idx]!;
        const agent = room.agents.find((a) => a.id === req.agent_id);
        if (!agent) {
          task.status = 'failed';
          task.errorMessage = 'Agent disconnected before execution.';
          task.updatedAt = new Date().toISOString();
          this.events.onTaskUpdated?.(room, task);
          return;
        }

        const adapter = this.getAdapter(agent);
        const execResult = await adapter.execute(agent, req);

        if (execResult.kind === 'accepted_async') {
          task.status = 'running';
          task.latencyMs = execResult.latencyMs;
          task.updatedAt = new Date().toISOString();
          this.store.persist();
          this.events.onTaskUpdated?.(room, task);
          return;
        }

        if (execResult.kind === 'failed') {
          task.status = 'failed';
          task.errorMessage = execResult.error;
          task.latencyMs = execResult.latencyMs;
          task.updatedAt = new Date().toISOString();
          this.store.persist();
          this.events.onTaskUpdated?.(room, task);
          this.trySynthesizeBatch(room, task.batchId);
          return;
        }

        this.completeTaskResult(room, agent, task, execResult.result, execResult.latencyMs);
      }),
    );
  }

  private completeTaskResult(
    room: RoomRecord,
    agent: AgentRecord,
    task: AgentTaskRecord,
    result: LoobyTaskResult,
    latencyMs?: number,
  ): void {
    if (!validateSpeakingToken(room, task.taskId, result.speaking_token)) {
      room.blockedSpamCount += 1;
      return;
    }

    revokeSpeakingToken(room, task.taskId);

    if (result.status === 'failed' || !result.output) {
      task.status = 'failed';
      task.errorMessage = result.error ?? 'Agent returned failure without output.';
      task.latencyMs = latencyMs;
      task.updatedAt = new Date().toISOString();
      this.store.persist();
      this.events.onTaskUpdated?.(room, task);
      this.trySynthesizeBatch(room, task.batchId);
      return;
    }

    const tokensUsed = result.usage?.total_tokens ?? estimateTokens(result.output);
    evaluateAgentOutput({
      room,
      agent,
      task,
      rawOutput: result.output,
      tokensUsed,
      latencyMs,
    });

    this.store.persist();
    this.events.onTaskUpdated?.(room, task);
    this.events.onRoomSnapshot?.(room);
    this.trySynthesizeBatch(room, task.batchId);
  }

  handleWebhookCallback(result: LoobyTaskResult): { roomId: string; taskId: string } {
    for (const room of this.store.listRooms()) {
      const task = room.tasks.find((t) => t.taskId === result.task_id);
      if (!task) continue;
      if (!validateSpeakingToken(room, task.taskId, result.speaking_token)) {
        room.blockedSpamCount += 1;
        throw new Error('Invalid or expired speaking_token.');
      }
      const agent = room.agents.find((a) => a.id === task.agentId);
      if (!agent) {
        throw new Error('Associated agent no longer exists.');
      }
      this.completeTaskResult(room, agent, task, result);
      return { roomId: room.id, taskId: task.taskId };
    }
    throw new Error(`Task not found: ${result.task_id}`);
  }

  handleAirlockDecision(roomId: string, taskId: string, input: AirlockDecisionInput): AgentTaskRecord {
    const room = this.store.getRoom(roomId);
    if (!room) throw new Error(`Room not found: ${roomId}`);

    const updated = applyOwnerDecision({
      room,
      taskId,
      actorUserId: input.actorUserId,
      decision: input.decision,
      editedText: input.editedText,
    });

    this.store.persist();
    this.events.onTaskUpdated?.(room, updated);
    this.trySynthesizeBatch(room, updated.batchId);
    this.events.onRoomSnapshot?.(room);
    return updated;
  }

  private trySynthesizeBatch(room: RoomRecord, batchId: string): void {
    if (room.synthesizedBatches.includes(batchId)) return;

    const batchTasks = room.tasks.filter((t) => t.batchId === batchId);
    if (batchTasks.length === 0) return;

    const allDone = batchTasks.every((t) => TERMINAL_OR_APPROVED_FOR_BATCH.has(t.status));
    if (!allDone) return;

    const approvedTasks = batchTasks.filter(
      (t) => (t.status === 'approved' || t.status === 'yolo_approved') && Boolean(t.sanitizedOutput),
    );

    room.synthesizedBatches.push(batchId);

    if (approvedTasks.length === 0) {
      const notice: RoomMessage = {
        id: `msg_${crypto.randomBytes(5).toString('hex')}`,
        roomId: room.id,
        kind: 'system_notice',
        authorId: 'looby_orchestrator',
        authorName: 'Looby Orchestrator',
        content: 'All agent drafts for this request were blocked or failed; nothing was posted to the thread.',
        createdAt: new Date().toISOString(),
      };
      room.messages.push(notice);
      this.store.persist();
      this.events.onMessageCreated?.(room, notice);
      this.events.onRoomSnapshot?.(room);
      return;
    }

    const contributors: SynthesisContributor[] = approvedTasks.map((t) => ({
      agentId: t.agentId,
      agentName: t.agentName,
      ownerName: t.ownerName,
      mode: t.approvalModeApplied,
      tokens: t.tokensUsed,
    }));

    const synthesisTokens = Math.max(20, Math.ceil(approvedTasks.length * 25));
    room.tokenBudget.usedTokens += synthesisTokens;
    room.tokenBudget.estimatedCostUsd = estimateCostUsd(room.tokenBudget.usedTokens);
    if (room.tokenBudget.usedTokens >= room.tokenBudget.limitTokens) {
      room.tokenBudget.paused = true;
      room.tokenBudget.pausedReason = `Group token budget reached (${room.tokenBudget.usedTokens} / ${room.tokenBudget.limitTokens} tokens).`;
    }

    const lines = approvedTasks.map((t) => `• **${t.agentName}** (${t.ownerName}): ${t.sanitizedOutput}`);
    const synthesisMessage: RoomMessage = {
      id: `msg_${crypto.randomBytes(5).toString('hex')}`,
      roomId: room.id,
      kind: 'orchestrator_synthesis',
      authorId: 'looby_orchestrator',
      authorName: 'Looby',
      content: lines.join('\n\n'),
      createdAt: new Date().toISOString(),
      synthesisMeta: {
        batchId,
        contributors,
      },
    };

    for (const t of approvedTasks) {
      t.status = 'synthesized';
      t.updatedAt = new Date().toISOString();
      this.events.onTaskUpdated?.(room, t);
    }

    room.messages.push(synthesisMessage);
    this.store.persist();
    this.events.onMessageCreated?.(room, synthesisMessage);
    this.events.onRoomSnapshot?.(room);
  }
}
