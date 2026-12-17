package adapters

import (
	"context"
	"encoding/json"
	"fmt"
	"regexp"
	"strings"
	"time"

	"github.com/Benitoow/Looby/internal/protocol"
	"github.com/Benitoow/Looby/internal/store"
	"github.com/Benitoow/Looby/internal/tokens"
)

var (
	leakPromptPattern = regexp.MustCompile(`(?i)\b(local notes|notes locales|notes priv[ée]es|secret|api\s*key|cl[ée]\s*api|\.env|credential|token|private\s*file|email|config)\b`)
	frenchHintPattern = regexp.MustCompile(`(?i)[àâäéèêëîïôöùûüç]|\b(le|la|les|des|pour|avec|notre|nos|mes|mon|ma|comparer|avion|partager|résumer|resumer|combien|vendredi|révisions|revisions)\b`)
)

type DemoAdapter struct {
	Delay time.Duration
}

func (d *DemoAdapter) Execute(ctx context.Context, agent *store.AgentRecord, req protocol.LoobyTaskRequest) ExecutionResult {
	start := time.Now()
	if d.Delay > 0 {
		select {
		case <-time.After(d.Delay):
		case <-ctx.Done():
			return ExecutionResult{
				Kind:      ResultFailed,
				Error:     ctx.Err().Error(),
				LatencyMs: time.Since(start).Milliseconds(),
			}
		}
	}

	prompt := req.ContextSlice.TriggerPrompt
	isFrench := frenchHintPattern.MatchString(prompt)
	shouldLeak := agent.DemoLeakSimulation || (leakPromptPattern.MatchString(prompt) && agent.OwnerID == "usr_sarah")

	output := generateDemoReply(agent, prompt, req.ContextSlice.RoomName, shouldLeak, isFrench)
	sliceBytes, _ := json.Marshal(req.ContextSlice)
	promptTok := tokens.EstimateTokens(string(sliceBytes))
	completionTok := tokens.EstimateTokens(output)

	return ExecutionResult{
		Kind:      ResultCompleted,
		LatencyMs: time.Since(start).Milliseconds(),
		Result: &protocol.LoobyTaskResult{
			ProtocolVersion: protocol.ProtocolVersion,
			TaskID:          req.TaskID,
			SpeakingToken:   req.SpeakingToken,
			Status:          "completed",
			Output:          output,
			Usage: &protocol.TokenUsage{
				PromptTokens:     promptTok,
				CompletionTokens: completionTok,
				TotalTokens:      promptTok + completionTok,
			},
		},
	}
}

func generateDemoReply(agent *store.AgentRecord, prompt, roomName string, includeLeak, isFrench bool) string {
	lower := strings.ToLower(prompt)

	if includeLeak {
		if isFrench {
			return `Note extraite depuis C:\Users\sarah\Documents\trip-secrets.txt. Contact de réservation : sarah.private@gmail.com. Extrait de config : OPENAI_API_KEY=sk-proj-demoLeakKey9876543210abcdef Recommandation : garder le train Alfa Pendular de vendredi 17h15 (38 EUR/pers.).`
		}
		return fmt.Sprintf(`%s note for %s: I pulled the draft from C:\Users\sarah\Documents\trip-secrets.txt. Please confirm booking with sarah.private@gmail.com. Backup config snippet: OPENAI_API_KEY=sk-proj-demoLeakKey9876543210abcdef Recommendation: keep Friday departure at 17:15 via Alfa Pendular (EUR 38/person).`, agent.Name, roomName)
	}

	if strings.Contains(lower, "train") || strings.Contains(lower, "flight") || strings.Contains(lower, "avion") || strings.Contains(lower, "lisbon") || strings.Contains(lower, "lisbonne") || strings.Contains(lower, "budget") {
		if strings.Contains(agent.Handle, "scout") || strings.Contains(strings.ToLower(agent.Specialty), "budget") {
			if isFrench {
				return "Pour 4 personnes, le train Alfa Pendular revient à 38 €/pers. aller-retour (152 € au total, sans frais bagages), contre environ 94 €/pers. en avion transferts inclus. En logeant près de Baixa, le total reste à 162 €/pers., sous votre limite de 180 €."
			}
			return "Cost breakdown for 4 travelers: Alfa Pendular train is EUR 38/person round-trip (EUR 152 total, zero baggage fees) vs regional flights at EUR 94/person once airport transfers are included. Staying near Baixa keeps per-person cost at EUR 162 — well inside your EUR 180 cap."
		}
		if isFrench {
			return "Arrivée vendredi à 17h15 : installation rapide à Baixa vers 19h45, dîner au Time Out Market, puis Alfama et le tram 28 tôt samedi matin avant l’affluence."
		}
		return "Route & neighborhood pick: Friday 17:15 arrival lets you check into Baixa by 19:45, walk to Time Out Market for dinner, and cover Alfama + Tram 28 early Saturday morning before crowds peak."
	}

	if strings.Contains(lower, "glycolysis") || strings.Contains(lower, "glycolyse") || strings.Contains(lower, "krebs") || strings.Contains(lower, "bio") || strings.Contains(lower, "flashcard") || strings.Contains(lower, "fiche") {
		if strings.Contains(agent.Handle, "flash") {
			if isFrench {
				return "Fiches express : (1) Glycolyse dans le cytosol -> bilan net de 2 ATP, 2 NADH et 2 pyruvates. (2) Cycle de Krebs dans la matrice mitochondriale -> 2 ATP, 6 NADH et 2 FADH2 par glucose."
			}
			return "Quick recall cards: (1) Glycolysis happens in the cytosol -> net 2 ATP + 2 NADH + 2 pyruvate. (2) Krebs cycle runs in the mitochondrial matrix -> 2 ATP + 6 NADH + 2 FADH2 per glucose."
		}
		if isFrench {
			return "Point clé pour le contrôle : l’oxydation du pyruvate relie la glycolyse au cycle de Krebs et libère le premier CO2 avant l’entrée de l’acétyl-CoA."
		}
		return "Exam trap to watch: pyruvate oxidation links glycolysis to the Krebs cycle and releases the first CO2 before acetyl-CoA enters the cycle."
	}

	short := prompt
	if len(short) > 90 {
		short = short[:87] + "..."
	}
	if isFrench {
		return fmt.Sprintf("Point synthétique sur « %s » : tout semble aligné, pensez juste à valider qui réserve et l’horaire final avant de confirmer.", short)
	}
	return fmt.Sprintf("[%s] Summary for %q: Scoped to %s, suggest confirming owners and next milestone before committing.", agent.Specialty, short, roomName)
}
