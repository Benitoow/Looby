import { Layers, Menu } from 'lucide-react';
import type { RoomView } from '@looby/shared';
import type { Locale, Translations } from '../lib/i18n.js';
import { localizeRoomName } from '../lib/i18n.js';

interface HeaderBarProps {
  locale: Locale;
  t: Translations;
  activeRoom: RoomView | null;
  sidebarOpen: boolean;
  mobileTab: 'thread' | 'hub';
  pendingHubCount: number;
  onToggleSidebar: () => void;
  onChangeMobileTab: (tab: 'thread' | 'hub') => void;
}

export function HeaderBar({
  locale,
  t,
  activeRoom,
  sidebarOpen,
  mobileTab,
  pendingHubCount,
  onToggleSidebar,
  onChangeMobileTab,
}: HeaderBarProps) {
  const roomTitle = activeRoom ? localizeRoomName(locale, activeRoom.id, activeRoom.name) : 'Looby';

  return (
    <header className="sticky top-0 z-20 border-b border-[#ECECE7] bg-white/95 backdrop-blur-xs">
      <div className="flex h-13 items-center justify-between gap-2 px-3 sm:px-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={onToggleSidebar}
            aria-label={t.toggleSidebarLabel}
            aria-expanded={sidebarOpen}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[#52525B] transition hover:bg-[#F5F5F0] hover:text-[#18181B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]/30"
          >
            <Menu className="h-[18px] w-[18px]" />
          </button>

          <h1 className="truncate text-[15px] font-semibold tracking-[-0.01em] text-[#18181B]">
            {roomTitle}
          </h1>
        </div>

        <button
          type="button"
          onClick={() => onChangeMobileTab(mobileTab === 'hub' ? 'thread' : 'hub')}
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition lg:hidden ${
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
    </header>
  );
}
