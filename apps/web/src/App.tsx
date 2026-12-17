import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AgentPassportPublic, RiskLevel, RoomView } from '@looby/shared';
import { api, type RoomSummary } from './lib/api.js';
import { connectRoomSocket } from './lib/ws.js';
import { HeaderBar } from './components/HeaderBar.js';
import { HumanThread } from './components/HumanThread.js';
import { MessageComposer } from './components/MessageComposer.js';
import { HubSidebar } from './components/HubSidebar.js';
import { AgentPassportModal } from './components/AgentPassportModal.js';

export function App() {
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [activeRoomId, setActiveRoomId] = useState<string>('room_lisbon');
  const [activeUserId, setActiveUserId] = useState<string>('usr_lucas');
  const [room, setRoom] = useState<RoomView | null>(null);
  const [wsConnected, setWsConnected] = useState(false);
  const [mobileTab, setMobileTab] = useState<'thread' | 'hub'>('thread');
  const [blockedNotice, setBlockedNotice] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [passportModal, setPassportModal] = useState<{ open: boolean; agent: AgentPassportPublic | null }>({
    open: false,
    agent: null,
  });

  const socketRef = useRef<ReturnType<typeof connectRoomSocket> | null>(null);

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
            const exists = prev.tasks.some((t) => t.taskId === event.task.taskId);
            const tasks = exists
              ? prev.tasks.map((t) => (t.taskId === event.task.taskId ? event.task : t))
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
    return room.tasks.filter((t) => t.status === 'running' || t.status === 'awaiting_approval').length;
  }, [room]);

  const handleSendMessage = async (content: string, riskLevel?: RiskLevel) => {
    if (!room || !activeUser) return;
    setBlockedNotice(null);
    await api.sendMessage(room.id, { authorId: activeUser.id, content, riskLevel });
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
    <div className="flex h-screen flex-col overflow-hidden bg-[#F7F7F5]">
      <HeaderBar
        rooms={rooms}
        activeRoom={room}
        activeUser={activeUser}
        wsConnected={wsConnected}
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
        onResetDemo={() => void handleResetDemo()}
        onChangeMobileTab={setMobileTab}
      />

      {loadError ? (
        <main className="flex flex-1 items-center justify-center p-6">
          <div className="max-w-md rounded-xl border border-[#E2E2DC] bg-white p-6 text-center shadow-xs">
            <h2 className="text-base font-bold text-[#181A1F]">Connecting to Looby Server</h2>
            <p className="mt-2 text-sm text-[#5E6472]">{loadError}</p>
            <button
              type="button"
              onClick={() => void loadRoomsAndActive(activeRoomId, activeUserId)}
              className="mt-4 rounded-lg bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF]"
            >
              Retry Connection
            </button>
          </div>
        </main>
      ) : !room || !activeUser ? (
        <main className="flex flex-1 items-center justify-center text-sm text-[#5E6472]">
          Loading workspace...
        </main>
      ) : (
        <main className="mx-auto flex min-h-0 w-full max-w-[1440px] flex-1 overflow-hidden">
          <section
            className={`min-w-0 flex-1 flex-col ${mobileTab === 'thread' ? 'flex' : 'hidden lg:flex'}`}
            aria-label="Human conversation thread"
          >
            <HumanThread room={room} activeUserId={activeUser.id} onDecideTask={handleDecideTask} />
            <MessageComposer
              room={room}
              activeUser={activeUser}
              blockedNotice={blockedNotice}
              onSend={handleSendMessage}
            />
          </section>

          <div
            className={`w-full shrink-0 lg:w-[390px] xl:w-[410px] ${
              mobileTab === 'hub' ? 'flex flex-col' : 'hidden lg:flex lg:flex-col'
            }`}
            aria-label="The Hub orchestration dashboard"
          >
            <HubSidebar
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
          roomId={room.id}
          activeUser={activeUser}
          existingAgent={passportModal.agent}
          onClose={() => setPassportModal({ open: false, agent: null })}
          onSaved={() => loadRoomsAndActive(room.id, activeUser.id)}
        />
      )}
    </div>
  );
}
