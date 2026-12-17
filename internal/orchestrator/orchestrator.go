package orchestrator

import (
	"context"
	"errors"
	"fmt"
	"slices"
	"strings"
	"sync"
	"time"

	"github.com/Benitoow/Looby/internal/adapters"
	"github.com/Benitoow/Looby/internal/protocol"
	"github.com/Benitoow/Looby/internal/store"
	"github.com/Benitoow/Looby/internal/tokens"
)

type Events struct {
	OnMessageCreated    func(room *store.RoomRecord, msg protocol.RoomMessage)
	OnTaskUpdated       func(room *store.RoomRecord, task *store.AgentTaskRecord)
	OnRoomSnapshot      func(room *store.RoomRecord)
	OnDispatcherBlocked func(room *store.RoomRecord, code, reason string)
}

type Orchestrator struct {
	store            *store.LoobyStore
	publicBaseURL    string
	demoAdapter      *adapters.DemoAdapter
	openaiAdapter    *adapters.OpenAICompatAdapter
	customGPTAdapter *adapters.CustomGPTAdapter
	webhookAdapter   *adapters.WebhookAdapter
	events           Events
}

func NewOrchestrator(s *store.LoobyStore, publicBaseURL string, demoDelay time.Duration, events Events) *Orchestrator {
	openai := &adapters.OpenAICompatAdapter{}
	return &Orchestrator{
		store:            s,
		publicBaseURL:    strings.TrimRight(publicBaseURL, "/"),
		demoAdapter:      &adapters.DemoAdapter{Delay: demoDelay},
		openaiAdapter:    openai,
		customGPTAdapter: &adapters.CustomGPTAdapter{OpenAI: openai},
		webhookAdapter:   &adapters.WebhookAdapter{},
		events:           events,
	}
}

func (o *Orchestrator) AdapterFor(agent *store.AgentRecord) adapters.Adapter {
	switch agent.AdapterType {
	case protocol.AdapterCustomGPT:
		return o.customGPTAdapter
	case protocol.AdapterLocal, protocol.AdapterOpenCode, protocol.AdapterOpenRouter, protocol.AdapterOpenAI:
		return o.openaiAdapter
	case protocol.AdapterWebhook:
		return o.webhookAdapter
	default:
		return o.demoAdapter
	}
}

