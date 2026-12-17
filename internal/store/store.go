package store

import (
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"sync"
	"time"

	"github.com/Benitoow/Looby/internal/protocol"
)

type AgentRecord struct {
	ID                   string                   `json:"id"`
	OwnerID              string                   `json:"ownerId"`
	OwnerName            string                   `json:"ownerName"`
	Name                 string                   `json:"name"`
	Handle               string                   `json:"handle"`
	Specialty            string                   `json:"specialty"`
	AdapterType          protocol.AgentAdapterType `json:"adapterType"`
	Enabled              bool                     `json:"enabled"`
	ApprovalModeOverride *protocol.ApprovalMode   `json:"approvalModeOverride,omitempty"`
	EndpointURL          string                   `json:"endpointUrl,omitempty"`
	ModelName            string                   `json:"modelName,omitempty"`
	APIKey               string                   `json:"apiKey,omitempty"`
	WebhookSecret        string                   `json:"webhookSecret,omitempty"`
	DemoLeakSimulation   bool                     `json:"demoLeakSimulation,omitempty"`
	CooldownUntilMs      int64                    `json:"cooldownUntilMs,omitempty"`
	CreatedAt            string                   `json:"createdAt"`
}

type AgentTaskRecord struct {
	protocol.AgentTaskPublic
	SpeakingToken string `json:"speakingToken"`
	RawOutput     string `json:"rawOutput,omitempty"`
}

type RecentPromptEntry struct {
	Hash        string `json:"hash"`
	CreatedAtMs int64  `json:"createdAtMs"`
}

type RoomRecord struct {
	ID                    string                           `json:"id"`
	Name                  string                           `json:"name"`
	Description           string                           `json:"description"`
	DefaultApprovalMode   protocol.ApprovalMode            `json:"defaultApprovalMode"`
	UserApprovalOverrides map[string]protocol.ApprovalMode `json:"userApprovalOverrides"`
	DispatcherPolicy      protocol.DispatcherPolicy        `json:"dispatcherPolicy"`
	TokenBudget           protocol.RoomTokenBudget         `json:"tokenBudget"`
	BlockedLoopsCount     int                              `json:"blockedLoopsCount"`
	BlockedSpamCount      int                              `json:"blockedSpamCount"`
	Members               []protocol.UserProfile           `json:"members"`
	Agents                []*AgentRecord                   `json:"agents"`
	Messages              []protocol.RoomMessage           `json:"messages"`
	Tasks                 []*AgentTaskRecord               `json:"tasks"`
	RecentPrompts         []RecentPromptEntry              `json:"recentPrompts"`
	SynthesizedBatches    []string                         `json:"synthesizedBatches"`
	SpeakingTokenLeases   map[string]string                `json:"speakingTokenLeases"`
}

type Defaults struct {
	TokenBudget      int
	MaxAgentsPerTask int
	CooldownMs       int
	StateFile        string
}

type persistedSnapshot struct {
	Rooms []*RoomRecord `json:"rooms"`
}

type LoobyStore struct {
	mu        sync.RWMutex
	rooms     map[string]*RoomRecord
	roomOrder []string
	defaults  Defaults
}

var (
	ErrRoomNotFound  = errors.New("room not found")
	ErrAgentNotFound = errors.New("agent not found")
	ErrForbidden     = errors.New("forbidden: only the agent owner can perform this action")
	handleCleanRegex = regexp.MustCompile(`[^a-z0-9-_]`)
)

func RandomHex(byteLen int) string {
	b := make([]byte, byteLen)
	_, _ = rand.Read(b)
	return hex.EncodeToString(b)
}

func maskEndpoint(raw string) string {
	if raw == "" {
		return ""
	}
	parsed, err := url.Parse(raw)
	if err != nil || parsed.Host == "" {
		return "configured-endpoint"
	}
	if parsed.Path == "/" {
		return parsed.Scheme + "://" + parsed.Host
	}
	return parsed.Scheme + "://" + parsed.Host + parsed.Path
}

