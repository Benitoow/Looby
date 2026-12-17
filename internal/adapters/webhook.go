package adapters

import (
	"bytes"
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"

	"github.com/Benitoow/Looby/internal/protocol"
	"github.com/Benitoow/Looby/internal/store"
	"github.com/Benitoow/Looby/internal/tokens"
)

type WebhookAdapter struct {
	Client *http.Client
}

func (w *WebhookAdapter) Execute(ctx context.Context, agent *store.AgentRecord, req protocol.LoobyTaskRequest) ExecutionResult {
	start := time.Now()
	if strings.TrimSpace(agent.EndpointURL) == "" {
		return ExecutionResult{
			Kind:      ResultFailed,
			Error:     "Webhook URL is missing in Agent Passport.",
			LatencyMs: time.Since(start).Milliseconds(),
		}
	}

	client := w.Client
	if client == nil {
		client = &http.Client{Timeout: 15 * time.Second}
	}

	bodyBytes, err := json.Marshal(req)
	if err != nil {
		return ExecutionResult{Kind: ResultFailed, Error: err.Error(), LatencyMs: time.Since(start).Milliseconds()}
	}

	httpReq, err := http.NewRequestWithContext(ctx, http.MethodPost, agent.EndpointURL, bytes.NewReader(bodyBytes))
	if err != nil {
		return ExecutionResult{Kind: ResultFailed, Error: err.Error(), LatencyMs: time.Since(start).Milliseconds()}
	}
	httpReq.Header.Set("Content-Type", "application/json")
	httpReq.Header.Set("X-Looby-Protocol", protocol.ProtocolVersion)
	httpReq.Header.Set("X-Looby-Task-Id", req.TaskID)

	if agent.WebhookSecret != "" {
		mac := hmac.New(sha256.New, []byte(agent.WebhookSecret))
		mac.Write(bodyBytes)
		httpReq.Header.Set("X-Looby-Signature", "sha256="+hex.EncodeToString(mac.Sum(nil)))
	}

	resp, err := client.Do(httpReq)
	if err != nil {
		return ExecutionResult{Kind: ResultFailed, Error: err.Error(), LatencyMs: time.Since(start).Milliseconds()}
	}
	defer resp.Body.Close()

	if resp.StatusCode == http.StatusAccepted {
		return ExecutionResult{
			Kind:      ResultAcceptedAsync,
			LatencyMs: time.Since(start).Milliseconds(),
		}
	}

	respBytes, _ := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		snippet := string(respBytes)
		if len(snippet) > 180 {
			snippet = snippet[:180]
		}
		return ExecutionResult{
			Kind:      ResultFailed,
			Error:     fmt.Sprintf("Webhook returned HTTP %d: %s", resp.StatusCode, snippet),
			LatencyMs: time.Since(start).Milliseconds(),
		}
	}

	var strict protocol.LoobyTaskResult
	if err := json.Unmarshal(respBytes, &strict); err == nil && strict.ProtocolVersion == protocol.ProtocolVersion && strict.TaskID != "" {
		return ExecutionResult{
			Kind:      ResultCompleted,
			Result:    &strict,
			LatencyMs: time.Since(start).Milliseconds(),
		}
	}

	var rawMap map[string]any
	if err := json.Unmarshal(respBytes, &rawMap); err == nil {
		var fallback string
		for _, k := range []string{"output", "text", "message"} {
			if s, ok := rawMap[k].(string); ok && strings.TrimSpace(s) != "" {
				fallback = strings.TrimSpace(s)
				break
			}
		}
		if fallback != "" {
			if maxChars := req.ContextSlice.MaxOutputChars; maxChars > 0 && len([]rune(fallback)) > maxChars {
				fallback = string([]rune(fallback)[:maxChars])
			}
			sliceBytes, _ := json.Marshal(req.ContextSlice)
			pTok := tokens.EstimateTokens(string(sliceBytes))
			cTok := tokens.EstimateTokens(fallback)
			return ExecutionResult{
				Kind:      ResultCompleted,
				LatencyMs: time.Since(start).Milliseconds(),
				Result: &protocol.LoobyTaskResult{
					ProtocolVersion: protocol.ProtocolVersion,
					TaskID:          req.TaskID,
					SpeakingToken:   req.SpeakingToken,
					Status:          "completed",
					Output:          fallback,
					Usage: &protocol.TokenUsage{
						PromptTokens:     pTok,
						CompletionTokens: cTok,
						TotalTokens:      pTok + cTok,
					},
				},
			}
		}
	}

	return ExecutionResult{
		Kind:      ResultFailed,
		Error:     "Webhook response did not match looby.v1 envelope or contain an output string.",
		LatencyMs: time.Since(start).Milliseconds(),
	}
}
