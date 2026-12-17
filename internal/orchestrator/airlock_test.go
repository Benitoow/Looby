package orchestrator

import (
	"strings"
	"testing"
	"time"

	"github.com/Benitoow/Looby/internal/protocol"
	"github.com/Benitoow/Looby/internal/store"
)

func makeTask(ownerID string, risk protocol.RiskLevel) *store.AgentTaskRecord {
	now := time.Now().UTC().Format(time.RFC3339)
	return &store.AgentTaskRecord{
		AgentTaskPublic: protocol.AgentTaskPublic{
			TaskID:              "tsk_air_1",
			BatchID:             "bat_air_1",
			RoomID:              "room_lisbon",
			AgentID:             "agt_sarah_planner",
			AgentName:           "Sarah's Itinerary Agent",
			OwnerID:             ownerID,
			OwnerName:           "Sarah",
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
	room, _ := s.GetRoomLocked("room_lisbon")
	agent := room.Agents[1] // Sarah's agent

	task := makeTask("usr_sarah", protocol.RiskLow)
	room.Tasks = append(room.Tasks, task)

	EvaluateAgentOutput(room, agent, task, "Contact sarah@gmail.com for tickets.", 200, nil)
	if task.Status != protocol.StatusAwaitingApproval {
		t.Fatalf("expected awaiting_approval, got %s", task.Status)
	}
	if task.SanitizedOutput == nil || strings.Contains(*task.SanitizedOutput, "sarah@gmail.com") {
		t.Fatalf("expected email redacted in sanitized output")
	}

	// Zero-Leak projection check
	sarahView := store.ProjectRoomForViewer(room, "usr_sarah")
	lucasView := store.ProjectRoomForViewer(room, "usr_lucas")
	if sarahView.Tasks[0].SanitizedOutput == nil {
		t.Fatalf("owner should see sanitized draft")
	}
	if lucasView.Tasks[0].SanitizedOutput != nil {
		t.Fatalf("non-owner MUST NOT see unapproved draft")
	}

	// Non-owner decision rejected
	if _, err := ApplyOwnerDecision(room, task.TaskID, "usr_lucas", "approve", ""); err == nil {
		t.Fatalf("expected non-owner approval to fail")
	}

	// Owner edit re-sanitizes secrets
	edited, err := ApplyOwnerDecision(room, task.TaskID, "usr_sarah", "edit", "Use oc_sk_1234567890abcdef_testkey")
	if err != nil {
		t.Fatalf("expected edit to succeed: %v", err)
	}
	if edited.Status != protocol.StatusApproved || strings.Contains(*edited.SanitizedOutput, "oc_sk_") {
		t.Fatalf("expected edited secret to be redacted, got: %v", edited.SanitizedOutput)
	}

	// YOLO: clean low-risk auto-approves; high-risk or secret downgrades
	room.DefaultApprovalMode = protocol.ApprovalYOLO
	cleanTask := makeTask("usr_sarah", protocol.RiskLow)
	cleanTask.TaskID = "tsk_yolo_clean"
	EvaluateAgentOutput(room, agent, cleanTask, "Train departs at 17:15.", 100, nil)
	if cleanTask.Status != protocol.StatusYOLOApproved || cleanTask.DowngradedFromYOLO {
		t.Fatalf("expected clean low-risk YOLO auto-approval, got %s", cleanTask.Status)
	}

	leakyTask := makeTask("usr_sarah", protocol.RiskLow)
	leakyTask.TaskID = "tsk_yolo_leak"
	EvaluateAgentOutput(room, agent, leakyTask, "Key: sk-proj-1234567890abcdef123456", 250, nil)
	if leakyTask.Status != protocol.StatusAwaitingApproval || !leakyTask.DowngradedFromYOLO {
		t.Fatalf("expected YOLO downgrade on secret leak, got %s (downgraded=%v)", leakyTask.Status, leakyTask.DowngradedFromYOLO)
	}
	if !room.TokenBudget.Paused {
		t.Fatalf("expected budget auto-pause after reaching 550 / 500 tokens")
	}
}
