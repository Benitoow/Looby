import { KeyRound, RotateCcw, ShieldCheck, Layers } from 'lucide-react';
import type { RoomView, UserProfile } from '@looby/shared';
import type { RoomSummary } from '../lib/api.js';

interface HeaderBarProps {
  rooms: RoomSummary[];
  activeRoom: RoomView | null;
  activeUser: UserProfile | null;
  wsConnected: boolean;
  mobileTab: 'thread' | 'hub';
  pendingHubCount: number;
  onSelectRoom: (roomId: string) => void;
  onSelectUser: (userId: string) => void;
  onOpenPassport: () => void;
  onResetDemo: () => void;
  onChangeMobileTab: (tab: 'thread' | 'hub') => void;
}

export function HeaderBar({
  rooms,
  activeRoom,
  activeUser,
  wsConnected,
  mobileTab,
  pendingHubCount,
  onSelectRoom,
  onSelectUser,
  onOpenPassport,
  onResetDemo,
  onChangeMobileTab,
}: HeaderBarProps) {
  return (
    <header className="sticky top-0 z-20 border-b border-[#E2E2DC] bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2 px-3 py-2 sm:px-4 lg:h-14 lg:flex-nowrap lg:px-6 lg:py-0">
        <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
          <div className="flex shrink-0 items-center gap-2">
            <span
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1D4ED8] text-white shadow-xs"
              aria-hidden="true"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                <circle cx="12" cy="12" r="3.5" fill="currentColor" />
                <circle cx="5" cy="6" r="2.2" fill="currentColor" fillOpacity="0.85" />
                <circle cx="19" cy="6" r="2.2" fill="currentColor" fillOpacity="0.85" />
                <circle cx="12" cy="20" r="2.2" fill="currentColor" fillOpacity="0.85" />
                <path
                  d="M6.8 7.6L9.7 10.2M17.2 7.6L14.3 10.2M12 15.5V17.8"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
              </svg>
            </span>
            <span className="text-base font-bold tracking-tight text-[#181A1F]">Looby</span>
          </div>

          <span className="hidden h-4 w-px bg-[#E2E2DC] sm:inline-block" />

          <label className="sr-only" htmlFor="room-select">
            Select room
          </label>
          <select
            id="room-select"
            value={activeRoom?.id ?? ''}
            onChange={(e) => onSelectRoom(e.target.value)}
            className="min-w-0 flex-1 truncate rounded-lg border border-[#E2E2DC] bg-[#F7F7F5] px-2.5 py-1.5 text-sm font-medium text-[#181A1F] focus:border-[#1D4ED8] focus:outline-none sm:max-w-[240px] sm:flex-initial"
          >
            {rooms.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>

          <span
            className="hidden items-center gap-1.5 text-xs text-[#5E6472] md:inline-flex"
            title={wsConnected ? 'Live WebSocket synced' : 'Reconnecting'}
          >
            <span
              className={`h-2 w-2 rounded-full ${wsConnected ? 'bg-[#0F766E]' : 'bg-[#B45309] animate-pulse'}`}
            />
            {wsConnected ? 'Live' : 'Syncing'}
          </span>
        </div>

        <div className="flex w-full flex-wrap items-center justify-between gap-2 lg:w-auto lg:justify-end">
          <div className="flex items-center gap-2">
            {activeRoom && activeUser && (
              <div className="flex items-center gap-1.5 rounded-lg border border-[#E2E2DC] bg-[#F7F7F5] px-2 py-1">
                <span className="hidden text-xs text-[#5E6472] sm:inline">Viewing as</span>
                <label className="sr-only" htmlFor="persona-select">
                  Switch active demo member
                </label>
                <select
                  id="persona-select"
                  value={activeUser.id}
                  onChange={(e) => onSelectUser(e.target.value)}
                  className="bg-transparent text-xs font-semibold text-[#181A1F] focus:outline-none"
                >
                  {activeRoom.members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <button
              type="button"
              onClick={onOpenPassport}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#1E40AF] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/40"
            >
              <KeyRound className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Agent Passport</span>
              <span className="sm:hidden">Agents</span>
            </button>

            <button
              type="button"
              onClick={onResetDemo}
              title="Reset demo state"
              className="inline-flex items-center gap-1 rounded-lg border border-[#E2E2DC] bg-white px-2.5 py-1.5 text-xs font-medium text-[#5E6472] transition hover:bg-[#EFEFEA] hover:text-[#181A1F] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/30"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Reset</span>
            </button>
          </div>

          <div className="flex rounded-lg border border-[#E2E2DC] bg-[#F7F7F5] p-0.5 lg:hidden">
            <button
              type="button"
              onClick={() => onChangeMobileTab('thread')}
              className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                mobileTab === 'thread' ? 'bg-white text-[#181A1F] shadow-xs' : 'text-[#5E6472]'
              }`}
            >
              Thread
            </button>
            <button
              type="button"
              onClick={() => onChangeMobileTab('hub')}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                mobileTab === 'hub' ? 'bg-white text-[#181A1F] shadow-xs' : 'text-[#5E6472]'
              }`}
            >
              <Layers className="h-3 w-3" />
              Hub
              {pendingHubCount > 0 && (
                <span className="rounded-full bg-[#1D4ED8] px-1.5 py-0.2 text-[10px] text-white tabular-nums">
                  {pendingHubCount}
                </span>
              )}
            </button>
          </div>
        </div>
      </div>

      <div className="hidden border-t border-[#EFEFEA] bg-[#FAFAF8] px-6 py-1 text-xs text-[#5E6472] lg:flex lg:items-center lg:justify-between">
        <div className="mx-auto flex w-full max-w-[1440px] items-center justify-between">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-[#0F766E]" />
            Hub-and-Spoke isolation active: agents only wake on <code className="rounded bg-[#EFEFEA] px-1 text-[#181A1F]">@looby</code> or agent handles and never talk directly.
          </span>
          <span className="tabular-nums">
            Active room: <strong className="font-medium text-[#181A1F]">{activeRoom?.name ?? 'Loading...'}</strong>
          </span>
        </div>
      </div>
    </header>
  );
}
