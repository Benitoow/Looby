import { useState, type FormEvent } from 'react';
import { ChevronDown, ChevronRight, Cpu, Globe, Radio, Sparkles, Trash2, Webhook, X, Zap } from 'lucide-react';
import type { AgentAdapterType, AgentPassportPublic, ApprovalMode, UserProfile } from '@looby/shared';
import { api } from '../lib/api.js';
import { localizeAgentName, type Locale, type Translations } from '../lib/i18n.js';

interface AgentPassportModalProps {
  locale: Locale;
  t: Translations;
  roomId: string;
  activeUser: UserProfile;
  existingAgent: AgentPassportPublic | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}

const MODEL_PRESETS: Record<string, Array<{ id: string; label: string }>> = {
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

function defaultModelFor(adapter: AgentAdapterType): string {
  return MODEL_PRESETS[adapter]?.[0]?.id ?? '';
}

function defaultNameFor(adapter: AgentAdapterType, userName: string, locale: Locale): string {
  switch (adapter) {
    case 'opencode':
      return `DeepSeek Flash · ${userName}`;
    case 'openrouter':
      return `OpenRouter · ${userName}`;
    case 'openai':
      return `OpenAI · ${userName}`;
    case 'webhook':
      return `Webhook · ${userName}`;
    default:
      return locale === 'fr' ? `Agent démo · ${userName}` : `Demo Agent · ${userName}`;
  }
}

export function AgentPassportModal({
  locale,
  t,
  roomId,
  activeUser,
  existingAgent,
  onClose,
  onSaved,
}: AgentPassportModalProps) {
  const isOwner = !existingAgent || existingAgent.ownerId === activeUser.id;
  const initialAdapter: AgentAdapterType = existingAgent?.adapterType ?? 'opencode';
  const initialModel = existingAgent?.modelName ?? defaultModelFor(initialAdapter);
  const presetList = MODEL_PRESETS[initialAdapter] ?? [];
  const isInitialCustom = Boolean(initialModel && presetList.length > 0 && !presetList.some((p) => p.id === initialModel));

  const [adapterType, setAdapterType] = useState<AgentAdapterType>(initialAdapter);
  const [name, setName] = useState(
    existingAgent
      ? localizeAgentName(locale, existingAgent.id, existingAgent.name)
      : defaultNameFor(initialAdapter, activeUser.name, locale),
  );
  const [modelName, setModelName] = useState(initialModel);
  const [customModel, setCustomModel] = useState(isInitialCustom);
  const [apiKey, setApiKey] = useState('');
  const [endpointUrl, setEndpointUrl] = useState(existingAgent?.endpointDisplay ?? '');
  const [webhookSecret, setWebhookSecret] = useState('');
  const [handle, setHandle] = useState(existingAgent?.handle ?? `${activeUser.handle}-ai`);
  const [specialty, setSpecialty] = useState(
    existingAgent?.specialty ??
      (locale === 'fr' ? 'Réponses rapides et synthèses utiles' : 'Fast concise group helper'),
  );
  const [enabled, setEnabled] = useState(existingAgent?.enabled ?? true);
  const [approvalModeOverride, setApprovalModeOverride] = useState<string>(
    existingAgent?.approvalModeOverride ?? 'room_default',
  );
  const [demoLeakSimulation, setDemoLeakSimulation] = useState(existingAgent?.demoLeakSimulation ?? false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [pingResult, setPingResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isLlmProvider = adapterType === 'opencode' || adapterType === 'openrouter' || adapterType === 'openai';
  const currentPresets = MODEL_PRESETS[adapterType] ?? [];

  const handleSelectAdapter = (next: AgentAdapterType) => {
    setAdapterType(next);
    setCustomModel(false);
    setModelName(defaultModelFor(next));
    if (!existingAgent) {
      setName(defaultNameFor(next, activeUser.name, locale));
      setHandle(`${activeUser.handle}-${next === 'opencode' ? 'ds' : next}`);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!isOwner) return;
    setSaving(true);
    setError(null);
    try {
      await api.upsertAgent(roomId, {
        id: existingAgent?.id,
        ownerId: activeUser.id,
        name,
        handle,
        specialty,
        adapterType,
        enabled,
        approvalModeOverride:
          approvalModeOverride === 'room_default' ? null : (approvalModeOverride as ApprovalMode),
        endpointUrl: adapterType === 'demo' ? undefined : endpointUrl.trim() || undefined,
        modelName: isLlmProvider ? modelName.trim() || undefined : undefined,
        apiKey: isLlmProvider && apiKey.trim() ? apiKey.trim() : undefined,
        webhookSecret: adapterType === 'webhook' && webhookSecret.trim() ? webhookSecret.trim() : undefined,
        demoLeakSimulation: adapterType === 'demo' ? demoLeakSimulation : false,
      });
      await onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save agent');
    } finally {
      setSaving(false);
    }
  };

  const handlePing = async () => {
    if (!existingAgent) return;
    setPingResult(t.passportPinging);
    try {
      const res = await api.pingAgent(roomId, existingAgent.id);
      if (res.kind === 'completed') {
        setPingResult(`OK (${res.latencyMs ?? 0} ms) — ${res.result?.output ?? ''}`);
      } else if (res.kind === 'accepted_async') {
        setPingResult(`202 Accepted (${res.latencyMs ?? 0} ms)`);
      } else {
        setPingResult(res.error ?? 'Connection failed');
      }
    } catch (err) {
      setPingResult(err instanceof Error ? err.message : 'Ping failed');
    }
  };

  const handleDelete = async () => {
    if (!existingAgent || !isOwner) return;
    setSaving(true);
    try {
      await api.deleteAgent(roomId, existingAgent.id, activeUser.id);
      await onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove agent');
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="passport-modal-title"
    >
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#E8E8E2] bg-white p-6 shadow-lg">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="passport-modal-title" className="text-base font-semibold text-[#18181B]">
              {existingAgent
                ? t.passportTitleEdit(localizeAgentName(locale, existingAgent.id, existingAgent.name))
                : t.passportTitleNew}
            </h2>
            <p className="mt-1 text-xs text-[#71717A]">
              {t.passportSubtitle(existingAgent?.ownerName ?? activeUser.name)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.passportCancel}
            className="rounded-lg p-1.5 text-[#71717A] transition hover:bg-[#F5F5F0] hover:text-[#18181B]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {!isOwner && existingAgent && (
          <div className="mt-4 rounded-xl bg-[#FFFBEB] px-3.5 py-2.5 text-xs text-[#92400E]">
            {t.passportReadOnly(existingAgent.ownerName)}
          </div>
        )}

        {error && (
          <div className="mt-4 rounded-xl bg-[#FEF2F2] px-3.5 py-2.5 text-xs text-[#991B1B]">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {/* Simple 1-click provider picker */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {(
              [
                { id: 'opencode', Icon: Zap },
                { id: 'openrouter', Icon: Sparkles },
                { id: 'openai', Icon: Globe },
                { id: 'webhook', Icon: Webhook },
                { id: 'demo', Icon: Cpu },
              ] as const
            ).map(({ id, Icon }) => (
              <button
                key={id}
                type="button"
                disabled={!isOwner}
                onClick={() => handleSelectAdapter(id)}
                className={`rounded-xl border p-2.5 text-left transition ${
                  adapterType === id
                    ? 'border-[#1D4ED8] bg-[#F5F8FF]'
                    : 'border-[#E8E8E2] bg-[#FAF9F7] hover:bg-[#F1F1EC]'
                }`}
              >
                <Icon className={`h-4 w-4 ${adapterType === id ? 'text-[#1D4ED8]' : 'text-[#71717A]'}`} />
                <div className="mt-1.5 text-xs font-semibold text-[#18181B]">
                  {t.passportAdapters[id].label}
                </div>
                <div className="text-[11px] text-[#71717A]">{t.passportAdapters[id].desc}</div>
              </button>
            ))}
          </div>

          {/* Essential fields only */}
          <div>
            <label className="block text-xs font-medium text-[#52525B]" htmlFor="agent-name">
              {t.passportName}
            </label>
            <input
              id="agent-name"
              required
              disabled={!isOwner}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-[#E4E4DE] px-3 py-2 text-sm text-[#18181B] focus:border-[#1D4ED8] focus:outline-none disabled:bg-[#FAF9F7]"
            />
          </div>

          {isLlmProvider && (
            <>
              <div>
                <label className="block text-xs font-medium text-[#52525B]" htmlFor="agent-model">
                  {t.passportModel}
                </label>
                {!customModel && currentPresets.length > 0 ? (
                  <select
                    id="agent-model"
                    disabled={!isOwner}
                    value={modelName}
                    onChange={(e) => {
                      if (e.target.value === '__custom__') {
                        setCustomModel(true);
                        setModelName('');
                      } else {
                        setModelName(e.target.value);
                      }
                    }}
                    className="mt-1.5 w-full rounded-xl border border-[#E4E4DE] bg-white px-3 py-2 text-sm text-[#18181B] focus:border-[#1D4ED8] focus:outline-none"
                  >
                    {currentPresets.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label} ({m.id})
                      </option>
                    ))}
                    <option value="__custom__">{t.passportCustomModelOption}</option>
                  </select>
                ) : (
                  <input
                    id="agent-model"
                    disabled={!isOwner}
                    placeholder={t.passportCustomModelPlaceholder}
                    value={modelName}
                    onChange={(e) => setModelName(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-[#E4E4DE] px-3 py-2 font-mono text-sm text-[#18181B] focus:border-[#1D4ED8] focus:outline-none"
                  />
                )}
              </div>

              <div>
                <div className="flex items-baseline justify-between">
                  <label className="block text-xs font-medium text-[#52525B]" htmlFor="agent-apikey">
                    {t.passportApiKey}
                  </label>
                  <span className="text-[11px] text-[#A1A1AA]">{t.passportApiKeyHint}</span>
                </div>
                <input
                  id="agent-apikey"
                  type="password"
                  disabled={!isOwner}
                  placeholder={
                    existingAgent?.hasSecret
                      ? t.passportApiKeySaved
                      : adapterType === 'opencode'
                        ? 'oc_sk_...'
                        : adapterType === 'openrouter'
                          ? 'sk-or-v1-...'
                          : 'sk-...'
                  }
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[#E4E4DE] px-3 py-2 font-mono text-sm text-[#18181B] focus:border-[#1D4ED8] focus:outline-none disabled:bg-[#FAF9F7]"
                />
              </div>
            </>
          )}

          {adapterType === 'webhook' && (
            <div>
              <label className="block text-xs font-medium text-[#52525B]" htmlFor="webhook-url">
                {t.passportWebhookUrl}
              </label>
              <input
                id="webhook-url"
                type="url"
                required
                disabled={!isOwner}
                placeholder="http://localhost:8787/looby-hook"
                value={endpointUrl}
                onChange={(e) => setEndpointUrl(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-[#E4E4DE] px-3 py-2 text-sm text-[#18181B] focus:border-[#1D4ED8] focus:outline-none"
              />
            </div>
          )}

          {/* Progressive disclosure for secondary fields */}
          <div className="border-t border-[#F1F1EC] pt-3">
            <button
              type="button"
              onClick={() => setAdvancedOpen((prev) => !prev)}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#52525B] hover:text-[#18181B]"
            >
              {advancedOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
              {t.passportAdvancedToggle}
            </button>

            {advancedOpen && (
              <div className="mt-3 space-y-3 rounded-xl bg-[#F7F7F4] p-3.5">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-[#52525B]" htmlFor="agent-handle">
                      {t.passportHandle}
                    </label>
                    <input
                      id="agent-handle"
                      disabled={!isOwner}
                      value={handle}
                      onChange={(e) => setHandle(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[#E4E4DE] bg-white px-2.5 py-1.5 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#52525B]" htmlFor="agent-mode">
                      {t.passportApprovalOverride}
                    </label>
                    <select
                      id="agent-mode"
                      disabled={!isOwner}
                      value={approvalModeOverride}
                      onChange={(e) => setApprovalModeOverride(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[#E4E4DE] bg-white px-2.5 py-1.5 text-xs"
                    >
                      <option value="room_default">{t.passportFollowRoomPolicy}</option>
                      <option value="approve">{t.hubModes.approve}</option>
                      <option value="edit">{t.hubModes.edit}</option>
                      <option value="yolo">{t.hubModes.yolo}</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#52525B]" htmlFor="agent-specialty">
                    {t.passportSpecialty}
                  </label>
                  <input
                    id="agent-specialty"
                    disabled={!isOwner}
                    value={specialty}
                    onChange={(e) => setSpecialty(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#E4E4DE] bg-white px-2.5 py-1.5 text-xs"
                  />
                </div>

                {adapterType === 'openai' && (
                  <div>
                    <label className="block text-xs font-medium text-[#52525B]" htmlFor="openai-url">
                      {t.passportBaseUrl}
                    </label>
                    <input
                      id="openai-url"
                      type="url"
                      disabled={!isOwner}
                      placeholder="https://api.openai.com/v1"
                      value={endpointUrl}
                      onChange={(e) => setEndpointUrl(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[#E4E4DE] bg-white px-2.5 py-1.5 text-xs"
                    />
                  </div>
                )}

                {adapterType === 'webhook' && (
                  <div>
                    <label className="block text-xs font-medium text-[#52525B]" htmlFor="webhook-secret">
                      {t.passportWebhookSecret}
                    </label>
                    <input
                      id="webhook-secret"
                      type="password"
                      disabled={!isOwner}
                      placeholder={existingAgent?.hasSecret ? t.passportApiKeySaved : 'whsec_...'}
                      value={webhookSecret}
                      onChange={(e) => setWebhookSecret(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[#E4E4DE] bg-white px-2.5 py-1.5 font-mono text-xs"
                    />
                  </div>
                )}

                {adapterType === 'demo' && (
                  <label className="flex items-start gap-2 text-xs">
                    <input
                      type="checkbox"
                      disabled={!isOwner}
                      checked={demoLeakSimulation}
                      onChange={(e) => setDemoLeakSimulation(e.target.checked)}
                      className="mt-0.5 rounded border-[#D4D4CE]"
                    />
                    <span>
                      <strong className="font-medium text-[#18181B]">{t.passportLeakToggleTitle}</strong>
                      <span className="block text-[#71717A]">{t.passportLeakToggleDesc}</span>
                    </span>
                  </label>
                )}

                <label className="flex items-center gap-2 text-xs font-medium text-[#18181B]">
                  <input
                    type="checkbox"
                    disabled={!isOwner}
                    checked={enabled}
                    onChange={(e) => setEnabled(e.target.checked)}
                    className="rounded border-[#D4D4CE]"
                  />
                  {t.passportActiveCheckbox}
                </label>
              </div>
            )}
          </div>

          {pingResult && (
            <div className="rounded-xl bg-[#F7F7F4] px-3 py-2 text-xs text-[#27272A]">
              {pingResult}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#F1F1EC] pt-4">
            <div className="flex items-center gap-2">
              {existingAgent && (
                <button
                  type="button"
                  onClick={handlePing}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4E4DE] px-3 py-1.5 text-xs font-medium text-[#18181B] hover:bg-[#F7F7F4]"
                >
                  <Radio className="h-3.5 w-3.5 text-[#1D4ED8]" />
                  {t.passportPing}
                </button>
              )}
              {existingAgent && isOwner && (
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={saving}
                  className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#B91C1C] hover:bg-[#FEF2F2]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {t.passportRemove}
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg px-3 py-1.5 text-xs font-medium text-[#52525B] hover:bg-[#F5F5F0]"
              >
                {t.passportCancel}
              </button>
              {isOwner && (
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#1D4ED8] px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-[#1E40AF] disabled:opacity-50"
                >
                  {saving ? t.passportSaving : t.passportSave}
                </button>
              )}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
