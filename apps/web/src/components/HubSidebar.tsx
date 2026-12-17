import { useState } from 'react';
import {
  Activity,
  Bot,
  ChevronDown,
  ChevronRight,
  Plus,
  Settings2,
  Shield,
  SlidersHorizontal,
} from 'lucide-react';
import type { AgentPassportPublic, AgentTaskPublic, ApprovalMode, RoomView, UserProfile } from '@looby/shared';
import { TokenBudgetMeter } from './TokenBudgetMeter.js';

interface HubSidebarProps {
  room: RoomView;
  activeUser: UserProfile;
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
}

const STATUS_BADGE: Record<string, { label: string; className: string }> = {
  queued: { label: 'Queued', className: 'bg-[#EFEFEA] text-[#5E6472]' },
  running: { label: 'Running', className: 'bg-[#DBEAFE] text-[#1D4ED8]' },
  awaiting_approval: { label: 'Awaiting Airlock', className: 'bg-[#FEF3C7] text-[#B45309]' },
  approved: { label: 'Approved', className: 'bg-[#CCFBF1] text-[#0F766E]' },
  yolo_approved: { label: 'YOLO Auto', className: 'bg-[#CCFBF1] text-[#0F766E]' },
  synthesized: { label: 'Synthesized', className: 'bg-[#CCFBF1] text-[#0F766E]' },
  blocked: { label: 'Blocked', className: 'bg-[#FEE2E2] text-[#B91C1C]' },
  failed: { label: 'Failed', className: 'bg-[#FEE2E2] text-[#B91C1C]' },
  timed_out: { label: 'Timed Out', className: 'bg-[#FEE2E2] text-[#B91C1C]' },
};

