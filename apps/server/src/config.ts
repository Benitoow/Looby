export interface ServerConfig {
  port: number;
  host: string;
  corsOrigin: string;
  stateFile?: string;
  defaultTokenBudget: number;
  defaultMaxAgentsPerTask: number;
  defaultCooldownMs: number;
  demoDelayMs: number;
  publicBaseUrl: string;
}

export function loadConfig(overrides: Partial<ServerConfig> = {}): ServerConfig {
  const port = overrides.port ?? Number(process.env.PORT ?? 3001);
  const host = overrides.host ?? process.env.HOST ?? '127.0.0.1';
  return {
    port,
    host,
    corsOrigin: overrides.corsOrigin ?? process.env.LOOBY_CORS_ORIGIN ?? 'http://localhost:5173',
    stateFile: overrides.stateFile ?? (process.env.LOOBY_STATE_FILE || undefined),
    defaultTokenBudget: overrides.defaultTokenBudget ?? Number(process.env.LOOBY_DEFAULT_TOKEN_BUDGET ?? 8000),
    defaultMaxAgentsPerTask:
      overrides.defaultMaxAgentsPerTask ?? Number(process.env.LOOBY_DEFAULT_MAX_AGENTS_PER_TASK ?? 3),
    defaultCooldownMs: overrides.defaultCooldownMs ?? Number(process.env.LOOBY_DEFAULT_COOLDOWN_MS ?? 3000),
    demoDelayMs: overrides.demoDelayMs ?? Number(process.env.LOOBY_DEMO_DELAY_MS ?? 320),
    publicBaseUrl: overrides.publicBaseUrl ?? process.env.LOOBY_PUBLIC_BASE_URL ?? `http://localhost:${port}`,
  };
}
