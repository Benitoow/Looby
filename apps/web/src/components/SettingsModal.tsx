import { useEffect, useState, type FormEvent } from 'react';
import {
  Bot,
  ChevronDown,
  ChevronRight,
  Cpu,
  Plus,
  Radio,
  RotateCcw,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Webhook,
  X,
} from 'lucide-react';
import type { AgentAdapterType, ApprovalMode, RoomView, UserProfile } from '@looby/shared';
import { api, type LocalModelInfo } from '../lib/api.js';
import type { Locale, Translations } from '../lib/i18n.js';

export type SettingsTab = 'agents' | 'airlock' | 'general';

interface SettingsModalProps {
  locale: Locale;
  t: Translations;
  room: RoomView;
  activeUser: UserProfile;
  initialTab?: SettingsTab;
  onChangeLocale: (next: Locale) => void;
  onUpdatePolicy: (patch: {
    defaultApprovalMode?: ApprovalMode;
    userId?: string;
    userApprovalMode?: ApprovalMode | null;
    tokenBudgetLimit?: number;
    resetBudget?: boolean;
    maxAgentsPerTask?: number;
  }) => Promise<void>;
  onResetRoom: () => Promise<void>;
  onRoomMutated: () => Promise<void>;
  onClose: () => void;
}

const API_PRESETS: Record<'opencode' | 'openrouter' | 'openai', Array<{ id: string; label: string }>> = {
  opencode: [
    { id: 'deepseek-v4.1-flash', label: 'DeepSeek V4.1 Flash' },
    { id: 'glm-5.3', label: 'GLM-5.3' },
  ],
  openrouter: [
    { id: 'deepseek/deepseek-chat-v3-0324', label: 'DeepSeek V3' },
    { id: 'google/gemini-2.5-flash', label: 'Gemini 2.5 Flash' },
    { id: 'anthropic/claude-sonnet-4', label: 'Claude Sonnet 4' },
  ],
  openai: [
    { id: 'gpt-4o-mini', label: 'GPT-4o mini' },
    { id: 'llama3.2', label: 'Ollama · Llama 3.2' },
  ],
};

