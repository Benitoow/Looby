import type {
  AirlockDecisionInput,
  CreateMessageInput,
  RoomView,
  UpdateRoomPolicyInput,
  UpsertAgentInput,
  AgentPassportPublic,
} from '@looby/shared';

export interface RoomSummary {
  id: string;
  name: string;
  description: string;
  pendingCount: number;
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
    ...init,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data as T;
}

export interface LocalModelInfo {
  provider: string;
  baseUrl: string;
  modelId: string;
  label: string;
}

export interface LocalModelsResponse {
  hasSharedEngine: boolean;
  localModels: LocalModelInfo[];
}

export const api = {
  listRooms: () => requestJson<RoomSummary[]>('/api/rooms'),

  createRoom: (name: string) =>
    requestJson<RoomView>('/api/rooms', {
      method: 'POST',
      body: JSON.stringify({ name }),
    }),

  getLocalModels: () => requestJson<LocalModelsResponse>('/api/local-models'),

  getRoom: (roomId: string, viewerId: string) =>
    requestJson<RoomView>(`/api/rooms/${encodeURIComponent(roomId)}?viewerId=${encodeURIComponent(viewerId)}`),

  sendMessage: (roomId: string, payload: CreateMessageInput) =>
    requestJson<{ message: RoomView['messages'][number]; batchId?: string }>(
      `/api/rooms/${encodeURIComponent(roomId)}/messages`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    ),

  decideTask: (roomId: string, taskId: string, payload: AirlockDecisionInput) =>
    requestJson<{ task: RoomView['tasks'][number] }>(
      `/api/rooms/${encodeURIComponent(roomId)}/tasks/${encodeURIComponent(taskId)}/decision`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    ),

  updatePolicy: (roomId: string, payload: UpdateRoomPolicyInput) =>
    requestJson<RoomView>(`/api/rooms/${encodeURIComponent(roomId)}/policy`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  upsertAgent: (roomId: string, payload: UpsertAgentInput) =>
    requestJson<{ agent: AgentPassportPublic }>(`/api/rooms/${encodeURIComponent(roomId)}/agents`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deleteAgent: (roomId: string, agentId: string, actorUserId: string) =>
    requestJson<{ ok: boolean }>(
      `/api/rooms/${encodeURIComponent(roomId)}/agents/${encodeURIComponent(agentId)}?actorUserId=${encodeURIComponent(actorUserId)}`,
      { method: 'DELETE' },
    ),

  pingAgent: (roomId: string, agentId: string) =>
    requestJson<{ kind: string; latencyMs?: number; error?: string; result?: { output?: string } }>(
      `/api/rooms/${encodeURIComponent(roomId)}/agents/${encodeURIComponent(agentId)}/ping`,
      { method: 'POST', body: '{}' },
    ),

  resetDemo: () => requestJson<{ ok: boolean }>('/api/demo/reset', { method: 'POST', body: '{}' }),
};
