import { useEffect, useMemo, useState } from 'react';
import { Check, Lock, Pencil, ShieldAlert, X } from 'lucide-react';
import { sanitizeOutputs, type AgentTaskPublic } from '@looby/shared';
import { localizeAgentName, type Locale, type Translations } from '../lib/i18n.js';

interface AirlockInlineCardProps {
  locale: Locale;
  t: Translations;
  task: AgentTaskPublic;
  onDecide: (taskId: string, decision: 'approve' | 'edit' | 'block', editedText?: string) => Promise<void>;
}

export function AirlockInlineCard({ locale, t, task, onDecide }: AirlockInlineCardProps) {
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
  const agentDisplayName = localizeAgentName(locale, task.agentId, task.agentName);

  const redactedSummary = task.redactions
    .map((item) => `${t.redactionLabel(item.category)} ×${item.count}`)
    .join(', ');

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
      className="rounded-2xl border border-[#EFE0B4] bg-[#FFFDF6] px-5 py-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Lock className="h-4 w-4 text-[#B45309]" />
          <h3 className="text-sm font-semibold text-[#18181B]">
            {t.airlockPrivateTitle(agentDisplayName)}
          </h3>
        </div>
        <span className="text-xs text-[#92400E]">{t.airlockOwnerOnly(task.ownerName)}</span>
      </div>

      {task.downgradedFromYolo && task.downgradeReason && (
        <div className="mt-3 flex items-start gap-2 rounded-xl bg-[#FEF2F2] px-3 py-2 text-xs text-[#991B1B]">
          <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{task.downgradeReason}</span>
        </div>
      )}

      {task.redactions.length > 0 && (
        <p className="mt-2.5 text-xs font-medium text-[#92400E]">
          {t.airlockMaskedSummary(redactedSummary)}
        </p>
      )}

      <div className="mt-3">
        {editing ? (
          <div className="space-y-1.5">
            <label className="sr-only" htmlFor={`airlock-edit-${task.taskId}`}>
              {t.airlockEdit}
            </label>
            <textarea
              id={`airlock-edit-${task.taskId}`}
              rows={3}
              value={draftText}
              onChange={(e) => {
                setDirty(true);
                setDraftText(e.target.value);
              }}
              className="w-full rounded-xl border border-[#E5C97B] bg-white px-3.5 py-2.5 text-sm leading-relaxed text-[#18181B] focus:border-[#1D4ED8] focus:outline-none"
            />
            {livePreviewSanitized.totalRedacted > 0 && (
              <p className="text-xs text-[#B45309]">
                {t.airlockLiveWarning(livePreviewSanitized.totalRedacted)}
              </p>
            )}
          </div>
        ) : (
          <p className="rounded-xl bg-white/80 px-3.5 py-2.5 text-sm leading-relaxed text-[#27272A]">
            {task.sanitizedOutput}
          </p>
        )}
      </div>

      <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs text-[#71717A] tabular-nums">
          {t.airlockScopeMeta(task.contextSlice.recent_messages.length, task.tokensUsed)}
        </span>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={submitting}
            onClick={() => handleAction('block')}
            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#991B1B] transition hover:bg-[#FEE2E2] disabled:opacity-50"
          >
            <X className="h-3.5 w-3.5" />
            {t.airlockBlock}
          </button>

          {!editing && (
            <button
              type="button"
              disabled={submitting}
              onClick={() => {
                setDraftText((prev) => prev || task.sanitizedOutput || '');
                setEditing(true);
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-[#E4E4DE] bg-white px-2.5 py-1.5 text-xs font-medium text-[#18181B] transition hover:bg-[#F7F7F4] disabled:opacity-50"
            >
              <Pencil className="h-3 w-3" />
              {t.airlockEdit}
            </button>
          )}

          <button
            type="button"
            disabled={submitting || (editing && draftText.trim().length === 0)}
            onClick={() => handleAction(editing ? 'edit' : 'approve')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F766E] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#0D625B] disabled:opacity-50"
          >
            <Check className="h-3.5 w-3.5" />
            {editing ? t.airlockSendEdited : t.airlockApprove}
          </button>
        </div>
      </div>
    </div>
  );
}
