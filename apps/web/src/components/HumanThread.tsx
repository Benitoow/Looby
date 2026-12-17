import { useEffect, useRef } from 'react';
import { Lock, MessageSquare, Sparkles } from 'lucide-react';
import type { AgentTaskPublic, RoomMessage, RoomView } from '@looby/shared';
import { localizeAgentName, type Locale, type Translations } from '../lib/i18n.js';
import { AirlockInlineCard } from './AirlockInlineCard.js';

interface HumanThreadProps {
  locale: Locale;
  t: Translations;
  room: RoomView;
  activeUserId: string;
  onDecideTask: (taskId: string, decision: 'approve' | 'edit' | 'block', editedText?: string) => Promise<void>;
}

function formatTime(iso: string, locale: Locale): string {
  const d = new Date(iso);
  return d.toLocaleTimeString(locale === 'fr' ? 'fr-FR' : 'en-US', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function renderRichInline(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={i} className="font-semibold text-[#18181B]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <span key={i}>{part}</span>;
  });
}

export function HumanThread({ locale, t, room, activeUserId, onDecideTask }: HumanThreadProps) {
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const activeAgentsCount = room.agents.filter((a) => a.enabled).length;
  const myPendingAirlocks: AgentTaskPublic[] = room.tasks.filter(
    (tItem) => tItem.status === 'awaiting_approval' && tItem.ownerId === activeUserId,
  );
  const otherPendingCount = room.tasks.filter(
    (tItem) =>
      (tItem.status === 'awaiting_approval' || tItem.status === 'running') &&
      tItem.ownerId !== activeUserId,
  ).length;

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [room.messages.length, myPendingAirlocks.length]);

  return (
    <div className="flex flex-1 flex-col overflow-y-auto bg-white px-5 pt-7 pb-6 sm:px-8">
      <div className="mx-auto flex w-full max-w-[660px] flex-1 flex-col">
        <div className="mb-8 border-b border-[#F1F1EC] pb-4">
          <p className="text-xs font-medium text-[#71717A]">
            {room.members.map((m) => m.name).join(', ')} · {t.membersReady(room.members.length, activeAgentsCount)}
          </p>
          <p className="mt-1 text-xs text-[#A1A1AA]">{t.passiveHint}</p>
        </div>

        {room.messages.length === 0 && myPendingAirlocks.length === 0 ? (
          <div className="my-auto flex flex-col items-center justify-center py-12 text-center">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#F7F7F4] text-[#71717A]">
              <MessageSquare className="h-4 w-4" />
            </span>
            <p className="mt-3 text-sm font-medium text-[#18181B]">{t.emptyThreadTitle}</p>
            <p className="mt-1 max-w-sm text-xs leading-relaxed text-[#71717A]">
              {t.emptyThreadSubtitle}
            </p>
          </div>
        ) : (
          <div className="space-y-6" role="log" aria-live="polite" aria-label={t.threadTab}>
            {room.messages.map((msg) => (
              <MessageRow
                key={msg.id}
                locale={locale}
                t={t}
                message={msg}
                isMe={msg.authorId === activeUserId}
              />
            ))}
          </div>
        )}

        {myPendingAirlocks.length > 0 && (
          <div className="mt-6 space-y-4">
            {myPendingAirlocks.map((task) => (
              <AirlockInlineCard
                key={task.taskId}
                locale={locale}
                t={t}
                task={task}
                onDecide={onDecideTask}
              />
            ))}
          </div>
        )}

        {otherPendingCount > 0 && (
          <div className="mt-5 flex items-center gap-2 text-xs text-[#71717A]">
            <Lock className="h-3.5 w-3.5 text-[#A1A1AA]" />
            <span>{t.teammateReviewNotice(otherPendingCount)}</span>
          </div>
        )}

        <div ref={bottomRef} />
      </div>
    </div>
  );
}

function MessageRow({
  locale,
  t,
  message,
  isMe,
}: {
  locale: Locale;
  t: Translations;
  message: RoomMessage;
  isMe: boolean;
}) {
  if (message.kind === 'system_notice') {
    return (
      <div className="py-1 text-center">
        <span className="inline-block rounded-full bg-[#F5F5F0] px-3 py-1 text-xs text-[#71717A]">
          {message.content}
        </span>
      </div>
    );
  }

  if (message.kind === 'orchestrator_synthesis') {
    const contributors = message.synthesisMeta?.contributors ?? [];
    const totalTokens = contributors.reduce((sum, c) => sum + c.tokens, 0);
    const names = contributors
      .map((c) => localizeAgentName(locale, c.agentId, c.agentName))
      .join(' · ');

    let localizedBody = message.content;
    if (locale === 'fr') {
      for (const c of contributors) {
        const translated = localizeAgentName(locale, c.agentId, c.agentName);
        if (translated !== c.agentName) {
          localizedBody = localizedBody.split(c.agentName).join(translated);
        }
      }
    }

    return (
      <article className="rounded-2xl border border-[#DCE6FF] bg-[#F5F8FF] px-5 py-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#1D4ED8]" />
            <span className="text-sm font-semibold text-[#18181B]">{t.synthesisTitle}</span>
          </div>
          <span className="text-xs text-[#71717A] tabular-nums">
            {formatTime(message.createdAt, locale)}
          </span>
        </div>

        <div className="mt-3 whitespace-pre-wrap text-[14.5px] leading-[1.65] text-[#27272A]">
          {renderRichInline(localizedBody)}
        </div>

        {names && (
          <p className="mt-3 border-t border-[#E4ECFF] pt-2.5 text-xs text-[#52525B] tabular-nums">
            {t.synthesisAttribution(names, totalTokens)}
          </p>
        )}
      </article>
    );
  }

  const initial = message.authorName.slice(0, 1).toUpperCase();

  return (
    <div className="flex items-start gap-3.5">
      <div
        className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white"
        style={{ backgroundColor: message.authorColor || '#18181B' }}
        aria-hidden="true"
      >
        {initial}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2">
          <span className="text-sm font-semibold text-[#18181B]">{message.authorName}</span>
          {isMe && <span className="text-[11px] font-medium text-[#1D4ED8]">{t.youBadge}</span>}
          <span className="text-[11px] text-[#A1A1AA] tabular-nums">
            {formatTime(message.createdAt, locale)}
          </span>
        </div>
        <p className="mt-1 max-w-[62ch] whitespace-pre-wrap text-[15px] leading-[1.65] text-[#27272A]">
          {message.content}
        </p>
      </div>
    </div>
  );
}
