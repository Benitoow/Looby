import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type {
  AgentAdapterType,
  AgentPassportPublic,
  AgentTaskPublic,
  ApprovalMode,
  DispatcherPolicy,
  RoomMessage,
  RoomTokenBudget,
  RoomView,
  UpsertAgentInput,
  UserProfile,
} from '@looby/shared';

export interface AgentRecord {
  id: string;
  ownerId: string;
  ownerName: string;
  name: string;
  handle: string;
  specialty: string;
  adapterType: AgentAdapterType;
  enabled: boolean;
  approvalModeOverride?: ApprovalMode;
  endpointUrl?: string;
  modelName?: string;
  apiKey?: string;
  webhookSecret?: string;
  demoLeakSimulation?: boolean;
  cooldownUntilMs?: number;
  createdAt: string;
}

export interface AgentTaskRecord extends AgentTaskPublic {
  speakingToken: string;
  rawOutput?: string;
}

export interface RecentPromptEntry {
  hash: string;
  createdAtMs: number;
}

export interface RoomRecord {
  id: string;
  name: string;
  description: string;
  defaultApprovalMode: ApprovalMode;
  userApprovalOverrides: Record<string, ApprovalMode>;
  dispatcherPolicy: DispatcherPolicy;
  tokenBudget: RoomTokenBudget;
  blockedLoopsCount: number;
  blockedSpamCount: number;
  members: UserProfile[];
  agents: AgentRecord[];
  messages: RoomMessage[];
  tasks: AgentTaskRecord[];
  recentPrompts: RecentPromptEntry[];
  synthesizedBatches: string[];
  speakingTokenLeases: Record<string, string>;
}

interface PersistedSnapshot {
  rooms: RoomRecord[];
}

function maskEndpoint(url?: string): string | undefined {
  if (!url) return undefined;
  try {
    const parsed = new URL(url);
    return `${parsed.origin}${parsed.pathname === '/' ? '' : parsed.pathname}`;
  } catch {
    return 'configured-endpoint';
  }
}

export function projectAgentForPublic(agent: AgentRecord): AgentPassportPublic {
  return {
    id: agent.id,
    ownerId: agent.ownerId,
    ownerName: agent.ownerName,
    name: agent.name,
    handle: agent.handle,
    specialty: agent.specialty,
    adapterType: agent.adapterType,
    enabled: agent.enabled,
    approvalModeOverride: agent.approvalModeOverride,
    endpointDisplay: maskEndpoint(agent.endpointUrl),
    modelName: agent.modelName,
    hasSecret: Boolean(agent.apiKey || agent.webhookSecret),
    demoLeakSimulation: agent.demoLeakSimulation,
    cooldownUntil: agent.cooldownUntilMs ? new Date(agent.cooldownUntilMs).toISOString() : undefined,
    createdAt: agent.createdAt,
  };
}

/**
 * Projects a task for a specific viewer.
 * Zero-Leak invariant: unapproved/blocked agent drafts and raw outputs are NEVER
 * exposed to any user other than the agent's owner.
 */
export function projectTaskForViewer(task: AgentTaskRecord, viewerUserId?: string): AgentTaskPublic {
  const isOwner = Boolean(viewerUserId && task.ownerId === viewerUserId);
  const isPrivateDraftState = task.status === 'awaiting_approval' || task.status === 'blocked';
  const showDraft = !isPrivateDraftState || isOwner;

  return {
    taskId: task.taskId,
    batchId: task.batchId,
    roomId: task.roomId,
    agentId: task.agentId,
    agentName: task.agentName,
    ownerId: task.ownerId,
    ownerName: task.ownerName,
    status: task.status,
    riskLevel: task.riskLevel,
    approvalModeApplied: task.approvalModeApplied,
    downgradedFromYolo: task.downgradedFromYolo,
    downgradeReason: task.downgradeReason,
    contextSlice: task.contextSlice,
    expectedOutput: task.expectedOutput,
    sanitizedOutput: showDraft ? task.sanitizedOutput : undefined,
    redactions: task.redactions,
    hasHighSeverityLeak: task.hasHighSeverityLeak,
    tokensUsed: task.tokensUsed,
    estimatedCostUsd: task.estimatedCostUsd,
    latencyMs: task.latencyMs,
    errorMessage: task.errorMessage,
    createdAt: task.createdAt,
    updatedAt: task.updatedAt,
  };
}

