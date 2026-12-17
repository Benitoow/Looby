import type { FastifyInstance } from 'fastify';
import type WebSocket from 'ws';
import type { RoomMessage, WsServerEvent } from '@looby/shared';
import {
  projectRoomForViewer,
  projectTaskForViewer,
  type AgentTaskRecord,
  type LoobyStore,
  type RoomRecord,
} from '../store/memory-store.js';

interface WsSubscriber {
  socket: WebSocket;
  roomId: string;
  viewerId?: string;
}

export class WsHub {
  private subscribers = new Set<WsSubscriber>();

  add(sub: WsSubscriber): void {
    this.subscribers.add(sub);
  }

  remove(sub: WsSubscriber): void {
    this.subscribers.delete(sub);
  }

  private send(socket: WebSocket, event: WsServerEvent): void {
    if (socket.readyState === 1) {
      socket.send(JSON.stringify(event));
    }
  }

  broadcastRoomSnapshot(room: RoomRecord): void {
    for (const sub of this.subscribers) {
      if (sub.roomId === room.id) {
        this.send(sub.socket, {
          type: 'room:snapshot',
          room: projectRoomForViewer(room, sub.viewerId),
        });
      }
    }
  }

  broadcastMessageCreated(room: RoomRecord, message: RoomMessage): void {
    for (const sub of this.subscribers) {
      if (sub.roomId === room.id) {
        this.send(sub.socket, {
          type: 'message:created',
          roomId: room.id,
          message,
        });
      }
    }
  }

  broadcastTaskUpdated(room: RoomRecord, task: AgentTaskRecord): void {
    for (const sub of this.subscribers) {
      if (sub.roomId === room.id) {
        this.send(sub.socket, {
          type: 'task:updated',
          roomId: room.id,
          task: projectTaskForViewer(task, sub.viewerId),
        });
      }
    }
  }

  broadcastDispatcherBlocked(
    room: RoomRecord,
    payload: { reason: string; code: 'BUDGET_PAUSED' | 'COOLDOWN' | 'DUPLICATE' | 'NO_AGENTS' },
  ): void {
    for (const sub of this.subscribers) {
      if (sub.roomId === room.id) {
        this.send(sub.socket, {
          type: 'dispatcher:blocked',
          roomId: room.id,
          reason: payload.reason,
          code: payload.code,
        });
      }
    }
  }
}

export function registerWsRoute(app: FastifyInstance, store: LoobyStore, hub: WsHub): void {
  app.get('/ws', { websocket: true }, (socket, req) => {
    const query = req.query as { roomId?: string; viewerId?: string };
    const sub: WsSubscriber = {
      socket,
      roomId: query.roomId || 'room_lisbon',
      viewerId: query.viewerId,
    };

    hub.add(sub);

    const initialRoom = store.getRoom(sub.roomId);
    if (initialRoom) {
      socket.send(
        JSON.stringify({
          type: 'room:snapshot',
          room: projectRoomForViewer(initialRoom, sub.viewerId),
        } satisfies WsServerEvent),
      );
    }

    socket.on('message', (raw) => {
      try {
        const parsed = JSON.parse(raw.toString()) as { type?: string; roomId?: string; viewerId?: string };
        if (parsed.type === 'subscribe') {
          if (parsed.roomId) sub.roomId = parsed.roomId;
          sub.viewerId = parsed.viewerId;
          const room = store.getRoom(sub.roomId);
          if (room) {
            socket.send(
              JSON.stringify({
                type: 'room:snapshot',
                room: projectRoomForViewer(room, sub.viewerId),
              } satisfies WsServerEvent),
            );
          }
        }
      } catch {
        // Ignore malformed client frames
      }
    });

    socket.on('close', () => {
      hub.remove(sub);
    });
  });
}
