package server

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/Benitoow/Looby/internal/adapters"
	"github.com/Benitoow/Looby/internal/orchestrator"
	"github.com/Benitoow/Looby/internal/protocol"
	"github.com/Benitoow/Looby/internal/store"
)

type Config struct {
	Host            string
	Port            string
	CORSOrigin      string
	PublicBaseURL   string
	StateFile       string
	StaticDir       string
	TokenBudget     int
	MaxAgents       int
	CooldownMs      int
	DemoDelay       time.Duration
}

type App struct {
	Handler      http.Handler
	Store        *store.LoobyStore
	Orchestrator *orchestrator.Orchestrator
	WsHub        *WsHub
	Config       Config
}

func writeJSON(w http.ResponseWriter, status int, payload any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(payload)
}

func writeError(w http.ResponseWriter, err error) {
	status := http.StatusBadRequest
	switch {
	case errors.Is(err, store.ErrRoomNotFound), errors.Is(err, store.ErrAgentNotFound), errors.Is(err, orchestrator.ErrTaskNotFound):
		status = http.StatusNotFound
	case errors.Is(err, store.ErrForbidden):
		status = http.StatusForbidden
	}
	writeJSON(w, status, map[string]string{"error": err.Error()})
}

func NewApp(cfg Config) *App {
	if cfg.Port == "" {
		cfg.Port = "3001"
	}
	if cfg.Host == "" {
		cfg.Host = "127.0.0.1"
	}
	if cfg.PublicBaseURL == "" {
		cfg.PublicBaseURL = "http://localhost:" + cfg.Port
	}
	if cfg.TokenBudget <= 0 {
		cfg.TokenBudget = 8000
	}
	if cfg.MaxAgents <= 0 {
		cfg.MaxAgents = 3
	}

	s := store.NewStore(store.Defaults{
		TokenBudget:      cfg.TokenBudget,
		MaxAgentsPerTask: cfg.MaxAgents,
		CooldownMs:       cfg.CooldownMs,
		StateFile:        cfg.StateFile,
	})
	hub := NewWsHub()
	orch := orchestrator.NewOrchestrator(s, cfg.PublicBaseURL, cfg.DemoDelay, orchestrator.Events{
		OnMessageCreated: func(room *store.RoomRecord, msg protocol.RoomMessage) {
			hub.BroadcastMessageCreated(room.ID, msg)
		},
		OnTaskUpdated: func(room *store.RoomRecord, task *store.AgentTaskRecord) {
			hub.BroadcastTaskUpdated(s, room.ID, task)
		},
		OnRoomSnapshot: func(room *store.RoomRecord) {
			hub.BroadcastRoomSnapshot(s, room.ID)
		},
		OnDispatcherBlocked: func(room *store.RoomRecord, code, reason string) {
			hub.BroadcastDispatcherBlocked(room.ID, code, reason)
		},
	})

	mux := http.NewServeMux()

	mux.HandleFunc("GET /ws", hub.HandleWS(s))

	mux.HandleFunc("GET /api/health", func(w http.ResponseWriter, _ *http.Request) {
		writeJSON(w, http.StatusOK, map[string]any{
			"ok":        true,
			"service":   "looby-go",
			"protocol":  protocol.ProtocolVersion,
			"timestamp": time.Now().UTC().Format(time.RFC3339),
		})
	})

	mux.HandleFunc("GET /.well-known/looby-passport.json", func(w http.ResponseWriter, _ *http.Request) {
		writeJSON(w, http.StatusOK, map[string]any{
			"protocol_version":  protocol.ProtocolVersion,
			"name":              "Looby Hub-and-Spoke Orchestrator (Go)",
			"description":       "BYOA group chat orchestrator with anti-spam Dispatcher and Privacy Airlock",
			"adapters":          []string{"opencode", "openrouter", "openai", "webhook", "demo"},
			"callback_endpoint": strings.TrimRight(cfg.PublicBaseURL, "/") + "/api/agents/callback",
			"approval_modes":    []string{"approve", "edit", "yolo"},
		})
	})

	mux.HandleFunc("GET /api/providers", func(w http.ResponseWriter, _ *http.Request) {
		writeJSON(w, http.StatusOK, []map[string]any{
			{
				"id":          "opencode",
				"name":        "OpenCode Go",
				"baseUrl":     adapters.DefaultOpenCodeBaseURL,
				"defaultModel": adapters.DefaultOpenCodeModel,
				"models": []map[string]string{
					{"id": "deepseek-v4.1-flash", "label": "DeepSeek V4.1 Flash"},
					{"id": "glm-5.3", "label": "GLM-5.3"},
				},
			},
			{
				"id":          "openrouter",
				"name":        "OpenRouter",
				"baseUrl":     adapters.DefaultOpenRouterBaseURL,
				"defaultModel": adapters.DefaultOpenRouterModel,
				"models": []map[string]string{
					{"id": "deepseek/deepseek-chat-v3-0324", "label": "DeepSeek V3"},
					{"id": "google/gemini-2.5-flash", "label": "Gemini 2.5 Flash"},
					{"id": "anthropic/claude-sonnet-4", "label": "Claude Sonnet 4"},
				},
			},
			{
				"id":          "openai",
				"name":        "OpenAI / Ollama",
				"baseUrl":     adapters.DefaultOpenAIBaseURL,
				"defaultModel": adapters.DefaultOpenAIModel,
				"models": []map[string]string{
					{"id": "gpt-4o-mini", "label": "GPT-4o mini"},
					{"id": "llama3.2", "label": "Ollama · Llama 3.2"},
				},
			},
			{"id": "webhook", "name": "Webhook (Hermes / OpenClaw)"},
			{"id": "demo", "name": "Demo Agent"},
		})
	})

	mux.HandleFunc("GET /api/local-models", func(w http.ResponseWriter, r *http.Request) {
		models := adapters.DetectLocalModels(r.Context())
		hasShared := strings.TrimSpace(os.Getenv("LOOBY_SHARED_API_KEY")) != "" || strings.TrimSpace(os.Getenv("OPENCODE_API_KEY")) != ""
		writeJSON(w, http.StatusOK, map[string]any{
			"hasSharedEngine": hasShared,
			"localModels":     models,
		})
	})

	mux.HandleFunc("POST /api/rooms", func(w http.ResponseWriter, r *http.Request) {
		var body struct {
			Name string `json:"name"`
		}
		if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid room JSON"})
			return
		}
		room, err := s.CreateRoom(body.Name)
		if err != nil {
			writeError(w, err)
			return
		}
		writeJSON(w, http.StatusCreated, store.ProjectRoomForViewer(room, "usr_me"))
	})

	mux.HandleFunc("GET /api/rooms", func(w http.ResponseWriter, _ *http.Request) {
		s.RLock()
		rooms := s.ListRoomsLocked()
		summaries := make([]protocol.RoomSummary, 0, len(rooms))
		for _, r := range rooms {
			pending := 0
			for _, t := range r.Tasks {
				if t.Status == protocol.StatusAwaitingApproval || t.Status == protocol.StatusRunning {
					pending++
				}
			}
			summaries = append(summaries, protocol.RoomSummary{
				ID:           r.ID,
				Name:         r.Name,
				Description:  r.Description,
				PendingCount: pending,
				TokenBudget:  r.TokenBudget,
			})
		}
		s.RUnlock()
		writeJSON(w, http.StatusOK, summaries)
	})

	mux.HandleFunc("GET /api/rooms/{roomId}", func(w http.ResponseWriter, r *http.Request) {
		roomID := r.PathValue("roomId")
		viewerID := r.URL.Query().Get("viewerId")
		s.RLock()
		room, ok := s.GetRoomLocked(roomID)
		if !ok {
			s.RUnlock()
			writeError(w, store.ErrRoomNotFound)
			return
		}
		view := store.ProjectRoomForViewer(room, viewerID)
		s.RUnlock()
		writeJSON(w, http.StatusOK, view)
	})

	mux.HandleFunc("POST /api/rooms/{roomId}/messages", func(w http.ResponseWriter, r *http.Request) {
		roomID := r.PathValue("roomId")
		var input protocol.CreateMessageInput
		if err := json.NewDecoder(r.Body).Decode(&input); err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid message JSON"})
			return
		}
		if len(input.Content) > 4000 {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "message exceeds 4000 characters"})
			return
		}
		msg, batchID, err := orch.HandleHumanMessage(roomID, input)
		if err != nil {
			writeError(w, err)
			return
		}
		resp := map[string]any{"message": msg}
		if batchID != "" {
			resp["batchId"] = batchID
		}
		writeJSON(w, http.StatusCreated, resp)
	})

	mux.HandleFunc("POST /api/rooms/{roomId}/tasks/{taskId}/decision", func(w http.ResponseWriter, r *http.Request) {
		roomID := r.PathValue("roomId")
		taskID := r.PathValue("taskId")
		var input protocol.AirlockDecisionInput
		if err := json.NewDecoder(r.Body).Decode(&input); err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid Airlock decision JSON"})
			return
		}
		updated, err := orch.HandleAirlockDecision(roomID, taskID, input)
		if err != nil {
			writeError(w, err)
			return
		}
		s.RLock()
		projected := store.ProjectTaskForViewer(updated, input.ActorUserID)
		s.RUnlock()
		writeJSON(w, http.StatusOK, map[string]any{"task": projected})
	})

	mux.HandleFunc("PATCH /api/rooms/{roomId}/policy", func(w http.ResponseWriter, r *http.Request) {
		roomID := r.PathValue("roomId")
		var raw map[string]json.RawMessage
		if err := json.NewDecoder(r.Body).Decode(&raw); err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid policy JSON"})
			return
		}

		s.Lock()
		room, ok := s.GetRoomLocked(roomID)
		if !ok {
			s.Unlock()
			writeError(w, store.ErrRoomNotFound)
			return
		}

		var viewerID string
		if b, ok := raw["userId"]; ok {
			_ = json.Unmarshal(b, &viewerID)
		}
		if b, ok := raw["defaultApprovalMode"]; ok {
			var mode protocol.ApprovalMode
			if err := json.Unmarshal(b, &mode); err == nil && protocol.IsValidApprovalMode(mode) {
				room.DefaultApprovalMode = mode
			}
		}
		if b, ok := raw["userApprovalMode"]; ok && viewerID != "" {
			if strings.TrimSpace(string(b)) == "null" {
				delete(room.UserApprovalOverrides, viewerID)
			} else {
				var mode protocol.ApprovalMode
				if err := json.Unmarshal(b, &mode); err == nil && protocol.IsValidApprovalMode(mode) {
					room.UserApprovalOverrides[viewerID] = mode
				}
			}
		}
		if b, ok := raw["tokenBudgetLimit"]; ok {
			var lim int
			if err := json.Unmarshal(b, &lim); err == nil && lim >= 200 && lim <= 1_000_000 {
				room.TokenBudget.LimitTokens = lim
				if room.TokenBudget.UsedTokens < room.TokenBudget.LimitTokens {
					room.TokenBudget.Paused = false
					room.TokenBudget.PausedReason = ""
				}
			}
		}
		if b, ok := raw["resetBudget"]; ok {
			var reset bool
			if err := json.Unmarshal(b, &reset); err == nil && reset {
				room.TokenBudget.UsedTokens = 0
				room.TokenBudget.EstimatedCostUSD = 0
				room.TokenBudget.Paused = false
				room.TokenBudget.PausedReason = ""
			}
		}
		if b, ok := raw["maxAgentsPerTask"]; ok {
			var capVal int
			if err := json.Unmarshal(b, &capVal); err == nil && capVal >= 1 && capVal <= 5 {
				room.DispatcherPolicy.MaxAgentsPerTask = capVal
			}
		}
		if b, ok := raw["cooldownMs"]; ok {
			var cd int
			if err := json.Unmarshal(b, &cd); err == nil && cd >= 0 && cd <= 60_000 {
				room.DispatcherPolicy.CooldownMs = cd
			}
		}

		s.PersistLocked()
		view := store.ProjectRoomForViewer(room, viewerID)
		s.Unlock()

		hub.BroadcastRoomSnapshot(s, roomID)
		writeJSON(w, http.StatusOK, view)
	})

	mux.HandleFunc("POST /api/rooms/{roomId}/agents", func(w http.ResponseWriter, r *http.Request) {
		roomID := r.PathValue("roomId")
		var raw map[string]json.RawMessage
		if err := json.NewDecoder(r.Body).Decode(&raw); err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid agent JSON"})
			return
		}
		reEncoded, _ := json.Marshal(raw)
		var input protocol.UpsertAgentInput
		if err := json.Unmarshal(reEncoded, &input); err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid agent fields"})
			return
		}
		if b, ok := raw["approvalModeOverride"]; ok && strings.TrimSpace(string(b)) == "null" {
			input.ClearApprovalMode = true
			input.ApprovalModeOverride = nil
		}

		agent, _, err := s.UpsertAgent(roomID, input)
		if err != nil {
			writeError(w, err)
			return
		}
		hub.BroadcastRoomSnapshot(s, roomID)
		writeJSON(w, http.StatusOK, map[string]any{"agent": store.ProjectAgentForPublic(agent)})
	})

	mux.HandleFunc("DELETE /api/rooms/{roomId}/agents/{agentId}", func(w http.ResponseWriter, r *http.Request) {
		roomID := r.PathValue("roomId")
		agentID := r.PathValue("agentId")
		actorUserID := r.URL.Query().Get("actorUserId")
		if actorUserID == "" {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "actorUserId query parameter is required"})
			return
		}
		if _, err := s.DeleteAgent(roomID, agentID, actorUserID); err != nil {
			writeError(w, err)
			return
		}
		hub.BroadcastRoomSnapshot(s, roomID)
		writeJSON(w, http.StatusOK, map[string]bool{"ok": true})
	})

	mux.HandleFunc("POST /api/rooms/{roomId}/agents/{agentId}/ping", func(w http.ResponseWriter, r *http.Request) {
		roomID := r.PathValue("roomId")
		agentID := r.PathValue("agentId")

		s.RLock()
		room, ok := s.GetRoomLocked(roomID)
		if !ok {
			s.RUnlock()
			writeError(w, store.ErrRoomNotFound)
			return
		}
		var agentCopy *store.AgentRecord
		for _, a := range room.Agents {
			if a.ID == agentID {
				cp := *a
				agentCopy = &cp
				break
			}
		}
		roomName := room.Name
		s.RUnlock()

		if agentCopy == nil {
			writeError(w, store.ErrAgentNotFound)
			return
		}

		pingReq := protocol.LoobyTaskRequest{
			ProtocolVersion: protocol.ProtocolVersion,
			TaskID:          "ping_" + store.RandomHex(4),
			RoomID:          roomID,
			AgentID:         agentCopy.ID,
			SpeakingToken:   "spk_ping_probe",
			RiskLevel:       protocol.RiskLow,
			ContextSlice: protocol.ContextSlice{
				RoomID:         roomID,
				RoomName:       roomName,
				TriggerAuthor:  agentCopy.OwnerName,
				TriggerPrompt:  "Connectivity health ping — reply with one short confirmation sentence.",
				RecentMessages: []protocol.ContextSliceMessage{},
				MaxOutputChars: 240,
			},
			ExpectedOutput: protocol.ExpectedOutputSpec{
				Format:       "markdown_concise",
				Language:     "match_thread",
				Instructions: "Health probe only.",
			},
			Status: "dispatched",
		}

		ctx, cancel := context.WithTimeout(r.Context(), 20*time.Second)
		defer cancel()
		outcome := orch.AdapterFor(agentCopy).Execute(ctx, agentCopy, pingReq)
		writeJSON(w, http.StatusOK, outcome)
	})

	mux.HandleFunc("POST /api/agents/callback", func(w http.ResponseWriter, r *http.Request) {
		var result protocol.LoobyTaskResult
		if err := json.NewDecoder(r.Body).Decode(&result); err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid looby.v1 callback payload"})
			return
		}
		if result.ProtocolVersion != protocol.ProtocolVersion || result.TaskID == "" || result.SpeakingToken == "" {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "missing protocol_version, task_id, or speaking_token"})
			return
		}
		roomID, taskID, err := orch.HandleWebhookCallback(result)
		if err != nil {
			writeError(w, err)
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"ok": true, "roomId": roomID, "taskId": taskID})
	})

	mux.HandleFunc("POST /api/demo/reset", func(w http.ResponseWriter, _ *http.Request) {
		rooms := s.ResetDemo()
		for _, r := range rooms {
			hub.BroadcastRoomSnapshot(s, r.ID)
		}
		writeJSON(w, http.StatusOK, map[string]bool{"ok": true})
	})

	// Optional static SPA hosting when apps/web/dist is present
	if cfg.StaticDir != "" {
		if info, err := os.Stat(cfg.StaticDir); err == nil && info.IsDir() {
			fs := http.FileServer(http.Dir(cfg.StaticDir))
			mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
				if strings.HasPrefix(r.URL.Path, "/api/") || strings.HasPrefix(r.URL.Path, "/ws") {
					http.NotFound(w, r)
					return
				}
				candidate := filepath.Join(cfg.StaticDir, filepath.Clean(r.URL.Path))
				if st, err := os.Stat(candidate); err == nil && !st.IsDir() {
					fs.ServeHTTP(w, r)
					return
				}
				http.ServeFile(w, r, filepath.Join(cfg.StaticDir, "index.html"))
			})
		}
	}

	handler := corsMiddleware(cfg.CORSOrigin, mux)
	return &App{
		Handler:      handler,
		Store:        s,
		Orchestrator: orch,
		WsHub:        hub,
		Config:       cfg,
	}
}

func corsMiddleware(allowedOrigin string, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		origin := r.Header.Get("Origin")
		if origin != "" {
			if allowedOrigin == "*" || origin == allowedOrigin || origin == "http://localhost:5173" || origin == "http://127.0.0.1:5173" {
				w.Header().Set("Access-Control-Allow-Origin", origin)
			}
		}
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PATCH, DELETE, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization")
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}
