package server

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/Benitoow/Looby/internal/protocol"
)

func doJSON(t *testing.T, handler http.Handler, method, path string, body any) *httptest.ResponseRecorder {
	t.Helper()
	var buf bytes.Buffer
	if body != nil {
		if err := json.NewEncoder(&buf).Encode(body); err != nil {
			t.Fatalf("marshal body: %v", err)
		}
	}
	req := httptest.NewRequest(method, path, &buf)
	req.Header.Set("Content-Type", "application/json")
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	return rec
}

func TestServer_E2EEmptyStartCreateAgentAndAirlockFlow(t *testing.T) {
	app := NewApp(Config{DemoDelay: 5 * time.Millisecond, CooldownMs: 0})

	// 0. Room starts completely empty (0 messages, 0 fake agents)
	initRec := doJSON(t, app.Handler, http.MethodGet, "/api/rooms/room_general?viewerId=usr_me", nil)
	if initRec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", initRec.Code)
	}
	var initRoom protocol.RoomView
	_ = json.NewDecoder(initRec.Body).Decode(&initRoom)
	if len(initRoom.Messages) != 0 || len(initRoom.Agents) != 0 {
		t.Fatalf("expected 0 messages and 0 agents initially, got %d msgs, %d agents", len(initRoom.Messages), len(initRoom.Agents))
	}

	// 1. Add a real agent explicitly for usr_me
	addRec := doJSON(t, app.Handler, http.MethodPost, "/api/rooms/room_general/agents", map[string]any{
		"ownerId":            "usr_me",
		"name":               "Mon Assistant",
		"handle":             "mon-assistant",
		"specialty":          "Budget & notes",
		"adapterType":        "demo",
		"demoLeakSimulation": true,
	})
	if addRec.Code != http.StatusOK {
		t.Fatalf("expected 200 adding agent, got %d: %s", addRec.Code, addRec.Body.String())
	}

	// 2. Trigger @looby
	rec := doJSON(t, app.Handler, http.MethodPost, "/api/rooms/room_general/messages", map[string]any{
		"authorId": "usr_me",
		"content":  "@looby résume mes notes",
	})
	if rec.Code != http.StatusCreated {
		t.Fatalf("expected 201, got %d", rec.Code)
	}

	time.Sleep(80 * time.Millisecond)

	roomRec := doJSON(t, app.Handler, http.MethodGet, "/api/rooms/room_general?viewerId=usr_me", nil)
	var room protocol.RoomView
	_ = json.NewDecoder(roomRec.Body).Decode(&room)
	if len(room.Tasks) != 1 {
		t.Fatalf("expected 1 task, got %d", len(room.Tasks))
	}
	task := room.Tasks[0]
	if task.SanitizedOutput == nil || strings.Contains(*task.SanitizedOutput, "sk-proj-") {
		t.Fatalf("expected sanitized draft for owner")
	}

	// 3. Edit & approve -> single synthesis card
	dec := doJSON(t, app.Handler, http.MethodPost, "/api/rooms/room_general/tasks/"+task.TaskID+"/decision", map[string]any{
		"actorUserId": "usr_me",
		"decision":    "edit",
		"editedText":  "Résumé propre validé.",
	})
	if dec.Code != http.StatusOK {
		t.Fatalf("expected 200 deciding task, got %d", dec.Code)
	}

	finalRec := doJSON(t, app.Handler, http.MethodGet, "/api/rooms/room_general?viewerId=usr_me", nil)
	var finalRoom protocol.RoomView
	_ = json.NewDecoder(finalRec.Body).Decode(&finalRoom)

	synthCount := 0
	for _, m := range finalRoom.Messages {
		if m.Kind == "orchestrator_synthesis" {
			synthCount++
			if !strings.Contains(m.Content, "Résumé propre validé") {
				t.Fatalf("expected synthesis to contain edited text")
			}
		}
	}
	if synthCount != 1 {
		t.Fatalf("expected exactly 1 synthesis message, got %d", synthCount)
	}
}

// TestLiveOpenCodeGo runs only when OPENCODE_TEST_KEY is supplied in the environment.
func TestLiveOpenCodeGo(t *testing.T) {
	apiKey := os.Getenv("OPENCODE_TEST_KEY")
	if apiKey == "" {
		t.Skip("OPENCODE_TEST_KEY not set; skipping live OpenCode Go test")
	}

	app := NewApp(Config{CooldownMs: 0})
	addRec := doJSON(t, app.Handler, http.MethodPost, "/api/rooms/room_general/agents", map[string]any{
		"ownerId":     "usr_me",
		"name":        "DeepSeek Flash",
		"handle":      "ds-flash",
		"specialty":   "Fast concise answers",
		"adapterType": "opencode",
		"modelName":   "deepseek-v4.1-flash",
		"apiKey":      apiKey,
	})
	if addRec.Code != http.StatusOK {
		t.Fatalf("expected 200 adding opencode agent, got %d: %s", addRec.Code, addRec.Body.String())
	}

	var added struct {
		Agent protocol.AgentPassportPublic `json:"agent"`
	}
	_ = json.NewDecoder(addRec.Body).Decode(&added)

	pingRec := doJSON(t, app.Handler, http.MethodPost, "/api/rooms/room_general/agents/"+added.Agent.ID+"/ping", map[string]any{})
	if pingRec.Code != http.StatusOK {
		t.Fatalf("expected 200 on ping, got %d: %s", pingRec.Code, pingRec.Body.String())
	}
	var pingRes struct {
		Kind   string                    `json:"kind"`
		Error  string                    `json:"error"`
		Result *protocol.LoobyTaskResult `json:"result"`
	}
	_ = json.NewDecoder(pingRec.Body).Decode(&pingRes)
	if pingRes.Kind != "completed" || pingRes.Result == nil || strings.TrimSpace(pingRes.Result.Output) == "" {
		t.Fatalf("expected live OpenCode Go DeepSeek V4.1 Flash completion, got kind=%s err=%s", pingRes.Kind, pingRes.Error)
	}
}
