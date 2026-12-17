package adapters

import (
	"context"

	"github.com/Benitoow/Looby/internal/protocol"
	"github.com/Benitoow/Looby/internal/store"
)

type ResultKind string

const (
	ResultCompleted     ResultKind = "completed"
	ResultAcceptedAsync ResultKind = "accepted_async"
	ResultFailed        ResultKind = "failed"
)

type ExecutionResult struct {
	Kind      ResultKind                `json:"kind"`
	Result    *protocol.LoobyTaskResult `json:"result,omitempty"`
	Error     string                    `json:"error,omitempty"`
	LatencyMs int64                     `json:"latencyMs"`
}

type Adapter interface {
	Execute(ctx context.Context, agent *store.AgentRecord, req protocol.LoobyTaskRequest) ExecutionResult
}
