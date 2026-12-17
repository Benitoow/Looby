import { z } from 'zod';

export const PROTOCOL_VERSION = 'looby.v1' as const;

export const ApprovalModeSchema = z.enum(['approve', 'edit', 'yolo']);
export type ApprovalMode = z.infer<typeof ApprovalModeSchema>;

export const RiskLevelSchema = z.enum(['low', 'medium', 'high']);
export type RiskLevel = z.infer<typeof RiskLevelSchema>;

export const AgentAdapterTypeSchema = z.enum([
  'custom_gpt',
  'local',
  'demo',
  'opencode',
  'openrouter',
  'openai',
  'webhook',
]);
export type AgentAdapterType = z.infer<typeof AgentAdapterTypeSchema>;

export const TaskStatusSchema = z.enum([
  'queued',
  'running',
  'awaiting_approval',
  'approved',
  'yolo_approved',
  'blocked',
  'synthesized',
  'failed',
  'timed_out',
]);
export type TaskStatus = z.infer<typeof TaskStatusSchema>;

export const RedactionCategorySchema = z.enum([
  'api_key',
  'bearer_token',
  'email',
  'local_path',
  'private_ip',
  'connection_uri',
]);
export type RedactionCategory = z.infer<typeof RedactionCategorySchema>;

export interface RedactionItem {
  category: RedactionCategory;
  label: string;
  count: number;
}

export interface SanitizeResult {
  sanitizedText: string;
  redactions: RedactionItem[];
  totalRedacted: number;
  hasHighSeverityLeak: boolean;
}

export const ContextSliceMessageSchema = z.object({
  id: z.string(),
  author: z.string(),
  text: z.string(),
  timestamp: z.string(),
});
export type ContextSliceMessage = z.infer<typeof ContextSliceMessageSchema>;

export const ContextSliceSchema = z.object({
  room_id: z.string(),
  room_name: z.string(),
  trigger_author: z.string(),
  trigger_prompt: z.string(),
  recent_messages: z.array(ContextSliceMessageSchema),
  max_output_chars: z.number().int().positive(),
});
export type ContextSlice = z.infer<typeof ContextSliceSchema>;

export const ExpectedOutputSpecSchema = z.object({
  format: z.enum(['markdown_concise', 'bullet_summary', 'json_structured']),
  language: z.string(),
  instructions: z.string(),
});
export type ExpectedOutputSpec = z.infer<typeof ExpectedOutputSpecSchema>;

export const LoobyTaskRequestSchema = z.object({
  protocol_version: z.literal(PROTOCOL_VERSION),
  task_id: z.string(),
  room_id: z.string(),
  agent_id: z.string(),
  speaking_token: z.string(),
  risk_level: RiskLevelSchema,
  context_slice: ContextSliceSchema,
  expected_output: ExpectedOutputSpecSchema,
  callback_url: z.string().optional(),
  status: z.literal('dispatched'),
});
export type LoobyTaskRequest = z.infer<typeof LoobyTaskRequestSchema>;

export const TokenUsageSchema = z.object({
  prompt_tokens: z.number().int().nonnegative(),
  completion_tokens: z.number().int().nonnegative(),
  total_tokens: z.number().int().nonnegative(),
});
export type TokenUsage = z.infer<typeof TokenUsageSchema>;

export const LoobyTaskResultSchema = z.object({
  protocol_version: z.literal(PROTOCOL_VERSION),
  task_id: z.string(),
  speaking_token: z.string(),
  status: z.enum(['completed', 'failed']),
  output: z.string().optional(),
  error: z.string().optional(),
  usage: TokenUsageSchema.optional(),
});
export type LoobyTaskResult = z.infer<typeof LoobyTaskResultSchema>;

export interface UserProfile {
  id: string;
  name: string;
  handle: string;
  avatarColor: string;
  roleLabel: string;
}

export interface AgentPassportPublic {
  id: string;
  ownerId: string;
  ownerName: string;
  name: string;
  handle: string;
  specialty: string;
  adapterType: AgentAdapterType;
  enabled: boolean;
  approvalModeOverride?: ApprovalMode;
  endpointDisplay?: string;
  modelName?: string;
  hasSecret: boolean;
  demoLeakSimulation?: boolean;
  cooldownUntil?: string;
  createdAt: string;
}

export interface SynthesisContributor {
  agentId: string;
  agentName: string;
  ownerName: string;
  mode: ApprovalMode;
  tokens: number;
}

export interface RoomMessage {
  id: string;
  roomId: string;
  kind: 'human' | 'orchestrator_synthesis' | 'system_notice';
  authorId: string;
  authorName: string;
  authorColor?: string;
  content: string;
  createdAt: string;
  synthesisMeta?: {
    batchId: string;
    contributors: SynthesisContributor[];
  };
}

export interface AgentTaskPublic {
  taskId: string;
  batchId: string;
  roomId: string;
  agentId: string;
  agentName: string;
  ownerId: string;
  ownerName: string;
  status: TaskStatus;
  riskLevel: RiskLevel;
  approvalModeApplied: ApprovalMode;
  downgradedFromYolo: boolean;
  downgradeReason?: string;
  contextSlice: ContextSlice;
  expectedOutput: ExpectedOutputSpec;
  sanitizedOutput?: string;
  redactions: RedactionItem[];
  hasHighSeverityLeak: boolean;
  tokensUsed: number;
  estimatedCostUsd: number;
  latencyMs?: number;
  errorMessage?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DispatcherPolicy {
  maxAgentsPerTask: number;
  cooldownMs: number;
  dedupeWindowMs: number;
  maxOutputChars: number;
}

export interface RoomTokenBudget {
  limitTokens: number;
  usedTokens: number;
  estimatedCostUsd: number;
  paused: boolean;
  pausedReason?: string;
}

export interface RoomView {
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
  agents: AgentPassportPublic[];
  messages: RoomMessage[];
  tasks: AgentTaskPublic[];
}

export interface CreateMessageInput {
  authorId: string;
  content: string;
  riskLevel?: RiskLevel;
}

export interface UpsertAgentInput {
  id?: string;
  ownerId: string;
  name: string;
  handle: string;
  specialty: string;
  adapterType: AgentAdapterType;
  enabled?: boolean;
  approvalModeOverride?: ApprovalMode | null;
  endpointUrl?: string;
  modelName?: string;
  apiKey?: string;
  webhookSecret?: string;
  demoLeakSimulation?: boolean;
}

export interface AirlockDecisionInput {
  actorUserId: string;
  decision: 'approve' | 'edit' | 'block';
  editedText?: string;
}

export interface UpdateRoomPolicyInput {
  defaultApprovalMode?: ApprovalMode;
  userId?: string;
  userApprovalMode?: ApprovalMode | null;
  tokenBudgetLimit?: number;
  resetBudget?: boolean;
  maxAgentsPerTask?: number;
  cooldownMs?: number;
}

export type WsServerEvent =
  | { type: 'room:snapshot'; room: RoomView }
  | { type: 'room:list'; rooms: Array<{ id: string; name: string; description: string; pendingCount: number }> }
  | { type: 'task:updated'; roomId: string; task: AgentTaskPublic }
  | { type: 'message:created'; roomId: string; message: RoomMessage }
  | { type: 'dispatcher:blocked'; roomId: string; reason: string; code: 'BUDGET_PAUSED' | 'COOLDOWN' | 'DUPLICATE' | 'NO_AGENTS' };
