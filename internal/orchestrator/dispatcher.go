package orchestrator

import (
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"regexp"
	"strings"

	"github.com/Benitoow/Looby/internal/protocol"
	"github.com/Benitoow/Looby/internal/store"
)

type ParsedTrigger struct {
	InvokedBy      string
	TargetAgentIDs []string
	CleanedPrompt  string
}

type DispatchPlan struct {
	OK                    bool
	Code                  string
	Reason                string
	BatchID               string
	RiskLevel             protocol.RiskLevel
	Requests              []protocol.LoobyTaskRequest
	SkippedCooldownAgents []string
}

var (
	loobyMentionRegex = regexp.MustCompile(`(?i)(^|\s)@looby\b`)
	highRiskRegex     = regexp.MustCompile(`(?i)\b(delete|drop\s+table|transfer|payment|wire|password|credential|rm\s+-rf|deploy\s+prod|execute\s+shell)\b`)
	mediumRiskRegex   = regexp.MustCompile(`(?i)\b(send\s+email|publish|broadcast|secret|private|credentials|config)\b`)
	multiSpaceRegex   = regexp.MustCompile(`\s+`)
)

func InferRiskLevel(prompt string, explicit protocol.RiskLevel) protocol.RiskLevel {
	if explicit == protocol.RiskLow || explicit == protocol.RiskMedium || explicit == protocol.RiskHigh {
		return explicit
	}
	if highRiskRegex.MatchString(prompt) {
		return protocol.RiskHigh
	}
	if mediumRiskRegex.MatchString(prompt) {
		return protocol.RiskMedium
	}
	return protocol.RiskLow
}

func ParseOrchestratorTrigger(content string, agents []*store.AgentRecord) *ParsedTrigger {
	enabled := make([]*store.AgentRecord, 0, len(agents))
	for _, a := range agents {
		if a.Enabled {
			enabled = append(enabled, a)
		}
	}

	mentionsLooby := loobyMentionRegex.MatchString(content)
	mentioned := make([]*store.AgentRecord, 0)
	for _, a := range enabled {
		escaped := regexp.QuoteMeta(a.Handle)
		rx := regexp.MustCompile(`(?i)(^|\s)@` + escaped + `\b`)
		if rx.MatchString(content) {
			mentioned = append(mentioned, a)
		}
	}

	if !mentionsLooby && len(mentioned) == 0 {
		return nil
	}

	targets := enabled
	if len(mentioned) > 0 {
		targets = mentioned
	}

	cleaned := loobyMentionRegex.ReplaceAllString(content, " ")
	for _, a := range mentioned {
		escaped := regexp.QuoteMeta(a.Handle)
		rx := regexp.MustCompile(`(?i)(^|\s)@` + escaped + `\b`)
		cleaned = rx.ReplaceAllString(cleaned, " ")
	}
	cleaned = strings.TrimSpace(multiSpaceRegex.ReplaceAllString(cleaned, " "))
	if cleaned == "" {
		cleaned = strings.TrimSpace(content)
	}

	ids := make([]string, len(targets))
	for i, a := range targets {
		ids[i] = a.ID
	}

	invokedBy := "agent_mention"
	if mentionsLooby {
		invokedBy = "looby"
	}

	return &ParsedTrigger{
		InvokedBy:      invokedBy,
		TargetAgentIDs: ids,
		CleanedPrompt:  cleaned,
	}
}

func hashPrompt(roomID, prompt string) string {
	norm := strings.ToLower(strings.TrimSpace(multiSpaceRegex.ReplaceAllString(prompt, " ")))
	sum := sha256.Sum256([]byte(roomID + ":" + norm))
	return hex.EncodeToString(sum[:])
}

func RecordAgentCooldown(room *store.RoomRecord, agentID string, nowMs int64) {
	for _, a := range room.Agents {
		if a.ID == agentID {
			a.CooldownUntilMs = nowMs + int64(room.DispatcherPolicy.CooldownMs)
			return
		}
	}
}

func ValidateSpeakingToken(room *store.RoomRecord, taskID, speakingToken string) bool {
	if room.SpeakingTokenLeases != nil {
		if leased, ok := room.SpeakingTokenLeases[taskID]; ok {
			if leased != speakingToken {
				return false
			}
			for _, t := range room.Tasks {
				if t.TaskID == taskID {
					return t.Status == protocol.StatusQueued || t.Status == protocol.StatusRunning
				}
			}
			return true
		}
	}
	for _, t := range room.Tasks {
		if t.TaskID == taskID {
			if t.SpeakingToken != speakingToken {
				return false
			}
			return t.Status == protocol.StatusQueued || t.Status == protocol.StatusRunning
		}
	}
	return false
}

func RevokeSpeakingToken(room *store.RoomRecord, taskID string) {
	if room.SpeakingTokenLeases != nil {
		delete(room.SpeakingTokenLeases, taskID)
	}
}

