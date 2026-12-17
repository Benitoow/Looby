import type { LoobyTaskRequest, LoobyTaskResult } from '@looby/shared';
import type { AgentRecord } from '../store/memory-store.js';

export type AdapterExecutionResult =
  | { kind: 'completed'; result: LoobyTaskResult; latencyMs: number }
  | { kind: 'accepted_async'; latencyMs: number }
  | { kind: 'failed'; error: string; latencyMs: number };

export interface AgentAdapter {
  execute(agent: AgentRecord, request: LoobyTaskRequest): Promise<AdapterExecutionResult>;
}
