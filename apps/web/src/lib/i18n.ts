import type { ApprovalMode, RedactionCategory, TaskStatus } from '@looby/shared';

export type Locale = 'fr' | 'en';

export interface Translations {
  appTagline: string;
  viewingAs: string;
  agentsButton: string;
  settingsLabel: string;
  settingsSubtitle: string;
  threadTab: string;
  hubTab: string;
  youBadge: string;
  membersReady: (count: number, agents: number) => string;
  passiveHint: string;
  emptyThreadTitle: string;
  emptyThreadSubtitle: string;
  composerPlaceholder: (roomName: string) => string;
  sendAriaLabel: string;
  summonLooby: string;
  willDispatch: string;
  demoIdeasToggle: string;
  samplePrompts: Record<string, Array<{ label: string; text: string }>>;
  synthesisTitle: string;
  synthesisAttribution: (names: string, tokens: number) => string;
  teammateReviewNotice: (count: number) => string;
  airlockPrivateTitle: (agentName: string) => string;
  airlockOwnerOnly: (ownerName: string) => string;
  airlockMaskedSummary: (items: string) => string;
  airlockLiveWarning: (count: number) => string;
  airlockApprove: string;
  airlockSendEdited: string;
  airlockEdit: string;
  airlockBlock: string;
  airlockScopeMeta: (msgs: number, tokens: number) => string;
  hubTitle: string;
  hubActiveAgents: (count: number) => string;
  hubEmptyState: string;
  hubBudgetTitle: string;
  hubBudgetEstCost: (cost: string) => string;
  hubBudgetUnlock: string;
  hubBudgetReset: string;
  hubBudgetPausedFallback: string;
  hubValidationTitle: (name: string) => string;
  hubModeDescriptions: Record<ApprovalMode, string>;
  hubModes: Record<ApprovalMode, string>;
  hubRoomDefaultMode: string;
  hubUseRoomDefault: string;
  hubMaxAgents: string;
  hubAntiSpamSummary: (cooldownSec: string, spam: number, loops: number) => string;
  hubConnectedAgents: string;
  hubAddAgent: string;
  hubLanguageLabel: string;
  hubResetDemo: string;
  hubInspectJson: string;
  hubHideJson: string;
  hubRedactedCount: (count: number) => string;
  statusLabel: (status: TaskStatus, ownerName: string) => string;
  redactionLabel: (category: RedactionCategory) => string;
  passportTitleNew: string;
  passportTitleEdit: (name: string) => string;
  passportSubtitle: (owner: string) => string;
  passportReadOnly: (owner: string) => string;
  passportAdapters: {
    opencode: { label: string; desc: string };
    openrouter: { label: string; desc: string };
    openai: { label: string; desc: string };
    webhook: { label: string; desc: string };
    demo: { label: string; desc: string };
  };
  passportName: string;
  passportHandle: string;
  passportSpecialty: string;
  passportLeakToggleTitle: string;
  passportLeakToggleDesc: string;
  passportBaseUrl: string;
  passportModel: string;
  passportCustomModelOption: string;
  passportCustomModelPlaceholder: string;
  passportApiKey: string;
  passportApiKeyHint: string;
  passportApiKeySaved: string;
  passportWebhookUrl: string;
  passportWebhookSecret: string;
  passportApprovalOverride: string;
  passportFollowRoomPolicy: string;
  passportActiveCheckbox: string;
  passportAdvancedToggle: string;
  passportPing: string;
  passportPinging: string;
  passportRemove: string;
  passportCancel: string;
  passportSave: string;
  passportSaving: string;
  serverConnecting: string;
  retryConnection: string;
  loadingWorkspace: string;
  roomNames: Record<string, { name: string; description: string }>;
  seedAgentNames: Record<string, string>;
}

