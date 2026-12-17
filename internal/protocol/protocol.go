package protocol

const ProtocolVersion = "looby.v1"

type ApprovalMode string

const (
	ApprovalApprove ApprovalMode = "approve"
	ApprovalEdit    ApprovalMode = "edit"
	ApprovalYOLO    ApprovalMode = "yolo"
)

func IsValidApprovalMode(m ApprovalMode) bool {
	return m == ApprovalApprove || m == ApprovalEdit || m == ApprovalYOLO
}

type RiskLevel string

const (
	RiskLow    RiskLevel = "low"
	RiskMedium RiskLevel = "medium"
	RiskHigh   RiskLevel = "high"
)

type AgentAdapterType string

const (
	AdapterCustomGPT  AgentAdapterType = "custom_gpt"
	AdapterLocal      AgentAdapterType = "local"
	AdapterDemo       AgentAdapterType = "demo"
	AdapterOpenCode   AgentAdapterType = "opencode"
	AdapterOpenRouter AgentAdapterType = "openrouter"
	AdapterOpenAI     AgentAdapterType = "openai"
	AdapterWebhook    AgentAdapterType = "webhook"
)

func IsValidAdapterType(t AgentAdapterType) bool {
	switch t {
	case AdapterCustomGPT, AdapterLocal, AdapterDemo, AdapterOpenCode, AdapterOpenRouter, AdapterOpenAI, AdapterWebhook:
		return true
	default:
		return false
	}
}

type TaskStatus string

const (
	StatusQueued           TaskStatus = "queued"
	StatusRunning          TaskStatus = "running"
	StatusAwaitingApproval TaskStatus = "awaiting_approval"
	StatusApproved         TaskStatus = "approved"
	StatusYOLOApproved     TaskStatus = "yolo_approved"
	StatusBlocked          TaskStatus = "blocked"
	StatusSynthesized      TaskStatus = "synthesized"
	StatusFailed           TaskStatus = "failed"
	StatusTimedOut         TaskStatus = "timed_out"
)

type RedactionCategory string

const (
	RedactionAPIKey        RedactionCategory = "api_key"
	RedactionBearerToken   RedactionCategory = "bearer_token"
	RedactionEmail         RedactionCategory = "email"
	RedactionLocalPath     RedactionCategory = "local_path"
	RedactionPrivateIP     RedactionCategory = "private_ip"
	RedactionConnectionURI RedactionCategory = "connection_uri"
)

type RedactionItem struct {
	Category RedactionCategory `json:"category"`
	Label    string            `json:"label"`
	Count    int               `json:"count"`
}

type SanitizeResult struct {
	SanitizedText       string          `json:"sanitizedText"`
	Redactions          []RedactionItem `json:"redactions"`
	TotalRedacted       int             `json:"totalRedacted"`
	HasHighSeverityLeak bool            `json:"hasHighSeverityLeak"`
}

type ContextSliceMessage struct {
	ID        string `json:"id"`
	Author    string `json:"author"`
	Text      string `json:"text"`
	Timestamp string `json:"timestamp"`
}

type ContextSlice struct {
	RoomID         string                `json:"room_id"`
	RoomName       string                `json:"room_name"`
	TriggerAuthor  string                `json:"trigger_author"`
	TriggerPrompt  string                `json:"trigger_prompt"`
	RecentMessages []ContextSliceMessage `json:"recent_messages"`
	MaxOutputChars int                   `json:"max_output_chars"`
}

type ExpectedOutputSpec struct {
	Format       string `json:"format"`
	Language     string `json:"language"`
	Instructions string `json:"instructions"`
}

type LoobyTaskRequest struct {
	ProtocolVersion string             `json:"protocol_version"`
	TaskID          string             `json:"task_id"`
	RoomID          string             `json:"room_id"`
	AgentID         string             `json:"agent_id"`
	SpeakingToken   string             `json:"speaking_token"`
	RiskLevel       RiskLevel          `json:"risk_level"`
	ContextSlice    ContextSlice       `json:"context_slice"`
	ExpectedOutput  ExpectedOutputSpec `json:"expected_output"`
	CallbackURL     string             `json:"callback_url,omitempty"`
	Status          string             `json:"status"`
}

