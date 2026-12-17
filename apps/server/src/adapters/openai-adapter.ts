import { estimateTokens, PROTOCOL_VERSION } from '@looby/shared';
import type { LoobyTaskRequest } from '@looby/shared';
import type { AgentRecord } from '../store/memory-store.js';
import type { AdapterExecutionResult, AgentAdapter } from './types.js';

interface OpenAiChatResponse {
  choices?: Array<{
    message?: {
      content?: string;
    };
  }>;
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
  };
}

export class OpenAiCompatibleAdapter implements AgentAdapter {
  async execute(agent: AgentRecord, request: LoobyTaskRequest): Promise<AdapterExecutionResult> {
    const start = Date.now();
    const baseUrl = (agent.endpointUrl || 'https://api.openai.com/v1').replace(/\/+$/, '');
    const url = baseUrl.endsWith('/chat/completions') ? baseUrl : `${baseUrl}/chat/completions`;
    const model = agent.modelName || 'gpt-4o-mini';

    const systemPrompt = [
      `You are "${agent.name}", a personal assistant speaking on behalf of ${agent.ownerName} inside a Looby group workspace.`,
      `Specialty: ${agent.specialty}.`,
      request.expected_output.instructions,
      `Hard character cap: ${request.context_slice.max_output_chars} chars. Never include API keys, private emails, or local file paths.`,
    ].join(' ');

    const userContent = JSON.stringify({
      room: request.context_slice.room_name,
      asked_by: request.context_slice.trigger_author,
      prompt: request.context_slice.trigger_prompt,
      recent_messages: request.context_slice.recent_messages,
    });

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (agent.apiKey) {
      headers['Authorization'] = `Bearer ${agent.apiKey}`;
    }

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          model,
          temperature: 0.3,
          max_tokens: 450,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userContent },
          ],
        }),
        signal: AbortSignal.timeout(15_000),
      });

      if (!response.ok) {
        const errBody = await response.text().catch(() => '');
        return {
          kind: 'failed',
          latencyMs: Date.now() - start,
          error: `OpenAI-compatible endpoint returned HTTP ${response.status}: ${errBody.slice(0, 180)}`,
        };
      }

      const data = (await response.json()) as OpenAiChatResponse;
      const content = data.choices?.[0]?.message?.content?.trim();
      if (!content) {
        return {
          kind: 'failed',
          latencyMs: Date.now() - start,
          error: 'OpenAI-compatible endpoint returned an empty completion.',
        };
      }

      const promptTokens = data.usage?.prompt_tokens ?? estimateTokens(systemPrompt + userContent);
      const completionTokens = data.usage?.completion_tokens ?? estimateTokens(content);
      const totalTokens = data.usage?.total_tokens ?? promptTokens + completionTokens;

      return {
        kind: 'completed',
        latencyMs: Date.now() - start,
        result: {
          protocol_version: PROTOCOL_VERSION,
          task_id: request.task_id,
          speaking_token: request.speaking_token,
          status: 'completed',
          output: content.slice(0, request.context_slice.max_output_chars),
          usage: {
            prompt_tokens: promptTokens,
            completion_tokens: completionTokens,
            total_tokens: totalTokens,
          },
        },
      };
    } catch (error) {
      return {
        kind: 'failed',
        latencyMs: Date.now() - start,
        error: error instanceof Error ? error.message : 'OpenAI-compatible adapter failed',
      };
    }
  }
}
