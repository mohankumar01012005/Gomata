import cors from '@fastify/cors';
import jwt from '@fastify/jwt';
import Fastify, { type FastifyReply, type FastifyRequest } from 'fastify';
import { pingDb, type Db } from './db/client.js';
import { isDev, type Env } from './env.js';
import { authRoutes } from './routes/auth.js';
import { diskStorage, type MediaStorage } from './media/storage.js';
import { farmRoutes } from './routes/farm.js';
import { healthRoutes } from './routes/health.js';
import { legalRoutes } from './routes/legal.js';
import { mandiRoutes } from './routes/mandi.js';
import { mediaRoutes } from './routes/media.js';
import { reportRoutes } from './routes/reports.js';
import { syncRoutes } from './routes/sync.js';
import { smsSender, type SmsSender } from './sms.js';

export interface JwtUser {
  sub: string; // user id
}

declare module '@fastify/jwt' {
  interface FastifyJWT {
    payload: JwtUser;
    user: JwtUser;
  }
}

declare module 'fastify' {
  interface FastifyInstance {
    env: Env;
    /** null when DATABASE_URL is not configured */
    db: Db | null;
    pingDb: () => Promise<void>;
    authenticate: (req: FastifyRequest, reply: FastifyReply) => Promise<void>;
    requireDb: () => Db;
  }
}

export interface BuildAppOptions {
  env: Env;
  db: Db | null;
  /** Override the DB health check (used in tests). */
  ping?: () => Promise<void>;
  logger?: boolean;
  /** Override where photos are kept (used in tests). */
  media?: MediaStorage;
  /** Override who sends the login codes (used in tests). */
  sms?: SmsSender | null;
}

const DEV_JWT_SECRET = 'dev-only-insecure-secret-change-me-dev-only-insecure';

export async function buildApp({ env, db, ping, logger = true, media, sms = smsSender(env) }: BuildAppOptions) {
  const app = Fastify({
    logger: logger
      ? isDev(env)
        ? { transport: { target: 'pino-pretty', options: { translateTime: 'HH:MM:ss', ignore: 'pid,hostname' } } }
        : true
      : false,
    bodyLimit: 5 * 1024 * 1024,
    trustProxy: env.TRUST_PROXY === 'true',
  });

  app.decorate('env', env);
  app.decorate('db', db);
  app.decorate('pingDb', ping ?? (async () => {
    if (!db) throw new Error('DATABASE_URL not configured');
    await pingDb(db);
  }));
  app.decorate('requireDb', () => {
    if (!db) {
      throw Object.assign(new Error('Database not configured (set DATABASE_URL in server/.env)'), {
        statusCode: 503,
      });
    }
    return db;
  });

  if (!env.JWT_SECRET && !isDev(env)) throw new Error('JWT_SECRET is required');
  if (!env.JWT_SECRET) app.log.warn('JWT_SECRET is empty: using an insecure dev secret');

  await app.register(cors, { origin: isDev(env) ? true : false });
  await app.register(jwt, {
    secret: env.JWT_SECRET || DEV_JWT_SECRET,
    sign: { expiresIn: '30d' },
  });

  app.decorate('authenticate', async (req: FastifyRequest, reply: FastifyReply) => {
    try {
      await req.jwtVerify();
    } catch {
      return reply.code(401).send({ error: 'unauthorized' });
    }
  });

  await app.register(healthRoutes);
  await app.register(legalRoutes);
  await app.register(reportRoutes, { prefix: '/reports' });
  await app.register(syncRoutes, { prefix: '/sync' });
  await app.register(farmRoutes, { prefix: '/farm' });

  const mediaDir = env.MEDIA_DIR || (isDev(env) ? 'uploads' : '');
  if (!media && !mediaDir) app.log.warn('MEDIA_DIR is empty: photos cannot be uploaded');
  const storage = media ?? (mediaDir ? diskStorage(mediaDir) : null);
  await app.register(authRoutes(storage, sms), { prefix: '/auth' });
  await app.register(mediaRoutes(storage), { prefix: '/media' });
  await app.register(mandiRoutes(storage), { prefix: '/mandi' });

  return app;
}