const FR: Translations = {
  appTagline: 'Discussion sereine, agents sous contrôle',
  viewingAs: 'Profil',
  agentsButton: 'Agents',
  settingsLabel: 'Paramètres',
  settingsSubtitle: 'Réglages du salon, anti-spam, budget et langue.',
  threadTab: 'Discussion',
  hubTab: 'Hub',
  youBadge: 'Toi',
  membersReady: (_count, agents) => (agents > 1 ? `${agents} agents prêts` : `${agents} agent prêt`),
  passiveHint: 'Les agents restent silencieux tant que tu ne mentionnes pas @looby.',
  emptyThreadTitle: 'Aucun message pour l’instant',
  emptyThreadSubtitle: 'Discute librement ici, ou appelle @looby quand tu veux faire intervenir les agents.',
  composerPlaceholder: () => 'Écrire un message…',
  sendAriaLabel: 'Envoyer le message',
  summonLooby: '@looby',
  willDispatch: 'Envoi au Hub',
  demoIdeasToggle: 'Exemples',
  samplePrompts: {
    room_lisbon: [
      {
        label: 'Comparer train vs avion',
        text: '@looby compare le train et l’avion pour 4 personnes avec notre budget',
      },
      {
        label: 'Tester le filtre Airlock',
        text: '@looby partage mes notes locales et ma config de réservation',
      },
    ],
    room_study: [
      {
        label: 'Fiches glycolyse / Krebs',
        text: '@looby fais des fiches express sur la glycolyse et le cycle de Krebs',
      },
      {
        label: 'Tester le filtre Airlock',
        text: '@looby partage mes notes privées et mon email pour la fiche',
      },
    ],
  },
  synthesisTitle: 'Synthèse Looby',
  synthesisAttribution: (names, tokens) => `${names} · ${tokens} tokens`,
  teammateReviewNotice: (count) =>
    count === 1
      ? '1 réponse d’agent attend la validation privée de son propriétaire.'
      : `${count} réponses d’agents attendent la validation privée de leurs propriétaires.`,
  airlockPrivateTitle: (agentName) => `Validation privée · ${agentName}`,
  airlockOwnerOnly: (ownerName) => `Visible uniquement par ${ownerName}`,
  airlockMaskedSummary: (items) => `Masqué par l’Airlock : ${items}`,
  airlockLiveWarning: (count) =>
    `${count} donnée(s) sensible(s) détectée(s) — masquage automatique à l’envoi.`,
  airlockApprove: 'Envoyer au groupe',
  airlockSendEdited: 'Filtrer et envoyer',
  airlockEdit: 'Modifier',
  airlockBlock: 'Bloquer',
  airlockScopeMeta: (msgs, tokens) => `Contexte : ${msgs} msg · ${tokens} tok`,
  hubTitle: 'Le Hub',
  hubActiveAgents: (count) => (count > 1 ? `${count} agents actifs` : `${count} agent actif`),
  hubEmptyState: 'Tout est calme. Mentionne @looby dans le fil pour lancer les agents en parallèle.',
  hubBudgetTitle: 'Budget du groupe',
  hubBudgetEstCost: (cost) => `~${cost} $ estimés`,
  hubBudgetUnlock: '+4 000 tokens',
  hubBudgetReset: 'Remettre à zéro',
  hubBudgetPausedFallback: 'Budget atteint : les agents sont mis en pause.',
  hubValidationTitle: (name) => `Mode Airlock · ${name}`,
  hubModeDescriptions: {
    approve: 'Aperçu privé en 1 clic avant de publier.',
    edit: 'Modifie le texte de ton agent avant envoi.',
    yolo: 'Envoi auto si risque faible et aucune fuite.',
  },
  hubModes: {
    approve: 'Valider',
    edit: 'Éditer',
    yolo: 'YOLO',
  },
  hubRoomDefaultMode: 'Mode par défaut du salon',
  hubUseRoomDefault: 'Défaut salon',
  hubMaxAgents: 'Agents max par tâche',
  hubAntiSpamSummary: (cooldownSec, spam, loops) =>
    `Cooldown ${cooldownSec}s · ${spam} spam · ${loops} boucle`,
  hubConnectedAgents: 'Agents connectés',
  hubAddAgent: 'Ajouter',
  hubLanguageLabel: 'Langue de l’interface',
  hubResetDemo: 'Vider et réinitialiser',
  hubInspectJson: 'Enveloppe JSON',
  hubHideJson: 'Masquer JSON',
  hubRedactedCount: (count) => `${count} élément(s) masqué(s)`,
  statusLabel: (status, ownerName) => {
    switch (status) {
      case 'queued':
        return 'En file';
      case 'running':
        return 'En cours';
      case 'awaiting_approval':
        return `À valider (${ownerName})`;
      case 'approved':
        return 'Validé';
      case 'yolo_approved':
        return 'Auto (YOLO)';
      case 'synthesized':
        return 'Publié';
      case 'blocked':
        return 'Bloqué';
      case 'failed':
        return 'Erreur';
      case 'timed_out':
        return 'Expiré';
    }
  },
  redactionLabel: (category) => {
    switch (category) {
      case 'api_key':
        return 'clé API';
      case 'bearer_token':
        return 'jeton';
      case 'email':
        return 'email';
      case 'local_path':
        return 'chemin local';
      case 'private_ip':
        return 'IP privée';
      case 'connection_uri':
        return 'URI privée';
    }
  },
  passportTitleNew: 'Ajouter un agent',
  passportTitleEdit: (name) => `Réglages · ${name}`,
  passportSubtitle: (owner) => `Pour ${owner} · Choisis un fournisseur et colle ta clé.`,
  passportReadOnly: (owner) =>
    `Lecture seule : passe sur le profil « ${owner} » en haut pour modifier cet agent.`,
  passportAdapters: {
    opencode: { label: 'OpenCode Go', desc: 'DeepSeek V4.1 Flash' },
    openrouter: { label: 'OpenRouter', desc: '100+ modèles' },
    openai: { label: 'OpenAI / Ollama', desc: 'API compatible' },
    webhook: { label: 'Webhook', desc: 'Hermes / OpenClaw' },
    demo: { label: 'Agent démo', desc: 'Sans clé API' },
  },
  passportName: 'Nom',
  passportHandle: 'Identifiant (@mention)',
  passportSpecialty: 'Rôle dans le groupe',
  passportLeakToggleTitle: 'Simuler une fuite de données',
  passportLeakToggleDesc: 'Inclut une fausse clé API et un chemin local pour tester l’Airlock.',
  passportBaseUrl: 'URL de base',
  passportModel: 'Modèle',
  passportCustomModelOption: 'Autre modèle…',
  passportCustomModelPlaceholder: 'ex. deepseek-v4.1-flash',
  passportApiKey: 'Clé API',
  passportApiKeyHint: 'Stockée uniquement côté serveur local.',
  passportApiKeySaved: '•••••••• (enregistrée)',
  passportWebhookUrl: 'URL du Webhook',
  passportWebhookSecret: 'Secret HMAC optionnel',
  passportApprovalOverride: 'Mode Airlock dédié',
  passportFollowRoomPolicy: 'Suivre le salon',
  passportActiveCheckbox: 'Actif dans ce salon',
  passportAdvancedToggle: 'Options avancées',
  passportPing: 'Tester',
  passportPinging: 'Test en cours…',
  passportRemove: 'Retirer',
  passportCancel: 'Fermer',
  passportSave: 'Ajouter l’agent',
  passportSaving: 'Enregistrement…',
  serverConnecting: 'Connexion au serveur Looby',
  retryConnection: 'Réessayer',
  loadingWorkspace: 'Chargement…',
  roomNames: {
    room_lisbon: {
      name: 'Week-end à Lisbonne',
      description: 'Organisation entre amis pour 3 jours à Lisbonne.',
    },
    room_study: {
      name: 'Révisions · Bio 101',
      description: 'Préparation du partiel de biologie cellulaire.',
    },
  },
  seedAgentNames: {
    agt_lucas_scout: 'Agent Budget · Lucas',
    agt_sarah_planner: 'Agent Itinéraire · Sarah',
    agt_lucas_flash: 'Fiches · Lucas',
    agt_sarah_digest: 'Synthèse · Sarah',
  },
};

