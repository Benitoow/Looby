package server

import (
	"encoding/json"
	"net/http"
	"sync"

	"github.com/gorilla/websocket"

	"github.com/Benitoow/Looby/internal/protocol"
	"github.com/Benitoow/Looby/internal/store"
)

type wsClient struct {
	conn     *websocket.Conn
	mu       sync.Mutex
	roomID   string
	viewerID string
}

func (c *wsClient) sendJSON(event protocol.WsServerEvent) {
	c.mu.Lock()
	defer c.mu.Unlock()
	_ = c.conn.WriteJSON(event)
}

type WsHub struct {
	mu      sync.RWMutex
	clients map[*wsClient]struct{}
	upgrader websocket.Upgrader
}

func NewWsHub() *WsHub {
	return &WsHub{
		clients: make(map[*wsClient]struct{}),
		upgrader: websocket.Upgrader{
			CheckOrigin: func(_ *http.Request) bool { return true },
		},
	}
}

func (h *WsHub) HandleWS(s *store.LoobyStore) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		conn, err := h.upgrader.Upgrade(w, r, nil)
		if err != nil {
			return
		}

		roomID := r.URL.Query().Get("roomId")
		if roomID == "" {
			roomID = "room_general"
		}
		viewerID := r.URL.Query().Get("viewerId")

		client := &wsClient{
			conn:     conn,
			roomID:   roomID,
			viewerID: viewerID,
		}

		h.mu.Lock()
		h.clients[client] = struct{}{}
		h.mu.Unlock()

		// Send initial projected room snapshot
		s.RLock()
		if room, ok := s.GetRoomLocked(roomID); ok {
			view := store.ProjectRoomForViewer(room, viewerID)
			s.RUnlock()
			client.sendJSON(protocol.WsServerEvent{Type: "room:snapshot", Room: &view})
		} else {
			s.RUnlock()
		}

		go func() {
			defer func() {
				h.mu.Lock()
				delete(h.clients, client)
				h.mu.Unlock()
				_ = conn.Close()
			}()

			for {
				_, raw, err := conn.ReadMessage()
				if err != nil {
					return
				}
				var msg struct {
					Type     string `json:"type"`
					RoomID   string `json:"roomId"`
					ViewerID string `json:"viewerId"`
				}
				if err := json.Unmarshal(raw, &msg); err != nil {
					continue
				}
				if msg.Type == "subscribe" {
					h.mu.Lock()
					if msg.RoomID != "" {
						client.roomID = msg.RoomID
					}
					client.viewerID = msg.ViewerID
					subRoom := client.roomID
					subViewer := client.viewerID
					h.mu.Unlock()

					s.RLock()
					if room, ok := s.GetRoomLocked(subRoom); ok {
						view := store.ProjectRoomForViewer(room, subViewer)
						s.RUnlock()
						client.sendJSON(protocol.WsServerEvent{Type: "room:snapshot", Room: &view})
					} else {
						s.RUnlock()
					}
				}
			}
		}()
	}
}

func (h *WsHub) BroadcastRoomSnapshot(s *store.LoobyStore, roomID string) {
	h.mu.RLock()
	targets := make([]*wsClient, 0)
	for c := range h.clients {
		if c.roomID == roomID {
			targets = append(targets, c)
		}
	}
	h.mu.RUnlock()

	if len(targets) == 0 {
		return
	}

	s.RLock()
	room, ok := s.GetRoomLocked(roomID)
	if !ok {
		s.RUnlock()
		return
	}
	views := make([]protocol.RoomView, len(targets))
	for i, c := range targets {
		views[i] = store.ProjectRoomForViewer(room, c.viewerID)
	}
	s.RUnlock()

	for i, c := range targets {
		v := views[i]
		c.sendJSON(protocol.WsServerEvent{Type: "room:snapshot", Room: &v})
	}
}

func (h *WsHub) BroadcastMessageCreated(roomID string, msg protocol.RoomMessage) {
	h.mu.RLock()
	targets := make([]*wsClient, 0)
	for c := range h.clients {
		if c.roomID == roomID {
			targets = append(targets, c)
		}
	}
	h.mu.RUnlock()

	for _, c := range targets {
		m := msg
		c.sendJSON(protocol.WsServerEvent{Type: "message:created", RoomID: roomID, Message: &m})
	}
}

func (h *WsHub) BroadcastTaskUpdated(s *store.LoobyStore, roomID string, task *store.AgentTaskRecord) {
	h.mu.RLock()
	targets := make([]*wsClient, 0)
	for c := range h.clients {
		if c.roomID == roomID {
			targets = append(targets, c)
		}
	}
	h.mu.RUnlock()

	if len(targets) == 0 {
		return
	}

	s.RLock()
	projected := make([]protocol.AgentTaskPublic, len(targets))
	for i, c := range targets {
		projected[i] = store.ProjectTaskForViewer(task, c.viewerID)
	}
	s.RUnlock()

	for i, c := range targets {
		p := projected[i]
		c.sendJSON(protocol.WsServerEvent{Type: "task:updated", RoomID: roomID, Task: &p})
	}
}

func (h *WsHub) BroadcastDispatcherBlocked(roomID, code, reason string) {
	h.mu.RLock()
	targets := make([]*wsClient, 0)
	for c := range h.clients {
		if c.roomID == roomID {
			targets = append(targets, c)
		}
	}
	h.mu.RUnlock()

	for _, c := range targets {
		c.sendJSON(protocol.WsServerEvent{Type: "dispatcher:blocked", RoomID: roomID, Code: code, Reason: reason})
	}
}
