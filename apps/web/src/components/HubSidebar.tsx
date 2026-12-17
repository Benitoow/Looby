import { useState } from 'react';
import { ChevronDown, ChevronRight, Plus, RotateCcw, Settings2 } from 'lucide-react';
import type { AgentPassportPublic, AgentTaskPublic, ApprovalMode, RoomView, UserProfile } from '@looby/shared';
import { localizeAgentName, type Locale, type Translations } from '../lib/i18n.js';
import { TokenBudgetMeter } from './TokenBudgetMeter.js';

interface HubSidebarProps {
  locale: Locale;
  t: Translations;
  wsConnected: boolean;
  room: RoomView;
  activeUser: UserProfile;
  onChangeLocale: (next: Locale) => void;
  onUpdatePolicy: (patch: {
    defaultApprovalMode?: ApprovalMode;
    userId?: string;
    userApprovalMode?: ApprovalMode | null;
    tokenBudgetLimit?: number;
    resetBudget?: boolean;
    maxAgentsPerTask?: number;
  }) => Promise<void>;
  onAddAgent: () => void;
  onEditAgent: (agent: AgentPassportPublic) => void;
  onResetDemo: () => void;
}

const STATUS_STYLE: Record<string, string> = {
  queued: 'text-[#71717A]',
  running: 'text-[#1D4ED8]',
  awaiting_approval: 'text-[#B45309]',
  approved: 'text-[#0F766E]',
  yolo_approved: 'text-[#0F766E]',
  synthesized: 'text-[#0F766E]',
  blocked: 'text-[#B91C1C]',
  failed: 'text-[#B91C1C]',
  timed_out: 'text-[#B91C1C]',
};

const STATUS_DOT: Record<string, string> = {
  queued: 'bg-[#A1A1AA]',
  running: 'bg-[#1D4ED8] animate-pulse',
  awaiting_approval: 'bg-[#D97706]',
  approved: 'bg-[#0F766E]',
  yolo_approved: 'bg-[#0F766E]',
  synthesized: 'bg-[#0F766E]',
  blocked: 'bg-[#DC2626]',
  failed: 'bg-[#DC2626]',
  timed_out: 'bg-[#DC2626]',
};