type TokenUsage struct {
	PromptTokens     int `json:"prompt_tokens"`
	CompletionTokens int `json:"completion_tokens"`
	TotalTokens      int `json:"total_tokens"`
}

type LoobyTaskResult struct {
	ProtocolVersion string      `json:"protocol_version"`
	TaskID          string      `json:"task_id"`
	SpeakingToken   string      `json:"speaking_token"`
	Status          string      `json:"status"`
	Output          string      `json:"output,omitempty"`
	Error           string      `json:"error,omitempty"`
	Usage           *TokenUsage `json:"usage,omitempty"`
}

type UserProfile struct {
	ID          string `json:"id"`
	Name        string `json:"name"`
	Handle      string `json:"handle"`
	AvatarColor string `json:"avatarColor"`
	RoleLabel   string `json:"roleLabel"`
}

type AgentPassportPublic struct {
	ID                   string           `json:"id"`
	OwnerID              string           `json:"ownerId"`
	OwnerName            string           `json:"ownerName"`
	Name                 string           `json:"name"`
	Handle               string           `json:"handle"`
	Specialty            string           `json:"specialty"`
	AdapterType          AgentAdapterType `json:"adapterType"`
	Enabled              bool             `json:"enabled"`
	ApprovalModeOverride *ApprovalMode    `json:"approvalModeOverride,omitempty"`
	EndpointDisplay      string           `json:"endpointDisplay,omitempty"`
	ModelName            string           `json:"modelName,omitempty"`
	HasSecret            bool             `json:"hasSecret"`
	DemoLeakSimulation   bool             `json:"demoLeakSimulation,omitempty"`
	CooldownUntil        string           `json:"cooldownUntil,omitempty"`
	CreatedAt            string           `json:"createdAt"`
}

type SynthesisContributor struct {
	AgentID   string       `json:"agentId"`
	AgentName string       `json:"agentName"`
	OwnerName string       `json:"ownerName"`
	Mode      ApprovalMode `json:"mode"`
	Tokens    int          `json:"tokens"`
}

type SynthesisMeta struct {
	BatchID      string                 `json:"batchId"`
	Contributors []SynthesisContributor `json:"contributors"`
}

type RoomMessage struct {
	ID            string         `json:"id"`
	RoomID        string         `json:"roomId"`
	Kind          string         `json:"kind"`
	AuthorID      string         `json:"authorId"`
	AuthorName    string         `json:"authorName"`
	AuthorColor   string         `json:"authorColor,omitempty"`
	Content       string         `json:"content"`
	CreatedAt     string         `json:"createdAt"`
	SynthesisMeta *SynthesisMeta `json:"synthesisMeta,omitempty"`
}

type AgentTaskPublic struct {
	TaskID              string             `json:"taskId"`
	BatchID             string             `json:"batchId"`
	RoomID              string             `json:"roomId"`
	AgentID             string             `json:"agentId"`
	AgentName           string             `json:"agentName"`
	OwnerID             string             `json:"ownerId"`
	OwnerName           string             `json:"ownerName"`
	Status              TaskStatus         `json:"status"`
	RiskLevel           RiskLevel          `json:"riskLevel"`
	ApprovalModeApplied ApprovalMode       `json:"approvalModeApplied"`
	DowngradedFromYOLO  bool               `json:"downgradedFromYolo"`
	DowngradeReason     string             `json:"downgradeReason,omitempty"`
	ContextSlice        ContextSlice       `json:"contextSlice"`
	ExpectedOutput      ExpectedOutputSpec `json:"expectedOutput"`
	SanitizedOutput     *string            `json:"sanitizedOutput,omitempty"`
	Redactions          []RedactionItem    `json:"redactions"`
	HasHighSeverityLeak bool               `json:"hasHighSeverityLeak"`
	TokensUsed          int                `json:"tokensUsed"`
	EstimatedCostUSD    float64            `json:"estimatedCostUsd"`
	LatencyMs           *int64             `json:"latencyMs,omitempty"`
	ErrorMessage        string             `json:"errorMessage,omitempty"`
	CreatedAt           string             `json:"createdAt"`
	UpdatedAt           string             `json:"updatedAt"`
}