func ProjectAgentForPublic(agent *AgentRecord) protocol.AgentPassportPublic {
	var cooldown string
	if agent.CooldownUntilMs > 0 {
		cooldown = time.UnixMilli(agent.CooldownUntilMs).UTC().Format(time.RFC3339)
	}
	return protocol.AgentPassportPublic{
		ID:                   agent.ID,
		OwnerID:              agent.OwnerID,
		OwnerName:            agent.OwnerName,
		Name:                 agent.Name,
		Handle:               agent.Handle,
		Specialty:            agent.Specialty,
		AdapterType:          agent.AdapterType,
		Enabled:              agent.Enabled,
		ApprovalModeOverride: agent.ApprovalModeOverride,
		EndpointDisplay:      maskEndpoint(agent.EndpointURL),
		ModelName:            agent.ModelName,
		HasSecret:            agent.APIKey != "" || agent.WebhookSecret != "",
		DemoLeakSimulation:   agent.DemoLeakSimulation,
		CooldownUntil:        cooldown,
		CreatedAt:            agent.CreatedAt,
	}
}

// ProjectTaskForViewer enforces the Zero-Leak invariant: unapproved or blocked drafts
// are only visible to the agent owner.
func ProjectTaskForViewer(task *AgentTaskRecord, viewerUserID string) protocol.AgentTaskPublic {
	isOwner := viewerUserID != "" && task.OwnerID == viewerUserID
	isPrivate := task.Status == protocol.StatusAwaitingApproval || task.Status == protocol.StatusBlocked
	showDraft := !isPrivate || isOwner

	pub := task.AgentTaskPublic
	if !showDraft {
		pub.SanitizedOutput = nil
	} else if task.SanitizedOutput != nil {
		copied := *task.SanitizedOutput
		pub.SanitizedOutput = &copied
	}
	if pub.Redactions == nil {
		pub.Redactions = []protocol.RedactionItem{}
	}
	return pub
}

func ProjectRoomForViewer(room *RoomRecord, viewerUserID string) protocol.RoomView {
	overrides := make(map[string]protocol.ApprovalMode, len(room.UserApprovalOverrides))
	for k, v := range room.UserApprovalOverrides {
		overrides[k] = v
	}

	members := make([]protocol.UserProfile, len(room.Members))
	copy(members, room.Members)

	agents := make([]protocol.AgentPassportPublic, len(room.Agents))
	for i, a := range room.Agents {
		agents[i] = ProjectAgentForPublic(a)
	}

	messages := make([]protocol.RoomMessage, len(room.Messages))
	copy(messages, room.Messages)

	tasks := make([]protocol.AgentTaskPublic, len(room.Tasks))
	for i, t := range room.Tasks {
		tasks[i] = ProjectTaskForViewer(t, viewerUserID)
	}

	return protocol.RoomView{
		ID:                    room.ID,
		Name:                  room.Name,
		Description:           room.Description,
		DefaultApprovalMode:   room.DefaultApprovalMode,
		UserApprovalOverrides: overrides,
		DispatcherPolicy:      room.DispatcherPolicy,
		TokenBudget:           room.TokenBudget,
		BlockedLoopsCount:     room.BlockedLoopsCount,
		BlockedSpamCount:      room.BlockedSpamCount,
		Members:               members,
		Agents:                agents,
		Messages:              messages,
		Tasks:                 tasks,
	}
}