func (o *Orchestrator) HandleHumanMessage(roomID string, input protocol.CreateMessageInput) (protocol.RoomMessage, string, error) {
	content := strings.TrimSpace(input.Content)
	if content == "" {
		return protocol.RoomMessage{}, "", errors.New("message content cannot be empty")
	}

	o.store.Lock()
	room, ok := o.store.GetRoomLocked(roomID)
	if !ok {
		o.store.Unlock()
		return protocol.RoomMessage{}, "", fmt.Errorf("%w: %s", store.ErrRoomNotFound, roomID)
	}

	var author *protocol.UserProfile
	for i := range room.Members {
		if room.Members[i].ID == input.AuthorID {
			author = &room.Members[i]
			break
		}
	}
	if author == nil {
		o.store.Unlock()
		return protocol.RoomMessage{}, "", fmt.Errorf("user %s is not a member of %s", input.AuthorID, roomID)
	}

	msg := protocol.RoomMessage{
		ID:          "msg_" + store.RandomHex(5),
		RoomID:      room.ID,
		Kind:        "human",
		AuthorID:    author.ID,
		AuthorName:  author.Name,
		AuthorColor: author.AvatarColor,
		Content:     content,
		CreatedAt:   time.Now().UTC().Format(time.RFC3339),
	}
	room.Messages = append(room.Messages, msg)
	o.store.PersistLocked()

	nowMs := time.Now().UnixMilli()
	plan := PlanDispatch(room, msg, nowMs, input.RiskLevel)

	if !plan.OK {
		var notice *protocol.RoomMessage
		if plan.Code != "NOT_TRIGGERED" && (plan.Code == "BUDGET_PAUSED" || plan.Code == "COOLDOWN" || plan.Code == "NO_AGENTS") {
			n := protocol.RoomMessage{
				ID:         "msg_" + store.RandomHex(5),
				RoomID:     room.ID,
				Kind:       "system_notice",
				AuthorID:   "looby_orchestrator",
				AuthorName: "Looby Dispatcher",
				Content:    plan.Reason,
				CreatedAt:  time.Now().UTC().Format(time.RFC3339),
			}
			room.Messages = append(room.Messages, n)
			notice = &n
			o.store.PersistLocked()
		}
		o.store.Unlock()

		if o.events.OnMessageCreated != nil {
			o.events.OnMessageCreated(room, msg)
		}
		if plan.Code != "NOT_TRIGGERED" {
			if o.events.OnDispatcherBlocked != nil {
				o.events.OnDispatcherBlocked(room, plan.Code, plan.Reason)
			}
			if notice != nil && o.events.OnMessageCreated != nil {
				o.events.OnMessageCreated(room, *notice)
			}
			if o.events.OnRoomSnapshot != nil {
				o.events.OnRoomSnapshot(room)
			}
		}
		return msg, "", nil
	}

	type dispatchJob struct {
		req   protocol.LoobyTaskRequest
		agent store.AgentRecord
		task  *store.AgentTaskRecord
	}

	jobs := make([]dispatchJob, 0, len(plan.Requests))
	nowISO := time.Now().UTC().Format(time.RFC3339)

	for i := range plan.Requests {
		req := plan.Requests[i]
		var agent *store.AgentRecord
		for _, a := range room.Agents {
			if a.ID == req.AgentID {
				agent = a
				break
			}
		}
		if agent == nil {
			continue
		}
		RecordAgentCooldown(room, agent.ID, nowMs)
		req.CallbackURL = o.publicBaseURL + "/api/agents/callback"
		plan.Requests[i] = req

		task := &store.AgentTaskRecord{
			AgentTaskPublic: protocol.AgentTaskPublic{
				TaskID:              req.TaskID,
				BatchID:             plan.BatchID,
				RoomID:              room.ID,
				AgentID:             agent.ID,
				AgentName:           agent.Name,
				OwnerID:             agent.OwnerID,
				OwnerName:           agent.OwnerName,
				Status:              protocol.StatusRunning,
				RiskLevel:           plan.RiskLevel,
				ApprovalModeApplied: ResolveApprovalMode(room, agent),
				ContextSlice:        req.ContextSlice,
				ExpectedOutput:      req.ExpectedOutput,
				Redactions:          []protocol.RedactionItem{},
				CreatedAt:           nowISO,
				UpdatedAt:           nowISO,
			},
			SpeakingToken: req.SpeakingToken,
		}
		room.Tasks = append(room.Tasks, task)
		jobs = append(jobs, dispatchJob{req: req, agent: *agent, task: task})
	}

	o.store.PersistLocked()
	o.store.Unlock()

	if o.events.OnMessageCreated != nil {
		o.events.OnMessageCreated(room, msg)
	}
	for _, j := range jobs {
		if o.events.OnTaskUpdated != nil {
			o.events.OnTaskUpdated(room, j.task)
		}
	}
	if o.events.OnRoomSnapshot != nil {
		o.events.OnRoomSnapshot(room)
	}

	// Execute spokes concurrently in background goroutines
	go func() {
		var wg sync.WaitGroup
		for _, j := range jobs {
			wg.Add(1)
			go func(job dispatchJob) {
				defer wg.Done()
				ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
				defer cancel()

				adapter := o.AdapterFor(&job.agent)
				execRes := adapter.Execute(ctx, &job.agent, job.req)
				lat := execRes.LatencyMs

				if execRes.Kind == adapters.ResultAcceptedAsync {
					o.store.Lock()
					job.task.Status = protocol.StatusRunning
					job.task.LatencyMs = &lat
					job.task.UpdatedAt = time.Now().UTC().Format(time.RFC3339)
					o.store.PersistLocked()
					o.store.Unlock()
					if o.events.OnTaskUpdated != nil {
						o.events.OnTaskUpdated(room, job.task)
					}
					return
				}

				if execRes.Kind == adapters.ResultFailed || execRes.Result == nil {
					o.store.Lock()
					RevokeSpeakingToken(room, job.task.TaskID)
					job.task.Status = protocol.StatusFailed
					job.task.ErrorMessage = execRes.Error
					job.task.LatencyMs = &lat
					job.task.UpdatedAt = time.Now().UTC().Format(time.RFC3339)
					o.store.PersistLocked()
					synthMsg, updatedTasks := o.trySynthesizeBatchLocked(room, job.task.BatchID)
					o.store.Unlock()

					if o.events.OnTaskUpdated != nil {
						o.events.OnTaskUpdated(room, job.task)
						for _, ut := range updatedTasks {
							o.events.OnTaskUpdated(room, ut)
						}
					}
					if synthMsg != nil && o.events.OnMessageCreated != nil {
						o.events.OnMessageCreated(room, *synthMsg)
					}
					if o.events.OnRoomSnapshot != nil {
						o.events.OnRoomSnapshot(room)
					}
					return
				}

				o.completeTaskResult(room, &job.agent, job.task, *execRes.Result, &lat)
			}(j)
		}
		wg.Wait()
	}()

	return msg, plan.BatchID, nil
}

