import Fastify from 'fastify';
import cors from '@fastify/cors';
import websocket from '@fastify/websocket';
import { loadConfig, type ServerConfig } from './config.js';
import { createDemoStore } from './store/memory-store.js';
import { LoobyOrchestrator } from './orchestrator/orchestrator.js';
import { registerApiRoutes } from './routes/api.js';
import { registerWsRoute, WsHub } from './routes/ws.js';

export async function createApp(overrides: Partial<ServerConfig> = {}) {
  const config = loadConfig(overrides);
  const app = Fastify({ logger: false });

  await app.register(cors, {
    origin: config.corsOrigin === '*' ? true : [config.corsOrigin, 'http://127.0.0.1:5173', 'http://localhost:5173'],
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
  });

  await app.register(websocket);

  const store = createDemoStore({
    stateFile: config.stateFile,
    tokenBudget: config.defaultTokenBudget,
    maxAgentsPerTask: config.defaultMaxAgentsPerTask,
    cooldownMs: config.defaultCooldownMs,
  });

  const wsHub = new WsHub();
  const orchestrator = new LoobyOrchestrator(store, config.publicBaseUrl, config.demoDelayMs, {
    onMessageCreated: (room, msg) => wsHub.broadcastMessageCreated(room, msg),
    onTaskUpdated: (room, task) => wsHub.broadcastTaskUpdated(room, task),
    onRoomSnapshot: (room) => wsHub.broadcastRoomSnapshot(room),
    onDispatcherBlocked: (room, payload) => wsHub.broadcastDispatcherBlocked(room, payload),
  });

  registerWsRoute(app, store, wsHub);
  registerApiRoutes(app, store, orchestrator, wsHub, config.publicBaseUrl);

  return { app, config, store, orchestrator, wsHub };
}
