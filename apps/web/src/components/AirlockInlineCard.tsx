import { useEffect, useMemo, useState } from 'react';
import { Check, Lock, ShieldAlert, X, Pencil } from 'lucide-react';
import { sanitizeOutputs, type AgentTaskPublic } from '@looby/shared';

interface AirlockInlineCardProps {
  task: AgentTaskPublic;
  onDecide: (taskId: string, decision: 'approve' | 'edit' | 'block', editedText?: string) => Promise<void>;
}

export function AirlockInlineCard({ task, onDecide }: AirlockInlineCardProps) {
  const isEditMode = task.approvalModeApplied === 'edit';
  const [editing, setEditing] = useState(isEditMode);
  const [draftText, setDraftText] = useState(task.sanitizedOutput ?? '');
  const [dirty, setDirty] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!dirty && task.sanitizedOutput !== undefined) {
      setDraftText(task.sanitizedOutput);
    }
  }, [task.sanitizedOutput, dirty]);

  const livePreviewSanitized = useMemo(() => sanitizeOutputs(draftText), [draftText]);

  const handleAction = async (decision: 'approve' | 'edit' | 'block') => {
    setSubmitting(true);
    try {
      await onDecide(task.taskId, decision, decision === 'edit' ? draftText : undefined);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      data-testid={`airlock-card-${task.taskId}`}
      className="rounded-xl border border-[#F59E0B]/50 bg-[#FFFBEB] p-4 shadow-xs"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#FEF3C7] text-[#B45309]">
            <Lock className="h-4 w-4" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-semibold text-[#181A1F]">
                Private Airlock Check — {task.agentName}
              </h3>
              <span className="rounded-md bg-white px-2 py-0.5 text-xs font-medium text-[#B45309] ring-1 ring-[#F59E0B]/30">
                Mode: {task.approvalModeApplied.toUpperCase()}
              </span>
              <span className="rounded-md bg-white px-2 py-0.5 text-xs text-[#5E6472] ring-1 ring-[#E2E2DC]">
                Only visible to {task.ownerName}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-[#5E6472]">
              Review sanitized output before Looby merges it into the shared room thread.
            </p>
          </div>
        </div>

        <span className="font-mono text-[11px] text-[#5E6472] tabular-nums">{task.taskId}</span>
      </div>

      {task.downgradedFromYolo && task.downgradeReason && (
        <div className="mt-3 flex items-start gap-2 rounded-lg border border-[#B91C1C]/25 bg-[#FEE2E2] px-3 py-2 text-xs text-[#991B1B]">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{task.downgradeReason}</span>
        </div>
      )}

      {task.redactions.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-medium text-[#92400E]">Airlock masked:</span>
          {task.redactions.map((item) => (
            <span
              key={item.category}
              className="rounded-md bg-[#FEF3C7] px-2 py-0.5 text-xs font-medium text-[#92400E] ring-1 ring-[#F59E0B]/30"
            >
              {item.label} ×{item.count}
            </span>
          ))}
        </div>
      )}

      <div className="mt-3">
        {editing ? (
          <div className="space-y-2">
            <label className="sr-only" htmlFor={`airlock-edit-${task.taskId}`}>
              Edit sanitized response
            </label>
            <textarea
              id={`airlock-edit-${task.taskId}`}
              rows={3}
              value={draftText}
              onChange={(e) => {
                setDirty(true);
                setDraftText(e.target.value);
              }}
              className="w-full rounded-lg border border-[#D97706]/40 bg-white px-3 py-2 text-sm text-[#181A1F] focus:border-[#1D4ED8] focus:outline-none"
            />
            {livePreviewSanitized.totalRedacted > 0 && (
              <p className="text-xs text-[#B45309]">
                Live check: {livePreviewSanitized.totalRedacted} sensitive pattern(s) detected in your edit — they will be masked automatically on send.
              </p>
            )}
          </div>
        ) : (
          <div className="rounded-lg border border-[#E2E2DC] bg-white px-3.5 py-2.5 text-sm leading-relaxed text-[#181A1F]">
            {task.sanitizedOutput}
          </div>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs text-[#5E6472] tabular-nums">
          Context slice: {task.contextSlice.recent_messages.length} human message(s) · {task.tokensUsed} tokens
        </span>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={submitting}
            onClick={() => handleAction('block')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#FCA5A5] bg-white px-3 py-1.5 text-xs font-semibold text-[#B91C1C] transition hover:bg-[#FEE2E2] disabled:opacity-50"
          >
            <X className="h-3.5 w-3.5" />
            Block
          </button>

          {!editing && (
            <button
              type="button"
              disabled={submitting}
              onClick={() => {
                setDraftText((prev) => prev || task.sanitizedOutput || '');
                setEditing(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E2DC] bg-white px-3 py-1.5 text-xs font-semibold text-[#181A1F] transition hover:bg-[#EFEFEA] disabled:opacity-50"
            >
              <Pencil className="h-3.5 w-3.5" />
              Edit draft
            </button>
          )}

          <button
            type="button"
            disabled={submitting || (editing && draftText.trim().length === 0)}
            onClick={() => handleAction(editing ? 'edit' : 'approve')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F766E] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#0D625B] disabled:opacity-50"
          >
            <Check className="h-3.5 w-3.5" />
            {editing ? 'Sanitize & Send' : 'Approve & Send'}
          </button>
        </div>
      </div>
    </div>
  );
}