type DispatcherPolicy struct {
	MaxAgentsPerTask int `json:"maxAgentsPerTask"`
	CooldownMs       int `json:"cooldownMs"`
	DedupeWindowMs   int `json:"dedupeWindowMs"`
	MaxOutputChars   int `json:"maxOutputChars"`
}

type RoomTokenBudget struct {
	LimitTokens      int     `json:"limitTokens"`
	UsedTokens       int     `json:"usedTokens"`
	EstimatedCostUSD float64 `json:"estimatedCostUsd"`
	Paused           bool    `json:"paused"`
	PausedReason     string  `json:"pausedReason,omitempty"`
}

type RoomView struct {
	ID                    string                  `json:"id"`
	Name                  string                  `json:"name"`
	Description           string                  `json:"description"`
	DefaultApprovalMode   ApprovalMode            `json:"defaultApprovalMode"`
	UserApprovalOverrides map[string]ApprovalMode `json:"userApprovalOverrides"`
	DispatcherPolicy      DispatcherPolicy        `json:"dispatcherPolicy"`
	TokenBudget           RoomTokenBudget         `json:"tokenBudget"`
	BlockedLoopsCount     int                     `json:"blockedLoopsCount"`
	BlockedSpamCount      int                     `json:"blockedSpamCount"`
	Members               []UserProfile           `json:"members"`
	Agents                []AgentPassportPublic   `json:"agents"`
	Messages              []RoomMessage           `json:"messages"`
	Tasks                 []AgentTaskPublic       `json:"tasks"`
}

type RoomSummary struct {
	ID          string          `json:"id"`
	Name        string          `json:"name"`
	Description string          `json:"description"`
	PendingCount int            `json:"pendingCount"`
	TokenBudget RoomTokenBudget `json:"tokenBudget"`
}

type CreateMessageInput struct {
	AuthorID  string    `json:"authorId"`
	Content   string    `json:"content"`
	RiskLevel RiskLevel `json:"riskLevel,omitempty"`
}

type AirlockDecisionInput struct {
	ActorUserID string `json:"actorUserId"`
	Decision    string `json:"decision"`
	EditedText  string `json:"editedText,omitempty"`
}

type UpdateRoomPolicyInput struct {
	DefaultApprovalMode *ApprovalMode `json:"defaultApprovalMode,omitempty"`
	UserID              string        `json:"userId,omitempty"`
	UserApprovalMode    *ApprovalMode `json:"userApprovalMode,omitempty"`
	ClearUserApproval   bool          `json:"clearUserApproval,omitempty"`
	TokenBudgetLimit    *int          `json:"tokenBudgetLimit,omitempty"`
	ResetBudget         bool          `json:"resetBudget,omitempty"`
	MaxAgentsPerTask    *int          `json:"maxAgentsPerTask,omitempty"`
	CooldownMs          *int          `json:"cooldownMs,omitempty"`
}

type UpsertAgentInput struct {
	ID                   string           `json:"id,omitempty"`
	OwnerID              string           `json:"ownerId"`
	Name                 string           `json:"name"`
	Handle               string           `json:"handle"`
	Specialty            string           `json:"specialty"`
	AdapterType          AgentAdapterType `json:"adapterType"`
	Enabled              *bool            `json:"enabled,omitempty"`
	ApprovalModeOverride *ApprovalMode    `json:"approvalModeOverride,omitempty"`
	ClearApprovalMode    bool             `json:"clearApprovalMode,omitempty"`
	EndpointURL          string           `json:"endpointUrl,omitempty"`
	ModelName            string           `json:"modelName,omitempty"`
	APIKey               string           `json:"apiKey,omitempty"`
	WebhookSecret        string           `json:"webhookSecret,omitempty"`
	DemoLeakSimulation   *bool            `json:"demoLeakSimulation,omitempty"`
}

type WsServerEvent struct {
	Type    string           `json:"type"`
	RoomID  string           `json:"roomId,omitempty"`
	Room    *RoomView        `json:"room,omitempty"`
	Task    *AgentTaskPublic `json:"task,omitempty"`
	Message *RoomMessage     `json:"message,omitempty"`
	Reason  string           `json:"reason,omitempty"`
	Code    string           `json:"code,omitempty"`
}