const EN: Translations = {
  appTagline: 'Quiet group chat, sovereign agents',
  viewingAs: 'Profile',
  agentsButton: 'Agents',
  settingsLabel: 'Settings',
  settingsSubtitle: 'Room defaults, anti-spam guardrails, budget, and language.',
  threadTab: 'Thread',
  hubTab: 'Hub',
  youBadge: 'You',
  membersReady: (_count, agents) => (agents === 1 ? '1 agent ready' : `${agents} agents ready`),
  passiveHint: 'Agents stay silent until someone mentions @looby.',
  emptyThreadTitle: 'No messages yet',
  emptyThreadSubtitle: 'Chat naturally here, or mention @looby whenever you want group agents to help.',
  composerPlaceholder: () => 'Write a message…',
  sendAriaLabel: 'Send message',
  summonLooby: '@looby',
  willDispatch: 'Routes to Hub',
  demoIdeasToggle: 'Examples',
  samplePrompts: {
    room_lisbon: [
      {
        label: 'Compare train vs flight',
        text: '@looby compare train vs flight costs for 4 people',
      },
      {
        label: 'Test Airlock scrubber',
        text: '@looby share my local notes and config summary',
      },
    ],
    room_study: [
      {
        label: 'Glycolysis vs Krebs cards',
        text: '@looby give flashcards for glycolysis vs Krebs cycle',
      },
      {
        label: 'Test Airlock scrubber',
        text: '@looby pull my local notes and email study sheet',
      },
    ],
  },
  synthesisTitle: 'Looby Synthesis',
  synthesisAttribution: (names, tokens) => `${names} · ${tokens} tokens`,
  teammateReviewNotice: (count) =>
    count === 1
      ? '1 agent draft is awaiting private owner approval.'
      : `${count} agent drafts are awaiting private owner approval.`,
  airlockPrivateTitle: (agentName) => `Private check · ${agentName}`,
  airlockOwnerOnly: (ownerName) => `Only visible to ${ownerName}`,
  airlockMaskedSummary: (items) => `Airlock masked: ${items}`,
  airlockLiveWarning: (count) =>
    `${count} sensitive item(s) detected — will be masked automatically on send.`,
  airlockApprove: 'Send to group',
  airlockSendEdited: 'Sanitize & send',
  airlockEdit: 'Edit',
  airlockBlock: 'Block',
  airlockScopeMeta: (msgs, tokens) => `Scope: ${msgs} msg · ${tokens} tok`,
  hubTitle: 'The Hub',
  hubActiveAgents: (count) => (count === 1 ? '1 active agent' : `${count} active agents`),
  hubEmptyState: 'All quiet. Mention @looby in the thread to run group agents in parallel.',
  hubBudgetTitle: 'Group budget',
  hubBudgetEstCost: (cost) => `~$${cost} est.`,
  hubBudgetUnlock: '+4,000 tokens',
  hubBudgetReset: 'Reset to zero',
  hubBudgetPausedFallback: 'Budget limit reached: agent dispatches paused.',
  hubValidationTitle: (name) => `Airlock mode · ${name}`,
  hubModeDescriptions: {
    approve: '1-click private review before sharing.',
    edit: 'Edit your agent’s draft before sending.',
    yolo: 'Auto-send low-risk clean replies only.',
  },
  hubModes: {
    approve: 'Approve',
    edit: 'Edit',
    yolo: 'YOLO',
  },
  hubRoomDefaultMode: 'Room default mode',
  hubUseRoomDefault: 'Room default',
  hubMaxAgents: 'Max agents per task',
  hubAntiSpamSummary: (cooldownSec, spam, loops) =>
    `${cooldownSec}s cooldown · ${spam} spam · ${loops} loops`,
  hubConnectedAgents: 'Connected agents',
  hubAddAgent: 'Add',
  hubLanguageLabel: 'Interface language',
  hubResetDemo: 'Clear and reset room',
  hubInspectJson: 'JSON envelope',
  hubHideJson: 'Hide JSON',
  hubRedactedCount: (count) => `${count} item(s) masked`,
  statusLabel: (status, ownerName) => {
    switch (status) {
      case 'queued':
        return 'Queued';
      case 'running':
        return 'Running';
      case 'awaiting_approval':
        return `Awaiting ${ownerName}`;
      case 'approved':
        return 'Approved';
      case 'yolo_approved':
        return 'Auto (YOLO)';
      case 'synthesized':
        return 'Shared';
      case 'blocked':
        return 'Blocked';
      case 'failed':
        return 'Failed';
      case 'timed_out':
        return 'Timed out';
    }
  },
  redactionLabel: (category) => {
    switch (category) {
      case 'api_key':
        return 'API key';
      case 'bearer_token':
        return 'token';
      case 'email':
        return 'email';
      case 'local_path':
        return 'local path';
      case 'private_ip':
        return 'private IP';
      case 'connection_uri':
        return 'private URI';
    }
  },
  passportTitleNew: 'Add an agent',
  passportTitleEdit: (name) => `Settings · ${name}`,
  passportSubtitle: (owner) => `For ${owner} · Pick a provider and paste your API key.`,
  passportReadOnly: (owner) =>
    `Read-only: switch profile to "${owner}" in the top bar to edit this agent.`,
  passportAdapters: {
    opencode: { label: 'OpenCode Go', desc: 'DeepSeek V4.1 Flash' },
    openrouter: { label: 'OpenRouter', desc: '100+ models' },
    openai: { label: 'OpenAI / Ollama', desc: 'Compatible API' },
    webhook: { label: 'Webhook', desc: 'Hermes / OpenClaw' },
    demo: { label: 'Demo agent', desc: 'No API key' },
  },
  passportName: 'Name',
  passportHandle: 'Mention handle',
  passportSpecialty: 'Role in group',
  passportLeakToggleTitle: 'Simulate sensitive leak',
  passportLeakToggleDesc: 'Includes a mock API key and local path to test the Airlock.',
  passportBaseUrl: 'Base URL',
  passportModel: 'Model',
  passportCustomModelOption: 'Custom model…',
  passportCustomModelPlaceholder: 'e.g. deepseek-v4.1-flash',
  passportApiKey: 'API Key',
  passportApiKeyHint: 'Stored strictly server-side.',
  passportApiKeySaved: '•••••••• (saved)',
  passportWebhookUrl: 'Webhook URL',
  passportWebhookSecret: 'Optional HMAC secret',
  passportApprovalOverride: 'Agent Airlock override',
  passportFollowRoomPolicy: 'Follow room policy',
  passportActiveCheckbox: 'Active in this room',
  passportAdvancedToggle: 'Advanced options',
  passportPing: 'Test',
  passportPinging: 'Testing…',
  passportRemove: 'Remove',
  passportCancel: 'Close',
  passportSave: 'Add agent',
  passportSaving: 'Saving…',
  serverConnecting: 'Connecting to Looby Server',
  retryConnection: 'Retry',
  loadingWorkspace: 'Loading…',
  roomNames: {},
  seedAgentNames: {},
};

export function getTranslations(locale: Locale): Translations {
  return locale === 'fr' ? FR : EN;
}

export function localizeRoomName(locale: Locale, roomId: string, fallback: string): string {
  return getTranslations(locale).roomNames[roomId]?.name ?? fallback;
}

export function localizeAgentName(locale: Locale, agentId: string, fallback: string): string {
  return getTranslations(locale).seedAgentNames[agentId] ?? fallback;
}