func buildSeedRooms(defaults Defaults) []*RoomRecord {
	now := time.Now().UTC()
	budget := defaults.TokenBudget
	if budget <= 0 {
		budget = 8000
	}
	maxAgents := defaults.MaxAgentsPerTask
	if maxAgents <= 0 {
		maxAgents = 3
	}
	cooldown := defaults.CooldownMs
	if cooldown < 0 {
		cooldown = 3000
	}

	lucas := protocol.UserProfile{ID: "usr_lucas", Name: "Lucas", Handle: "lucas", AvatarColor: "#1D4ED8", RoleLabel: "Organizer"}
	sarah := protocol.UserProfile{ID: "usr_sarah", Name: "Sarah", Handle: "sarah", AvatarColor: "#0F766E", RoleLabel: "Member"}
	maya := protocol.UserProfile{ID: "usr_maya", Name: "Maya", Handle: "maya", AvatarColor: "#B45309", RoleLabel: "Member"}

	return []*RoomRecord{
		{
			ID:                    "room_lisbon",
			Name:                  "Weekend Trip: Lisbon",
			Description:           "Group room for planning trips and coordinating personal agents.",
			DefaultApprovalMode:   protocol.ApprovalApprove,
			UserApprovalOverrides: map[string]protocol.ApprovalMode{},
			DispatcherPolicy: protocol.DispatcherPolicy{
				MaxAgentsPerTask: maxAgents,
				CooldownMs:       cooldown,
				DedupeWindowMs:   5000,
				MaxOutputChars:   900,
			},
			TokenBudget: protocol.RoomTokenBudget{
				LimitTokens: budget,
			},
			Members: []protocol.UserProfile{lucas, sarah, maya},
			Agents: []*AgentRecord{
				{
					ID:          "agt_lucas_scout",
					OwnerID:     "usr_lucas",
					OwnerName:   "Lucas",
					Name:        "Lucas's Budget Scout",
					Handle:      "lucas-scout",
					Specialty:   "Transport fares, group budget splits, and cost comparisons",
					AdapterType: protocol.AdapterDemo,
					Enabled:     true,
					CreatedAt:   now.Add(-time.Hour).Format(time.RFC3339),
				},
				{
					ID:          "agt_sarah_planner",
					OwnerID:     "usr_sarah",
					OwnerName:   "Sarah",
					Name:        "Sarah's Itinerary Agent",
					Handle:      "sarah-planner",
					Specialty:   "Neighborhood routes, food picks, and timing logistics",
					AdapterType: protocol.AdapterDemo,
					Enabled:     true,
					CreatedAt:   now.Add(-55 * time.Minute).Format(time.RFC3339),
				},
			},
			// Rooms start completely empty with zero seeded starter messages.
			Messages:            []protocol.RoomMessage{},
			Tasks:               []*AgentTaskRecord{},
			RecentPrompts:       []RecentPromptEntry{},
			SynthesizedBatches:  []string{},
			SpeakingTokenLeases: map[string]string{},
		},
		{
			ID:                    "room_study",
			Name:                  "Study Group: Bio 101",
			Description:           "Exam prep room for collaborative notes and study agents.",
			DefaultApprovalMode:   protocol.ApprovalApprove,
			UserApprovalOverrides: map[string]protocol.ApprovalMode{"usr_sarah": protocol.ApprovalEdit},
			DispatcherPolicy: protocol.DispatcherPolicy{
				MaxAgentsPerTask: maxAgents,
				CooldownMs:       cooldown,
				DedupeWindowMs:   5000,
				MaxOutputChars:   900,
			},
			TokenBudget: protocol.RoomTokenBudget{
				LimitTokens: 6000,
			},
			Members: []protocol.UserProfile{lucas, sarah},
			Agents: []*AgentRecord{
				{
					ID:          "agt_lucas_flash",
					OwnerID:     "usr_lucas",
					OwnerName:   "Lucas",
					Name:        "Lucas's Flashcard Bot",
					Handle:      "lucas-flash",
					Specialty:   "Active recall quizzes and concise definitions",
					AdapterType: protocol.AdapterDemo,
					Enabled:     true,
					CreatedAt:   now.Add(-2 * time.Hour).Format(time.RFC3339),
				},
				{
					ID:          "agt_sarah_digest",
					OwnerID:     "usr_sarah",
					OwnerName:   "Sarah",
					Name:        "Sarah's Paper Digest",
					Handle:      "sarah-digest",
					Specialty:   "Cellular respiration & enzyme kinetics summaries",
					AdapterType: protocol.AdapterDemo,
					Enabled:     true,
					CreatedAt:   now.Add(-110 * time.Minute).Format(time.RFC3339),
				},
			},
			Messages:            []protocol.RoomMessage{},
			Tasks:               []*AgentTaskRecord{},
			RecentPrompts:       []RecentPromptEntry{},
			SynthesizedBatches:  []string{},
			SpeakingTokenLeases: map[string]string{},
		},
	}
}

