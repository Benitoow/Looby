import { createApp } from './app.js';

async function main() {
  const { app, config } = await createApp();
  await app.listen({ port: config.port, host: config.host });
  console.log(`[looby-server] listening on http://${config.host}:${config.port}`);
}

main().catch((err) => {
  console.error('[looby-server] failed to start:', err);
  process.exit(1);
});
