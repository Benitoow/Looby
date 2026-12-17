import { sanitizeOutputs } from '@looby/shared';
import type { ContextSlice, RoomMessage } from '@looby/shared';
import type { RoomRecord } from '../store/memory-store.js';

/**
 * Builds a minimal, zero-leak ContextSlice for an agent task.
 * Only human-authored messages within the trailing window are included,
 * and every text field passes through inbound sanitizeOutputs before leaving Looby.
 */
export function buildContextSlice(
  room: RoomRecord,
  triggerMessage: RoomMessage,
  maxMessages = 6,
): ContextSlice {
  const triggerIndex = room.messages.findIndex((m) => m.id === triggerMessage.id);
  const sliceCandidates =
    triggerIndex >= 0 ? room.messages.slice(0, triggerIndex + 1) : [...room.messages, triggerMessage];

  const humanHistory = sliceCandidates
    .filter((m) => m.kind === 'human')
    .slice(-maxMessages)
    .map((m) => ({
      id: m.id,
      author: m.authorName,
      text: sanitizeOutputs(m.content).sanitizedText,
      timestamp: m.createdAt,
    }));

  const cleanedPrompt = sanitizeOutputs(
    triggerMessage.content.replace(/@looby\b/gi, '').trim() || triggerMessage.content,
  ).sanitizedText;

  return {
    room_id: room.id,
    room_name: room.name,
    trigger_author: triggerMessage.authorName,
    trigger_prompt: cleanedPrompt,
    recent_messages: humanHistory,
    max_output_chars: room.dispatcherPolicy.maxOutputChars,
  };
}
