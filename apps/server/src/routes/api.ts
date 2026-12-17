import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  AgentAdapterTypeSchema,
  ApprovalModeSchema,
  LoobyTaskResultSchema,
  PROTOCOL_VERSION,
  RiskLevelSchema,
} from '@looby/shared';
import { DemoAgentAdapter } from '../adapters/demo-adapter.js';
import { OpenAiCompatibleAdapter } from '../adapters/openai-adapter.js';
import { WebhookAgentAdapter } from '../adapters/webhook-adapter.js';
import type { LoobyOrchestrator } from '../orchestrator/orchestrator.js';
import { projectAgentForPublic, projectRoomForViewer, projectTaskForViewer, type LoobyStore } from '../store/memory-store.js';
import type { WsHub } from './ws.js';

const CreateMessageBodySchema = z.object({
  authorId: z.string().min(1),
  content: z.string().min(1).max(4000),
  riskLevel: RiskLevelSchema.optional(),
});

const DecisionBodySchema = z.object({
  actorUserId: z.string().min(1),
  decision: z.enum(['approve', 'edit', 'block']),
  editedText: z.string().optional(),
});

const UpdatePolicyBodySchema = z.object({
  defaultApprovalMode: ApprovalModeSchema.optional(),
  userId: z.string().optional(),
  userApprovalMode: ApprovalModeSchema.nullable().optional(),
  tokenBudgetLimit: z.number().int().min(200).max(1_000_000).optional(),
  resetBudget: z.boolean().optional(),
  maxAgentsPerTask: z.number().int().min(1).max(5).optional(),
  cooldownMs: z.number().int().min(0).max(60_000).optional(),
});

const UpsertAgentBodySchema = z.object({
  id: z.string().optional(),
  ownerId: z.string().min(1),
  name: z.string().min(1).max(80),
  handle: z.string().min(1).max(40),
  specialty: z.string().min(1).max(200),
  adapterType: AgentAdapterTypeSchema,
  enabled: z.boolean().optional(),
  approvalModeOverride: ApprovalModeSchema.nullable().optional(),
  endpointUrl: z.string().url().optional().or(z.literal('')),
  modelName: z.string().max(120).optional(),
  apiKey: z.string().max(400).optional(),
  webhookSecret: z.string().max(400).optional(),
  demoLeakSimulation: z.boolean().optional(),
});

function mapErrorStatus(err: unknown): { status: number; message: string } {
  const message = err instanceof Error ? err.message : 'Unexpected server error';
  if (/not found/i.test(message)) return { status: 404, message };
  if (/forbidden|only the agent owner/i.test(message)) return { status: 403, message };
  return { status: 400, message };
}

