package tokens

import (
	"math"
	"strings"
)

// EstimateTokens approximates token count (~4 chars/token) when a provider omits usage metadata.
func EstimateTokens(text string) int {
	trimmed := strings.TrimSpace(text)
	if trimmed == "" {
		return 0
	}
	n := int(math.Ceil(float64(len([]rune(trimmed))) / 4.0))
	if n < 1 {
		return 1
	}
	return n
}

// EstimateCostUSD calculates an illustrative blended USD cost (~$0.002 / 1k tokens).
func EstimateCostUSD(tokenCount int) float64 {
	raw := (float64(tokenCount) / 1000.0) * 0.002
	return math.Round(raw*1_000_000) / 1_000_000
}
