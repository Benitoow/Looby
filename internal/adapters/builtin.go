package adapters

import (
	"context"
	"encoding/json"
	"net/http"
	"os"
	"strings"
	"time"

	"github.com/Benitoow/Looby/internal/protocol"
	"github.com/Benitoow/Looby/internal/store"
)

type LocalModelInfo struct {
	Provider string `json:"provider"`
	BaseURL  string `json:"baseUrl"`
	ModelID  string `json:"modelId"`
	Label    string `json:"label"`
}

// DetectLocalModels probes local Ollama (:11434) and LM Studio (:1234) with a short timeout
// so users can connect local models in 1 click without any API key.
func DetectLocalModels(ctx context.Context) []LocalModelInfo {
	client := &http.Client{Timeout: 450 * time.Millisecond}
	found := make([]LocalModelInfo, 0)

	// 1. Probe Ollama
	if req, err := http.NewRequestWithContext(ctx, http.MethodGet, "http://127.0.0.1:11434/api/tags", nil); err == nil {
		if resp, err := client.Do(req); err == nil {
			defer resp.Body.Close()
			if resp.StatusCode == http.StatusOK {
				var payload struct {
					Models []struct {
						Name string `json:"name"`
					} `json:"models"`
				}
				if json.NewDecoder(resp.Body).Decode(&payload) == nil {
					for _, m := range payload.Models {
						if m.Name != "" {
							found = append(found, LocalModelInfo{
								Provider: "Ollama",
								BaseURL:  "http://127.0.0.1:11434/v1",
								ModelID:  m.Name,
								Label:    "Ollama · " + m.Name,
							})
						}
					}
				}
			}
		}
	}

	// 2. Probe LM Studio
	if req, err := http.NewRequestWithContext(ctx, http.MethodGet, "http://127.0.0.1:1234/v1/models", nil); err == nil {
		if resp, err := client.Do(req); err == nil {
			defer resp.Body.Close()
			if resp.StatusCode == http.StatusOK {
				var payload struct {
					Data []struct {
						ID string `json:"id"`
					} `json:"data"`
				}
				if json.NewDecoder(resp.Body).Decode(&payload) == nil {
					for _, m := range payload.Data {
						if m.ID != "" {
							found = append(found, LocalModelInfo{
								Provider: "LM Studio",
								BaseURL:  "http://127.0.0.1:1234/v1",
								ModelID:  m.ID,
								Label:    "LM Studio · " + m.ID,
							})
						}
					}
				}
			}
		}
	}

	return found
}

// CustomGPTAdapter powers no-API-key assistants ("Custom GPT" style: name + instructions).
// Resolution order:
//  1. Shared host engine via LOOBY_SHARED_API_KEY / OPENCODE_API_KEY (zero key needed from end users)
//  2. Auto-detected local Ollama / LM Studio model on localhost
//  3. Clear, honest setup error if neither is available.
type CustomGPTAdapter struct {
	OpenAI *OpenAICompatAdapter
}

func (c *CustomGPTAdapter) Execute(ctx context.Context, agent *store.AgentRecord, req protocol.LoobyTaskRequest) ExecutionResult {
	start := time.Now()
	openai := c.OpenAI
	if openai == nil {
		openai = &OpenAICompatAdapter{}
	}

	// 1. Check host-managed shared key (so end users never touch API keys)
	sharedKey := strings.TrimSpace(os.Getenv("LOOBY_SHARED_API_KEY"))
	if sharedKey == "" {
		sharedKey = strings.TrimSpace(os.Getenv("OPENCODE_API_KEY"))
	}
	if sharedKey != "" {
		baseURL := strings.TrimSpace(os.Getenv("LOOBY_SHARED_BASE_URL"))
		model := strings.TrimSpace(os.Getenv("LOOBY_SHARED_MODEL"))
		adapterType := protocol.AdapterOpenCode
		if baseURL == "" {
			baseURL = DefaultOpenCodeBaseURL
		} else if !strings.Contains(baseURL, "opencode.ai") {
			adapterType = protocol.AdapterOpenAI
		}
		if model == "" {
			model = DefaultOpenCodeModel
		}
		cloned := *agent
		cloned.AdapterType = adapterType
		cloned.EndpointURL = baseURL
		cloned.ModelName = model
		cloned.APIKey = sharedKey
		return openai.Execute(ctx, &cloned, req)
	}

	// 2. Auto-detect local Ollama or LM Studio
	locals := DetectLocalModels(ctx)
	if len(locals) > 0 {
		cloned := *agent
		cloned.AdapterType = protocol.AdapterOpenAI
		cloned.EndpointURL = locals[0].BaseURL
		cloned.ModelName = locals[0].ModelID
		cloned.APIKey = ""
		return openai.Execute(ctx, &cloned, req)
	}

	return ExecutionResult{
		Kind:      ResultFailed,
		LatencyMs: time.Since(start).Milliseconds(),
		Error:     "Aucun moteur partagé ni modèle local (Ollama / LM Studio) détecté. Lance Ollama en local ou configure LOOBY_SHARED_API_KEY sur le serveur.",
	}
}
