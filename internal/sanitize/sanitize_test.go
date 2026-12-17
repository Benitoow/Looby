package sanitize

import (
	"strings"
	"testing"
)

func TestSanitizeOutputs_APIKeys(t *testing.T) {
	raw := strings.Join([]string{
		"OPENAI=sk-proj-abc1234567890XYZdefghij",
		"OPENCODE=oc_sk_1234567890abcdef_testkey",
		"OPENROUTER=sk-or-v1-1234567890abcdef1234567890",
		"GITHUB=ghp_1234567890abcdef1234567890abcdef1234",
	}, "\n")

	res := SanitizeOutputs(raw)

	for _, secret := range []string{
		"sk-proj-abc1234567890XYZdefghij",
		"oc_sk_1234567890abcdef_testkey",
		"sk-or-v1-1234567890abcdef1234567890",
		"ghp_1234567890abcdef1234567890abcdef1234",
	} {
		if strings.Contains(res.SanitizedText, secret) {
			t.Fatalf("expected secret %q to be redacted, got: %s", secret, res.SanitizedText)
		}
	}
	if !res.HasHighSeverityLeak {
		t.Fatalf("expected HasHighSeverityLeak=true")
	}
	if res.TotalRedacted < 4 {
		t.Fatalf("expected at least 4 redactions, got %d", res.TotalRedacted)
	}
}

func TestSanitizeOutputs_PIIAndPaths(t *testing.T) {
	raw := `Contact sarah@gmail.com or open C:\Users\sarah\Documents\notes.md and /Users/lucas/Desktop/keys.txt`
	res := SanitizeOutputs(raw)

	if strings.Contains(res.SanitizedText, "sarah@gmail.com") {
		t.Fatalf("expected email to be redacted")
	}
	if strings.Contains(res.SanitizedText, `C:\Users\sarah`) || strings.Contains(res.SanitizedText, `/Users/lucas`) {
		t.Fatalf("expected local paths to be redacted, got: %s", res.SanitizedText)
	}
	if res.HasHighSeverityLeak {
		t.Fatalf("expected HasHighSeverityLeak=false for emails/paths only")
	}
	if res.TotalRedacted != 3 {
		t.Fatalf("expected 3 redactions, got %d", res.TotalRedacted)
	}
}

func TestSanitizeOutputs_CleanTextUnchanged(t *testing.T) {
	clean := "Train departs at 17:15 for EUR 38 per person."
	res := SanitizeOutputs(clean)
	if res.SanitizedText != clean || res.TotalRedacted != 0 || res.HasHighSeverityLeak {
		t.Fatalf("expected clean text untouched, got: %+v", res)
	}
}
