/**
 * Crashes and simple use counts, so we can see what breaks and what is used.
 * No login and no person: the phone sends page names, counts and error texts without numbers or
 * email addresses. Nothing here can be traced back to a farm. See them with `npm run reports`.
 */
import { createHash } from 'node:crypto';
import { sql } from 'drizzle-orm';
import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { appErrors, appUsage } from '../db/schema.js';

const WINDOW_MS = 60 * 60 * 1000;
const MAX_PER_WINDOW = 60;
const MAX_ADDRESSES = 10_000;

const Body = z.object({
  version: z.string().regex(/^[\w.-]{1,20}$/),
  usage: z
    .array(z.object({ day: z.iso.date(), name: z.string().regex(/^[A-Za-z_]{1,40}$/), count: z.number().int().min(1).max(10_000) }))
    .max(400),
  errors: z
    .array(z.object({ message: z.string().max(500), stack: z.string().max(4000), page: z.string().max(40), fatal: z.boolean() }))
    .max(20),
});

/** The phone does this already. Done again here, because older apps stay in use for years. */
export const withoutPersonal = (text: string) =>
  text
    .split(/\n|params:/)[0]!.replace(/[^\s@"'<>]+@[^\s@"'<>]+/g, '<email>').replace(/\d(?:[ -]?\d){5,}/g, '<number>');

export const reportRoutes: FastifyPluginAsync = async app => {
  const seen = new Map<string, { count: number; resetAt: number }>();

  app.post('/', { bodyLimit: 200 * 1024 }, async (req, reply) => {
    const now = Date.now();
    const from = seen.get(req.ip);
    if (from && from.resetAt > now) {
      if (++from.count > MAX_PER_WINDOW) return reply.code(429).send({ error: 'too_many_reports' });
    } else {
      if (seen.size >= MAX_ADDRESSES) seen.clear();
      seen.set(req.ip, { count: 1, resetAt: now + WINDOW_MS });
    }
    const body = Body.safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: 'invalid_request' });
    const { version, usage, errors } = body.data;
    const db = app.requireDb();
    for (const u of usage) {
      await db
        .insert(appUsage)
        .values({ ...u, version })
        .onConflictDoUpdate({
          target: [appUsage.day, appUsage.name, appUsage.version],
          set: { count: sql`${appUsage.count} + ${u.count}` },
        });
    }
    for (const e of errors) {
      const message = withoutPersonal(e.message);
      const stack = e.stack.split('\n').filter(line => /^\s*at /.test(line)).join('\n');
      // The same mistake from many phones is one line with a count.
      const id = createHash('sha256').update(`${version}\n${message}\n${stack.split('\n').slice(0, 4).join('\n')}`).digest('hex').slice(0, 32);
      await db
        .insert(appErrors)
        .values({ id, version, message, stack, page: e.page, fatal: e.fatal })
        .onConflictDoUpdate({ target: appErrors.id, set: { count: sql`${appErrors.count} + 1`, last_seen: new Date() } });
    }
    return { ok: true };
  });
};
