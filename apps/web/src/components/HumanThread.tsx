import { useEffect, useRef } from 'react';
import { Bot, Info, Sparkles } from 'lucide-react';
import type { AgentTaskPublic, RoomMessage, RoomView } from '@looby/shared';
import { AirlockInlineCard } from './AirlockInlineCard.js';

interface HumanThreadProps {
  room: RoomView;
  activeUserId: string;
  onDecideTask: (taskId: string, decision: 'approve' | 'edit' | 'block', editedText?: string) => Promise<void>;
}

function formatTime(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function HumanThread({ room, activeUserId, onDecideTask }: HumanThreadProps) {
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const myPendingAirlocks: AgentTaskPublic[] = room.tasks.filter(
    (t) => t.status === 'awaiting_approval' && t.ownerId === activeUserId,
  );

  const otherPendingCount = room.tasks.filter(
    (t) => (t.status === 'awaiting_approval' || t.status === 'running') && t.ownerId !== activeUserId,
  ).length;

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [room.messages.length, myPendingAirlocks.length]);

  return (
    <div className="flex-1 overflow-y-auto px-4 py-5 sm:px-6">
      <div className="mx-auto max-w-3xl space-y-4">
        <div className="rounded-xl border border-[#E2E2DC] bg-white px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h1 className="text-base font-bold text-[#181A1F]">{room.name}</h1>
              <p className="text-xs text-[#5E6472]">{room.description}</p>
            </div>
            <div className="flex items-center gap-1.5">
              {room.members.map((member) => {
                const hasAgent = room.agents.some((a) => a.ownerId === member.id && a.enabled);
                return (
                  <span
                    key={member.id}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#E2E2DC] bg-[#F7F7F5] px-2.5 py-0.5 text-xs font-medium text-[#181A1F]"
                    title={hasAgent ? `${member.name} has an active agent` : `${member.name} (human only)`}
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: member.avatarColor }}
                    />
                    {member.name}
                    {hasAgent && <Bot className="h-3 w-3 text-[#1D4ED8]" />}
                  </span>
                );
              })}
            </div>
          </div>
        </div>

        <div className="space-y-3" role="log" aria-live="polite" aria-label="Group conversation">
          {room.messages.map((msg) => (
            <MessageRow key={msg.id} message={msg} isMe={msg.authorId === activeUserId} />
          ))}
        </div>

        {myPendingAirlocks.length > 0 && (
          <div className="space-y-3 pt-1">
            {myPendingAirlocks.map((task) => (
              <AirlockInlineCard key={task.taskId} task={task} onDecide={onDecideTask} />
            ))}
          </div>
        )}

        {otherPendingCount > 0 && (
          <div className="flex items-center gap-2 rounded-lg border border-[#E2E2DC] bg-[#EFEFEA]/70 px-3 py-2 text-xs text-[#5E6472]">
            <Info className="h-3.5 w-3.5 shrink-0 text-[#1D4ED8]" />
            <span>
              {otherPendingCount} teammate agent output(s) currently in private Airlock review — drafts stay hidden until their owners approve.
            </span>
          </div>
        )}

        <div ref={bottomRef} />
      </div>
    </div>
  );
}

function renderRichInline(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={i} className="font-semibold text-[#181A1F]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <span key={i}>{part}</span>;
  });
}

function MessageRow({ message, isMe }: { message: RoomMessage; isMe: boolean }) {
  if (message.kind === 'system_notice') {
    return (
      <div className="flex items-center justify-center py-1">
        <div className="rounded-full border border-[#E2E2DC] bg-[#EFEFEA] px-3.5 py-1 text-xs text-[#5E6472]">
          {message.content}
        </div>
      </div>
    );
  }

  if (message.kind === 'orchestrator_synthesis') {
    return (
      <article className="rounded-xl border border-[#1D4ED8]/25 border-l-4 border-l-[#1D4ED8] bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-[#DBEAFE] text-[#1D4ED8]">
              <Sparkles className="h-3.5 w-3.5" />
            </span>
            <span className="text-sm font-bold text-[#181A1F]">Looby Synthesis</span>
            <span className="rounded bg-[#F7F7F5] px-2 py-0.5 text-[11px] font-medium text-[#5E6472]">
              Approved by owners
            </span>
          </div>
          <span className="text-xs text-[#5E6472] tabular-nums">{formatTime(message.createdAt)}</span>
        </div>

        <div className="mt-2.5 whitespace-pre-wrap text-sm leading-relaxed text-[#181A1F]">
          {renderRichInline(message.content)}
        </div>

        {message.synthesisMeta && (
          <div className="mt-3 flex flex-wrap gap-1.5 border-t border-[#EFEFEA] pt-2.5">
            {message.synthesisMeta.contributors.map((c) => (
              <span
                key={c.agentId}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#F7F7F5] px-2 py-0.5 text-[11px] text-[#5E6472] tabular-nums"
              >
                <strong className="font-medium text-[#181A1F]">{c.agentName}</strong>
                <span>({c.mode})</span>
                <span>· {c.tokens} tok</span>
              </span>
            ))}
          </div>
        )}
      </article>
    );
  }

  const initial = message.authorName.slice(0, 1).toUpperCase();

  return (
    <div className="flex items-start gap-3">
      <div
        className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
        style={{ backgroundColor: message.authorColor || '#181A1F' }}
        aria-hidden="true"
      >
        {initial}
      </div>
      <div className="min-w-0 flex-1 rounded-xl border border-[#E2E2DC] bg-white px-4 py-2.5 shadow-2xs">
        <div className="flex items-baseline justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold text-[#181A1F]">{message.authorName}</span>
            {isMe && <span className="text-[11px] font-medium text-[#1D4ED8]">You</span>}
          </div>
          <span className="text-[11px] text-[#5E6472] tabular-nums">{formatTime(message.createdAt)}</span>
        </div>
        <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-[#181A1F]">{message.content}</p>
      </div>
    </div>
  );
}