export function registerApiRoutes(
  app: FastifyInstance,
  store: LoobyStore,
  orchestrator: LoobyOrchestrator,
  wsHub: WsHub,
  publicBaseUrl: string,
): void {
  app.get('/api/health', async () => ({
    ok: true,
    service: 'looby-server',
    protocol: PROTOCOL_VERSION,
    timestamp: new Date().toISOString(),
  }));

  app.get('/.well-known/looby-passport.json', async () => ({
    protocol_version: PROTOCOL_VERSION,
    name: 'Looby Hub-and-Spoke Orchestrator',
    description: 'BYOA group chat orchestrator with anti-spam Dispatcher and Privacy Airlock',
    adapters: ['demo', 'openai', 'webhook'],
    callback_endpoint: `${publicBaseUrl}/api/agents/callback`,
    task_envelope_fields: ['protocol_version', 'task_id', 'room_id', 'agent_id', 'speaking_token', 'risk_level', 'context_slice', 'expected_output', 'status'],
    approval_modes: ['approve', 'edit', 'yolo'],
  }));

  app.get('/api/rooms', async () => {
    return store.listRooms().map((room) => ({
      id: room.id,
      name: room.name,
      description: room.description,
      pendingCount: room.tasks.filter((t) => t.status === 'awaiting_approval' || t.status === 'running').length,
      tokenBudget: room.tokenBudget,
    }));
  });

  app.get('/api/rooms/:roomId', async (req, reply) => {
    const { roomId } = req.params as { roomId: string };
    const { viewerId } = req.query as { viewerId?: string };
    const room = store.getRoom(roomId);
    if (!room) {
      return reply.code(404).send({ error: `Room not found: ${roomId}` });
    }
    return projectRoomForViewer(room, viewerId);
  });

  app.post('/api/rooms/:roomId/messages', async (req, reply) => {
    const { roomId } = req.params as { roomId: string };
    const parsed = CreateMessageBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: parsed.error.issues[0]?.message ?? 'Invalid message payload' });
    }

    try {
      const result = orchestrator.handleHumanMessage(roomId, parsed.data);
      return reply.code(201).send(result);
    } catch (err) {
      const mapped = mapErrorStatus(err);
      return reply.code(mapped.status).send({ error: mapped.message });
    }
  });

  app.post('/api/rooms/:roomId/tasks/:taskId/decision', async (req, reply) => {
    const { roomId, taskId } = req.params as { roomId: string; taskId: string };
    const parsed = DecisionBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: parsed.error.issues[0]?.message ?? 'Invalid Airlock decision payload' });
    }

    try {
      const updated = orchestrator.handleAirlockDecision(roomId, taskId, parsed.data);
      return reply.code(200).send({
        task: projectTaskForViewer(updated, parsed.data.actorUserId),
      });
    } catch (err) {
      const mapped = mapErrorStatus(err);
      return reply.code(mapped.status).send({ error: mapped.message });
    }
  });

  app.patch('/api/rooms/:roomId/policy', async (req, reply) => {
    const { roomId } = req.params as { roomId: string };
    const room = store.getRoom(roomId);
    if (!room) {
      return reply.code(404).send({ error: `Room not found: ${roomId}` });
    }

    const parsed = UpdatePolicyBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: parsed.error.issues[0]?.message ?? 'Invalid policy update' });
    }

    const data = parsed.data;
    if (data.defaultApprovalMode) {
      room.defaultApprovalMode = data.defaultApprovalMode;
    }
    if (data.userId && data.userApprovalMode !== undefined) {
      if (data.userApprovalMode === null) {
        delete room.userApprovalOverrides[data.userId];
      } else {
        room.userApprovalOverrides[data.userId] = data.userApprovalMode;
      }
    }
    if (data.tokenBudgetLimit !== undefined) {
      room.tokenBudget.limitTokens = data.tokenBudgetLimit;
      if (room.tokenBudget.usedTokens < room.tokenBudget.limitTokens) {
        room.tokenBudget.paused = false;
        room.tokenBudget.pausedReason = undefined;
      }
    }
    if (data.resetBudget) {
      room.tokenBudget.usedTokens = 0;
      room.tokenBudget.estimatedCostUsd = 0;
      room.tokenBudget.paused = false;
      room.tokenBudget.pausedReason = undefined;
    }
    if (data.maxAgentsPerTask !== undefined) {
      room.dispatcherPolicy.maxAgentsPerTask = data.maxAgentsPerTask;
    }
    if (data.cooldownMs !== undefined) {
      room.dispatcherPolicy.cooldownMs = data.cooldownMs;
    }

    store.persist();
    wsHub.broadcastRoomSnapshot(room);
    return reply.code(200).send(projectRoomForViewer(room, data.userId));
  });

  app.post('/api/rooms/:roomId/agents', async (req, reply) => {
    const { roomId } = req.params as { roomId: string };
    const parsed = UpsertAgentBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: parsed.error.issues[0]?.message ?? 'Invalid Agent Passport payload' });
    }

    const payload = {
      ...parsed.data,
      endpointUrl: parsed.data.endpointUrl || undefined,
    };

    try {
      const agent = store.upsertAgent(roomId, payload);
      const room = store.getRoom(roomId)!;
      wsHub.broadcastRoomSnapshot(room);
      return reply.code(200).send({ agent: projectAgentForPublic(agent) });
    } catch (err) {
      const mapped = mapErrorStatus(err);
      return reply.code(mapped.status).send({ error: mapped.message });
    }
  });

  app.delete('/api/rooms/:roomId/agents/:agentId', async (req, reply) => {
    const { roomId, agentId } = req.params as { roomId: string; agentId: string };
    const { actorUserId } = req.query as { actorUserId?: string };
    if (!actorUserId) {
      return reply.code(400).send({ error: 'actorUserId query parameter is required.' });
    }

    try {
      store.deleteAgent(roomId, agentId, actorUserId);
      const room = store.getRoom(roomId)!;
      wsHub.broadcastRoomSnapshot(room);
      return reply.code(200).send({ ok: true });
    } catch (err) {
      const mapped = mapErrorStatus(err);
      return reply.code(mapped.status).send({ error: mapped.message });
    }
  });

  app.post('/api/rooms/:roomId/agents/:agentId/ping', async (req, reply) => {
    const { roomId, agentId } = req.params as { roomId: string; agentId: string };
    const room = store.getRoom(roomId);
    if (!room) return reply.code(404).send({ error: `Room not found: ${roomId}` });
    const agent = room.agents.find((a) => a.id === agentId);
    if (!agent) return reply.code(404).send({ error: `Agent not found: ${agentId}` });

    const pingEnvelope = {
      protocol_version: PROTOCOL_VERSION,
      task_id: `ping_${Date.now()}`,
      room_id: room.id,
      agent_id: agent.id,
      speaking_token: 'spk_ping_probe',
      risk_level: 'low' as const,
      context_slice: {
        room_id: room.id,
        room_name: room.name,
        trigger_author: agent.ownerName,
        trigger_prompt: 'Connectivity health ping — reply in one brief sentence.',
        recent_messages: [],
        max_output_chars: 250,
      },
      expected_output: {
        format: 'markdown_concise' as const,
        language: 'en',
        instructions: 'Health probe only.',
      },
      status: 'dispatched' as const,
    };

    const adapter =
      agent.adapterType === 'openai'
        ? new OpenAiCompatibleAdapter()
        : agent.adapterType === 'webhook'
          ? new WebhookAgentAdapter()
          : new DemoAgentAdapter(50);

    const outcome = await adapter.execute(agent, pingEnvelope);
    return reply.code(200).send(outcome);
  });

  app.post('/api/agents/callback', async (req, reply) => {
    const parsed = LoobyTaskResultSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: parsed.error.issues[0]?.message ?? 'Invalid looby.v1 callback payload' });
    }
    try {
      const outcome = orchestrator.handleWebhookCallback(parsed.data);
      return reply.code(200).send({ ok: true, ...outcome });
    } catch (err) {
      const mapped = mapErrorStatus(err);
      return reply.code(mapped.status).send({ error: mapped.message });
    }
  });

  app.post('/api/demo/reset', async (_req, reply) => {
    store.resetDemo();
    for (const room of store.listRooms()) {
      wsHub.broadcastRoomSnapshot(room);
    }
    return reply.code(200).send({ ok: true });
  });
}
