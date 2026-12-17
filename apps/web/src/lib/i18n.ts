import type { ApprovalMode, RedactionCategory, TaskStatus } from '@looby/shared';

export type Locale = 'fr' | 'en';

export interface Translations {
  appTagline: string;
  toggleSidebarLabel: string;
  chatsHeading: string;
  newChatButton: string;
  newChatPlaceholder: string;
  settingsLabel: string;
  settingsSubtitle: string;
  settingsTabAgents: string;
  settingsTabAirlock: string;
  settingsTabGeneral: string;
  threadTab: string;
  hubTab: string;
  emptyThreadTitle: string;
  emptyThreadSubtitle: string;
  composerPlaceholder: () => string;
  sendAriaLabel: string;
  synthesisTitle: string;
  synthesisAttribution: (names: string, tokens: number) => string;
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
  hubNoAgentsState: string;
  hubConfigureAgentsLink: string;
  hubEmptyState: string;
  hubBudgetTitle: string;
  hubBudgetEstCost: (cost: string) => string;
  hubBudgetUnlock: string;
  hubBudgetReset: string;
  hubBudgetPausedFallback: string;
  hubValidationTitle: string;
  hubModeDescriptions: Record<ApprovalMode, string>;
  hubModes: Record<ApprovalMode, string>;
  hubMaxAgents: string;
  hubAntiSpamSummary: (cooldownSec: string, spam: number, loops: number) => string;
  hubLanguageLabel: string;
  hubResetDemo: string;
  hubInspectJson: string;
  hubHideJson: string;
  hubRedactedCount: (count: number) => string;
  statusLabel: (status: TaskStatus, ownerName: string) => string;
  redactionLabel: (category: RedactionCategory) => string;
  agentsEmptyTitle: string;
  agentsEmptyDesc: string;
  agentsAddButton: string;
  agentsBackButton: string;
  agentsNoApiBadge: string;
  agentsCards: {
    custom_gpt: { title: string; desc: string };
    local: { title: string; desc: string };
    webhook: { title: string; desc: string };
  };
  agentsNameLabel: string;
  agentsNamePlaceholder: string;
  agentsInstructionsLabel: string;
  agentsInstructionsPlaceholder: string;
  agentsLocalDetecting: string;
  agentsLocalNone: string;
  agentsLocalReady: (count: number) => string;
  agentsSharedReady: string;
  agentsSharedMissing: string;
  agentsWebhookUrlLabel: string;
  agentsAdvancedApiToggle: string;
  agentsApiProviderLabel: string;
  agentsApiModelLabel: string;
  agentsApiKeyLabel: string;
  agentsApiKeyHint: string;
  agentsSaveButton: string;
  agentsSavingButton: string;
  agentsTestButton: string;
  agentsTestingButton: string;
  agentsRemoveButton: string;
  closeLabel: string;
  serverConnecting: string;
  retryConnection: string;
  loadingWorkspace: string;
  roomNames: Record<string, string>;
}

