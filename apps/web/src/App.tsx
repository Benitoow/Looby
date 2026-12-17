import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { RoomView } from '@looby/shared';
import { api, type RoomSummary } from './lib/api.js';
import { getTranslations, type Locale } from './lib/i18n.js';
import { connectRoomSocket } from './lib/ws.js';
import { HeaderBar } from './components/HeaderBar.js';
import { ChatSidebar } from './components/ChatSidebar.js';
import { HumanThread } from './components/HumanThread.js';
import { MessageComposer } from './components/MessageComposer.js';
import { HubSidebar } from './components/HubSidebar.js';
import { SettingsModal, type SettingsTab } from './components/SettingsModal.js';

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
  const [activeRoomId, setActiveRoomId] = useState<string>('room_general');
  const [room, setRoom] = useState<RoomView | null>(null);
  const [wsConnected, setWsConnected] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true,
  );
  const [mobileTab, setMobileTab] = useState<'thread' | 'hub'>('thread');
  const [blockedNotice, setBlockedNotice] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [settingsState, setSettingsState] = useState<{ open: boolean; tab: SettingsTab }>({
    open: false,
    tab: 'agents',
  });

  const activeUserId = 'usr_me';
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

  const loadRoomsAndActive = useCallback(async (targetRoomId: string) => {
    try {
      setLoadError(null);
      const roomList = await api.listRooms();
      setRooms(roomList);
      const resolvedId = roomList.some((r) => r.id === targetRoomId)
        ? targetRoomId
        : (roomList[0]?.id ?? targetRoomId);
      if (resolvedId !== targetRoomId) {
        setActiveRoomId(resolvedId);
      }
      const fullRoom = await api.getRoom(resolvedId, activeUserId);
      setRoom(fullRoom);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to reach Looby server');
    }
  }, []);

  useEffect(() => {
    void loadRoomsAndActive(activeRoomId);
  }, [activeRoomId, loadRoomsAndActive]);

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
  }, [activeRoomId]);

  const activeUser = useMemo(() => {
    if (!room) return null;
    return room.members.find((m) => m.id === activeUserId) ?? room.members[0] ?? null;
  }, [room]);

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

  const handleCreateRoom = async (name: string) => {
    const created = await api.createRoom(name);
    setBlockedNotice(null);
    setActiveRoomId(created.id);
    await loadRoomsAndActive(created.id);
  };

  const handleResetDemo = async () => {
    setBlockedNotice(null);
    await api.resetDemo();
    await loadRoomsAndActive('room_general');
  };

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-white">
      <HeaderBar
        locale={locale}
        t={t}
        activeRoom={room}
        sidebarOpen={sidebarOpen}
        mobileTab={mobileTab}
        pendingHubCount={pendingHubCount}
        onToggleSidebar={() => setSidebarOpen((prev) => !prev)}
        onChangeMobileTab={setMobileTab}
      />

      {loadError ? (
        <main className="flex flex-1 items-center justify-center p-6">
          <div className="max-w-sm rounded-2xl border border-[#E8E8E2] bg-white p-6 text-center">
            <h2 className="text-sm font-semibold text-[#18181B]">{t.serverConnecting}</h2>
            <p className="mt-2 text-xs text-[#71717A]">{loadError}</p>
            <button
              type="button"
              onClick={() => void loadRoomsAndActive(activeRoomId)}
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
        <main className="flex min-h-0 flex-1 overflow-hidden">
          <ChatSidebar
            locale={locale}
            t={t}
            open={sidebarOpen}
            rooms={rooms}
            activeRoomId={room.id}
            settingsOpen={settingsState.open}
            onSelectRoom={(id) => {
              setBlockedNotice(null);
              setActiveRoomId(id);
            }}
            onCreateRoom={handleCreateRoom}
            onOpenSettings={() => setSettingsState({ open: true, tab: 'agents' })}
          />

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
              t={t}
              room={room}
              blockedNotice={blockedNotice}
              onSend={handleSendMessage}
            />
          </section>

          <div
            className={`w-full shrink-0 lg:w-[320px] xl:w-[340px] ${
              mobileTab === 'hub' ? 'flex flex-col' : 'hidden lg:flex lg:flex-col'
            }`}
            aria-label={t.hubTitle}
          >
            <HubSidebar
              locale={locale}
              t={t}
              wsConnected={wsConnected}
              room={room}
              onIncreaseBudget={(delta) =>
                handleUpdatePolicy({ tokenBudgetLimit: room.tokenBudget.limitTokens + delta })
              }
              onOpenAgentSettings={() => setSettingsState({ open: true, tab: 'agents' })}
            />
          </div>
        </main>
      )}

      {settingsState.open && room && activeUser && (
        <SettingsModal
          locale={locale}
          t={t}
          room={room}
          activeUser={activeUser}
          initialTab={settingsState.tab}
          onChangeLocale={setLocale}
          onUpdatePolicy={handleUpdatePolicy}
          onResetRoom={handleResetDemo}
          onRoomMutated={() => loadRoomsAndActive(room.id)}
          onClose={() => setSettingsState((prev) => ({ ...prev, open: false }))}
        />
      )}
    </div>
  );
}
