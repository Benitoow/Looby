/**
 * Lightweight token estimator (~4 chars per token) and approximate cost estimator
 * for group budget accounting when an external provider omits usage fields.
 */
export function estimateTokens(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return Math.max(1, Math.ceil(trimmed.length / 4));
}

export function estimateCostUsd(tokens: number): number {
  // Representative blended rate (~$0.002 per 1k tokens) for transparent group meter feedback.
  return Number(((tokens / 1000) * 0.002).toFixed(6));
}