func (o *Orchestrator) completeTaskResult(
	room *store.RoomRecord,
	agent *store.AgentRecord,
	task *store.AgentTaskRecord,
	result protocol.LoobyTaskResult,
	latencyMs *int64,
) {
	o.store.Lock()
	if !ValidateSpeakingToken(room, task.TaskID, result.SpeakingToken) {
		room.BlockedSpamCount++
		o.store.Unlock()
		return
	}
	RevokeSpeakingToken(room, task.TaskID)

	if result.Status == "failed" || strings.TrimSpace(result.Output) == "" {
		task.Status = protocol.StatusFailed
		if result.Error != "" {
			task.ErrorMessage = result.Error
		} else {
			task.ErrorMessage = "Agent returned failure without output."
		}
		task.LatencyMs = latencyMs
		task.UpdatedAt = time.Now().UTC().Format(time.RFC3339)
	} else {
		toks := tokens.EstimateTokens(result.Output)
		if result.Usage != nil && result.Usage.TotalTokens > 0 {
			toks = result.Usage.TotalTokens
		}
		EvaluateAgentOutput(room, agent, task, result.Output, toks, latencyMs)
	}

	o.store.PersistLocked()
	synthMsg, updatedTasks := o.trySynthesizeBatchLocked(room, task.BatchID)
	o.store.Unlock()

	if o.events.OnTaskUpdated != nil {
		o.events.OnTaskUpdated(room, task)
		for _, ut := range updatedTasks {
			o.events.OnTaskUpdated(room, ut)
		}
	}
	if synthMsg != nil && o.events.OnMessageCreated != nil {
		o.events.OnMessageCreated(room, *synthMsg)
	}
	if o.events.OnRoomSnapshot != nil {
		o.events.OnRoomSnapshot(room)
	}
}

func (o *Orchestrator) HandleWebhookCallback(result protocol.LoobyTaskResult) (string, string, error) {
	o.store.Lock()
	var targetRoom *store.RoomRecord
	var targetTask *store.AgentTaskRecord
	var targetAgent *store.AgentRecord

	for _, r := range o.store.ListRoomsLocked() {
		for _, t := range r.Tasks {
			if t.TaskID == result.TaskID {
				targetRoom = r
				targetTask = t
				break
			}
		}
		if targetTask != nil {
			break
		}
	}

	if targetTask == nil || targetRoom == nil {
		o.store.Unlock()
		return "", "", fmt.Errorf("%w: %s", ErrTaskNotFound, result.TaskID)
	}

	if !ValidateSpeakingToken(targetRoom, targetTask.TaskID, result.SpeakingToken) {
		targetRoom.BlockedSpamCount++
		o.store.Unlock()
		return "", "", errors.New("invalid or expired speaking_token")
	}

	for _, a := range targetRoom.Agents {
		if a.ID == targetTask.AgentID {
			targetAgent = a
			break
		}
	}
	if targetAgent == nil {
		o.store.Unlock()
		return "", "", errors.New("associated agent no longer exists")
	}

	agentCopy := *targetAgent
	o.store.Unlock()

	o.completeTaskResult(targetRoom, &agentCopy, targetTask, result, nil)
	return targetRoom.ID, targetTask.TaskID, nil
}

func (o *Orchestrator) HandleAirlockDecision(roomID, taskID string, input protocol.AirlockDecisionInput) (*store.AgentTaskRecord, error) {
	o.store.Lock()
	room, ok := o.store.GetRoomLocked(roomID)
	if !ok {
		o.store.Unlock()
		return nil, fmt.Errorf("%w: %s", store.ErrRoomNotFound, roomID)
	}

	updated, err := ApplyOwnerDecision(room, taskID, input.ActorUserID, input.Decision, input.EditedText)
	if err != nil {
		o.store.Unlock()
		return nil, err
	}

	o.store.PersistLocked()
	synthMsg, synthTasks := o.trySynthesizeBatchLocked(room, updated.BatchID)
	o.store.Unlock()

	if o.events.OnTaskUpdated != nil {
		o.events.OnTaskUpdated(room, updated)
		for _, st := range synthTasks {
			o.events.OnTaskUpdated(room, st)
		}
	}
	if synthMsg != nil && o.events.OnMessageCreated != nil {
		o.events.OnMessageCreated(room, *synthMsg)
	}
	if o.events.OnRoomSnapshot != nil {
		o.events.OnRoomSnapshot(room)
	}
	return updated, nil
}

