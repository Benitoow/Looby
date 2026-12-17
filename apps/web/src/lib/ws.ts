import type { WsServerEvent } from '@looby/shared';

export function connectRoomSocket(
  roomId: string,
  viewerId: string,
  onEvent: (event: WsServerEvent) => void,
  onStatusChange?: (connected: boolean) => void,
): { updateSubscription: (nextRoomId: string, nextViewerId: string) => void; close: () => void } {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  let currentRoomId = roomId;
  let currentViewerId = viewerId;
  let ws: WebSocket | null = null;
  let closed = false;
  let reconnectTimer: number | undefined;

  const openSocket = () => {
    if (closed) return;
    const url = `${protocol}//${window.location.host}/ws?roomId=${encodeURIComponent(currentRoomId)}&viewerId=${encodeURIComponent(currentViewerId)}`;
    ws = new WebSocket(url);

    ws.onopen = () => {
      onStatusChange?.(true);
    };

    ws.onmessage = (msg) => {
      try {
        const parsed = JSON.parse(String(msg.data)) as WsServerEvent;
        onEvent(parsed);
      } catch {
        // Ignore malformed messages
      }
    };

    ws.onclose = () => {
      onStatusChange?.(false);
      if (!closed) {
        reconnectTimer = window.setTimeout(openSocket, 1200);
      }
    };
  };

  openSocket();

  return {
    updateSubscription: (nextRoomId: string, nextViewerId: string) => {
      currentRoomId = nextRoomId;
      currentViewerId = nextViewerId;
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'subscribe', roomId: nextRoomId, viewerId: nextViewerId }));
      }
    },
    close: () => {
      closed = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      ws?.close();
    },
  };
}