func NewStore(defaults Defaults) *LoobyStore {
	s := &LoobyStore{
		rooms:    make(map[string]*RoomRecord),
		defaults: defaults,
	}

	if defaults.StateFile != "" {
		if raw, err := os.ReadFile(defaults.StateFile); err == nil {
			var snap persistedSnapshot
			if err := json.Unmarshal(raw, &snap); err == nil && len(snap.Rooms) > 0 {
				for _, r := range snap.Rooms {
					if r.UserApprovalOverrides == nil {
						r.UserApprovalOverrides = map[string]protocol.ApprovalMode{}
					}
					if r.SpeakingTokenLeases == nil {
						r.SpeakingTokenLeases = map[string]string{}
					}
					s.rooms[r.ID] = r
					s.roomOrder = append(s.roomOrder, r.ID)
				}
				return s
			}
		}
	}

	s.seedLocked()
	return s
}

func (s *LoobyStore) seedLocked() {
	s.rooms = make(map[string]*RoomRecord)
	s.roomOrder = nil
	for _, r := range buildSeedRooms(s.defaults) {
		s.rooms[r.ID] = r
		s.roomOrder = append(s.roomOrder, r.ID)
	}
	s.persistLocked()
}

func (s *LoobyStore) persistLocked() {
	if s.defaults.StateFile == "" {
		return
	}
	dir := filepath.Dir(s.defaults.StateFile)
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return
	}
	rooms := make([]*RoomRecord, 0, len(s.roomOrder))
	for _, id := range s.roomOrder {
		if r, ok := s.rooms[id]; ok {
			rooms = append(rooms, r)
		}
	}
	data, err := json.MarshalIndent(persistedSnapshot{Rooms: rooms}, "", "  ")
	if err != nil {
		return
	}
	tmp := s.defaults.StateFile + ".tmp"
	if err := os.WriteFile(tmp, data, 0o600); err != nil {
		return
	}
	_ = os.Rename(tmp, s.defaults.StateFile)
}

func (s *LoobyStore) Lock()    { s.mu.Lock() }
func (s *LoobyStore) Unlock()  { s.mu.Unlock() }
func (s *LoobyStore) RLock()   { s.mu.RLock() }
func (s *LoobyStore) RUnlock() { s.mu.RUnlock() }

func (s *LoobyStore) PersistLocked() { s.persistLocked() }

func (s *LoobyStore) ResetDemo() []*RoomRecord {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.seedLocked()
	out := make([]*RoomRecord, 0, len(s.roomOrder))
	for _, id := range s.roomOrder {
		out = append(out, s.rooms[id])
	}
	return out
}

func (s *LoobyStore) ListRoomsLocked() []*RoomRecord {
	out := make([]*RoomRecord, 0, len(s.roomOrder))
	for _, id := range s.roomOrder {
		if r, ok := s.rooms[id]; ok {
			out = append(out, r)
		}
	}
	return out
}

func (s *LoobyStore) GetRoomLocked(roomID string) (*RoomRecord, bool) {
	r, ok := s.rooms[roomID]
	return r, ok
}