export function HubSidebar({
  room,
  activeUser,
  onUpdatePolicy,
  onAddAgent,
  onEditAgent,
}: HubSidebarProps) {
  const [expandedTaskId, setExpandedTaskId] = useState<string | null>(null);
  const orderedTasks = [...room.tasks].reverse();
  const userOverride = room.userApprovalOverrides[activeUser.id] ?? null;

  return (
    <aside className="flex h-full flex-col gap-3.5 overflow-y-auto border-l border-[#E2E2DC] bg-[#F7F7F5] p-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-[#1D4ED8]" />
          <h2 className="text-sm font-bold text-[#181A1F]">The Hub</h2>
        </div>
        <span className="rounded-md bg-white px-2 py-0.5 text-[11px] font-medium text-[#5E6472] ring-1 ring-[#E2E2DC] tabular-nums">
          {room.agents.filter((a) => a.enabled).length} spokes active
        </span>
      </div>

      <TokenBudgetMeter
        budget={room.tokenBudget}
        onIncreaseLimit={(delta) =>
          void onUpdatePolicy({ tokenBudgetLimit: room.tokenBudget.limitTokens + delta })
        }
        onResetBudget={() => void onUpdatePolicy({ resetBudget: true })}
      />

      <section className="rounded-xl border border-[#E2E2DC] bg-white p-3.5">
        <div className="flex items-center gap-1.5">
          <Shield className="h-3.5 w-3.5 text-[#0F766E]" />
          <h3 className="text-xs font-semibold text-[#181A1F]">Airlock approval policy</h3>
        </div>

        <div className="mt-2.5 space-y-2.5">
          <div>
            <span className="block text-[11px] text-[#5E6472]">Room default</span>
            <div className="mt-1 grid grid-cols-3 gap-1 rounded-lg bg-[#F7F7F5] p-1">
              {(['approve', 'edit', 'yolo'] as ApprovalMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => void onUpdatePolicy({ defaultApprovalMode: mode })}
                  className={`rounded-md py-1 text-xs font-semibold capitalize transition ${
                    room.defaultApprovalMode === mode
                      ? 'bg-white text-[#181A1F] shadow-2xs ring-1 ring-[#E2E2DC]'
                      : 'text-[#5E6472] hover:text-[#181A1F]'
                  }`}
                >
                  {mode === 'yolo' ? 'YOLO' : mode}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between text-[11px] text-[#5E6472]">
              <span>Override for {activeUser.name}</span>
              {userOverride && (
                <button
                  type="button"
                  onClick={() => void onUpdatePolicy({ userId: activeUser.id, userApprovalMode: null })}
                  className="text-[#1D4ED8] hover:underline"
                >
                  Use room default
                </button>
              )}
            </div>
            <div className="mt-1 grid grid-cols-3 gap-1 rounded-lg bg-[#F7F7F5] p-1">
              {(['approve', 'edit', 'yolo'] as ApprovalMode[]).map((mode) => {
                const active = userOverride === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => void onUpdatePolicy({ userId: activeUser.id, userApprovalMode: mode })}
                    className={`rounded-md py-1 text-xs font-semibold capitalize transition ${
                      active
                        ? 'bg-[#1D4ED8] text-white shadow-2xs'
                        : 'text-[#5E6472] hover:text-[#181A1F]'
                    }`}
                  >
                    {mode === 'yolo' ? 'YOLO' : mode}
                  </button>
                );
              })}
            </div>
            <p className="mt-1.5 text-[11px] leading-snug text-[#5E6472]">
              YOLO auto-approves low-risk clean outputs only; high-risk or secret-flagged replies automatically fall back to Approve.
            </p>
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-[#E2E2DC] bg-white p-3.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <SlidersHorizontal className="h-3.5 w-3.5 text-[#1D4ED8]" />
            <h3 className="text-xs font-semibold text-[#181A1F]">Dispatcher guardrails</h3>
          </div>
          <label className="flex items-center gap-1 text-[11px] text-[#5E6472]">
            Cap:
            <select
              aria-label="Max agents per task"
              value={room.dispatcherPolicy.maxAgentsPerTask}
              onChange={(e) => void onUpdatePolicy({ maxAgentsPerTask: Number(e.target.value) })}
              className="rounded border border-[#E2E2DC] bg-[#F7F7F5] px-1 py-0.5 text-[11px] font-semibold text-[#181A1F]"
            >
              {[1, 2, 3, 4, 5].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="mt-2 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-lg bg-[#F7F7F5] px-2 py-1.5">
            <div className="font-mono text-xs font-semibold text-[#181A1F] tabular-nums">
              {(room.dispatcherPolicy.cooldownMs / 1000).toFixed(1)}s
            </div>
            <div className="text-[10px] text-[#5E6472]">Cooldown</div>
          </div>
          <div className="rounded-lg bg-[#F7F7F5] px-2 py-1.5">
            <div className="font-mono text-xs font-semibold text-[#181A1F] tabular-nums">
              {room.blockedSpamCount}
            </div>
            <div className="text-[10px] text-[#5E6472]">Spam blocked</div>
          </div>
          <div className="rounded-lg bg-[#F7F7F5] px-2 py-1.5">
            <div className="font-mono text-xs font-semibold text-[#181A1F] tabular-nums">
              {room.blockedLoopsCount}
            </div>
            <div className="text-[10px] text-[#5E6472]">Loops stopped</div>
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-[#E2E2DC] bg-white p-3.5">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold text-[#181A1F]">Spoke activity</h3>
          <span className="font-mono text-[11px] text-[#5E6472] tabular-nums">{orderedTasks.length} total</span>
        </div>

        {orderedTasks.length === 0 ? (
          <p className="mt-2.5 text-xs leading-relaxed text-[#5E6472]">
            Quiet right now. Invoke <code className="rounded bg-[#EFEFEA] px-1 text-[#181A1F]">@looby</code> in the thread to dispatch tasks in parallel.
          </p>
        ) : (
          <ul className="mt-2.5 space-y-2">
            {orderedTasks.map((task) => (
              <TaskCard
                key={task.taskId}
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

      <section className="rounded-xl border border-[#E2E2DC] bg-white p-3.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <Bot className="h-3.5 w-3.5 text-[#1D4ED8]" />
            <h3 className="text-xs font-semibold text-[#181A1F]">Connected Passports</h3>
          </div>
          <button
            type="button"
            onClick={onAddAgent}
            className="inline-flex items-center gap-1 rounded-md bg-[#F7F7F5] px-2 py-1 text-[11px] font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE]/50"
          >
            <Plus className="h-3 w-3" />
            Add
          </button>
        </div>

        <ul className="mt-2.5 space-y-1.5">
          {room.agents.map((agent) => (
            <li
              key={agent.id}
              className="flex items-center justify-between gap-2 rounded-lg border border-[#EFEFEA] bg-[#FAFAF8] px-2.5 py-2"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span
                    className={`h-2 w-2 shrink-0 rounded-full ${agent.enabled ? 'bg-[#0F766E]' : 'bg-[#9CA3AF]'}`}
                  />
                  <span className="truncate text-xs font-semibold text-[#181A1F]">{agent.name}</span>
                </div>
                <div className="mt-0.5 truncate text-[11px] text-[#5E6472]">
                  @{agent.handle} · {agent.adapterType} · {agent.ownerName}
                </div>
              </div>
              <button
                type="button"
                onClick={() => onEditAgent(agent)}
                title={`Configure ${agent.name}`}
                className="rounded-md p-1 text-[#5E6472] hover:bg-[#EFEFEA] hover:text-[#181A1F]"
              >
                <Settings2 className="h-3.5 w-3.5" />
              </button>
            </li>
          ))}
        </ul>
      </section>
    </aside>
  );
}

function TaskCard({
  task,
  expanded,
  onToggle,
}: {
  task: AgentTaskPublic;
  expanded: boolean;
  onToggle: () => void;
}) {
  const badge = STATUS_BADGE[task.status] ?? {
    label: task.status,
    className: 'bg-[#EFEFEA] text-[#5E6472]',
  };
  const statusLabel =
    task.status === 'awaiting_approval' ? `Awaiting ${task.ownerName}'s Airlock` : badge.label;

  return (
    <li className="rounded-lg border border-[#E2E2DC] bg-[#FAFAF8] p-2.5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-xs font-semibold text-[#181A1F]">{task.agentName}</p>
          <p className="mt-0.5 text-[11px] text-[#5E6472] tabular-nums">
            Owner: {task.ownerName} · {task.tokensUsed} tok
            {task.latencyMs !== undefined ? ` · ${task.latencyMs}ms` : ''}
          </p>
        </div>
        <span className={`shrink-0 rounded-md px-2 py-0.5 text-[11px] font-semibold ${badge.className}`}>
          {statusLabel}
        </span>
      </div>

      {task.errorMessage && (
        <p className="mt-1.5 text-[11px] text-[#B91C1C]">{task.errorMessage}</p>
      )}

      {task.redactions.length > 0 && (
        <p className="mt-1 text-[11px] text-[#B45309]">
          Airlock redacted {task.redactions.reduce((acc, r) => acc + r.count, 0)} item(s)
        </p>
      )}

      <button
        type="button"
        onClick={onToggle}
        className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-[#1D4ED8] hover:underline"
      >
        {expanded ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
        Inspect JSON envelope
      </button>

      {expanded && (
        <pre className="mt-2 max-h-44 overflow-auto rounded-md border border-[#E2E2DC] bg-white p-2 font-mono text-[10px] leading-relaxed text-[#181A1F]">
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
