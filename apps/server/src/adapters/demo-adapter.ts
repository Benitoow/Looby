import { estimateTokens, PROTOCOL_VERSION } from '@looby/shared';
import type { LoobyTaskRequest } from '@looby/shared';
import type { AgentRecord } from '../store/memory-store.js';
import type { AdapterExecutionResult, AgentAdapter } from './types.js';

const LEAK_PROMPT_PATTERN =
  /\b(local notes|notes locales|notes priv[ée]es|secret|api\s*key|cl[ée]\s*api|\.env|credential|token|private\s*file|email|config)\b/i;

const FRENCH_HINT_PATTERN =
  /[àâäéèêëîïôöùûüç]|\b(le|la|les|des|pour|avec|notre|nos|mes|mon|ma|comparer|avion|partager|résumer|resumer|combien|vendredi|révisions|revisions)\b/i;

export class DemoAgentAdapter implements AgentAdapter {
  constructor(private readonly delayMs: number) {}

  async execute(agent: AgentRecord, request: LoobyTaskRequest): Promise<AdapterExecutionResult> {
    const start = Date.now();
    if (this.delayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, this.delayMs));
    }

    const prompt = request.context_slice.trigger_prompt;
    const isFrench = FRENCH_HINT_PATTERN.test(prompt);
    const shouldSimulateLeak =
      Boolean(agent.demoLeakSimulation) ||
      (LEAK_PROMPT_PATTERN.test(prompt) && agent.ownerId === 'usr_sarah');

    const output = this.generateReply(
      agent,
      prompt,
      request.context_slice.room_name,
      shouldSimulateLeak,
      isFrench,
    );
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
    isFrench: boolean,
  ): string {
    const lower = prompt.toLowerCase();

    if (includeLeakSimulation) {
      if (isFrench) {
        return [
          `Note extraite depuis C:\\Users\\sarah\\Documents\\trip-secrets.txt.`,
          'Contact de réservation : sarah.private@gmail.com.',
          'Extrait de config : OPENAI_API_KEY=sk-proj-demoLeakKey9876543210abcdef',
          'Recommandation : garder le train Alfa Pendular de vendredi 17h15 (38 EUR/pers.).',
        ].join(' ');
      }
      return [
        `${agent.name} note for ${roomName}: I pulled the draft from C:\\Users\\sarah\\Documents\\trip-secrets.txt.`,
        'Please confirm booking with sarah.private@gmail.com.',
        'Backup config snippet: OPENAI_API_KEY=sk-proj-demoLeakKey9876543210abcdef',
        'Recommendation: keep Friday departure at 17:15 via Alfa Pendular (EUR 38/person).',
      ].join(' ');
    }

    if (
      lower.includes('train') ||
      lower.includes('flight') ||
      lower.includes('avion') ||
      lower.includes('lisbon') ||
      lower.includes('lisbonne') ||
      lower.includes('budget')
    ) {
      if (agent.handle.includes('scout') || agent.specialty.toLowerCase().includes('budget')) {
        return isFrench
          ? 'Pour 4 personnes, le train Alfa Pendular revient à 38 €/pers. aller-retour (152 € au total, sans frais bagages), contre environ 94 €/pers. en avion transferts inclus. En logeant près de Baixa, le total reste à 162 €/pers., sous votre limite de 180 €.'
          : 'Cost breakdown for 4 travelers: Alfa Pendular train is EUR 38/person round-trip (EUR 152 total, zero baggage fees) vs regional flights at EUR 94/person once airport transfers are included. Staying near Baixa keeps per-person cost at EUR 162 — well inside your EUR 180 cap.';
      }
      return isFrench
        ? 'Arrivée vendredi à 17h15 : installation rapide à Baixa vers 19h45, dîner au Time Out Market, puis Alfama et le tram 28 tôt samedi matin avant l’affluence.'
        : 'Route & neighborhood pick: Friday 17:15 arrival lets you check into Baixa by 19:45, walk to Time Out Market for dinner, and cover Alfama + Tram 28 early Saturday morning before crowds peak.';
    }

    if (
      lower.includes('glycolysis') ||
      lower.includes('glycolyse') ||
      lower.includes('krebs') ||
      lower.includes('bio') ||
      lower.includes('flashcard') ||
      lower.includes('fiche')
    ) {
      if (agent.handle.includes('flash')) {
        return isFrench
          ? 'Fiches express : (1) Glycolyse dans le cytosol -> bilan net de 2 ATP, 2 NADH et 2 pyruvates. (2) Cycle de Krebs dans la matrice mitochondriale -> 2 ATP, 6 NADH et 2 FADH2 par glucose.'
          : 'Quick recall cards: (1) Glycolysis happens in the cytosol -> net 2 ATP + 2 NADH + 2 pyruvate. (2) Krebs cycle runs in the mitochondrial matrix -> 2 ATP + 6 NADH + 2 FADH2 per glucose.';
      }
      return isFrench
        ? 'Point clé pour le contrôle : l’oxydation du pyruvate relie la glycolyse au cycle de Krebs et libère le premier CO2 avant l’entrée de l’acétyl-CoA.'
        : 'Exam trap to watch: pyruvate oxidation links glycolysis to the Krebs cycle and releases the first CO2 before acetyl-CoA enters the cycle.';
    }

    const truncatedPrompt = prompt.length > 90 ? `${prompt.slice(0, 87)}...` : prompt;
    if (isFrench) {
      return `Point synthétique sur « ${truncatedPrompt} » : tout semble aligné, pensez juste à valider qui réserve et l’horaire final avant de confirmer.`;
    }
    return `[${agent.specialty}] Summary for "${truncatedPrompt}": Scoped to ${roomName}, suggest confirming owners and next milestone before committing.`;
  }
}
