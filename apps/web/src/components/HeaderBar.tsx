import { ChevronDown, KeyRound, Layers } from 'lucide-react';
import type { RoomView, UserProfile } from '@looby/shared';
import type { RoomSummary } from '../lib/api.js';
import { localizeRoomName, type Locale, type Translations } from '../lib/i18n.js';

interface HeaderBarProps {
  locale: Locale;
  t: Translations;
  rooms: RoomSummary[];
  activeRoom: RoomView | null;
  activeUser: UserProfile | null;
  mobileTab: 'thread' | 'hub';
  pendingHubCount: number;
  onSelectRoom: (roomId: string) => void;
  onSelectUser: (userId: string) => void;
  onOpenPassport: () => void;
  onChangeMobileTab: (tab: 'thread' | 'hub') => void;
}

export function HeaderBar({
  locale,
  t,
  rooms,
  activeRoom,
  activeUser,
  mobileTab,
  pendingHubCount,
  onSelectRoom,
  onSelectUser,
  onOpenPassport,
  onChangeMobileTab,
}: HeaderBarProps) {
  return (
    <header className="sticky top-0 z-20 border-b border-[#ECECE7] bg-white/95 backdrop-blur-xs">
      <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-2 px-3 sm:px-6">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <span
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#1D4ED8] text-white"
            aria-hidden="true"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
              <circle cx="12" cy="12" r="3.4" fill="currentColor" />
              <circle cx="5.2" cy="6.2" r="2.1" fill="currentColor" fillOpacity="0.85" />
              <circle cx="18.8" cy="6.2" r="2.1" fill="currentColor" fillOpacity="0.85" />
              <circle cx="12" cy="19.6" r="2.1" fill="currentColor" fillOpacity="0.85" />
              <path
                d="M7 7.8L9.6 10.1M17 7.8L14.4 10.1M12 15.4V17.5"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            </svg>
          </span>

          <div className="relative flex min-w-0 max-w-[150px] items-center sm:max-w-[280px]">
            <label className="sr-only" htmlFor="room-select">
              {t.threadTab}
            </label>
            <select
              id="room-select"
              value={activeRoom?.id ?? ''}
              onChange={(e) => onSelectRoom(e.target.value)}
              className="w-full cursor-pointer appearance-none truncate rounded-lg py-1 pl-1.5 pr-6 text-[14px] font-semibold tracking-[-0.01em] text-[#18181B] transition hover:bg-[#F5F5F0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]/30 sm:text-[15px]"
            >
              {rooms.map((r) => (
                <option key={r.id} value={r.id}>
                  {localizeRoomName(locale, r.id, r.name)}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-1.5 h-3.5 w-3.5 text-[#71717A]" />
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {activeRoom && activeUser && (
            <div className="relative flex items-center rounded-lg px-2 py-1 transition hover:bg-[#F5F5F0]">
              <span
                className="mr-1.5 h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: activeUser.avatarColor }}
                aria-hidden="true"
              />
              <label className="sr-only" htmlFor="persona-select">
                {t.viewingAs}
              </label>
              <select
                id="persona-select"
                value={activeUser.id}
                onChange={(e) => onSelectUser(e.target.value)}
                className="cursor-pointer appearance-none bg-transparent pr-4 text-xs font-medium text-[#18181B] focus:outline-none"
              >
                {activeRoom.members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-1 h-3 w-3 text-[#71717A]" />
            </div>
          )}

          <button
            type="button"
            onClick={onOpenPassport}
            aria-label={t.agentsButton}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4E4DE] bg-white px-2 py-1.5 text-xs font-medium text-[#18181B] transition hover:bg-[#F7F7F4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]/30 sm:px-2.5"
          >
            <KeyRound className="h-3.5 w-3.5 text-[#52525B]" />
            <span className="hidden sm:inline">{t.agentsButton}</span>
          </button>

          <button
            type="button"
            onClick={() => onChangeMobileTab(mobileTab === 'hub' ? 'thread' : 'hub')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition lg:hidden ${
              mobileTab === 'hub'
                ? 'bg-[#18181B] text-white'
                : 'border border-[#E4E4DE] bg-white text-[#18181B]'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            <span>{mobileTab === 'hub' ? t.threadTab : t.hubTab}</span>
            {mobileTab !== 'hub' && pendingHubCount > 0 && (
              <span className="rounded-full bg-[#1D4ED8] px-1.5 text-[10px] font-semibold text-white tabular-nums">
                {pendingHubCount}
              </span>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