export function SettingsModal({
  locale,
  t,
  room,
  activeUser,
  initialTab = 'agents',
  onChangeLocale,
  onUpdatePolicy,
  onResetRoom,
  onRoomMutated,
  onClose,
}: SettingsModalProps) {
  const [tab, setTab] = useState<SettingsTab>(initialTab);
  const [creatingAgent, setCreatingAgent] = useState(false);

  // Local / shared engine probe
  const [loadingLocal, setLoadingLocal] = useState(false);
  const [hasSharedEngine, setHasSharedEngine] = useState(false);
  const [localModels, setLocalModels] = useState<LocalModelInfo[]>([]);

  // No-API agent form state
  const [mode, setMode] = useState<'custom_gpt' | 'local' | 'webhook' | 'api'>('custom_gpt');
  const [name, setName] = useState('');
  const [instructions, setInstructions] = useState('');
  const [selectedLocal, setSelectedLocal] = useState<LocalModelInfo | null>(null);
  const [webhookUrl, setWebhookUrl] = useState('');

  // Collapsed Advanced BYOK (API key) state
  const [showAdvancedApi, setShowAdvancedApi] = useState(false);
  const [apiProvider, setApiProvider] = useState<'opencode' | 'openrouter' | 'openai'>('opencode');
  const [apiModel, setApiModel] = useState('deepseek-v4.1-flash');
  const [apiKey, setApiKey] = useState('');

  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [pingMessages, setPingMessages] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!creatingAgent) return;
    setLoadingLocal(true);
    api
      .getLocalModels()
      .then((res) => {
        setHasSharedEngine(res.hasSharedEngine);
        setLocalModels(res.localModels ?? []);
        if (res.localModels?.length > 0) {
          setSelectedLocal(res.localModels[0]!);
        }
      })
      .catch(() => {
        setLocalModels([]);
      })
      .finally(() => setLoadingLocal(false));
  }, [creatingAgent]);

  const effectiveMode: ApprovalMode =
    room.userApprovalOverrides[activeUser.id] ?? room.defaultApprovalMode;

  const resetCreator = () => {
    setMode('custom_gpt');
    setName('');
    setInstructions('');
    setWebhookUrl('');
    setShowAdvancedApi(false);
    setApiProvider('opencode');
    setApiModel('deepseek-v4.1-flash');
    setApiKey('');
    setFormError(null);
  };

  const handleSaveAgent = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const finalName = name.trim();
    if (!finalName) return;

    let adapterType: AgentAdapterType = 'custom_gpt';
    let endpointUrl: string | undefined;
    let modelName: string | undefined;
    let secretKey: string | undefined;

    if (mode === 'api') {
      adapterType = apiProvider;
      modelName = apiModel.trim() || undefined;
      secretKey = apiKey.trim() || undefined;
    } else if (mode === 'local') {
      if (!selectedLocal) {
        setFormError(t.agentsLocalNone);
        return;
      }
      adapterType = 'local';
      endpointUrl = selectedLocal.baseUrl;
      modelName = selectedLocal.modelId;
    } else if (mode === 'webhook') {
      adapterType = 'webhook';
      endpointUrl = webhookUrl.trim();
    } else {
      adapterType = 'custom_gpt';
    }

    const handle = finalName
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'assistant';

    setSaving(true);
    try {
      await api.upsertAgent(room.id, {
        ownerId: activeUser.id,
        name: finalName,
        handle,
        specialty: instructions.trim() || 'Assistant polyvalent du salon',
        adapterType,
        enabled: true,
        endpointUrl,
        modelName,
        apiKey: secretKey,
      });
      await onRoomMutated();
      resetCreator();
      setCreatingAgent(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save agent');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteAgent = async (agentId: string) => {
    await api.deleteAgent(room.id, agentId, activeUser.id);
    await onRoomMutated();
  };

  const handlePingAgent = async (agentId: string) => {
    setPingMessages((prev) => ({ ...prev, [agentId]: t.agentsTestingButton }));
    try {
      const res = await api.pingAgent(room.id, agentId);
      if (res.kind === 'completed') {
        setPingMessages((prev) => ({
          ...prev,
          [agentId]: `OK (${res.latencyMs ?? 0} ms) — ${res.result?.output ?? ''}`,
        }));
      } else {
        setPingMessages((prev) => ({ ...prev, [agentId]: res.error ?? 'Connection failed' }));
      }
    } catch (err) {
      setPingMessages((prev) => ({
        ...prev,
        [agentId]: err instanceof Error ? err.message : 'Ping failed',
      }));
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
    >
      <div className="flex max-h-[88vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-[#E8E8E2] bg-white shadow-lg">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#F1F1EC] px-6 py-4">
          <div>
            <h2 id="settings-modal-title" className="text-base font-semibold text-[#18181B]">
              {t.settingsLabel}
            </h2>
            <p className="mt-0.5 text-xs text-[#71717A]">{t.settingsSubtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.closeLabel}
            className="rounded-lg p-1.5 text-[#71717A] transition hover:bg-[#F5F5F0] hover:text-[#18181B]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Navigation tabs */}
        <div className="flex gap-1 border-b border-[#F1F1EC] bg-[#FAF9F7] px-6 py-2">
          {(
            [
              { id: 'agents', label: t.settingsTabAgents, Icon: Bot },
              { id: 'airlock', label: t.settingsTabAirlock, Icon: Shield },
              { id: 'general', label: t.settingsTabGeneral, Icon: SlidersHorizontal },
            ] as const
          ).map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setTab(id);
                setCreatingAgent(false);
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                tab === id
                  ? 'bg-white text-[#18181B] shadow-2xs ring-1 ring-[#E8E8E2]'
                  : 'text-[#52525B] hover:text-[#18181B]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {tab === 'agents' && !creatingAgent && (
            <div className="space-y-4">
              {room.agents.length === 0 ? (
                <div className="rounded-2xl bg-[#FAF9F7] px-5 py-8 text-center">
                  <span className="mx-auto flex h-10 w-10 items-center justify-center rounded-2xl bg-white text-[#52525B] ring-1 ring-[#ECECE7]">
                    <Bot className="h-4 w-4" />
                  </span>
                  <p className="mt-3 text-sm font-medium text-[#18181B]">{t.agentsEmptyTitle}</p>
                  <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-[#71717A]">
                    {t.agentsEmptyDesc}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      resetCreator();
                      setCreatingAgent(true);
                    }}
                    className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#1E40AF]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {t.agentsAddButton}
                  </button>
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[#71717A] tabular-nums">
                      {t.hubActiveAgents(room.agents.filter((a) => a.enabled).length)}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        resetCreator();
                        setCreatingAgent(true);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#1D4ED8] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#1E40AF]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      {t.agentsAddButton}
                    </button>
                  </div>

                  <ul className="divide-y divide-[#F1F1EC]">
                    {room.agents.map((agent) => (
                      <li key={agent.id} className="py-3 first:pt-0">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-[#18181B]">{agent.name}</p>
                            <p className="mt-0.5 truncate text-xs text-[#71717A]">
                              @{agent.handle} · {agent.adapterType}
                              {agent.modelName ? ` · ${agent.modelName}` : ''}
                            </p>
                            <p className="mt-1 text-xs text-[#52525B]">{agent.specialty}</p>
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handlePingAgent(agent.id)}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#E4E4DE] px-2.5 py-1 text-xs font-medium text-[#18181B] hover:bg-[#F7F7F4]"
                            >
                              <Radio className="h-3 w-3 text-[#1D4ED8]" />
                              {t.agentsTestButton}
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteAgent(agent.id)}
                              aria-label={t.agentsRemoveButton}
                              className="rounded-lg p-1.5 text-[#71717A] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                        {pingMessages[agent.id] && (
                          <p className="mt-2 rounded-lg bg-[#F7F7F4] px-3 py-1.5 text-xs text-[#27272A]">
                            {pingMessages[agent.id]}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          )}

          {tab === 'agents' && creatingAgent && (
            <form onSubmit={handleSaveAgent} className="space-y-4">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setCreatingAgent(false)}
                  className="text-xs font-medium text-[#52525B] hover:text-[#18181B]"
                >
                  ← {t.agentsBackButton}
                </button>
                {mode !== 'api' && (
                  <span className="rounded-full bg-[#CCFBF1] px-2.5 py-0.5 text-[11px] font-medium text-[#0F766E]">
                    {t.agentsNoApiBadge}
                  </span>
                )}
              </div>

              {/* 3 No-API cards */}
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'custom_gpt', Icon: Sparkles },
                    { id: 'local', Icon: Cpu },
                    { id: 'webhook', Icon: Webhook },
                  ] as const
                ).map(({ id, Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setMode(id);
                      setShowAdvancedApi(false);
                    }}
                    className={`rounded-xl border p-3 text-left transition ${
                      mode === id
                        ? 'border-[#1D4ED8] bg-[#F5F8FF]'
                        : 'border-[#E8E8E2] bg-[#FAF9F7] hover:bg-[#F1F1EC]'
                    }`}
                  >
                    <Icon className={`h-4 w-4 ${mode === id ? 'text-[#1D4ED8]' : 'text-[#71717A]'}`} />
                    <div className="mt-2 text-xs font-semibold text-[#18181B]">
                      {t.agentsCards[id].title}
                    </div>
                    <div className="mt-0.5 text-[11px] leading-snug text-[#71717A]">
                      {t.agentsCards[id].desc}
                    </div>
                  </button>
                ))}
              </div>

              {formError && (
                <div className="rounded-xl bg-[#FEF2F2] px-3.5 py-2.5 text-xs text-[#991B1B]">
                  {formError}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[#52525B]" htmlFor="new-agent-name">
                  {t.agentsNameLabel}
                </label>
                <input
                  id="new-agent-name"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t.agentsNamePlaceholder}
                  className="mt-1.5 w-full rounded-xl border border-[#E4E4DE] px-3 py-2 text-sm text-[#18181B] focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>

              {mode === 'custom_gpt' && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-[#52525B]" htmlFor="new-agent-instructions">
                      {t.agentsInstructionsLabel}
                    </label>
                    <textarea
                      id="new-agent-instructions"
                      rows={3}
                      value={instructions}
                      onChange={(e) => setInstructions(e.target.value)}
                      placeholder={t.agentsInstructionsPlaceholder}
                      className="mt-1.5 w-full rounded-xl border border-[#E4E4DE] px-3 py-2 text-sm text-[#18181B] focus:border-[#1D4ED8] focus:outline-none"
                    />
                  </div>
                  <p className="rounded-xl bg-[#F7F7F4] px-3.5 py-2.5 text-xs text-[#52525B]">
                    {hasSharedEngine
                      ? t.agentsSharedReady
                      : localModels.length > 0
                        ? t.agentsLocalReady(localModels.length)
                        : t.agentsSharedMissing}
                  </p>
                </>
              )}

              {mode === 'local' && (
                <div className="space-y-2 rounded-xl bg-[#F7F7F4] p-3.5 text-xs">
                  {loadingLocal ? (
                    <p className="text-[#71717A]">{t.agentsLocalDetecting}</p>
                  ) : localModels.length === 0 ? (
                    <p className="leading-relaxed text-[#52525B]">{t.agentsLocalNone}</p>
                  ) : (
                    <>
                      <p className="font-medium text-[#18181B]">{t.agentsLocalReady(localModels.length)}</p>
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {localModels.map((m) => (
                          <button
                            key={`${m.provider}-${m.modelId}`}
                            type="button"
                            onClick={() => {
                              setSelectedLocal(m);
                              if (!name.trim()) setName(m.label);
                            }}
                            className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                              selectedLocal?.modelId === m.modelId
                                ? 'border-[#1D4ED8] bg-white text-[#1D4ED8]'
                                : 'border-[#E4E4DE] bg-white text-[#18181B] hover:border-[#1D4ED8]/40'
                            }`}
                          >
                            {m.label}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              )}

              {mode === 'webhook' && (
                <div>
                  <label className="block text-xs font-medium text-[#52525B]" htmlFor="new-agent-webhook">
                    {t.agentsWebhookUrlLabel}
                  </label>
                  <input
                    id="new-agent-webhook"
                    type="url"
                    required
                    value={webhookUrl}
                    onChange={(e) => setWebhookUrl(e.target.value)}
                    placeholder="http://localhost:8787/looby-hook"
                    className="mt-1.5 w-full rounded-xl border border-[#E4E4DE] px-3 py-2 text-sm text-[#18181B] focus:border-[#1D4ED8] focus:outline-none"
                  />
                </div>
              )}

              {/* Discreet collapsed BYOK section for power users */}
              <div className="border-t border-[#F1F1EC] pt-3">
                <button
                  type="button"
                  onClick={() => {
                    const next = !showAdvancedApi;
                    setShowAdvancedApi(next);
                    setMode(next ? 'api' : 'custom_gpt');
                  }}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#71717A] hover:text-[#18181B]"
                >
                  {showAdvancedApi ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                  {t.agentsAdvancedApiToggle}
                </button>

                {showAdvancedApi && (
                  <div className="mt-3 space-y-3 rounded-xl bg-[#F7F7F4] p-3.5">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="block text-xs font-medium text-[#52525B]" htmlFor="adv-provider">
                          {t.agentsApiProviderLabel}
                        </label>
                        <select
                          id="adv-provider"
                          value={apiProvider}
                          onChange={(e) => {
                            const next = e.target.value as 'opencode' | 'openrouter' | 'openai';
                            setApiProvider(next);
                            setApiModel(API_PRESETS[next][0]?.id ?? '');
                          }}
                          className="mt-1 w-full rounded-lg border border-[#E4E4DE] bg-white px-2.5 py-1.5 text-xs"
                        >
                          <option value="opencode">OpenCode Go</option>
                          <option value="openrouter">OpenRouter</option>
                          <option value="openai">OpenAI / Ollama</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#52525B]" htmlFor="adv-model">
                          {t.agentsApiModelLabel}
                        </label>
                        <select
                          id="adv-model"
                          value={apiModel}
                          onChange={(e) => setApiModel(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-[#E4E4DE] bg-white px-2.5 py-1.5 text-xs"
                        >
                          {API_PRESETS[apiProvider].map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <div className="flex items-baseline justify-between">
                        <label className="block text-xs font-medium text-[#52525B]" htmlFor="adv-key">
                          {t.agentsApiKeyLabel}
                        </label>
                        <span className="text-[11px] text-[#A1A1AA]">{t.agentsApiKeyHint}</span>
                      </div>
                      <input
                        id="adv-key"
                        type="password"
                        value={apiKey}
                        onChange={(e) => setApiKey(e.target.value)}
                        placeholder={apiProvider === 'opencode' ? 'oc_sk_...' : apiProvider === 'openrouter' ? 'sk-or-v1-...' : 'sk-...'}
                        className="mt-1 w-full rounded-lg border border-[#E4E4DE] bg-white px-2.5 py-1.5 font-mono text-xs"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreatingAgent(false)}
                  className="rounded-lg px-3 py-1.5 text-xs font-medium text-[#52525B] hover:bg-[#F5F5F0]"
                >
                  {t.closeLabel}
                </button>
                <button
                  type="submit"
                  disabled={saving || !name.trim()}
                  className="rounded-lg bg-[#1D4ED8] px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-[#1E40AF] disabled:opacity-40"
                >
                  {saving ? t.agentsSavingButton : t.agentsSaveButton}
                </button>
              </div>
            </form>
          )}

          {tab === 'airlock' && (
            <div className="space-y-5 text-xs">
              <div>
                <h3 className="font-semibold text-[#18181B]">{t.hubValidationTitle}</h3>
                <div className="mt-2.5 grid grid-cols-3 gap-1 rounded-xl bg-[#EFEFEA] p-1">
                  {(['approve', 'edit', 'yolo'] as ApprovalMode[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() =>
                        void onUpdatePolicy({ defaultApprovalMode: m, userId: activeUser.id, userApprovalMode: m })
                      }
                      className={`rounded-lg py-1.5 font-medium transition ${
                        effectiveMode === m ? 'bg-white text-[#18181B]' : 'text-[#52525B] hover:text-[#18181B]'
                      }`}
                    >
                      {t.hubModes[m]}
                    </button>
                  ))}
                </div>
                <p className="mt-2 leading-relaxed text-[#71717A]">{t.hubModeDescriptions[effectiveMode]}</p>
              </div>

              <div className="border-t border-[#F1F1EC] pt-4">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-[#18181B]">{t.hubMaxAgents}</span>
                  <select
                    aria-label={t.hubMaxAgents}
                    value={room.dispatcherPolicy.maxAgentsPerTask}
                    onChange={(e) => void onUpdatePolicy({ maxAgentsPerTask: Number(e.target.value) })}
                    className="rounded-lg border border-[#E4E4DE] bg-white px-2.5 py-1 text-xs font-medium text-[#18181B]"
                  >
                    {[1, 2, 3, 4, 5].map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                </div>
                <p className="mt-1.5 text-[11px] text-[#71717A] tabular-nums">
                  {t.hubAntiSpamSummary(
                    (room.dispatcherPolicy.cooldownMs / 1000).toFixed(0),
                    room.blockedSpamCount,
                    room.blockedLoopsCount,
                  )}
                </p>
              </div>

              <div className="flex items-center justify-between border-t border-[#F1F1EC] pt-4">
                <span className="font-medium text-[#18181B]">{t.hubBudgetTitle}</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      void onUpdatePolicy({ tokenBudgetLimit: room.tokenBudget.limitTokens + 4000 })
                    }
                    className="rounded-lg border border-[#E4E4DE] px-2.5 py-1 font-medium text-[#18181B] hover:bg-[#F7F7F4]"
                  >
                    {t.hubBudgetUnlock}
                  </button>
                  <button
                    type="button"
                    onClick={() => void onUpdatePolicy({ resetBudget: true })}
                    className="rounded-lg border border-[#E4E4DE] px-2.5 py-1 font-medium text-[#52525B] hover:bg-[#F7F7F4]"
                  >
                    {t.hubBudgetReset}
                  </button>
                </div>
              </div>
            </div>
          )}

          {tab === 'general' && (
            <div className="space-y-5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-medium text-[#18181B]">{t.hubLanguageLabel}</span>
                <div className="flex items-center gap-1 rounded-xl bg-[#EFEFEA] p-1">
                  <button
                    type="button"
                    onClick={() => onChangeLocale('fr')}
                    className={`rounded-lg px-3 py-1 font-medium transition ${
                      locale === 'fr' ? 'bg-white text-[#18181B]' : 'text-[#52525B]'
                    }`}
                  >
                    Français
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeLocale('en')}
                    className={`rounded-lg px-3 py-1 font-medium transition ${
                      locale === 'en' ? 'bg-white text-[#18181B]' : 'text-[#52525B]'
                    }`}
                  >
                    English
                  </button>
                </div>
              </div>

              <div className="border-t border-[#F1F1EC] pt-4">
                <button
                  type="button"
                  onClick={async () => {
                    await onResetRoom();
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-medium text-[#B91C1C] transition hover:bg-[#FEF2F2]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  {t.hubResetDemo}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
