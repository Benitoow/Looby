package adapters

import (
	"bytes"
	"context"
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

const (
	DefaultOpenCodeBaseURL   = "https://opencode.ai/inference/go/openai/v1"
	DefaultOpenCodeModel     = "deepseek-v4.1-flash"
	DefaultOpenRouterBaseURL = "https://openrouter.ai/api/v1"
	DefaultOpenRouterModel   = "deepseek/deepseek-chat-v3-0324"
	DefaultOpenAIBaseURL     = "https://api.openai.com/v1"
	DefaultOpenAIModel       = "gpt-4o-mini"
)

type OpenAICompatAdapter struct {
	Client *http.Client
}

type openAIChatPayload struct {
	Model       string              `json:"model"`
	Temperature float64             `json:"temperature"`
	MaxTokens   int                 `json:"max_tokens"`
	Messages    []openAIChatMessage `json:"messages"`
}

type openAIChatMessage struct {
	Role    string `json:"role"`
	Content string `json:"content"`
}

type openAIChatResponse struct {
	Choices []struct {
		Message struct {
			Content string `json:"content"`
		} `json:"message"`
	} `json:"choices"`
	Usage *struct {
		PromptTokens     int `json:"prompt_tokens"`
		CompletionTokens int `json:"completion_tokens"`
		TotalTokens      int `json:"total_tokens"`
	} `json:"usage"`
}

func resolveEndpointAndModel(agent *store.AgentRecord) (string, string) {
	baseURL := strings.TrimRight(strings.TrimSpace(agent.EndpointURL), "/")
	model := strings.TrimSpace(agent.ModelName)

	switch agent.AdapterType {
	case protocol.AdapterOpenCode:
		if baseURL == "" {
			baseURL = DefaultOpenCodeBaseURL
		}
		if model == "" {
			model = DefaultOpenCodeModel
		}
	case protocol.AdapterOpenRouter:
		if baseURL == "" {
			baseURL = DefaultOpenRouterBaseURL
		}
		if model == "" {
			model = DefaultOpenRouterModel
		}
	default:
		if baseURL == "" {
			baseURL = DefaultOpenAIBaseURL
		}
		if model == "" {
			model = DefaultOpenAIModel
		}
	}

	if !strings.HasSuffix(baseURL, "/chat/completions") {
		baseURL += "/chat/completions"
	}
	return baseURL, model
}

func (a *OpenAICompatAdapter) Execute(ctx context.Context, agent *store.AgentRecord, req protocol.LoobyTaskRequest) ExecutionResult {
	start := time.Now()
	client := a.Client
	if client == nil {
		client = &http.Client{Timeout: 25 * time.Second}
	}

	endpoint, model := resolveEndpointAndModel(agent)

	systemPrompt := strings.Join([]string{
		fmt.Sprintf("You are %q, a personal assistant speaking on behalf of %s inside a Looby group workspace.", agent.Name, agent.OwnerName),
		fmt.Sprintf("Specialty: %s.", agent.Specialty),
		req.ExpectedOutput.Instructions,
		fmt.Sprintf("Reply in the same language as the user prompt. Hard character cap: %d chars. Never include API keys, private emails, or local file paths.", req.ContextSlice.MaxOutputChars),
	}, " ")

	userPayload, _ := json.Marshal(map[string]any{
		"room":            req.ContextSlice.RoomName,
		"asked_by":        req.ContextSlice.TriggerAuthor,
		"prompt":          req.ContextSlice.TriggerPrompt,
		"recent_messages": req.ContextSlice.RecentMessages,
	})

	bodyBytes, err := json.Marshal(openAIChatPayload{
		Model:       model,
		Temperature: 0.3,
		MaxTokens:   450,
		Messages: []openAIChatMessage{
			{Role: "system", Content: systemPrompt},
			{Role: "user", Content: string(userPayload)},
		},
	})
	if err != nil {
		return ExecutionResult{Kind: ResultFailed, Error: err.Error(), LatencyMs: time.Since(start).Milliseconds()}
	}

	httpReq, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, bytes.NewReader(bodyBytes))
	if err != nil {
		return ExecutionResult{Kind: ResultFailed, Error: err.Error(), LatencyMs: time.Since(start).Milliseconds()}
	}
	httpReq.Header.Set("Content-Type", "application/json")
	if agent.APIKey != "" {
		httpReq.Header.Set("Authorization", "Bearer "+agent.APIKey)
	}
	if agent.AdapterType == protocol.AdapterOpenRouter {
		httpReq.Header.Set("HTTP-Referer", "https://github.com/Benitoow/Looby")
		httpReq.Header.Set("X-Title", "Looby")
	}
	if agent.AdapterType == protocol.AdapterOpenCode || strings.Contains(endpoint, "opencode.ai") {
		httpReq.Header.Set("x-opencode-session", fmt.Sprintf("looby-%s-%s", req.RoomID, agent.ID))
		httpReq.Header.Set("x-opencode-request", req.TaskID)
	}

	resp, err := client.Do(httpReq)
	if err != nil {
		return ExecutionResult{Kind: ResultFailed, Error: err.Error(), LatencyMs: time.Since(start).Milliseconds()}
	}
	defer resp.Body.Close()

	respBytes, _ := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		snippet := string(respBytes)
		if len(snippet) > 220 {
			snippet = snippet[:220]
		}
		return ExecutionResult{
			Kind:      ResultFailed,
			Error:     fmt.Sprintf("Provider returned HTTP %d: %s", resp.StatusCode, snippet),
			LatencyMs: time.Since(start).Milliseconds(),
		}
	}

	var parsed openAIChatResponse
	if err := json.Unmarshal(respBytes, &parsed); err != nil {
		return ExecutionResult{Kind: ResultFailed, Error: "Invalid JSON from provider: " + err.Error(), LatencyMs: time.Since(start).Milliseconds()}
	}
	if len(parsed.Choices) == 0 || strings.TrimSpace(parsed.Choices[0].Message.Content) == "" {
		return ExecutionResult{Kind: ResultFailed, Error: "Provider returned an empty completion", LatencyMs: time.Since(start).Milliseconds()}
	}

	content := strings.TrimSpace(parsed.Choices[0].Message.Content)
	if maxChars := req.ContextSlice.MaxOutputChars; maxChars > 0 && len([]rune(content)) > maxChars {
		content = string([]rune(content)[:maxChars])
	}

	promptTok := tokens.EstimateTokens(systemPrompt + string(userPayload))
	compTok := tokens.EstimateTokens(content)
	totalTok := promptTok + compTok
	if parsed.Usage != nil && parsed.Usage.TotalTokens > 0 {
		promptTok = parsed.Usage.PromptTokens
		compTok = parsed.Usage.CompletionTokens
		totalTok = parsed.Usage.TotalTokens
	}

	return ExecutionResult{
		Kind:      ResultCompleted,
		LatencyMs: time.Since(start).Milliseconds(),
		Result: &protocol.LoobyTaskResult{
			ProtocolVersion: protocol.ProtocolVersion,
			TaskID:          req.TaskID,
			SpeakingToken:   req.SpeakingToken,
			Status:          "completed",
			Output:          content,
			Usage: &protocol.TokenUsage{
				PromptTokens:     promptTok,
				CompletionTokens: compTok,
				TotalTokens:      totalTok,
			},
		},
	}
}
