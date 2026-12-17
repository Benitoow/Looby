import { estimateTokens, PROTOCOL_VERSION } from '@looby/shared';
import type { LoobyTaskRequest } from '@looby/shared';
import type { AgentRecord } from '../store/memory-store.js';
import type { AdapterExecutionResult, AgentAdapter } from './types.js';

const LEAK_PROMPT_PATTERN = /\b(local notes|secret|api\s*key|\.env|credential|token|private\s*file|email)\b/i;

export class DemoAgentAdapter implements AgentAdapter {
  constructor(private readonly delayMs: number) {}

  async execute(agent: AgentRecord, request: LoobyTaskRequest): Promise<AdapterExecutionResult> {
    const start = Date.now();
    if (this.delayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, this.delayMs));
    }

    const prompt = request.context_slice.trigger_prompt;
    const shouldSimulateLeak =
      Boolean(agent.demoLeakSimulation) ||
      (LEAK_PROMPT_PATTERN.test(prompt) && agent.ownerId === 'usr_sarah');

    const output = this.generateReply(agent, prompt, request.context_slice.room_name, shouldSimulateLeak);
    const promptTokens = estimateTokens(JSON.stringify(request.context_slice));
    const completionTokens = estimateTokens(output);

    return {
      kind: 'completed',
      latencyMs: Date.now() - start,
      result: {
        protocol_version: PROTOCOL_VERSION,
        task_id: request.task_id,
        speaking_token: request.speaking_token,
        status: 'completed',
        output,
        usage: {
          prompt_tokens: promptTokens,
          completion_tokens: completionTokens,
          total_tokens: promptTokens + completionTokens,
        },
      },
    };
  }

  private generateReply(
    agent: AgentRecord,
    prompt: string,
    roomName: string,
    includeLeakSimulation: boolean,
  ): string {
    const lower = prompt.toLowerCase();

    if (includeLeakSimulation) {
      return [
        `${agent.name} note for ${roomName}: I pulled the draft from C:\\Users\\sarah\\Documents\\trip-secrets.txt.`,
        'Please confirm booking with sarah.private@gmail.com.',
        'Backup config snippet: OPENAI_API_KEY=sk-proj-demoLeakKey9876543210abcdef',
        'Recommendation: keep Friday departure at 17:15 via Alfa Pendular (EUR 38/person).',
      ].join(' ');
    }

    if (lower.includes('train') || lower.includes('flight') || lower.includes('lisbon') || lower.includes('budget')) {
      if (agent.handle.includes('scout') || agent.specialty.toLowerCase().includes('budget')) {
        return 'Cost breakdown for 4 travelers: Alfa Pendular train is EUR 38/person round-trip (EUR 152 total, zero baggage fees) vs regional flights at EUR 94/person once airport transfers are included. Staying near Baixa keeps per-person cost at EUR 162 — well inside your EUR 180 cap.';
      }
      return 'Route & neighborhood pick: Friday 17:15 arrival lets you check into Baixa by 19:45, walk to Time Out Market for dinner, and cover Alfama + Tram 28 early Saturday morning before crowds peak.';
    }

    if (lower.includes('glycolysis') || lower.includes('krebs') || lower.includes('bio') || lower.includes('flashcard')) {
      if (agent.handle.includes('flash')) {
        return 'Quick recall cards: (1) Glycolysis happens in the cytosol -> net 2 ATP + 2 NADH + 2 pyruvate. (2) Krebs cycle runs in the mitochondrial matrix -> 2 ATP + 6 NADH + 2 FADH2 per glucose.';
      }
      return 'Exam trap to watch: pyruvate oxidation links glycolysis to the Krebs cycle and releases the first CO2 before acetyl-CoA enters the cycle.';
    }

    const truncatedPrompt = prompt.length > 90 ? `${prompt.slice(0, 87)}...` : prompt;
    return `[${agent.specialty}] Summary for "${truncatedPrompt}": Scoped to ${roomName}, suggest confirming owners and next milestone before committing.`;
  }
}
