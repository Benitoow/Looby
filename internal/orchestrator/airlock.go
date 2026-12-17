package orchestrator

import (
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/Benitoow/Looby/internal/protocol"
	"github.com/Benitoow/Looby/internal/sanitize"
	"github.com/Benitoow/Looby/internal/store"
	"github.com/Benitoow/Looby/internal/tokens"
)

var (
	ErrTaskNotFound     = errors.New("task not found")
	ErrTaskFinalized    = errors.New("task is already finalized")
	ErrEmptyEditedText  = errors.New("edited text cannot be empty when using edit mode")
	ErrInvalidDecision  = errors.New("decision must be approve, edit, or block")
)

func ResolveApprovalMode(room *store.RoomRecord, agent *store.AgentRecord) protocol.ApprovalMode {
	if agent.ApprovalModeOverride != nil && protocol.IsValidApprovalMode(*agent.ApprovalModeOverride) {
		return *agent.ApprovalModeOverride
	}
	if override, ok := room.UserApprovalOverrides[agent.OwnerID]; ok && protocol.IsValidApprovalMode(override) {
		return override
	}
	return room.DefaultApprovalMode
}

// EvaluateAgentOutput runs boundary SanitizeOutputs, accounts shared token usage,
// and applies the effective ApprovalMode (Approve, Edit, or risk-gated YOLO).
func EvaluateAgentOutput(
	room *store.RoomRecord,
	agent *store.AgentRecord,
	task *store.AgentTaskRecord,
	rawOutput string,
	tokensUsed int,
	latencyMs *int64,
) *store.AgentTaskRecord {
	san := sanitize.SanitizeOutputs(rawOutput)
	mode := ResolveApprovalMode(room, agent)
	nowISO := time.Now().UTC().Format(time.RFC3339)

	safeTok := tokensUsed
	if safeTok < 0 {
		safeTok = 0
	}
	room.TokenBudget.UsedTokens += safeTok
	room.TokenBudget.EstimatedCostUSD = tokens.EstimateCostUSD(room.TokenBudget.UsedTokens)
	if room.TokenBudget.UsedTokens >= room.TokenBudget.LimitTokens {
		room.TokenBudget.Paused = true
		room.TokenBudget.PausedReason = fmt.Sprintf(
			"Group token budget reached (%d / %d tokens).",
			room.TokenBudget.UsedTokens,
			room.TokenBudget.LimitTokens,
		)
	}

	sanitizedCopy := san.SanitizedText
	task.RawOutput = rawOutput
	task.SanitizedOutput = &sanitizedCopy
	task.Redactions = san.Redactions
	task.HasHighSeverityLeak = san.HasHighSeverityLeak
	task.ApprovalModeApplied = mode
	task.TokensUsed = safeTok
	task.EstimatedCostUSD = tokens.EstimateCostUSD(safeTok)
	task.LatencyMs = latencyMs
	task.UpdatedAt = nowISO

	if mode == protocol.ApprovalYOLO {
		if task.RiskLevel == protocol.RiskLow && !san.HasHighSeverityLeak {
			task.Status = protocol.StatusYOLOApproved
			task.DowngradedFromYOLO = false
			task.DowngradeReason = ""
		} else {
			task.Status = protocol.StatusAwaitingApproval
			task.DowngradedFromYOLO = true
			if san.HasHighSeverityLeak {
				task.DowngradeReason = "YOLO downgraded to Approve: high-severity secret leak detected by Airlock."
			} else {
				task.DowngradeReason = fmt.Sprintf("YOLO downgraded to Approve: task risk level is %q.", task.RiskLevel)
			}
		}
	} else {
		task.Status = protocol.StatusAwaitingApproval
		task.DowngradedFromYOLO = false
		task.DowngradeReason = ""
	}

	return task
}

func ApplyOwnerDecision(
	room *store.RoomRecord,
	taskID, actorUserID, decision, editedText string,
) (*store.AgentTaskRecord, error) {
	var task *store.AgentTaskRecord
	for _, t := range room.Tasks {
		if t.TaskID == taskID {
			task = t
			break
		}
	}
	if task == nil {
		return nil, fmt.Errorf("%w: %s", ErrTaskNotFound, taskID)
	}
	if task.OwnerID != actorUserID {
		return nil, store.ErrForbidden
	}
	if task.Status != protocol.StatusAwaitingApproval {
		return nil, fmt.Errorf("%w: %s (%s)", ErrTaskFinalized, taskID, task.Status)
	}

	nowISO := time.Now().UTC().Format(time.RFC3339)

	switch decision {
	case "block":
		task.Status = protocol.StatusBlocked
		task.SanitizedOutput = nil
		task.UpdatedAt = nowISO
		return task, nil
	case "edit":
		trimmed := strings.TrimSpace(editedText)
		if trimmed == "" {
			return nil, ErrEmptyEditedText
		}
		reSan := sanitize.SanitizeOutputs(trimmed)
		copyStr := reSan.SanitizedText
		task.SanitizedOutput = &copyStr
		task.Redactions = reSan.Redactions
		task.HasHighSeverityLeak = reSan.HasHighSeverityLeak
		task.Status = protocol.StatusApproved
		task.UpdatedAt = nowISO
		return task, nil
	case "approve":
		task.Status = protocol.StatusApproved
		task.UpdatedAt = nowISO
		return task, nil
	default:
		return nil, ErrInvalidDecision
	}
}
