import { useState, type FormEvent } from 'react';
import { Cpu, Globe, Radio, Trash2, Webhook, X } from 'lucide-react';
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
  const initialName = existingAgent
    ? localizeAgentName(locale, existingAgent.id, existingAgent.name)
    : locale === 'fr'
      ? `Assistant de ${activeUser.name}`
      : `${activeUser.name}'s Assistant`;

  const [name, setName] = useState(initialName);
  const [handle, setHandle] = useState(existingAgent?.handle ?? `${activeUser.handle}-helper`);
  const [specialty, setSpecialty] = useState(
    existingAgent?.specialty ??
      (locale === 'fr'
        ? 'Synthèse rapide et points d’action'
        : 'Research synthesis and concise action items'),
  );
  const [adapterType, setAdapterType] = useState<AgentAdapterType>(existingAgent?.adapterType ?? 'demo');
  const [enabled, setEnabled] = useState(existingAgent?.enabled ?? true);
  const [approvalModeOverride, setApprovalModeOverride] = useState<string>(
    existingAgent?.approvalModeOverride ?? 'room_default',
  );
  const [endpointUrl, setEndpointUrl] = useState(existingAgent?.endpointDisplay ?? '');
  const [modelName, setModelName] = useState(existingAgent?.modelName ?? 'gpt-4o-mini');
  const [apiKey, setApiKey] = useState('');
  const [webhookSecret, setWebhookSecret] = useState('');
  const [demoLeakSimulation, setDemoLeakSimulation] = useState(
    existingAgent?.demoLeakSimulation ?? false,
  );
  const [saving, setSaving] = useState(false);
  const [pingResult, setPingResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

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
        modelName: adapterType === 'openai' ? modelName.trim() || undefined : undefined,
        apiKey: adapterType === 'openai' && apiKey.trim() ? apiKey.trim() : undefined,
        webhookSecret:
          adapterType === 'webhook' && webhookSecret.trim() ? webhookSecret.trim() : undefined,
        demoLeakSimulation: adapterType === 'demo' ? demoLeakSimulation : false,
      });
      await onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save Agent Passport');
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
            <p className="mt-1 text-xs leading-relaxed text-[#71717A]">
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
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: 'demo', Icon: Cpu },
                { id: 'openai', Icon: Globe },
                { id: 'webhook', Icon: Webhook },
              ] as const
            ).map(({ id, Icon }) => (
              <button
                key={id}
                type="button"
                disabled={!isOwner}
                onClick={() => setAdapterType(id)}
                className={`rounded-xl border p-3 text-left transition ${
                  adapterType === id
                    ? 'border-[#1D4ED8] bg-[#F5F8FF]'
                    : 'border-[#E8E8E2] bg-[#FAF9F7] hover:bg-[#F1F1EC]'
                }`}
              >
                <Icon className={`h-4 w-4 ${adapterType === id ? 'text-[#1D4ED8]' : 'text-[#71717A]'}`} />
                <div className="mt-2 text-xs font-semibold text-[#18181B]">
                  {t.passportAdapters[id].label}
                </div>
                <div className="text-[11px] text-[#71717A]">{t.passportAdapters[id].desc}</div>
              </button>
            ))}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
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

            <div>
              <label className="block text-xs font-medium text-[#52525B]" htmlFor="agent-handle">
                {t.passportHandle}
              </label>
              <input
                id="agent-handle"
                required
                disabled={!isOwner}
                value={handle}
                onChange={(e) => setHandle(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-[#E4E4DE] px-3 py-2 font-mono text-sm text-[#18181B] focus:border-[#1D4ED8] focus:outline-none disabled:bg-[#FAF9F7]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#52525B]" htmlFor="agent-specialty">
              {t.passportSpecialty}
            </label>
            <input
              id="agent-specialty"
              required
              disabled={!isOwner}
              value={specialty}
              onChange={(e) => setSpecialty(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-[#E4E4DE] px-3 py-2 text-sm text-[#18181B] focus:border-[#1D4ED8] focus:outline-none disabled:bg-[#FAF9F7]"
            />
          </div>

          {adapterType === 'demo' && (
            <label className="flex items-start gap-2.5 rounded-xl bg-[#F7F7F4] p-3 text-xs">
              <input
                type="checkbox"
                disabled={!isOwner}
                checked={demoLeakSimulation}
                onChange={(e) => setDemoLeakSimulation(e.target.checked)}
                className="mt-0.5 rounded border-[#D4D4CE]"
              />
              <span>
                <strong className="font-medium text-[#18181B]">{t.passportLeakToggleTitle}</strong>
                <span className="mt-0.5 block text-[#71717A]">{t.passportLeakToggleDesc}</span>
              </span>
            </label>
          )}

          {adapterType === 'openai' && (
            <div className="space-y-3 rounded-xl bg-[#F7F7F4] p-3.5">
              <div className="grid gap-3 sm:grid-cols-2">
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
                    className="mt-1 w-full rounded-lg border border-[#E4E4DE] bg-white px-2.5 py-1.5 text-xs focus:border-[#1D4ED8] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#52525B]" htmlFor="openai-model">
                    {t.passportModel}
                  </label>
                  <input
                    id="openai-model"
                    disabled={!isOwner}
                    placeholder="gpt-4o-mini"
                    value={modelName}
                    onChange={(e) => setModelName(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#E4E4DE] bg-white px-2.5 py-1.5 text-xs focus:border-[#1D4ED8] focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#52525B]" htmlFor="openai-key">
                  {t.passportApiKey}
                </label>
                <input
                  id="openai-key"
                  type="password"
                  disabled={!isOwner}
                  placeholder={existingAgent?.hasSecret ? t.passportApiKeySaved : 'sk-...'}
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#E4E4DE] bg-white px-2.5 py-1.5 font-mono text-xs focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>
            </div>
          )}

          {adapterType === 'webhook' && (
            <div className="space-y-3 rounded-xl bg-[#F7F7F4] p-3.5">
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
                  className="mt-1 w-full rounded-lg border border-[#E4E4DE] bg-white px-2.5 py-1.5 text-xs focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>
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
                  className="mt-1 w-full rounded-lg border border-[#E4E4DE] bg-white px-2.5 py-1.5 font-mono text-xs focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>
              <pre className="overflow-x-auto rounded-lg border border-[#E4E4DE] bg-white p-2 font-mono text-[10px] text-[#52525B]">
{`POST -> { "protocol_version": "looby.v1", "task_id", "speaking_token", "context_slice" }
200  <- { "protocol_version": "looby.v1", "task_id", "speaking_token", "status": "completed", "output" }`}
              </pre>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[#52525B]" htmlFor="agent-mode">
                {t.passportApprovalOverride}
              </label>
              <select
                id="agent-mode"
                disabled={!isOwner}
                value={approvalModeOverride}
                onChange={(e) => setApprovalModeOverride(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-[#E4E4DE] bg-white px-2.5 py-2 text-xs font-medium text-[#18181B] focus:border-[#1D4ED8] focus:outline-none"
              >
                <option value="room_default">{t.passportFollowRoomPolicy}</option>
                <option value="approve">{t.hubModes.approve}</option>
                <option value="edit">{t.hubModes.edit}</option>
                <option value="yolo">{t.hubModes.yolo}</option>
              </select>
            </div>

            <label className="flex items-center gap-2 pt-6 text-xs font-medium text-[#18181B]">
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