export function projectRoomForViewer(room: RoomRecord, viewerUserId?: string): RoomView {
  return {
    id: room.id,
    name: room.name,
    description: room.description,
    defaultApprovalMode: room.defaultApprovalMode,
    userApprovalOverrides: { ...room.userApprovalOverrides },
    dispatcherPolicy: { ...room.dispatcherPolicy },
    tokenBudget: { ...room.tokenBudget },
    blockedLoopsCount: room.blockedLoopsCount,
    blockedSpamCount: room.blockedSpamCount,
    members: room.members.map((m) => ({ ...m })),
    agents: room.agents.map(projectAgentForPublic),
    messages: room.messages.map((m) => ({ ...m })),
    tasks: room.tasks.map((t) => projectTaskForViewer(t, viewerUserId)),
  };
}

function buildSeedRooms(defaults?: {
  tokenBudget?: number;
  maxAgentsPerTask?: number;
  cooldownMs?: number;
}): RoomRecord[] {
  const now = Date.now();
  const iso = (offsetMs: number) => new Date(now + offsetMs).toISOString();
  const budget = defaults?.tokenBudget ?? 8000;
  const maxAgents = defaults?.maxAgentsPerTask ?? 3;
  const cooldownMs = defaults?.cooldownMs ?? 3000;

  const lucas: UserProfile = {
    id: 'usr_lucas',
    name: 'Lucas',
    handle: 'lucas',
    avatarColor: '#1D4ED8',
    roleLabel: 'Organizer',
  };
  const sarah: UserProfile = {
    id: 'usr_sarah',
    name: 'Sarah',
    handle: 'sarah',
    avatarColor: '#0F766E',
    roleLabel: 'Member',
  };
  const maya: UserProfile = {
    id: 'usr_maya',
    name: 'Maya',
    handle: 'maya',
    avatarColor: '#B45309',
    roleLabel: 'Member',
  };

  return [
    {
      id: 'room_lisbon',
      name: 'Weekend Trip: Lisbon',
      description: 'Friends planning a 3-day Lisbon escape. Mention @looby to gather agent notes without chat clutter.',
      defaultApprovalMode: 'approve',
      userApprovalOverrides: {},
      dispatcherPolicy: {
        maxAgentsPerTask: maxAgents,
        cooldownMs,
        dedupeWindowMs: 5000,
        maxOutputChars: 900,
      },
      tokenBudget: {
        limitTokens: budget,
        usedTokens: 0,
        estimatedCostUsd: 0,
        paused: false,
      },
      blockedLoopsCount: 0,
      blockedSpamCount: 0,
      members: [lucas, sarah, maya],
      agents: [
        {
          id: 'agt_lucas_scout',
          ownerId: 'usr_lucas',
          ownerName: 'Lucas',
          name: "Lucas's Budget Scout",
          handle: 'lucas-scout',
          specialty: 'Transport fares, group budget splits, and cost comparisons',
          adapterType: 'demo',
          enabled: true,
          createdAt: iso(-3600_000),
        },
        {
          id: 'agt_sarah_planner',
          ownerId: 'usr_sarah',
          ownerName: 'Sarah',
          name: "Sarah's Itinerary Agent",
          handle: 'sarah-planner',
          specialty: 'Neighborhood routes, food picks, and timing logistics',
          adapterType: 'demo',
          enabled: true,
          createdAt: iso(-3500_000),
        },
      ],
      messages: [
        {
          id: 'msg_lisbon_1',
          roomId: 'room_lisbon',
          kind: 'human',
          authorId: 'usr_sarah',
          authorName: 'Sarah',
          authorColor: sarah.avatarColor,
          content: 'We leave Friday after 4pm and need to stay under EUR 180 per person for transport + stay.',
          createdAt: iso(-240_000),
        },
        {
          id: 'msg_lisbon_2',
          roomId: 'room_lisbon',
          kind: 'human',
          authorId: 'usr_lucas',
          authorName: 'Lucas',
          authorColor: lucas.avatarColor,
          content: 'Awesome! Let us agree on Alfama vs Baixa first, then we can invoke @looby to combine our agents.',
          createdAt: iso(-120_000),
        },
      ],
      tasks: [],
      recentPrompts: [],
      synthesizedBatches: [],
      speakingTokenLeases: {},
    },
    {
      id: 'room_study',
      name: 'Study Group: Bio 101',
      description: 'Exam prep room. Keep human discussion clean; ask @looby when you want flashcards or paper digests.',
      defaultApprovalMode: 'approve',
      userApprovalOverrides: { usr_sarah: 'edit' },
      dispatcherPolicy: {
        maxAgentsPerTask: maxAgents,
        cooldownMs,
        dedupeWindowMs: 5000,
        maxOutputChars: 900,
      },
      tokenBudget: {
        limitTokens: 6000,
        usedTokens: 0,
        estimatedCostUsd: 0,
        paused: false,
      },
      blockedLoopsCount: 0,
      blockedSpamCount: 0,
      members: [lucas, sarah],
      agents: [
        {
          id: 'agt_lucas_flash',
          ownerId: 'usr_lucas',
          ownerName: 'Lucas',
          name: "Lucas's Flashcard Bot",
          handle: 'lucas-flash',
          specialty: 'Active recall quizzes and concise definitions',
          adapterType: 'demo',
          enabled: true,
          createdAt: iso(-7200_000),
        },
        {
          id: 'agt_sarah_digest',
          ownerId: 'usr_sarah',
          ownerName: 'Sarah',
          name: "Sarah's Paper Digest",
          handle: 'sarah-digest',
          specialty: 'Cellular respiration & enzyme kinetics summaries',
          adapterType: 'demo',
          enabled: true,
          createdAt: iso(-7100_000),
        },
      ],
      messages: [
        {
          id: 'msg_study_1',
          roomId: 'room_study',
          kind: 'human',
          authorId: 'usr_lucas',
          authorName: 'Lucas',
          authorColor: lucas.avatarColor,
          content: 'Quiz tomorrow covers glycolysis vs Krebs cycle. Anyone want a quick recap from our study bots?',
          createdAt: iso(-180_000),
        },
      ],
      tasks: [],
      recentPrompts: [],
      synthesizedBatches: [],
      speakingTokenLeases: {},
    },
  ];
}

