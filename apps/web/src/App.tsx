import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Settings } from 'lucide-react';
import type { AgentPassportPublic, RoomView } from '@looby/shared';
import { api, type RoomSummary } from './lib/api.js';
import { getTranslations, type Locale } from './lib/i18n.js';
import { connectRoomSocket } from './lib/ws.js';
import { HeaderBar } from './components/HeaderBar.js';
import { HumanThread } from './components/HumanThread.js';
import { MessageComposer } from './components/MessageComposer.js';
import { HubSidebar } from './components/HubSidebar.js';
import { AgentPassportModal } from './components/AgentPassportModal.js';
import { SettingsModal } from './components/SettingsModal.js';

function loadInitialLocale(): Locale {
  try {
    const saved = window.localStorage.getItem('looby_locale');
    if (saved === 'en' || saved === 'fr') return saved;
  } catch {
    // Ignore storage access errors
  }
  return 'fr';
}

export function App() {
  const [locale, setLocale] = useState<Locale>(loadInitialLocale);
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [activeRoomId, setActiveRoomId] = useState<string>('room_lisbon');
  const [activeUserId, setActiveUserId] = useState<string>('usr_lucas');
  const [room, setRoom] = useState<RoomView | null>(null);
  const [wsConnected, setWsConnected] = useState(false);
  const [mobileTab, setMobileTab] = useState<'thread' | 'hub'>('thread');
  const [blockedNotice, setBlockedNotice] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [passportModal, setPassportModal] = useState<{ open: boolean; agent: AgentPassportPublic | null }>({
    open: false,
    agent: null,
  });

  const t = useMemo(() => getTranslations(locale), [locale]);
  const socketRef = useRef<ReturnType<typeof connectRoomSocket> | null>(null);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.title = `Looby — ${t.appTagline}`;
    try {
      window.localStorage.setItem('looby_locale', locale);
    } catch {
      // Ignore storage access errors
    }
  }, [locale, t.appTagline]);

  const loadRoomsAndActive = useCallback(async (targetRoomId: string, targetUserId: string) => {
    try {
      setLoadError(null);
      const [roomList, fullRoom] = await Promise.all([
        api.listRooms(),
        api.getRoom(targetRoomId, targetUserId),
      ]);
      setRooms(roomList);
      setRoom(fullRoom);
      if (!fullRoom.members.some((m) => m.id === targetUserId) && fullRoom.members[0]) {
        setActiveUserId(fullRoom.members[0].id);
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to reach Looby server');
    }
  }, []);

  useEffect(() => {
    void loadRoomsAndActive(activeRoomId, activeUserId);
  }, [activeRoomId, activeUserId, loadRoomsAndActive]);

  useEffect(() => {
    const conn = connectRoomSocket(
      activeRoomId,
      activeUserId,
      (event) => {
        if (event.type === 'room:snapshot') {
          setRoom(event.room);
          return;
        }
        if (event.type === 'dispatcher:blocked') {
          setBlockedNotice(event.reason);
          window.setTimeout(() => setBlockedNotice(null), 5000);
          return;
        }
        if (event.type === 'message:created') {
          setRoom((prev) => {
            if (!prev || prev.id !== event.roomId) return prev;
            if (prev.messages.some((m) => m.id === event.message.id)) return prev;
            return { ...prev, messages: [...prev.messages, event.message] };
          });
          return;
        }
        if (event.type === 'task:updated') {
          setRoom((prev) => {
            if (!prev || prev.id !== event.roomId) return prev;
            const exists = prev.tasks.some((tItem) => tItem.taskId === event.task.taskId);
            const tasks = exists
              ? prev.tasks.map((tItem) => (tItem.taskId === event.task.taskId ? event.task : tItem))
              : [...prev.tasks, event.task];
            return { ...prev, tasks };
          });
        }
      },
      setWsConnected,
    );

    socketRef.current = conn;
    return () => {
      conn.close();
      socketRef.current = null;
    };
  }, [activeRoomId, activeUserId]);

  const activeUser = useMemo(() => {
    if (!room) return null;
    return room.members.find((m) => m.id === activeUserId) ?? room.members[0] ?? null;
  }, [room, activeUserId]);

  const pendingHubCount = useMemo(() => {
    if (!room) return 0;
    return room.tasks.filter((tItem) => tItem.status === 'running' || tItem.status === 'awaiting_approval').length;
  }, [room]);

  const handleSendMessage = async (content: string) => {
    if (!room || !activeUser) return;
    setBlockedNotice(null);
    await api.sendMessage(room.id, { authorId: activeUser.id, content });
  };

  const handleDecideTask = async (
    taskId: string,
    decision: 'approve' | 'edit' | 'block',
    editedText?: string,
  ) => {
    if (!room || !activeUser) return;
    await api.decideTask(room.id, taskId, {
      actorUserId: activeUser.id,
      decision,
      editedText,
    });
  };

  const handleUpdatePolicy = async (patch: Parameters<typeof api.updatePolicy>[1]) => {
    if (!room) return;
    const updated = await api.updatePolicy(room.id, { ...patch, userId: patch.userId ?? activeUser?.id });
    setRoom(updated);
  };

  const handleResetDemo = async () => {
    setBlockedNotice(null);
    await api.resetDemo();
    await loadRoomsAndActive(activeRoomId, activeUserId);
  };

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-white">
      <HeaderBar
        locale={locale}
        t={t}
        rooms={rooms}
        activeRoom={room}
        activeUser={activeUser}
        mobileTab={mobileTab}
        pendingHubCount={pendingHubCount}
        onSelectRoom={(id) => {
          setBlockedNotice(null);
          setActiveRoomId(id);
        }}
        onSelectUser={(uid) => {
          setBlockedNotice(null);
          setActiveUserId(uid);
        }}
        onOpenPassport={() => setPassportModal({ open: true, agent: null })}
        onChangeMobileTab={setMobileTab}
      />

      {loadError ? (
        <main className="flex flex-1 items-center justify-center p-6">
          <div className="max-w-sm rounded-2xl border border-[#E8E8E2] bg-white p-6 text-center">
            <h2 className="text-sm font-semibold text-[#18181B]">{t.serverConnecting}</h2>
            <p className="mt-2 text-xs text-[#71717A]">{loadError}</p>
            <button
              type="button"
              onClick={() => void loadRoomsAndActive(activeRoomId, activeUserId)}
              className="mt-4 rounded-xl bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF]"
            >
              {t.retryConnection}
            </button>
          </div>
        </main>
      ) : !room || !activeUser ? (
        <main className="flex flex-1 items-center justify-center text-xs text-[#71717A]">
          {t.loadingWorkspace}
        </main>
      ) : (
        <main className="mx-auto flex min-h-0 w-full max-w-[1440px] flex-1 overflow-hidden">
          {/* Slim left rail with bottom-left Settings logo */}
          <nav
            aria-label={t.settingsLabel}
            className="flex w-12 shrink-0 flex-col items-center justify-end border-r border-[#ECECE7] bg-[#FAF9F7] pb-4 pt-3"
          >
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label={t.settingsLabel}
              title={t.settingsLabel}
              className={`flex h-9 w-9 items-center justify-center rounded-xl transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]/30 ${
                settingsOpen
                  ? 'bg-[#18181B] text-white'
                  : 'text-[#52525B] hover:bg-[#ECECE6] hover:text-[#18181B]'
              }`}
            >
              <Settings className="h-[18px] w-[18px]" />
            </button>
          </nav>

          <section
            className={`min-w-0 flex-1 flex-col bg-white ${mobileTab === 'thread' ? 'flex' : 'hidden lg:flex'}`}
            aria-label={t.threadTab}
          >
            <HumanThread
              locale={locale}
              t={t}
              room={room}
              activeUserId={activeUser.id}
              onDecideTask={handleDecideTask}
            />
            <MessageComposer
              locale={locale}
              t={t}
              room={room}
              activeUser={activeUser}
              blockedNotice={blockedNotice}
              onSend={handleSendMessage}
            />
          </section>

          <div
            className={`w-full shrink-0 lg:w-[340px] xl:w-[360px] ${
              mobileTab === 'hub' ? 'flex flex-col' : 'hidden lg:flex lg:flex-col'
            }`}
            aria-label={t.hubTitle}
          >
            <HubSidebar
              locale={locale}
              t={t}
              wsConnected={wsConnected}
              room={room}
              activeUser={activeUser}
              onUpdatePolicy={handleUpdatePolicy}
              onAddAgent={() => setPassportModal({ open: true, agent: null })}
              onEditAgent={(agent) => setPassportModal({ open: true, agent })}
            />
          </div>
        </main>
      )}

      {passportModal.open && room && activeUser && (
        <AgentPassportModal
          locale={locale}
          t={t}
          roomId={room.id}
          activeUser={activeUser}
          existingAgent={passportModal.agent}
          onClose={() => setPassportModal({ open: false, agent: null })}
          onSaved={() => loadRoomsAndActive(room.id, activeUser.id)}
        />
      )}

      {settingsOpen && room && activeUser && (
        <SettingsModal
          locale={locale}
          t={t}
          room={room}
          activeUser={activeUser}
          onChangeLocale={setLocale}
          onUpdatePolicy={handleUpdatePolicy}
          onResetRoom={handleResetDemo}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </div>
  );
}