func PlanDispatch(room *store.RoomRecord, triggerMessage protocol.RoomMessage, nowMs int64, explicitRisk protocol.RiskLevel) DispatchPlan {
	if triggerMessage.Kind != "human" {
		room.BlockedLoopsCount++
		return DispatchPlan{
			OK:     false,
			Code:   "NOT_TRIGGERED",
			Reason: "Anti-loop invariant: only human messages can invoke the orchestrator.",
		}
	}

	parsed := ParseOrchestratorTrigger(triggerMessage.Content, room.Agents)
	if parsed == nil {
		return DispatchPlan{
			OK:     false,
			Code:   "NOT_TRIGGERED",
			Reason: "Message did not invoke @looby or an agent handle.",
		}
	}

	if room.TokenBudget.Paused || room.TokenBudget.UsedTokens >= room.TokenBudget.LimitTokens {
		room.TokenBudget.Paused = true
		if room.TokenBudget.PausedReason == "" {
			room.TokenBudget.PausedReason = "Group token budget limit reached. Increase or reset budget in Settings."
		}
		return DispatchPlan{
			OK:     false,
			Code:   "BUDGET_PAUSED",
			Reason: room.TokenBudget.PausedReason,
		}
	}

	promptHash := hashPrompt(room.ID, parsed.CleanedPrompt)
	filtered := room.RecentPrompts[:0]
	for _, entry := range room.RecentPrompts {
		if nowMs-entry.CreatedAtMs < int64(room.DispatcherPolicy.DedupeWindowMs) {
			filtered = append(filtered, entry)
		}
	}
	room.RecentPrompts = filtered

	for _, entry := range room.RecentPrompts {
		if entry.Hash == promptHash {
			room.BlockedSpamCount++
			return DispatchPlan{
				OK:     false,
				Code:   "DUPLICATE",
				Reason: "Duplicate prompt suppressed by anti-spam window.",
			}
		}
	}

	if len(parsed.TargetAgentIDs) == 0 {
		return DispatchPlan{
			OK:     false,
			Code:   "NO_AGENTS",
			Reason: "Aucun agent connecté dans ce salon. Ajoute un agent dans Paramètres → Mes agents.",
		}
	}

	capAgents := room.DispatcherPolicy.MaxAgentsPerTask
	if capAgents < 1 {
		capAgents = 1
	}
	if capAgents > 5 {
		capAgents = 5
	}

	skipped := make([]string, 0)
	eligible := make([]*store.AgentRecord, 0, capAgents)
	for _, agentID := range parsed.TargetAgentIDs {
		var agent *store.AgentRecord
		for _, a := range room.Agents {
			if a.ID == agentID && a.Enabled {
				agent = a
				break
			}
		}
		if agent == nil {
			continue
		}
		if agent.CooldownUntilMs > nowMs {
			skipped = append(skipped, agent.Name)
			continue
		}
		eligible = append(eligible, agent)
		if len(eligible) >= capAgents {
			break
		}
	}

	if len(eligible) == 0 {
		room.BlockedSpamCount++
		return DispatchPlan{
			OK:     false,
			Code:   "COOLDOWN",
			Reason: fmt.Sprintf("All target agents are cooling down (%s). Wait a moment before re-invoking.", strings.Join(skipped, ", ")),
		}
	}

	room.RecentPrompts = append(room.RecentPrompts, store.RecentPromptEntry{
		Hash:        promptHash,
		CreatedAtMs: nowMs,
	})

	batchID := "bat_" + store.RandomHex(5)
	risk := InferRiskLevel(parsed.CleanedPrompt, explicitRisk)
	slice := BuildContextSlice(room, triggerMessage, 6)

	if room.SpeakingTokenLeases == nil {
		room.SpeakingTokenLeases = map[string]string{}
	}

	requests := make([]protocol.LoobyTaskRequest, 0, len(eligible))
	for _, agent := range eligible {
		taskID := "tsk_" + store.RandomHex(5)
		spk := "spk_" + store.RandomHex(12)
		room.SpeakingTokenLeases[taskID] = spk
		requests = append(requests, protocol.LoobyTaskRequest{
			ProtocolVersion: protocol.ProtocolVersion,
			TaskID:          taskID,
			RoomID:          room.ID,
			AgentID:         agent.ID,
			SpeakingToken:   spk,
			RiskLevel:       risk,
			ContextSlice:    slice,
			ExpectedOutput: protocol.ExpectedOutputSpec{
				Format:       "markdown_concise",
				Language:     "match_thread",
				Instructions: fmt.Sprintf("Contribute concisely from your specialty (%s). Do not address other agents.", agent.Specialty),
			},
			Status: "dispatched",
		})
	}

	return DispatchPlan{
		OK:                    true,
		BatchID:               batchID,
		RiskLevel:             risk,
		Requests:              requests,
		SkippedCooldownAgents: skipped,
	}
}
