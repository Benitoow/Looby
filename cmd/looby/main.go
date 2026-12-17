package main

import (
	"fmt"
	"log"
	"net/http"
	"os"
	"strconv"
	"time"

	"github.com/Benitoow/Looby/internal/server"
)

func envOr(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}

func envIntOr(key string, fallback int) int {
	if v := os.Getenv(key); v != "" {
		if n, err := strconv.Atoi(v); err == nil {
			return n
		}
	}
	return fallback
}

func main() {
	port := envOr("PORT", "3001")
	host := envOr("HOST", "127.0.0.1")

	cfg := server.Config{
		Host:          host,
		Port:          port,
		CORSOrigin:    envOr("LOOBY_CORS_ORIGIN", "http://localhost:5173"),
		PublicBaseURL: envOr("LOOBY_PUBLIC_BASE_URL", fmt.Sprintf("http://localhost:%s", port)),
		StateFile:     os.Getenv("LOOBY_STATE_FILE"),
		StaticDir:     envOr("LOOBY_STATIC_DIR", "apps/web/dist"),
		TokenBudget:   envIntOr("LOOBY_DEFAULT_TOKEN_BUDGET", 8000),
		MaxAgents:     envIntOr("LOOBY_DEFAULT_MAX_AGENTS_PER_TASK", 3),
		CooldownMs:    envIntOr("LOOBY_DEFAULT_COOLDOWN_MS", 3000),
		DemoDelay:     time.Duration(envIntOr("LOOBY_DEMO_DELAY_MS", 320)) * time.Millisecond,
	}

	app := server.NewApp(cfg)
	addr := fmt.Sprintf("%s:%s", cfg.Host, cfg.Port)
	log.Printf("[looby-go] listening on http://%s", addr)
	if err := http.ListenAndServe(addr, app.Handler); err != nil {
		log.Fatalf("[looby-go] server error: %v", err)
	}
}
