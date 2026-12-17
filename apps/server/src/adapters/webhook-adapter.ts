import crypto from 'node:crypto';
import { estimateTokens, LoobyTaskResultSchema, PROTOCOL_VERSION } from '@looby/shared';
import type { LoobyTaskRequest } from '@looby/shared';
import type { AgentRecord } from '../store/memory-store.js';
import type { AdapterExecutionResult, AgentAdapter } from './types.js';

export class WebhookAgentAdapter implements AgentAdapter {
  async execute(agent: AgentRecord, request: LoobyTaskRequest): Promise<AdapterExecutionResult> {
    const start = Date.now();
    if (!agent.endpointUrl) {
      return {
        kind: 'failed',
        latencyMs: Date.now() - start,
        error: 'Webhook URL is missing in Agent Passport.',
      };
    }

    const bodyJson = JSON.stringify(request);
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Looby-Protocol': PROTOCOL_VERSION,
      'X-Looby-Task-Id': request.task_id,
    };

    if (agent.webhookSecret) {
      const signature = crypto
        .createHmac('sha256', agent.webhookSecret)
        .update(bodyJson)
        .digest('hex');
      headers['X-Looby-Signature'] = `sha256=${signature}`;
    }

    try {
      const response = await fetch(agent.endpointUrl, {
        method: 'POST',
        headers,
        body: bodyJson,
        signal: AbortSignal.timeout(15_000),
      });

      if (response.status === 202) {
        return {
          kind: 'accepted_async',
          latencyMs: Date.now() - start,
        };
      }

      if (!response.ok) {
        const errBody = await response.text().catch(() => '');
        return {
          kind: 'failed',
          latencyMs: Date.now() - start,
          error: `Webhook returned HTTP ${response.status}: ${errBody.slice(0, 180)}`,
        };
      }

      const rawJson = (await response.json()) as Record<string, unknown>;
      const strict = LoobyTaskResultSchema.safeParse(rawJson);
      if (strict.success) {
        return {
          kind: 'completed',
          latencyMs: Date.now() - start,
          result: strict.data,
        };
      }

      // Tolerant fallback for lightweight custom scripts returning { output } or { text }
      const fallbackOutput =
        typeof rawJson.output === 'string'
          ? rawJson.output
          : typeof rawJson.text === 'string'
            ? rawJson.text
            : typeof rawJson.message === 'string'
              ? rawJson.message
              : undefined;

      if (!fallbackOutput) {
        return {
          kind: 'failed',
          latencyMs: Date.now() - start,
          error: 'Webhook response did not match looby.v1 envelope or contain an output string.',
        };
      }

      const promptTokens = estimateTokens(JSON.stringify(request.context_slice));
      const completionTokens = estimateTokens(fallbackOutput);

      return {
        kind: 'completed',
        latencyMs: Date.now() - start,
        result: {
          protocol_version: PROTOCOL_VERSION,
          task_id: request.task_id,
          speaking_token: request.speaking_token,
          status: 'completed',
          output: fallbackOutput.slice(0, request.context_slice.max_output_chars),
          usage: {
            prompt_tokens: promptTokens,
            completion_tokens: completionTokens,
            total_tokens: promptTokens + completionTokens,
          },
        },
      };
    } catch (error) {
      return {
        kind: 'failed',
        latencyMs: Date.now() - start,
        error: error instanceof Error ? error.message : 'Webhook request failed',
      };
    }
  }
}