func isTerminalOrApproved(status protocol.TaskStatus) bool {
	switch status {
	case protocol.StatusApproved, protocol.StatusYOLOApproved, protocol.StatusBlocked,
		protocol.StatusSynthesized, protocol.StatusFailed, protocol.StatusTimedOut:
		return true
	default:
		return false
	}
}

func (o *Orchestrator) trySynthesizeBatchLocked(room *store.RoomRecord, batchID string) (*protocol.RoomMessage, []*store.AgentTaskRecord) {
	if slices.Contains(room.SynthesizedBatches, batchID) {
		return nil, nil
	}

	batchTasks := make([]*store.AgentTaskRecord, 0)
	for _, t := range room.Tasks {
		if t.BatchID == batchID {
			batchTasks = append(batchTasks, t)
		}
	}
	if len(batchTasks) == 0 {
		return nil, nil
	}

	for _, t := range batchTasks {
		if !isTerminalOrApproved(t.Status) {
			return nil, nil
		}
	}

	room.SynthesizedBatches = append(room.SynthesizedBatches, batchID)

	approved := make([]*store.AgentTaskRecord, 0, len(batchTasks))
	for _, t := range batchTasks {
		if (t.Status == protocol.StatusApproved || t.Status == protocol.StatusYOLOApproved) && t.SanitizedOutput != nil && *t.SanitizedOutput != "" {
			approved = append(approved, t)
		}
	}

	if len(approved) == 0 {
		notice := protocol.RoomMessage{
			ID:         "msg_" + store.RandomHex(5),
			RoomID:     room.ID,
			Kind:       "system_notice",
			AuthorID:   "looby_orchestrator",
			AuthorName: "Looby Orchestrator",
			Content:    "All agent drafts for this request were blocked or failed; nothing was posted to the thread.",
			CreatedAt:  time.Now().UTC().Format(time.RFC3339),
		}
		room.Messages = append(room.Messages, notice)
		o.store.PersistLocked()
		return &notice, nil
	}

	contributors := make([]protocol.SynthesisContributor, 0, len(approved))
	lines := make([]string, 0, len(approved))
	nowISO := time.Now().UTC().Format(time.RFC3339)

	for _, t := range approved {
		contributors = append(contributors, protocol.SynthesisContributor{
			AgentID:   t.AgentID,
			AgentName: t.AgentName,
			OwnerName: t.OwnerName,
			Mode:      t.ApprovalModeApplied,
			Tokens:    t.TokensUsed,
		})
		lines = append(lines, fmt.Sprintf("• **%s** (%s): %s", t.AgentName, t.OwnerName, *t.SanitizedOutput))
		t.Status = protocol.StatusSynthesized
		t.UpdatedAt = nowISO
	}

	synthTokens := len(approved) * 25
	if synthTokens < 20 {
		synthTokens = 20
	}
	room.TokenBudget.UsedTokens += synthTokens
	room.TokenBudget.EstimatedCostUSD = tokens.EstimateCostUSD(room.TokenBudget.UsedTokens)
	if room.TokenBudget.UsedTokens >= room.TokenBudget.LimitTokens {
		room.TokenBudget.Paused = true
		room.TokenBudget.PausedReason = fmt.Sprintf(
			"Group token budget reached (%d / %d tokens).",
			room.TokenBudget.UsedTokens,
			room.TokenBudget.LimitTokens,
		)
	}

	msg := protocol.RoomMessage{
		ID:         "msg_" + store.RandomHex(5),
		RoomID:     room.ID,
		Kind:       "orchestrator_synthesis",
		AuthorID:   "looby_orchestrator",
		AuthorName: "Looby",
		Content:    strings.Join(lines, "\n\n"),
		CreatedAt:  nowISO,
		SynthesisMeta: &protocol.SynthesisMeta{
			BatchID:      batchID,
			Contributors: contributors,
		},
	}

	room.Messages = append(room.Messages, msg)
	o.store.PersistLocked()
	return &msg, approved
}
