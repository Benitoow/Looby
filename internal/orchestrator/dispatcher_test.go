package orchestrator

import (
	"testing"
	"time"

	"github.com/Benitoow/Looby/internal/protocol"
	"github.com/Benitoow/Looby/internal/store"
)

func TestDispatcher_PassiveOnNormalMessages(t *testing.T) {
	s := store.NewStore(store.Defaults{})
	room, _ := s.GetRoomLocked("room_lisbon")
	if len(room.Messages) != 0 {
		t.Fatalf("expected rooms to start with zero seeded messages, got %d", len(room.Messages))
	}
	if ParseOrchestratorTrigger("Hey everyone, 5pm works for me.", room.Agents) != nil {
		t.Fatalf("expected normal human message not to trigger orchestrator")
	}
}

func TestDispatcher_CapCooldownDedupeAndSpeakingToken(t *testing.T) {
	s := store.NewStore(store.Defaults{CooldownMs: 5000, MaxAgentsPerTask: 2})
	room, _ := s.GetRoomLocked("room_lisbon")
	room.DispatcherPolicy.DedupeWindowMs = 5000

	now := time.Now().UnixMilli()
	msg := protocol.RoomMessage{
		ID:         "msg_1",
		RoomID:     room.ID,
		Kind:       "human",
		AuthorID:   "usr_lucas",
		AuthorName: "Lucas",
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
	room, _ := s.GetRoomLocked("room_lisbon")
	room.TokenBudget.UsedTokens = 500
	room.TokenBudget.Paused = true

	plan := PlanDispatch(room, protocol.RoomMessage{
		ID:         "msg_b",
		RoomID:     room.ID,
		Kind:       "human",
		AuthorID:   "usr_lucas",
		AuthorName: "Lucas",
		Content:    "@looby plan dinner",
		CreatedAt:  time.Now().UTC().Format(time.RFC3339),
	}, time.Now().UnixMilli(), "")

	if plan.OK || plan.Code != "BUDGET_PAUSED" {
		t.Fatalf("expected BUDGET_PAUSED, got %+v", plan)
	}
}