const FR: Translations = {
  appTagline: 'Discussion sereine, agents sous contrôle',
  toggleSidebarLabel: 'Afficher ou réduire les salons',
  chatsHeading: 'Salons',
  newChatButton: 'Nouveau salon',
  newChatPlaceholder: 'Nom du salon…',
  settingsLabel: 'Paramètres',
  settingsSubtitle: 'Gère tes agents, la confidentialité Airlock et les préférences.',
  settingsTabAgents: 'Mes agents',
  settingsTabAirlock: 'Airlock & Sécurité',
  settingsTabGeneral: 'Général',
  threadTab: 'Discussion',
  hubTab: 'Hub',
  emptyThreadTitle: 'Aucun message pour l’instant',
  emptyThreadSubtitle: 'Discute librement ici, ou mentionne @looby pour faire intervenir tes agents.',
  composerPlaceholder: () => 'Écrire un message…',
  sendAriaLabel: 'Envoyer le message',
  synthesisTitle: 'Synthèse Looby',
  synthesisAttribution: (names, tokens) => `${names} · ${tokens} tokens`,
  airlockPrivateTitle: (agentName) => `Validation privée · ${agentName}`,
  airlockOwnerOnly: () => 'Visible uniquement par toi',
  airlockMaskedSummary: (items) => `Masqué par l’Airlock : ${items}`,
  airlockLiveWarning: (count) =>
    `${count} donnée(s) sensible(s) détectée(s) — masquage automatique à l’envoi.`,
  airlockApprove: 'Envoyer au groupe',
  airlockSendEdited: 'Filtrer et envoyer',
  airlockEdit: 'Modifier',
  airlockBlock: 'Bloquer',
  airlockScopeMeta: (msgs, tokens) => `Contexte : ${msgs} msg · ${tokens} tok`,
  hubTitle: 'Le Hub',
  hubActiveAgents: (count) =>
    count === 0 ? '0 agent' : count === 1 ? '1 agent actif' : `${count} agents actifs`,
  hubNoAgentsState: 'Aucun agent connecté pour le moment.',
  hubConfigureAgentsLink: 'Ajouter un agent dans Paramètres',
  hubEmptyState: 'Tout est calme. Mentionne @looby dans le fil pour appeler tes agents.',
  hubBudgetTitle: 'Budget du groupe',
  hubBudgetEstCost: (cost) => `~${cost} $ estimés`,
  hubBudgetUnlock: '+4 000 tokens',
  hubBudgetReset: 'Remettre à zéro',
  hubBudgetPausedFallback: 'Budget atteint : les agents sont mis en pause.',
  hubValidationTitle: 'Mode de validation Airlock',
  hubModeDescriptions: {
    approve: 'Aperçu privé en 1 clic avant de publier dans la discussion.',
    edit: 'Modifie librement la réponse de ton agent avant envoi.',
    yolo: 'Envoi automatique si le risque est faible et qu’aucune fuite n’est détectée.',
  },
  hubModes: {
    approve: 'Valider',
    edit: 'Éditer',
    yolo: 'YOLO',
  },
  hubMaxAgents: 'Agents max par tâche',
  hubAntiSpamSummary: (cooldownSec, spam, loops) =>
    `Cooldown ${cooldownSec}s · ${spam} spam · ${loops} boucle`,
  hubLanguageLabel: 'Langue de l’interface',
  hubResetDemo: 'Vider tous les salons',
  hubInspectJson: 'Enveloppe JSON',
  hubHideJson: 'Masquer JSON',
  hubRedactedCount: (count) => `${count} élément(s) masqué(s)`,
  statusLabel: (status) => {
    switch (status) {
      case 'queued':
        return 'En file';
      case 'running':
        return 'En cours';
      case 'awaiting_approval':
        return 'À valider';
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
  agentsEmptyTitle: 'Aucun agent connecté',
  agentsEmptyDesc:
    'Crée un assistant personnalisé sans clé API (comme un Custom GPT) ou branche une IA locale en 1 clic.',
  agentsAddButton: 'Ajouter un agent',
  agentsBackButton: 'Retour à la liste',
  agentsNoApiBadge: 'Sans clé API',
  agentsCards: {
    custom_gpt: {
      title: 'Assistant perso',
      desc: 'Style Custom GPT · nom + instructions',
    },
    local: {
      title: 'IA locale',
      desc: 'Ollama / LM Studio · 1 clic',
    },
    webhook: {
      title: 'Lien / Webhook',
      desc: 'Hermes / OpenClaw / URL',
    },
  },
  agentsNameLabel: 'Nom de l’assistant',
  agentsNamePlaceholder: 'ex. Coach Révisions, Assistant Voyage…',
  agentsInstructionsLabel: 'Instructions (ce qu’il doit faire)',
  agentsInstructionsPlaceholder:
    'ex. Aide-nous à comparer nos idées et résume en 3 points clairs.',
  agentsLocalDetecting: 'Recherche d’Ollama / LM Studio en local…',
  agentsLocalNone:
    'Aucune IA locale détectée sur cet ordinateur. Lance Ollama ou LM Studio pour connecter un modèle en 1 clic sans clé API.',
  agentsLocalReady: (count) => `${count} modèle(s) local(aux) détecté(s) — clic pour sélectionner :`,
  agentsSharedReady: 'Moteur intégré actif sur le serveur : aucune clé API requise.',
  agentsSharedMissing:
    'Note : pour répondre sans clé API, lance Ollama en local ou configure LOOBY_SHARED_API_KEY sur le serveur.',
  agentsWebhookUrlLabel: 'URL de l’agent (Webhook)',
  agentsAdvancedApiToggle: 'Mode avancé : utiliser sa propre clé API (OpenCode Go, OpenRouter…)',
  agentsApiProviderLabel: 'Fournisseur',
  agentsApiModelLabel: 'Modèle',
  agentsApiKeyLabel: 'Clé API',
  agentsApiKeyHint: 'Conservée uniquement sur le serveur local.',
  agentsSaveButton: 'Enregistrer l’agent',
  agentsSavingButton: 'Enregistrement…',
  agentsTestButton: 'Tester',
  agentsTestingButton: 'Test…',
  agentsRemoveButton: 'Supprimer',
  closeLabel: 'Fermer',
  serverConnecting: 'Connexion au serveur Looby',
  retryConnection: 'Réessayer',
  loadingWorkspace: 'Chargement…',
  roomNames: {
    room_general: 'Général',
    room_lisbon: 'Week-end à Lisbonne',
    room_study: 'Révisions',
  },
};

const EN: Translations = {
  appTagline: 'Quiet group chat, sovereign agents',
  toggleSidebarLabel: 'Toggle rooms sidebar',
  chatsHeading: 'Rooms',
  newChatButton: 'New room',
  newChatPlaceholder: 'Room name…',
  settingsLabel: 'Settings',
  settingsSubtitle: 'Manage your agents, Airlock privacy, and preferences.',
  settingsTabAgents: 'My agents',
  settingsTabAirlock: 'Airlock & Safety',
  settingsTabGeneral: 'General',
  threadTab: 'Thread',
  hubTab: 'Hub',
  emptyThreadTitle: 'No messages yet',
  emptyThreadSubtitle: 'Chat freely here, or mention @looby whenever you want your agents to help.',
  composerPlaceholder: () => 'Write a message…',
  sendAriaLabel: 'Send message',
  synthesisTitle: 'Looby Synthesis',
  synthesisAttribution: (names, tokens) => `${names} · ${tokens} tokens`,
  airlockPrivateTitle: (agentName) => `Private check · ${agentName}`,
  airlockOwnerOnly: () => 'Only visible to you',
  airlockMaskedSummary: (items) => `Airlock masked: ${items}`,
  airlockLiveWarning: (count) =>
    `${count} sensitive item(s) detected — masked automatically on send.`,
  airlockApprove: 'Send to group',
  airlockSendEdited: 'Sanitize & send',
  airlockEdit: 'Edit',
  airlockBlock: 'Block',
  airlockScopeMeta: (msgs, tokens) => `Scope: ${msgs} msg · ${tokens} tok`,
  hubTitle: 'The Hub',
  hubActiveAgents: (count) =>
    count === 0 ? '0 agents' : count === 1 ? '1 active agent' : `${count} active agents`,
  hubNoAgentsState: 'No agents connected yet.',
  hubConfigureAgentsLink: 'Add an agent in Settings',
  hubEmptyState: 'All quiet. Mention @looby in the thread to run your agents.',
  hubBudgetTitle: 'Group budget',
  hubBudgetEstCost: (cost) => `~$${cost} est.`,
  hubBudgetUnlock: '+4,000 tokens',
  hubBudgetReset: 'Reset to zero',
  hubBudgetPausedFallback: 'Budget limit reached: agent dispatches paused.',
  hubValidationTitle: 'Airlock validation mode',
  hubModeDescriptions: {
    approve: '1-click private review before sharing in the thread.',
    edit: 'Edit your agent’s reply freely before sending.',
    yolo: 'Auto-send low-risk replies with no detected leaks.',
  },
  hubModes: {
    approve: 'Approve',
    edit: 'Edit',
    yolo: 'YOLO',
  },
  hubMaxAgents: 'Max agents per task',
  hubAntiSpamSummary: (cooldownSec, spam, loops) =>
    `${cooldownSec}s cooldown · ${spam} spam · ${loops} loops`,
  hubLanguageLabel: 'Interface language',
  hubResetDemo: 'Clear all rooms',
  hubInspectJson: 'JSON envelope',
  hubHideJson: 'Hide JSON',
  hubRedactedCount: (count) => `${count} item(s) masked`,
  statusLabel: (status) => {
    switch (status) {
      case 'queued':
        return 'Queued';
      case 'running':
        return 'Running';
      case 'awaiting_approval':
        return 'Needs review';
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
  agentsEmptyTitle: 'No agents connected',
  agentsEmptyDesc:
    'Create a Custom GPT-style assistant without any API key, or connect a local AI model in 1 click.',
  agentsAddButton: 'Add an agent',
  agentsBackButton: 'Back to list',
  agentsNoApiBadge: 'No API key',
  agentsCards: {
    custom_gpt: {
      title: 'Custom assistant',
      desc: 'Custom GPT style · name + instructions',
    },
    local: {
      title: 'Local AI',
      desc: 'Ollama / LM Studio · 1 click',
    },
    webhook: {
      title: 'Link / Webhook',
      desc: 'Hermes / OpenClaw / URL',
    },
  },
  agentsNameLabel: 'Assistant name',
  agentsNamePlaceholder: 'e.g. Study Coach, Trip Planner…',
  agentsInstructionsLabel: 'Instructions (what it should do)',
  agentsInstructionsPlaceholder: 'e.g. Help compare options and summarize in 3 clear bullets.',
  agentsLocalDetecting: 'Checking for local Ollama / LM Studio models…',
  agentsLocalNone:
    'No local AI detected on this machine. Start Ollama or LM Studio to connect a model in 1 click with zero API keys.',
  agentsLocalReady: (count) => `${count} local model(s) detected — click to select:`,
  agentsSharedReady: 'Built-in shared engine active on server: zero API key needed.',
  agentsSharedMissing:
    'Note: to reply without an API key, run Ollama locally or set LOOBY_SHARED_API_KEY on the server.',
  agentsWebhookUrlLabel: 'Agent URL (Webhook)',
  agentsAdvancedApiToggle: 'Advanced: bring your own API key (OpenCode Go, OpenRouter…)',
  agentsApiProviderLabel: 'Provider',
  agentsApiModelLabel: 'Model',
  agentsApiKeyLabel: 'API Key',
  agentsApiKeyHint: 'Stored strictly on the local server.',
  agentsSaveButton: 'Save agent',
  agentsSavingButton: 'Saving…',
  agentsTestButton: 'Test',
  agentsTestingButton: 'Testing…',
  agentsRemoveButton: 'Remove',
  closeLabel: 'Close',
  serverConnecting: 'Connecting to Looby Server',
  retryConnection: 'Retry',
  loadingWorkspace: 'Loading…',
  roomNames: {
    room_general: 'General',
    room_lisbon: 'Weekend Trip: Lisbon',
    room_study: 'Study Group',
  },
};

export function getTranslations(locale: Locale): Translations {
  return locale === 'fr' ? FR : EN;
}

export function localizeRoomName(locale: Locale, roomId: string, fallback: string): string {
  return getTranslations(locale).roomNames[roomId] ?? fallback;
}
