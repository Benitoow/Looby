package orchestrator

import (
	"testing"
	"time"

	"github.com/Benitoow/Looby/internal/protocol"
	"github.com/Benitoow/Looby/internal/store"
)

func seedTestAgents(t *testing.T, s *store.LoobyStore, roomID string) {
	t.Helper()
	if _, _, err := s.UpsertAgent(roomID, protocol.UpsertAgentInput{
		OwnerID:     "usr_me",
		Name:        "Agent A",
		Handle:      "agent-a",
		Specialty:   "Budget",
		AdapterType: protocol.AdapterDemo,
	}); err != nil {
		t.Fatalf("seed agent A: %v", err)
	}
	if _, _, err := s.UpsertAgent(roomID, protocol.UpsertAgentInput{
		OwnerID:     "usr_me",
		Name:        "Agent B",
		Handle:      "agent-b",
		Specialty:   "Itinerary",
		AdapterType: protocol.AdapterDemo,
	}); err != nil {
		t.Fatalf("seed agent B: %v", err)
	}
}

func TestDispatcher_RoomsStartEmptyWithZeroAgentsAndPassiveOnNormalMessages(t *testing.T) {
	s := store.NewStore(store.Defaults{})
	room, ok := s.GetRoomLocked("room_general")
	if !ok {
		t.Fatalf("expected room_general to exist")
	}
	if len(room.Messages) != 0 {
		t.Fatalf("expected 0 seeded messages, got %d", len(room.Messages))
	}
	if len(room.Agents) != 0 {
		t.Fatalf("expected 0 seeded fake agents, got %d", len(room.Agents))
	}
	if ParseOrchestratorTrigger("Hey everyone, 5pm works for me.", room.Agents) != nil {
		t.Fatalf("expected normal human message not to trigger orchestrator")
	}
}

func TestDispatcher_CapCooldownDedupeAndSpeakingToken(t *testing.T) {
	s := store.NewStore(store.Defaults{CooldownMs: 5000, MaxAgentsPerTask: 2})
	seedTestAgents(t, s, "room_general")
	room, _ := s.GetRoomLocked("room_general")
	room.DispatcherPolicy.DedupeWindowMs = 5000

	now := time.Now().UnixMilli()
	msg := protocol.RoomMessage{
		ID:         "msg_1",
		RoomID:     room.ID,
		Kind:       "human",
		AuthorID:   "usr_me",
		AuthorName: "Moi",
		Content:    "@looby compare train vs flight",
		CreatedAt:  time.Now().UTC().Format(time.RFC3339),
	}

	plan := PlanDispatch(room, msg, now, "")
	if !plan.OK || len(plan.Requests) != 2 {
		t.Fatalf("expected 2 dispatched requests, got %+v", plan)
	}
	for _, req := range plan.Requests {
		if !ValidateSpeakingToken(room, req.TaskID, req.SpeakingToken) {
			t.Fatalf("expected issued speaking token to validate")
		}
		if ValidateSpeakingToken(room, req.TaskID, "spk_forged") {
			t.Fatalf("expected forged speaking token to be rejected")
		}
		RecordAgentCooldown(room, req.AgentID, now)
	}

	dup := PlanDispatch(room, msg, now+100, "")
	if dup.OK || dup.Code != "DUPLICATE" {
		t.Fatalf("expected DUPLICATE suppression, got %+v", dup)
	}

	msg2 := msg
	msg2.ID = "msg_2"
	msg2.Content = "@looby suggest hotels near Baixa"
	cool := PlanDispatch(room, msg2, now+200, "")
	if cool.OK || cool.Code != "COOLDOWN" {
		t.Fatalf("expected COOLDOWN suppression, got %+v", cool)
	}
}

func TestDispatcher_BudgetPaused(t *testing.T) {
	s := store.NewStore(store.Defaults{TokenBudget: 500})
	seedTestAgents(t, s, "room_general")
	room, _ := s.GetRoomLocked("room_general")
	room.TokenBudget.UsedTokens = 500
	room.TokenBudget.Paused = true

	plan := PlanDispatch(room, protocol.RoomMessage{
		ID:         "msg_b",
		RoomID:     room.ID,
		Kind:       "human",
		AuthorID:   "usr_me",
		AuthorName: "Moi",
		Content:    "@looby plan dinner",
		CreatedAt:  time.Now().UTC().Format(time.RFC3339),
	}, time.Now().UnixMilli(), "")

	if plan.OK || plan.Code != "BUDGET_PAUSED" {
		t.Fatalf("expected BUDGET_PAUSED, got %+v", plan)
	}
}