export class LoobyStore {
  private rooms = new Map<string, RoomRecord>();
  private readonly stateFile?: string;
  private readonly defaults: {
    tokenBudget?: number;
    maxAgentsPerTask?: number;
    cooldownMs?: number;
  };

  constructor(options?: {
    stateFile?: string;
    tokenBudget?: number;
    maxAgentsPerTask?: number;
    cooldownMs?: number;
  }) {
    this.stateFile = options?.stateFile;
    this.defaults = {
      tokenBudget: options?.tokenBudget,
      maxAgentsPerTask: options?.maxAgentsPerTask,
      cooldownMs: options?.cooldownMs,
    };

    if (this.stateFile && fs.existsSync(this.stateFile)) {
      try {
        const raw = fs.readFileSync(this.stateFile, 'utf8');
        const parsed = JSON.parse(raw) as PersistedSnapshot;
        for (const room of parsed.rooms ?? []) {
          this.rooms.set(room.id, room);
        }
      } catch {
        this.seed();
      }
    }

    if (this.rooms.size === 0) {
      this.seed();
    }
  }

  private seed(): void {
    this.rooms.clear();
    for (const room of buildSeedRooms(this.defaults)) {
      this.rooms.set(room.id, room);
    }
    this.persist();
  }

  resetDemo(): void {
    this.seed();
  }

