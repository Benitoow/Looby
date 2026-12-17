import { useState, type FormEvent, type KeyboardEvent } from 'react';
import { AlertCircle, ArrowUp, AtSign, Sparkles } from 'lucide-react';
import type { RoomView, UserProfile } from '@looby/shared';
import { localizeRoomName, type Locale, type Translations } from '../lib/i18n.js';

interface MessageComposerProps {
  locale: Locale;
  t: Translations;
  room: RoomView;
  activeUser: UserProfile;
  blockedNotice: string | null;
  onSend: (content: string) => Promise<void>;
}

export function MessageComposer({
  locale,
  t,
  room,
  activeUser,
  blockedNotice,
  onSend,
}: MessageComposerProps) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [showExamples, setShowExamples] = useState(false);

  const samples = t.samplePrompts[room.id] ?? t.samplePrompts.room_lisbon ?? [];
  const shouldShowChips = room.tasks.length === 0 || showExamples;
  const roomDisplayName = localizeRoomName(locale, room.id, room.name);
  const willInvokeLooby =
    /(^|\s)@looby\b/i.test(text) ||
    room.agents.some((a) => new RegExp(`@${a.handle}\\b`, 'i').test(text));

  const submitMessage = async () => {
    const trimmed = text.trim();
    if (!trimmed || sending) return;
    setSending(true);
    try {
      await onSend(trimmed);
      setText('');
      setShowExamples(false);
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await submitMessage();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void submitMessage();
    }
  };

  const insertMention = () => {
    if (!text.toLowerCase().includes('@looby')) {
      setText((prev) => (prev.trim() ? `@looby ${prev}` : '@looby '));
    }
  };

  return (
    <div className="bg-white px-4 pb-5 pt-2 sm:px-8">
      <div className="mx-auto max-w-[660px] space-y-2.5">
        {blockedNotice && (
          <div className="flex items-center gap-2 rounded-xl bg-[#FEF2F2] px-3.5 py-2 text-xs text-[#991B1B]">
            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
            <span>{blockedNotice}</span>
          </div>
        )}

        {shouldShowChips && samples.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {samples.map((sample) => (
              <button
                key={sample.label}
                type="button"
                onClick={() => setText(sample.text)}
                className="rounded-full border border-[#E8E8E2] bg-[#FAF9F7] px-3 py-1 text-xs text-[#52525B] transition hover:border-[#1D4ED8]/35 hover:text-[#18181B]"
              >
                {sample.label}
              </button>
            ))}
          </div>
        )}

        <form
          onSubmit={handleSubmit}
          className="flex items-center gap-2 rounded-2xl border border-[#E4E4DE] bg-[#FAF9F7] px-3.5 py-2 transition focus-within:border-[#1D4ED8]/50 focus-within:bg-white focus-within:ring-2 focus-within:ring-[#1D4ED8]/10"
        >
          <label className="sr-only" htmlFor="chat-composer">
            {t.composerPlaceholder(roomDisplayName)} ({activeUser.name})
          </label>
          <textarea
            id="chat-composer"
            rows={1}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={t.composerPlaceholder(roomDisplayName)}
            className="max-h-32 min-h-[32px] flex-1 resize-none bg-transparent py-1.5 text-sm leading-5 text-[#18181B] placeholder:text-[#8E8E98] focus:outline-none"
          />

          <div className="flex shrink-0 items-center gap-1.5">
            {room.tasks.length > 0 && (
              <button
                type="button"
                onClick={() => setShowExamples((prev) => !prev)}
                title={t.demoIdeasToggle}
                className="inline-flex h-8 w-8 items-center justify-center rounded-xl text-[#71717A] transition hover:bg-[#EFEFEA] hover:text-[#18181B]"
              >
                <Sparkles className="h-3.5 w-3.5" />
              </button>
            )}

            <button
              type="button"
              onClick={insertMention}
              className={`inline-flex h-8 items-center gap-1 rounded-xl px-2.5 text-xs font-medium transition ${
                willInvokeLooby
                  ? 'bg-[#DBEAFE] text-[#1D4ED8]'
                  : 'text-[#52525B] hover:bg-[#EFEFEA] hover:text-[#18181B]'
              }`}
            >
              <AtSign className="h-3.5 w-3.5" />
              <span>looby</span>
            </button>

            <button
              type="submit"
              disabled={!text.trim() || sending}
              aria-label={t.sendAriaLabel}
              className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#1D4ED8] text-white transition hover:bg-[#1E40AF] disabled:bg-[#E4E4DE] disabled:text-[#A1A1AA]"
            >
              <ArrowUp className="h-4 w-4" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
