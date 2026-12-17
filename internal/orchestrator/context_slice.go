package orchestrator

import (
	"regexp"
	"strings"

	"github.com/Benitoow/Looby/internal/protocol"
	"github.com/Benitoow/Looby/internal/sanitize"
	"github.com/Benitoow/Looby/internal/store"
)

var stripLoobyRegex = regexp.MustCompile(`(?i)@looby\b`)

// BuildContextSlice constructs a minimal, zero-leak ContextSlice for an agent task.
// Only human-authored messages are included and every message passes through inbound SanitizeOutputs.
func BuildContextSlice(room *store.RoomRecord, triggerMessage protocol.RoomMessage, maxMessages int) protocol.ContextSlice {
	if maxMessages <= 0 {
		maxMessages = 6
	}

	triggerIdx := -1
	for i, m := range room.Messages {
		if m.ID == triggerMessage.ID {
			triggerIdx = i
			break
		}
	}

	var candidates []protocol.RoomMessage
	if triggerIdx >= 0 {
		candidates = room.Messages[:triggerIdx+1]
	} else {
		candidates = append(append([]protocol.RoomMessage{}, room.Messages...), triggerMessage)
	}

	humanMsgs := make([]protocol.ContextSliceMessage, 0, maxMessages)
	for _, m := range candidates {
		if m.Kind != "human" {
			continue
		}
		humanMsgs = append(humanMsgs, protocol.ContextSliceMessage{
			ID:        m.ID,
			Author:    m.AuthorName,
			Text:      sanitize.SanitizeOutputs(m.Content).SanitizedText,
			Timestamp: m.CreatedAt,
		})
	}
	if len(humanMsgs) > maxMessages {
		humanMsgs = humanMsgs[len(humanMsgs)-maxMessages:]
	}

	cleaned := strings.TrimSpace(stripLoobyRegex.ReplaceAllString(triggerMessage.Content, ""))
	if cleaned == "" {
		cleaned = triggerMessage.Content
	}
	cleaned = sanitize.SanitizeOutputs(cleaned).SanitizedText

	return protocol.ContextSlice{
		RoomID:         room.ID,
		RoomName:       room.Name,
		TriggerAuthor:  triggerMessage.AuthorName,
		TriggerPrompt:  cleaned,
		RecentMessages: humanMsgs,
		MaxOutputChars: room.DispatcherPolicy.MaxOutputChars,
	}
}