  persist(): void {
    if (!this.stateFile) return;
    const dir = path.dirname(this.stateFile);
    fs.mkdirSync(dir, { recursive: true });
    const tmp = `${this.stateFile}.tmp`;
    const payload: PersistedSnapshot = { rooms: Array.from(this.rooms.values()) };
    fs.writeFileSync(tmp, JSON.stringify(payload, null, 2), 'utf8');
    fs.renameSync(tmp, this.stateFile);
  }

  listRooms(): RoomRecord[] {
    return Array.from(this.rooms.values());
  }

  getRoom(roomId: string): RoomRecord | undefined {
    return this.rooms.get(roomId);
  }

  upsertAgent(roomId: string, input: UpsertAgentInput): AgentRecord {
    const room = this.rooms.get(roomId);
    if (!room) {
      throw new Error(`Room not found: ${roomId}`);
    }
    const owner = room.members.find((m) => m.id === input.ownerId);
    if (!owner) {
      throw new Error(`User ${input.ownerId} is not a member of ${roomId}`);
    }

    const normalizedHandle = input.handle
      .trim()
      .toLowerCase()
      .replace(/^@+/, '')
      .replace(/[^a-z0-9-_]/g, '-');

    const existing = input.id ? room.agents.find((a) => a.id === input.id) : undefined;
    if (existing) {
      if (existing.ownerId !== input.ownerId) {
        throw new Error('Only the agent owner can update this Agent Passport');
      }
      existing.name = input.name.trim();
      existing.handle = normalizedHandle || existing.handle;
      existing.specialty = input.specialty.trim();
      existing.adapterType = input.adapterType;
      existing.enabled = input.enabled ?? existing.enabled;
      existing.approvalModeOverride =
        input.approvalModeOverride === null ? undefined : input.approvalModeOverride ?? existing.approvalModeOverride;
      existing.endpointUrl = input.endpointUrl?.trim() || existing.endpointUrl;
      existing.modelName = input.modelName?.trim() || existing.modelName;
      if (input.apiKey !== undefined && input.apiKey.trim() !== '') {
        existing.apiKey = input.apiKey.trim();
      }
      if (input.webhookSecret !== undefined && input.webhookSecret.trim() !== '') {
        existing.webhookSecret = input.webhookSecret.trim();
      }
      if (input.demoLeakSimulation !== undefined) {
        existing.demoLeakSimulation = input.demoLeakSimulation;
      }
      this.persist();
      return existing;
    }

    const created: AgentRecord = {
      id: `agt_${crypto.randomBytes(4).toString('hex')}`,
      ownerId: owner.id,
      ownerName: owner.name,
      name: input.name.trim(),
      handle: normalizedHandle || `${owner.handle}-agent`,
      specialty: input.specialty.trim(),
      adapterType: input.adapterType,
      enabled: input.enabled ?? true,
      approvalModeOverride: input.approvalModeOverride ?? undefined,
      endpointUrl: input.endpointUrl?.trim() || undefined,
      modelName: input.modelName?.trim() || undefined,
      apiKey: input.apiKey?.trim() || undefined,
      webhookSecret: input.webhookSecret?.trim() || undefined,
      demoLeakSimulation: input.demoLeakSimulation ?? false,
      createdAt: new Date().toISOString(),
    };
    room.agents.push(created);
    this.persist();
    return created;
  }

  deleteAgent(roomId: string, agentId: string, actorUserId: string): void {
    const room = this.rooms.get(roomId);
    if (!room) throw new Error(`Room not found: ${roomId}`);
    const idx = room.agents.findIndex((a) => a.id === agentId);
    if (idx === -1) throw new Error(`Agent not found: ${agentId}`);
    if (room.agents[idx]!.ownerId !== actorUserId) {
      throw new Error('Only the agent owner can remove this Agent Passport');
    }
    room.agents.splice(idx, 1);
    this.persist();
  }
}

export function createDemoStore(options?: {
  stateFile?: string;
  tokenBudget?: number;
  maxAgentsPerTask?: number;
  cooldownMs?: number;
}): LoobyStore {
  return new LoobyStore(options);
}