export function HubSidebar({
  locale,
  t,
  wsConnected,
  room,
  activeUser,
  onChangeLocale,
  onUpdatePolicy,
  onAddAgent,
  onEditAgent,
  onResetDemo,
}: HubSidebarProps) {
  const [expandedTaskId, setExpandedTaskId] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const orderedTasks = [...room.tasks].reverse();
  const activeAgentCount = room.agents.filter((a) => a.enabled).length;
  const effectiveUserMode: ApprovalMode =
    room.userApprovalOverrides[activeUser.id] ?? room.defaultApprovalMode;

  return (
    <aside className="flex h-full flex-col overflow-y-auto border-l border-[#ECECE7] bg-[#F7F7F4] px-6 py-6">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-sm font-semibold tracking-[-0.01em] text-[#18181B]">{t.hubTitle}</h2>
        <span className="inline-flex items-center gap-1.5 text-xs text-[#71717A] tabular-nums">
          <span
            className={`h-1.5 w-1.5 rounded-full ${wsConnected ? 'bg-[#0F766E]' : 'bg-[#B45309] animate-pulse'}`}
            title={wsConnected ? 'Live' : 'Sync'}
          />
          {t.hubActiveAgents(activeAgentCount)}
        </span>
      </div>

      {/* Section 1: Live Spoke Activity */}
      <section className="mt-5">
        {orderedTasks.length === 0 ? (
          <p className="text-[13px] leading-relaxed text-[#71717A]">{t.hubEmptyState}</p>
        ) : (
          <ul className="divide-y divide-[#EAEAE4]">
            {orderedTasks.map((task) => (
              <TaskRow
                key={task.taskId}
                locale={locale}
                t={t}
                task={task}
                expanded={expandedTaskId === task.taskId}
                onToggle={() =>
                  setExpandedTaskId((prev) => (prev === task.taskId ? null : task.taskId))
                }
              />
            ))}
          </ul>
        )}
      </section>

      {/* Section 2: Group Token Budget */}
      <div className="mt-7 border-t border-[#E8E8E2] pt-6">
        <TokenBudgetMeter
          locale={locale}
          t={t}
          budget={room.tokenBudget}
          onIncreaseLimit={(delta) =>
            void onUpdatePolicy({ tokenBudgetLimit: room.tokenBudget.limitTokens + delta })
          }
        />
      </div>

      {/* Section 3: Personal Airlock Approval Mode */}
      <section className="mt-7 border-t border-[#E8E8E2] pt-6">
        <h3 className="text-xs font-semibold text-[#18181B]">{t.hubValidationTitle(activeUser.name)}</h3>
        <div className="mt-2.5 grid grid-cols-3 gap-1 rounded-xl bg-[#ECECE6] p-1">
          {(['approve', 'edit', 'yolo'] as ApprovalMode[]).map((mode) => {
            const active = effectiveUserMode === mode;
            return (
              <button
                key={mode}
                type="button"
                onClick={() => void onUpdatePolicy({ userId: activeUser.id, userApprovalMode: mode })}
                className={`rounded-lg py-1.5 text-xs font-medium transition ${
                  active
                    ? 'bg-white text-[#18181B] shadow-2xs'
                    : 'text-[#52525B] hover:text-[#18181B]'
                }`}
              >
                {t.hubModes[mode]}
              </button>
            );
          })}
        </div>
        <p className="mt-2 text-xs leading-relaxed text-[#71717A]">
          {t.hubModeDescriptions[effectiveUserMode]}
        </p>
      </section>

      {/* Section 4: Progressive Disclosure for Room Settings & Connected Agents */}
      <div className="mt-7 border-t border-[#E8E8E2] pt-5">
        <button
          type="button"
          onClick={() => setSettingsOpen((prev) => !prev)}
          aria-expanded={settingsOpen}
          className="flex w-full items-center justify-between text-xs font-medium text-[#52525B] transition hover:text-[#18181B]"
        >
          <span>{t.hubAdvancedToggle}</span>
          {settingsOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
        </button>

        {settingsOpen && (
          <div className="mt-4 space-y-5 text-xs">
            {/* Connected Agents */}
            <div>
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[#18181B]">{t.hubConnectedAgents}</span>
                <button
                  type="button"
                  onClick={onAddAgent}
                  className="inline-flex items-center gap-1 font-medium text-[#1D4ED8] hover:underline"
                >
                  <Plus className="h-3 w-3" />
                  {t.hubAddAgent}
                </button>
              </div>
              <ul className="mt-2 space-y-1.5">
                {room.agents.map((agent) => (
                  <li key={agent.id} className="flex items-center justify-between gap-2 py-1">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                            agent.enabled ? 'bg-[#0F766E]' : 'bg-[#A1A1AA]'
                          }`}
                        />
                        <span className="truncate font-medium text-[#18181B]">
                          {localizeAgentName(locale, agent.id, agent.name)}
                        </span>
                      </div>
                      <span className="block truncate pl-3 text-[11px] text-[#71717A]">
                        @{agent.handle} · {agent.adapterType}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onEditAgent(agent)}
                      aria-label={agent.name}
                      className="rounded-md p-1 text-[#71717A] hover:bg-[#EAEAE4] hover:text-[#18181B]"
                    >
                      <Settings2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            {/* Room default approval mode */}
            <div>
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[#18181B]">{t.hubRoomDefaultMode}</span>
                {room.userApprovalOverrides[activeUser.id] && (
                  <button
                    type="button"
                    onClick={() => void onUpdatePolicy({ userId: activeUser.id, userApprovalMode: null })}
                    className="text-[11px] text-[#1D4ED8] hover:underline"
                  >
                    {t.hubUseRoomDefault}
                  </button>
                )}
              </div>
              <div className="mt-1.5 grid grid-cols-3 gap-1 rounded-xl bg-[#ECECE6] p-1">
                {(['approve', 'edit', 'yolo'] as ApprovalMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => void onUpdatePolicy({ defaultApprovalMode: mode })}
                    className={`rounded-lg py-1 text-[11px] font-medium transition ${
                      room.defaultApprovalMode === mode
                        ? 'bg-white text-[#18181B]'
                        : 'text-[#52525B] hover:text-[#18181B]'
                    }`}
                  >
                    {t.hubModes[mode]}
                  </button>
                ))}
              </div>
            </div>

            {/* Dispatcher Cap & Stats */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[#18181B]">{t.hubMaxAgents}</span>
                <select
                  aria-label={t.hubMaxAgents}
                  value={room.dispatcherPolicy.maxAgentsPerTask}
                  onChange={(e) => void onUpdatePolicy({ maxAgentsPerTask: Number(e.target.value) })}
                  className="rounded-md border border-[#E2E2DC] bg-white px-2 py-0.5 text-xs font-medium text-[#18181B]"
                >
                  {[1, 2, 3, 4, 5].map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </div>
              <p className="text-[11px] text-[#71717A] tabular-nums">
                {t.hubAntiSpamSummary(
                  (room.dispatcherPolicy.cooldownMs / 1000).toFixed(0),
                  room.blockedSpamCount,
                  room.blockedLoopsCount,
                )}
              </p>
            </div>

            {/* Budget quick controls */}
            <div className="flex items-center gap-3 text-[11px]">
              <button
                type="button"
                onClick={() =>
                  void onUpdatePolicy({ tokenBudgetLimit: room.tokenBudget.limitTokens + 4000 })
                }
                className="font-medium text-[#1D4ED8] hover:underline"
              >
                {t.hubBudgetUnlock}
              </button>
              <span className="text-[#D4D4CE]">·</span>
              <button
                type="button"
                onClick={() => void onUpdatePolicy({ resetBudget: true })}
                className="font-medium text-[#52525B] hover:text-[#18181B] hover:underline"
              >
                {t.hubBudgetReset}
              </button>
            </div>

            {/* Language + Reset Demo */}
            <div className="flex items-center justify-between border-t border-[#E8E8E2] pt-3">
              <div className="flex items-center gap-1 rounded-lg bg-[#ECECE6] p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => onChangeLocale('fr')}
                  className={`rounded-md px-2 py-0.5 font-medium ${
                    locale === 'fr' ? 'bg-white text-[#18181B]' : 'text-[#52525B]'
                  }`}
                >
                  FR
                </button>
                <button
                  type="button"
                  onClick={() => onChangeLocale('en')}
                  className={`rounded-md px-2 py-0.5 font-medium ${
                    locale === 'en' ? 'bg-white text-[#18181B]' : 'text-[#52525B]'
                  }`}
                >
                  EN
                </button>
              </div>

              <button
                type="button"
                onClick={onResetDemo}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#52525B] hover:text-[#18181B]"
              >
                <RotateCcw className="h-3 w-3" />
                {t.hubResetDemo}
              </button>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}

function TaskRow({
  locale,
  t,
  task,
  expanded,
  onToggle,
}: {
  locale: Locale;
  t: Translations;
  task: AgentTaskPublic;
  expanded: boolean;
  onToggle: () => void;
}) {
  const statusText = t.statusLabel(task.status, task.ownerName);
  const statusColor = STATUS_STYLE[task.status] ?? 'text-[#71717A]';
  const dotColor = STATUS_DOT[task.status] ?? 'bg-[#A1A1AA]';
  const displayName = localizeAgentName(locale, task.agentId, task.agentName);
  const redactedTotal = task.redactions.reduce((acc, r) => acc + r.count, 0);

  return (
    <li className="py-3 first:pt-0 last:pb-0">
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-[13px] font-medium text-[#18181B]">{displayName}</span>
        <span className={`inline-flex shrink-0 items-center gap-1.5 text-xs font-medium ${statusColor}`}>
          <span className={`h-1.5 w-1.5 rounded-full ${dotColor}`} />
          {statusText}
        </span>
      </div>

      <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#71717A] tabular-nums">
        <span>
          {task.tokensUsed} tok
          {task.latencyMs !== undefined ? ` · ${task.latencyMs} ms` : ''}
          {redactedTotal > 0 ? ` · ${t.hubRedactedCount(redactedTotal)}` : ''}
        </span>
        <button
          type="button"
          onClick={onToggle}
          className="font-medium text-[#52525B] hover:text-[#1D4ED8]"
        >
          {expanded ? t.hubHideJson : t.hubInspectJson}
        </button>
      </div>

      {task.errorMessage && <p className="mt-1 text-[11px] text-[#B91C1C]">{task.errorMessage}</p>}

      {expanded && (
        <pre className="mt-2.5 max-h-44 overflow-auto rounded-xl border border-[#E6E6DF] bg-white p-2.5 font-mono text-[10px] leading-relaxed text-[#27272A]">
          {JSON.stringify(
            {
              protocol_version: 'looby.v1',
              task_id: task.taskId,
              status: task.status,
              risk_level: task.riskLevel,
              approval_mode: task.approvalModeApplied,
              context_slice: task.contextSlice,
              expected_output: task.expectedOutput,
            },
            null,
            2,
          )}
        </pre>
      )}
    </li>
  );
}
