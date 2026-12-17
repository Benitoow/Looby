package orchestrator

import (
	"strings"
	"testing"
	"time"

	"github.com/Benitoow/Looby/internal/protocol"
	"github.com/Benitoow/Looby/internal/store"
)

func makeTask(ownerID, agentID string, risk protocol.RiskLevel) *store.AgentTaskRecord {
	now := time.Now().UTC().Format(time.RFC3339)
	return &store.AgentTaskRecord{
		AgentTaskPublic: protocol.AgentTaskPublic{
			TaskID:              "tsk_air_1",
			BatchID:             "bat_air_1",
			RoomID:              "room_general",
			AgentID:             agentID,
			AgentName:           "My Agent",
			OwnerID:             ownerID,
			OwnerName:           "Moi",
			Status:              protocol.StatusRunning,
			RiskLevel:           risk,
			ApprovalModeApplied: protocol.ApprovalApprove,
			Redactions:          []protocol.RedactionItem{},
			CreatedAt:           now,
			UpdatedAt:           now,
		},
		SpeakingToken: "spk_test_1",
	}
}

func TestAirlock_ZeroLeakApproveEditAndYOLO(t *testing.T) {
	s := store.NewStore(store.Defaults{TokenBudget: 500})
	agent, room, err := s.UpsertAgent("room_general", protocol.UpsertAgentInput{
		OwnerID:     "usr_me",
		Name:        "My Agent",
		Handle:      "my-agent",
		Specialty:   "Helper",
		AdapterType: protocol.AdapterDemo,
	})
	if err != nil {
		t.Fatalf("upsert agent: %v", err)
	}

	task := makeTask("usr_me", agent.ID, protocol.RiskLow)
	room.Tasks = append(room.Tasks, task)

	EvaluateAgentOutput(room, agent, task, "Contact alice@gmail.com for tickets.", 200, nil)
	if task.Status != protocol.StatusAwaitingApproval {
		t.Fatalf("expected awaiting_approval, got %s", task.Status)
	}
	if task.SanitizedOutput == nil || strings.Contains(*task.SanitizedOutput, "alice@gmail.com") {
		t.Fatalf("expected email redacted in sanitized output")
	}

	// Zero-Leak projection check
	ownerView := store.ProjectRoomForViewer(room, "usr_me")
	otherView := store.ProjectRoomForViewer(room, "usr_other")
	if ownerView.Tasks[0].SanitizedOutput == nil {
		t.Fatalf("owner should see sanitized draft")
	}
	if otherView.Tasks[0].SanitizedOutput != nil {
		t.Fatalf("non-owner MUST NOT see unapproved draft")
	}

	// Non-owner decision rejected
	if _, err := ApplyOwnerDecision(room, task.TaskID, "usr_other", "approve", ""); err == nil {
		t.Fatalf("expected non-owner approval to fail")
	}

	// Owner edit re-sanitizes secrets
	edited, err := ApplyOwnerDecision(room, task.TaskID, "usr_me", "edit", "Use oc_sk_1234567890abcdef_testkey")
	if err != nil {
		t.Fatalf("expected edit to succeed: %v", err)
	}
	if edited.Status != protocol.StatusApproved || strings.Contains(*edited.SanitizedOutput, "oc_sk_") {
		t.Fatalf("expected edited secret to be redacted, got: %v", edited.SanitizedOutput)
	}

	// YOLO: clean low-risk auto-approves; secret leak downgrades
	room.DefaultApprovalMode = protocol.ApprovalYOLO
	cleanTask := makeTask("usr_me", agent.ID, protocol.RiskLow)
	cleanTask.TaskID = "tsk_yolo_clean"
	EvaluateAgentOutput(room, agent, cleanTask, "Train departs at 17:15.", 100, nil)
	if cleanTask.Status != protocol.StatusYOLOApproved || cleanTask.DowngradedFromYOLO {
		t.Fatalf("expected clean low-risk YOLO auto-approval, got %s", cleanTask.Status)
	}

	leakyTask := makeTask("usr_me", agent.ID, protocol.RiskLow)
	leakyTask.TaskID = "tsk_yolo_leak"
	EvaluateAgentOutput(room, agent, leakyTask, "Key: sk-proj-1234567890abcdef123456", 250, nil)
	if leakyTask.Status != protocol.StatusAwaitingApproval || !leakyTask.DowngradedFromYOLO {
		t.Fatalf("expected YOLO downgrade on secret leak, got %s (downgraded=%v)", leakyTask.Status, leakyTask.DowngradedFromYOLO)
	}
	if !room.TokenBudget.Paused {
		t.Fatalf("expected budget auto-pause after reaching 550 / 500 tokens")
	}
}