func (s *LoobyStore) UpsertAgent(roomID string, input protocol.UpsertAgentInput) (*AgentRecord, *RoomRecord, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	room, ok := s.rooms[roomID]
	if !ok {
		return nil, nil, fmt.Errorf("%w: %s", ErrRoomNotFound, roomID)
	}
	var owner *protocol.UserProfile
	for i := range room.Members {
		if room.Members[i].ID == input.OwnerID {
			owner = &room.Members[i]
			break
		}
	}
	if owner == nil {
		return nil, nil, fmt.Errorf("user %s is not a member of %s", input.OwnerID, roomID)
	}

	name := strings.TrimSpace(input.Name)
	if name == "" {
		return nil, nil, errors.New("agent name is required")
	}
	if !protocol.IsValidAdapterType(input.AdapterType) {
		return nil, nil, fmt.Errorf("invalid adapter type: %s", input.AdapterType)
	}

	normHandle := strings.TrimLeft(strings.ToLower(strings.TrimSpace(input.Handle)), "@")
	normHandle = handleCleanRegex.ReplaceAllString(normHandle, "-")
	if normHandle == "" {
		normHandle = owner.Handle + "-agent"
	}

	specialty := strings.TrimSpace(input.Specialty)
	if specialty == "" {
		specialty = "General group assistant"
	}

	if input.ID != "" {
		for _, existing := range room.Agents {
			if existing.ID == input.ID {
				if existing.OwnerID != input.OwnerID {
					return nil, nil, ErrForbidden
				}
				existing.Name = name
				existing.Handle = normHandle
				existing.Specialty = specialty
				existing.AdapterType = input.AdapterType
				if input.Enabled != nil {
					existing.Enabled = *input.Enabled
				}
				if input.ClearApprovalMode {
					existing.ApprovalModeOverride = nil
				} else if input.ApprovalModeOverride != nil {
					m := *input.ApprovalModeOverride
					existing.ApprovalModeOverride = &m
				}
				if strings.TrimSpace(input.EndpointURL) != "" {
					existing.EndpointURL = strings.TrimSpace(input.EndpointURL)
				}
				if strings.TrimSpace(input.ModelName) != "" {
					existing.ModelName = strings.TrimSpace(input.ModelName)
				}
				if strings.TrimSpace(input.APIKey) != "" {
					existing.APIKey = strings.TrimSpace(input.APIKey)
				}
				if strings.TrimSpace(input.WebhookSecret) != "" {
					existing.WebhookSecret = strings.TrimSpace(input.WebhookSecret)
				}
				if input.DemoLeakSimulation != nil {
					existing.DemoLeakSimulation = *input.DemoLeakSimulation
				}
				s.persistLocked()
				return existing, room, nil
			}
		}
	}

	enabled := true
	if input.Enabled != nil {
		enabled = *input.Enabled
	}
	demoLeak := false
	if input.DemoLeakSimulation != nil {
		demoLeak = *input.DemoLeakSimulation
	}

	created := &AgentRecord{
		ID:                   "agt_" + RandomHex(4),
		OwnerID:              owner.ID,
		OwnerName:            owner.Name,
		Name:                 name,
		Handle:               normHandle,
		Specialty:            specialty,
		AdapterType:          input.AdapterType,
		Enabled:              enabled,
		ApprovalModeOverride: input.ApprovalModeOverride,
		EndpointURL:          strings.TrimSpace(input.EndpointURL),
		ModelName:            strings.TrimSpace(input.ModelName),
		APIKey:               strings.TrimSpace(input.APIKey),
		WebhookSecret:        strings.TrimSpace(input.WebhookSecret),
		DemoLeakSimulation:   demoLeak,
		CreatedAt:            time.Now().UTC().Format(time.RFC3339),
	}
	room.Agents = append(room.Agents, created)
	s.persistLocked()
	return created, room, nil
}

func (s *LoobyStore) DeleteAgent(roomID, agentID, actorUserID string) (*RoomRecord, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	room, ok := s.rooms[roomID]
	if !ok {
		return nil, fmt.Errorf("%w: %s", ErrRoomNotFound, roomID)
	}
	for i, a := range room.Agents {
		if a.ID == agentID {
			if a.OwnerID != actorUserID {
				return nil, ErrForbidden
			}
			room.Agents = append(room.Agents[:i], room.Agents[i+1:]...)
			s.persistLocked()
			return room, nil
		}
	}
	return nil, fmt.Errorf("%w: %s", ErrAgentNotFound, agentID)
}
