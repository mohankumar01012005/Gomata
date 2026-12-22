import { buildApp } from './app.js';
import { createDb } from './db/client.js';
import { loadEnv } from './env.js';

const env = loadEnv();
const db = env.DATABASE_URL ? createDb(env.DATABASE_URL) : null;
const app = await buildApp({ env, db });

if (!db) app.log.warn('DATABASE_URL is empty: /health will report db "disconnected"');

try {
  await app.listen({ port: env.PORT, host: env.HOST });
} catch (err) {
  app.log.error(err);
  process.exit(1);
}

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    void app.close().then(() => process.exit(0));
  });
}
