import { useState } from 'react';
import type { AgentTaskPublic, RoomView } from '@looby/shared';
import type { Locale, Translations } from '../lib/i18n.js';
import { TokenBudgetMeter } from './TokenBudgetMeter.js';

interface HubSidebarProps {
  locale: Locale;
  t: Translations;
  wsConnected: boolean;
  room: RoomView;
  onIncreaseBudget: (delta: number) => Promise<void>;
  onOpenAgentSettings: () => void;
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
  onIncreaseBudget,
  onOpenAgentSettings,
}: HubSidebarProps) {
  const [expandedTaskId, setExpandedTaskId] = useState<string | null>(null);

  const orderedTasks = [...room.tasks].reverse();
  const activeAgentCount = room.agents.filter((a) => a.enabled).length;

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

      {/* Live Spoke Activity */}
      <section className="mt-5">
        {orderedTasks.length === 0 ? (
          <div className="space-y-2">
            <p className="text-[13px] leading-relaxed text-[#71717A]">
              {activeAgentCount === 0 ? t.hubNoAgentsState : t.hubEmptyState}
            </p>
            {activeAgentCount === 0 && (
              <button
                type="button"
                onClick={onOpenAgentSettings}
                className="text-xs font-medium text-[#1D4ED8] hover:underline"
              >
                {t.hubConfigureAgentsLink}
              </button>
            )}
          </div>
        ) : (
          <ul className="divide-y divide-[#EAEAE4]">
            {orderedTasks.map((task) => (
              <TaskRow
                key={task.taskId}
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

      {/* Group Token Budget */}
      <div className="mt-7 border-t border-[#E8E8E2] pt-6">
        <TokenBudgetMeter
          locale={locale}
          t={t}
          budget={room.tokenBudget}
          onIncreaseLimit={(delta) => void onIncreaseBudget(delta)}
        />
      </div>
    </aside>
  );
}

function TaskRow({
  t,
  task,
  expanded,
  onToggle,
}: {
  t: Translations;
  task: AgentTaskPublic;
  expanded: boolean;
  onToggle: () => void;
}) {
  const statusText = t.statusLabel(task.status, task.ownerName);
  const statusColor = STATUS_STYLE[task.status] ?? 'text-[#71717A]';
  const dotColor = STATUS_DOT[task.status] ?? 'bg-[#A1A1AA]';
  const redactedTotal = task.redactions.reduce((acc, r) => acc + r.count, 0);

  return (
    <li className="py-3 first:pt-0 last:pb-0">
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-[13px] font-medium text-[#18181B]">{task.agentName}</span>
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
