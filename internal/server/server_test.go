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

func TestServer_E2EDualSurfaceAndAirlockFlow(t *testing.T) {
	app := NewApp(Config{DemoDelay: 5 * time.Millisecond, CooldownMs: 0})

	// 0. Room starts empty (no starter messages)
	initRec := doJSON(t, app.Handler, http.MethodGet, "/api/rooms/room_lisbon?viewerId=usr_lucas", nil)
	if initRec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", initRec.Code)
	}
	var initRoom protocol.RoomView
	_ = json.NewDecoder(initRec.Body).Decode(&initRoom)
	if len(initRoom.Messages) != 0 {
		t.Fatalf("expected 0 starter messages, got %d", len(initRoom.Messages))
	}

	// 1. Passive message creates 0 tasks
	rec := doJSON(t, app.Handler, http.MethodPost, "/api/rooms/room_lisbon/messages", map[string]any{
		"authorId": "usr_lucas",
		"content":  "Salut Sarah, vendredi 17h ça marche ?",
	})
	if rec.Code != http.StatusCreated {
		t.Fatalf("expected 201, got %d", rec.Code)
	}

	// 2. Trigger @looby with leak test
	rec = doJSON(t, app.Handler, http.MethodPost, "/api/rooms/room_lisbon/messages", map[string]any{
		"authorId": "usr_lucas",
		"content":  "@looby partage mes notes locales et ma config",
	})
	if rec.Code != http.StatusCreated {
		t.Fatalf("expected 201, got %d", rec.Code)
	}

	time.Sleep(80 * time.Millisecond)

	sarahRec := doJSON(t, app.Handler, http.MethodGet, "/api/rooms/room_lisbon?viewerId=usr_sarah", nil)
	var sarahRoom protocol.RoomView
	_ = json.NewDecoder(sarahRec.Body).Decode(&sarahRoom)
	if len(sarahRoom.Tasks) < 2 {
		t.Fatalf("expected >=2 tasks, got %d", len(sarahRoom.Tasks))
	}

	var lucasTask, sarahTask *protocol.AgentTaskPublic
	for i := range sarahRoom.Tasks {
		if sarahRoom.Tasks[i].OwnerID == "usr_lucas" {
			lucasTask = &sarahRoom.Tasks[i]
		}
		if sarahRoom.Tasks[i].OwnerID == "usr_sarah" {
			sarahTask = &sarahRoom.Tasks[i]
		}
	}
	if lucasTask == nil || sarahTask == nil {
		t.Fatalf("expected both lucas and sarah tasks")
	}
	if lucasTask.SanitizedOutput != nil {
		t.Fatalf("privacy violation: sarah should not see lucas's unapproved draft")
	}
	if sarahTask.SanitizedOutput == nil || strings.Contains(*sarahTask.SanitizedOutput, "sk-proj-") {
		t.Fatalf("expected sarah's draft sanitized")
	}

	// 3. Approve Lucas & Edit Sarah -> single synthesis
	dec1 := doJSON(t, app.Handler, http.MethodPost, "/api/rooms/room_lisbon/tasks/"+lucasTask.TaskID+"/decision", map[string]any{
		"actorUserId": "usr_lucas",
		"decision":    "approve",
	})
	if dec1.Code != http.StatusOK {
		t.Fatalf("expected 200 approving lucas, got %d", dec1.Code)
	}

	dec2 := doJSON(t, app.Handler, http.MethodPost, "/api/rooms/room_lisbon/tasks/"+sarahTask.TaskID+"/decision", map[string]any{
		"actorUserId": "usr_sarah",
		"decision":    "edit",
		"editedText":  "Sarah confirme : train Alfa Pendular à 17h15.",
	})
	if dec2.Code != http.StatusOK {
		t.Fatalf("expected 200 editing sarah, got %d", dec2.Code)
	}

	finalRec := doJSON(t, app.Handler, http.MethodGet, "/api/rooms/room_lisbon?viewerId=usr_lucas", nil)
	var finalRoom protocol.RoomView
	_ = json.NewDecoder(finalRec.Body).Decode(&finalRoom)

	synthCount := 0
	for _, m := range finalRoom.Messages {
		if m.Kind == "orchestrator_synthesis" {
			synthCount++
			if !strings.Contains(m.Content, "Alfa Pendular") {
				t.Fatalf("expected synthesis to contain sarah's edited text")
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
	addRec := doJSON(t, app.Handler, http.MethodPost, "/api/rooms/room_lisbon/agents", map[string]any{
		"ownerId":     "usr_lucas",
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
	if !added.Agent.HasSecret {
		t.Fatalf("expected HasSecret=true for OpenCode Go agent")
	}

	pingRec := doJSON(t, app.Handler, http.MethodPost, "/api/rooms/room_lisbon/agents/"+added.Agent.ID+"/ping", map[string]any{})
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
	t.Logf("OpenCode Go (deepseek-v4.1-flash) live reply: %s", pingRes.Result.Output)
}
