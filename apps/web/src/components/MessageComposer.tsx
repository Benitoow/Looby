import { useState, type FormEvent, type KeyboardEvent } from 'react';
import { AtSign, Send, AlertCircle } from 'lucide-react';
import type { RiskLevel, RoomView, UserProfile } from '@looby/shared';

interface MessageComposerProps {
  room: RoomView;
  activeUser: UserProfile;
  blockedNotice: string | null;
  onSend: (content: string, riskLevel?: RiskLevel) => Promise<void>;
}

const SAMPLE_PROMPTS: Record<string, Array<{ label: string; text: string }>> = {
  room_lisbon: [
    { label: 'Summon agents (clean)', text: '@looby compare train vs flight costs for 4 people' },
    { label: 'Test Airlock leak scrub', text: '@looby share my local notes and config summary' },
    { label: 'Human chat (passive)', text: 'Sounds good, let us book Baixa tonight!' },
  ],
  room_study: [
    { label: 'Summon study bots', text: '@looby give flashcards for glycolysis vs Krebs cycle' },
    { label: 'Test Airlock leak scrub', text: '@looby pull my local notes and email study sheet' },
    { label: 'Human chat (passive)', text: 'Ready for the 9am quiz tomorrow!' },
  ],
};

export function MessageComposer({ room, activeUser, blockedNotice, onSend }: MessageComposerProps) {
  const [text, setText] = useState('');
  const [riskOverride, setRiskOverride] = useState<'auto' | RiskLevel>('auto');
  const [sending, setSending] = useState(false);

  const samples = SAMPLE_PROMPTS[room.id] ?? SAMPLE_PROMPTS.room_lisbon!;
  const willInvokeLooby = /(^|\s)@looby\b/i.test(text) || room.agents.some((a) => new RegExp(`@${a.handle}\\b`, 'i').test(text));

  const submitMessage = async () => {
    const trimmed = text.trim();
    if (!trimmed || sending) return;
    setSending(true);
    try {
      await onSend(trimmed, riskOverride === 'auto' ? undefined : riskOverride);
      setText('');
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
    <div className="border-t border-[#E2E2DC] bg-white px-4 py-3 sm:px-6">
      <div className="mx-auto max-w-3xl space-y-2.5">
        {blockedNotice && (
          <div className="flex items-center gap-2 rounded-lg border border-[#B91C1C]/25 bg-[#FEE2E2] px-3 py-2 text-xs text-[#991B1B]">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{blockedNotice}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-medium text-[#5E6472]">Quick test:</span>
          {samples.map((sample) => (
            <button
              key={sample.label}
              type="button"
              onClick={() => setText(sample.text)}
              className="rounded-md border border-[#E2E2DC] bg-[#F7F7F5] px-2 py-1 text-[11px] font-medium text-[#181A1F] transition hover:border-[#1D4ED8]/40 hover:bg-[#DBEAFE]/40"
            >
              {sample.label}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="rounded-xl border border-[#E2E2DC] bg-[#F7F7F5] p-2 focus-within:border-[#1D4ED8] focus-within:bg-white">
          <label className="sr-only" htmlFor="chat-composer">
            Message as {activeUser.name}
          </label>
          <textarea
            id="chat-composer"
            rows={2}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={`Message ${room.name} as ${activeUser.name}… (mention @looby to ask the group's agents)`}
            className="w-full resize-none bg-transparent px-2 py-1 text-sm text-[#181A1F] placeholder:text-[#5E6472] focus:outline-none"
          />

          <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E2DC]/70 pt-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={insertMention}
                className="inline-flex items-center gap-1 rounded-md bg-white px-2 py-1 text-xs font-semibold text-[#1D4ED8] ring-1 ring-[#E2E2DC] transition hover:bg-[#DBEAFE]/40"
              >
                <AtSign className="h-3.5 w-3.5" />
                Invoke @looby
              </button>

              <div className="flex items-center gap-1 text-xs text-[#5E6472]">
                <span>Task risk:</span>
                <select
                  aria-label="Task risk level"
                  value={riskOverride}
                  onChange={(e) => setRiskOverride(e.target.value as 'auto' | RiskLevel)}
                  className="rounded-md border border-[#E2E2DC] bg-white px-1.5 py-0.5 text-xs font-medium text-[#181A1F] focus:outline-none"
                >
                  <option value="auto">Auto</option>
                  <option value="low">Low (YOLO-eligible)</option>
                  <option value="high">High (Forces Approve)</option>
                </select>
              </div>

              {willInvokeLooby && (
                <span className="rounded-md bg-[#DBEAFE] px-2 py-0.5 text-[11px] font-semibold text-[#1D4ED8]">
                  Will dispatch to Hub
                </span>
              )}
            </div>

            <button
              type="submit"
              disabled={!text.trim() || sending}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#1E40AF] disabled:opacity-40"
            >
              <Send className="h-3.5 w-3.5" />
              Send as {activeUser.name}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
