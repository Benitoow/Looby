import { useState, type FormEvent } from 'react';
import { X, Cpu, Globe, Webhook, Trash2, Radio } from 'lucide-react';
import type { AgentAdapterType, AgentPassportPublic, ApprovalMode, UserProfile } from '@looby/shared';
import { api } from '../lib/api.js';

interface AgentPassportModalProps {
  roomId: string;
  activeUser: UserProfile;
  existingAgent: AgentPassportPublic | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}

export function AgentPassportModal({
  roomId,
  activeUser,
  existingAgent,
  onClose,
  onSaved,
}: AgentPassportModalProps) {
  const isOwner = !existingAgent || existingAgent.ownerId === activeUser.id;
  const [name, setName] = useState(existingAgent?.name ?? `${activeUser.name}'s Assistant`);
  const [handle, setHandle] = useState(existingAgent?.handle ?? `${activeUser.handle}-helper`);
  const [specialty, setSpecialty] = useState(
    existingAgent?.specialty ?? 'Research synthesis and concise action items',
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
      setError(err instanceof Error ? err.message : 'Failed to save Agent Passport');
    } finally {
      setSaving(false);
    }
  };

  const handlePing = async () => {
    if (!existingAgent) return;
    setPingResult('Pinging adapter...');
    try {
      const res = await api.pingAgent(roomId, existingAgent.id);
      if (res.kind === 'completed') {
        setPingResult(`Connected (${res.latencyMs ?? 0}ms): ${res.result?.output ?? 'OK'}`);
      } else if (res.kind === 'accepted_async') {
        setPingResult(`Accepted async callback (${res.latencyMs ?? 0}ms)`);
      } else {
        setPingResult(`Error: ${res.error ?? 'Connection failed'}`);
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="passport-modal-title"
    >
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-[#E2E2DC] bg-white p-5 shadow-xl">
        <div className="flex items-start justify-between gap-3 border-b border-[#EFEFEA] pb-3">
          <div>
            <h2 id="passport-modal-title" className="text-base font-bold text-[#181A1F]">
              {existingAgent ? `Agent Passport — ${existingAgent.name}` : 'Connect Your Agent (BYOA)'}
            </h2>
            <p className="mt-0.5 text-xs text-[#5E6472]">
              Owner: <strong>{existingAgent?.ownerName ?? activeUser.name}</strong> · Agents receive scoped context only and pass through your Airlock.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-[#5E6472] hover:bg-[#EFEFEA] hover:text-[#181A1F]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {!isOwner && (
          <div className="mt-3 rounded-lg border border-[#F59E0B]/40 bg-[#FFFBEB] px-3 py-2 text-xs text-[#92400E]">
            Viewing read-only: switch persona in the header to <strong>{existingAgent?.ownerName}</strong> to modify or delete this agent.
          </div>
        )}

        {error && (
          <div className="mt-3 rounded-lg border border-[#B91C1C]/30 bg-[#FEE2E2] px-3 py-2 text-xs text-[#991B1B]">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: 'demo', label: 'Built-in Demo', desc: 'Zero API key', Icon: Cpu },
                { id: 'openai', label: 'OpenAI-Compat', desc: 'OpenAI / Ollama', Icon: Globe },
                { id: 'webhook', label: 'JSON Webhook', desc: 'Hermes / OpenClaw', Icon: Webhook },
              ] as const
            ).map(({ id, label, desc, Icon }) => (
              <button
                key={id}
                type="button"
                disabled={!isOwner}
                onClick={() => setAdapterType(id)}
                className={`rounded-xl border p-2.5 text-left transition ${
                  adapterType === id
                    ? 'border-[#1D4ED8] bg-[#DBEAFE]/35'
                    : 'border-[#E2E2DC] bg-[#F7F7F5] hover:bg-[#EFEFEA]'
                }`}
              >
                <Icon className={`h-4 w-4 ${adapterType === id ? 'text-[#1D4ED8]' : 'text-[#5E6472]'}`} />
                <div className="mt-1.5 text-xs font-semibold text-[#181A1F]">{label}</div>
                <div className="text-[11px] text-[#5E6472]">{desc}</div>
              </button>
            ))}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[#181A1F]" htmlFor="agent-name">
                Agent display name
              </label>
              <input
                id="agent-name"
                required
                disabled={!isOwner}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#E2E2DC] px-3 py-1.5 text-sm focus:border-[#1D4ED8] focus:outline-none disabled:bg-[#F7F7F5]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#181A1F]" htmlFor="agent-handle">
                Mention handle (@handle)
              </label>
              <input
                id="agent-handle"
                required
                disabled={!isOwner}
                value={handle}
                onChange={(e) => setHandle(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#E2E2DC] px-3 py-1.5 font-mono text-sm focus:border-[#1D4ED8] focus:outline-none disabled:bg-[#F7F7F5]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#181A1F]" htmlFor="agent-specialty">
              Specialty / role in group
            </label>
            <input
              id="agent-specialty"
              required
              disabled={!isOwner}
              value={specialty}
              onChange={(e) => setSpecialty(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#E2E2DC] px-3 py-1.5 text-sm focus:border-[#1D4ED8] focus:outline-none disabled:bg-[#F7F7F5]"
            />
          </div>

          {adapterType === 'demo' && (
            <label className="flex items-start gap-2 rounded-lg border border-[#E2E2DC] bg-[#F7F7F5] p-3 text-xs">
              <input
                type="checkbox"
                disabled={!isOwner}
                checked={demoLeakSimulation}
                onChange={(e) => setDemoLeakSimulation(e.target.checked)}
                className="mt-0.5 rounded border-[#E2E2DC]"
              />
              <span>
                <strong className="text-[#181A1F]">Always simulate secret/PII leak</strong>
                <span className="block text-[#5E6472]">
                  When enabled, this mock agent intentionally includes a test API key, email, and local path so you can inspect the Airlock scrubber on every prompt.
                </span>
              </span>
            </label>
          )}

          {adapterType === 'openai' && (
            <div className="space-y-3 rounded-xl border border-[#E2E2DC] bg-[#F7F7F5] p-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-[#181A1F]" htmlFor="openai-url">
                    Base URL
                  </label>
                  <input
                    id="openai-url"
                    type="url"
                    disabled={!isOwner}
                    placeholder="https://api.openai.com/v1"
                    value={endpointUrl}
                    onChange={(e) => setEndpointUrl(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#E2E2DC] bg-white px-2.5 py-1.5 text-xs focus:border-[#1D4ED8] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#181A1F]" htmlFor="openai-model">
                    Model
                  </label>
                  <input
                    id="openai-model"
                    disabled={!isOwner}
                    placeholder="gpt-4o-mini or llama3.2"
                    value={modelName}
                    onChange={(e) => setModelName(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#E2E2DC] bg-white px-2.5 py-1.5 text-xs focus:border-[#1D4ED8] focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#181A1F]" htmlFor="openai-key">
                  API Key (stored server-side only, optional for local Ollama)
                </label>
                <input
                  id="openai-key"
                  type="password"
                  disabled={!isOwner}
                  placeholder={existingAgent?.hasSecret ? '•••••••• (saved on server)' : 'sk-...'}
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#E2E2DC] bg-white px-2.5 py-1.5 font-mono text-xs focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>
            </div>
          )}

          {adapterType === 'webhook' && (
            <div className="space-y-3 rounded-xl border border-[#E2E2DC] bg-[#F7F7F5] p-3">
              <div>
                <label className="block text-xs font-medium text-[#181A1F]" htmlFor="webhook-url">
                  Webhook Endpoint URL (sync 200 JSON or async 202 + callback)
                </label>
                <input
                  id="webhook-url"
                  type="url"
                  required
                  disabled={!isOwner}
                  placeholder="http://localhost:8787/looby-hook"
                  value={endpointUrl}
                  onChange={(e) => setEndpointUrl(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#E2E2DC] bg-white px-2.5 py-1.5 text-xs focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#181A1F]" htmlFor="webhook-secret">
                  Optional HMAC Signing Secret (`X-Looby-Signature`)
                </label>
                <input
                  id="webhook-secret"
                  type="password"
                  disabled={!isOwner}
                  placeholder={existingAgent?.hasSecret ? '•••••••• (saved on server)' : 'whsec_...'}
                  value={webhookSecret}
                  onChange={(e) => setWebhookSecret(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#E2E2DC] bg-white px-2.5 py-1.5 font-mono text-xs focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>
              <pre className="overflow-x-auto rounded-md border border-[#E2E2DC] bg-white p-2 font-mono text-[10px] text-[#5E6472]">
{`POST -> { "protocol_version": "looby.v1", "task_id", "speaking_token", "context_slice" }
200  <- { "protocol_version": "looby.v1", "task_id", "speaking_token", "status": "completed", "output": "..." }`}
              </pre>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[#181A1F]" htmlFor="agent-mode">
                Airlock approval override
              </label>
              <select
                id="agent-mode"
                disabled={!isOwner}
                value={approvalModeOverride}
                onChange={(e) => setApprovalModeOverride(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#E2E2DC] bg-white px-2.5 py-1.5 text-xs font-medium focus:border-[#1D4ED8] focus:outline-none"
              >
                <option value="room_default">Follow room / user policy</option>
                <option value="approve">Approve (1-click review)</option>
                <option value="edit">Edit (modify before sending)</option>
                <option value="yolo">YOLO (auto-send low risk)</option>
              </select>
            </div>

            <label className="flex items-center gap-2 pt-5 text-xs font-medium text-[#181A1F]">
              <input
                type="checkbox"
                disabled={!isOwner}
                checked={enabled}
                onChange={(e) => setEnabled(e.target.checked)}
                className="rounded border-[#E2E2DC]"
              />
              Active in room dispatches
            </label>
          </div>

          {pingResult && (
            <div className="rounded-lg border border-[#E2E2DC] bg-[#F7F7F5] px-3 py-2 text-xs text-[#181A1F]">
              {pingResult}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EFEFEA] pt-3">
            <div className="flex items-center gap-2">
              {existingAgent && (
                <button
                  type="button"
                  onClick={handlePing}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E2DC] bg-white px-3 py-1.5 text-xs font-semibold text-[#181A1F] hover:bg-[#EFEFEA]"
                >
                  <Radio className="h-3.5 w-3.5 text-[#1D4ED8]" />
                  Test Ping
                </button>
              )}
              {existingAgent && isOwner && (
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={saving}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#FCA5A5] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#B91C1C] hover:bg-[#FEE2E2]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-[#E2E2DC] px-3 py-1.5 text-xs font-semibold text-[#5E6472] hover:bg-[#EFEFEA]"
              >
                Cancel
              </button>
              {isOwner && (
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#1D4ED8] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-50"
                >
                  {saving ? 'Saving...' : 'Save Passport'}
                </button>
              )}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
