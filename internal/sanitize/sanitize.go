package sanitize

import (
	"regexp"
	"strings"

	"github.com/Benitoow/Looby/internal/protocol"
)

type rule struct {
	category     protocol.RedactionCategory
	label        string
	highSeverity bool
	pattern      *regexp.Regexp
	replace      func(match string, sub []string) string
}

var rules = []rule{
	{
		category:     protocol.RedactionConnectionURI,
		label:        "Connection URI",
		highSeverity: true,
		pattern:      regexp.MustCompile(`(?i)\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|rediss?|amqps?)://[^\s"'` + "`" + `<>]+`),
		replace:      func(_ string, _ []string) string { return "[REDACTED:URI]" },
	},
	{
		category:     protocol.RedactionAPIKey,
		label:        "API key",
		highSeverity: true,
		pattern: regexp.MustCompile(
			`\b(?:oc_sk_[A-Za-z0-9_-]{12,}|sk-or-v1-[A-Za-z0-9_-]{16,}|sk-(?:proj|ant|live|test)-[A-Za-z0-9_-]{10,}|sk-[A-Za-z0-9_-]{16,}|gh[pousr]_[A-Za-z0-9]{20,}|AIza[0-9A-Za-z_-]{25,}|xox[baprs]-[0-9A-Za-z-]{10,}|AKIA[0-9A-Z]{16})\b`,
		),
		replace: func(_ string, _ []string) string { return "[REDACTED:SECRET]" },
	},
	{
		category:     protocol.RedactionBearerToken,
		label:        "Bearer / secret token",
		highSeverity: true,
		pattern:      regexp.MustCompile(`(?i)\b(Bearer\s+)([A-Za-z0-9._~+/=-]{12,})`),
		replace:      func(_ string, sub []string) string { return sub[1] + "[REDACTED:SECRET]" },
	},
	{
		category:     protocol.RedactionAPIKey,
		label:        "Secret assignment",
		highSeverity: true,
		pattern:      regexp.MustCompile(`(?i)\b([A-Za-z0-9_]*(?:api_?key|secret|token|password|passwd|auth_key)[A-Za-z0-9_]*\s*[:=]\s*["']?)([^\s"',;]{8,})(["']?)`),
		replace: func(match string, sub []string) string {
			if strings.HasPrefix(sub[2], "[REDACTED:") {
				return match
			}
			return sub[1] + "[REDACTED:SECRET]" + sub[3]
		},
	},
	{
		category:     protocol.RedactionEmail,
		label:        "Email address",
		highSeverity: false,
		pattern:      regexp.MustCompile(`\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b`),
		replace:      func(_ string, _ []string) string { return "[REDACTED:EMAIL]" },
	},
	{
		category:     protocol.RedactionLocalPath,
		label:        "Local file path",
		highSeverity: false,
		pattern: regexp.MustCompile(
			`(?i)(?:file://[^\s"'` + "`" + `<>]+|[A-Za-z]:\\(?:Users|Documents and Settings|ProgramData|home|Projects|Code|Desktop|Documents)[^\s"'` + "`" + `<>]*|/(?:Users|home|var/folders|private/var|mnt/[a-z])/[^\s"'` + "`" + `<>]+)`,
		),
		replace: func(_ string, _ []string) string { return "[REDACTED:PATH]" },
	},
	{
		category:     protocol.RedactionPrivateIP,
		label:        "Private IP address",
		highSeverity: false,
		pattern:      regexp.MustCompile(`\b(?:10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(?:1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3})(?::\d{1,5})?\b`),
		replace:      func(_ string, _ []string) string { return "[REDACTED:IP]" },
	},
}

// SanitizeOutputs performs deterministic boundary redaction on agent inputs and outputs.
func SanitizeOutputs(input string) protocol.SanitizeResult {
	if input == "" {
		return protocol.SanitizeResult{
			SanitizedText: "",
			Redactions:    []protocol.RedactionItem{},
		}
	}

	type acc struct {
		label        string
		count        int
		highSeverity bool
	}

	sanitized := input
	counts := make(map[protocol.RedactionCategory]*acc)
	order := make([]protocol.RedactionCategory, 0)

	for _, r := range rules {
		ruleMatches := 0
		sanitized = r.pattern.ReplaceAllStringFunc(sanitized, func(match string) string {
			if strings.Contains(match, "[REDACTED:") {
				return match
			}
			sub := r.pattern.FindStringSubmatch(match)
			replaced := r.replace(match, sub)
			if replaced != match {
				ruleMatches++
			}
			return replaced
		})

		if ruleMatches > 0 {
			if existing, ok := counts[r.category]; ok {
				existing.count += ruleMatches
				existing.highSeverity = existing.highSeverity || r.highSeverity
			} else {
				counts[r.category] = &acc{
					label:        r.label,
					count:        ruleMatches,
					highSeverity: r.highSeverity,
				}
				order = append(order, r.category)
			}
		}
	}

	redactions := make([]protocol.RedactionItem, 0, len(order))
	total := 0
	highSev := false
	for _, cat := range order {
		info := counts[cat]
		redactions = append(redactions, protocol.RedactionItem{
			Category: cat,
			Label:    info.label,
			Count:    info.count,
		})
		total += info.count
		if info.highSeverity {
			highSev = true
		}
	}

	return protocol.SanitizeResult{
		SanitizedText:       sanitized,
		Redactions:          redactions,
		TotalRedacted:       total,
		HasHighSeverityLeak: highSev,
	}
}
