import { useState, type FormEvent } from 'react';
import { MessageSquare, Plus, Settings } from 'lucide-react';
import type { RoomSummary } from '../lib/api.js';
import { localizeRoomName, type Locale, type Translations } from '../lib/i18n.js';

interface ChatSidebarProps {
  locale: Locale;
  t: Translations;
  open: boolean;
  rooms: RoomSummary[];
  activeRoomId: string;
  settingsOpen: boolean;
  onSelectRoom: (roomId: string) => void;
  onCreateRoom: (name: string) => Promise<void>;
  onOpenSettings: () => void;
}

export function ChatSidebar({
  locale,
  t,
  open,
  rooms,
  activeRoomId,
  settingsOpen,
  onSelectRoom,
  onCreateRoom,
  onOpenSettings,
}: ChatSidebarProps) {
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    await onCreateRoom(trimmed);
    setNewName('');
    setCreating(false);
  };

  return (
    <nav
      aria-label={t.chatsHeading}
      className={`flex shrink-0 flex-col justify-between border-r border-[#ECECE7] bg-[#FAF9F7] transition-[width] duration-200 ${
        open ? 'w-56 sm:w-60' : 'w-14'
      }`}
    >
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-2 py-3">
        {open && (
          <div className="mb-2 flex items-center justify-between px-2">
            <span className="text-[11px] font-semibold text-[#71717A]">{t.chatsHeading}</span>
            <button
              type="button"
              onClick={() => setCreating((prev) => !prev)}
              aria-label={t.newChatButton}
              title={t.newChatButton}
              className="rounded-md p-1 text-[#71717A] transition hover:bg-[#ECECE6] hover:text-[#18181B]"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {open && creating && (
          <form onSubmit={handleCreate} className="mb-2 px-1">
            <input
              autoFocus
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onBlur={() => {
                if (!newName.trim()) setCreating(false);
              }}
              placeholder={t.newChatPlaceholder}
              className="w-full rounded-lg border border-[#D4D4CE] bg-white px-2.5 py-1.5 text-xs text-[#18181B] focus:border-[#1D4ED8] focus:outline-none"
            />
          </form>
        )}

        <ul className="space-y-1">
          {rooms.map((r) => {
            const active = r.id === activeRoomId;
            const title = localizeRoomName(locale, r.id, r.name);
            return (
              <li key={r.id}>
                <button
                  type="button"
                  onClick={() => onSelectRoom(r.id)}
                  title={title}
                  className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[13px] transition ${
                    active
                      ? 'bg-[#ECECE6] font-medium text-[#18181B]'
                      : 'text-[#52525B] hover:bg-[#F1F1EC] hover:text-[#18181B]'
                  } ${open ? '' : 'justify-center px-0'}`}
                >
                  <MessageSquare className="h-4 w-4 shrink-0 text-[#71717A]" />
                  {open && <span className="truncate">{title}</span>}
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      {/* Bottom-left Settings button */}
      <div className="border-t border-[#ECECE7] p-2">
        <button
          type="button"
          onClick={onOpenSettings}
          aria-label={t.settingsLabel}
          title={t.settingsLabel}
          className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13px] font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]/30 ${
            settingsOpen
              ? 'bg-[#18181B] text-white'
              : 'text-[#52525B] hover:bg-[#ECECE6] hover:text-[#18181B]'
          } ${open ? '' : 'justify-center px-0'}`}
        >
          <Settings className="h-[18px] w-[18px] shrink-0" />
          {open && <span className="truncate">{t.settingsLabel}</span>}
        </button>
      </div>
    </nav>
  );
}
