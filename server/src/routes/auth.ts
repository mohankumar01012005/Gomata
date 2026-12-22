/**
 * Phone + OTP login. DEVELOPMENT STUB: no SMS is sent; the OTP is always 123456
 * and is printed to the server console. Real SMS (MSG91 / Twilio etc.) comes later.
 */
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { farmMembers, farms, users } from '../db/schema.js';
import { isDev } from '../env.js';

export const DEV_OTP = '123456';
const OTP_TTL_MS = 5 * 60 * 1000;
const MAX_ATTEMPTS = 5;

/** Accepts 10-digit Indian numbers with or without +91 / 0 prefix. Returns +91XXXXXXXXXX. */
export function normalizePhone(input: string): string | null {
  const digits = input.replace(/\D/g, '');
  const local = digits.length === 12 && digits.startsWith('91') ? digits.slice(2)
    : digits.length === 11 && digits.startsWith('0') ? digits.slice(1)
    : digits;
  return /^[6-9]\d{9}$/.test(local) ? `+91${local}` : null;
}

const PhoneBody = z.object({ phone: z.string().min(10).max(16) });
const VerifyBody = PhoneBody.extend({
  otp: z.string().regex(/^\d{6}$/),
  name: z.string().max(80).optional(),
  language: z.enum(['en', 'hi', 'te', 'ta', 'kn']).optional(),
});

export const authRoutes: FastifyPluginAsync = async app => {
  // In-memory OTP store is fine for the dev stub (single process). Use Redis/DB for real SMS.
  const pending = new Map<string, { otp: string; expiresAt: number; attempts: number }>();

  app.post('/request-otp', async (req, reply) => {
    const body = PhoneBody.safeParse(req.body);
    const phone = body.success ? normalizePhone(body.data.phone) : null;
    if (!phone) return reply.code(400).send({ error: 'invalid_phone' });

    if (!isDev(app.env)) {
      return reply.code(501).send({ error: 'sms_not_configured' });
    }
    pending.set(phone, { otp: DEV_OTP, expiresAt: Date.now() + OTP_TTL_MS, attempts: 0 });
    app.log.info(`[DEV OTP] ${phone} -> ${DEV_OTP}`);
    return { ok: true, phone, expires_in: OTP_TTL_MS / 1000 };
  });

  app.post('/verify-otp', async (req, reply) => {
    const body = VerifyBody.safeParse(req.body);
    const phone = body.success ? normalizePhone(body.data.phone) : null;
    if (!body.success || !phone) return reply.code(400).send({ error: 'invalid_request' });

    const entry = pending.get(phone);
    if (!entry || entry.expiresAt < Date.now()) {
      return reply.code(400).send({ error: 'otp_expired' });
    }
    if (entry.attempts >= MAX_ATTEMPTS) {
      pending.delete(phone);
      return reply.code(429).send({ error: 'too_many_attempts' });
    }
    if (entry.otp !== body.data.otp) {
      entry.attempts += 1;
      return reply.code(400).send({ error: 'otp_invalid' });
    }
    pending.delete(phone);

    const db = app.requireDb();
    let [user] = await db.select().from(users).where(eq(users.phone, phone)).limit(1);

    if (!user) {
      // First login: create the user, their farm and the owner membership in one transaction.
      const now = new Date();
      const userId = randomUUID();
      const farmId = randomUUID();
      const language = body.data.language ?? 'en';
      await db.batch([
        db.insert(users).values({ id: userId, phone, name: body.data.name, language, created_at: now, updated_at: now }),
        db.insert(farms).values({ id: farmId, farm_id: farmId, name: 'My Farm', owner_id: userId, created_at: now, updated_at: now }),
        db.insert(farmMembers).values({ id: randomUUID(), farm_id: farmId, user_id: userId, role: 'owner', created_at: now, updated_at: now }),
        db.update(users).set({ farm_id: farmId }).where(eq(users.id, userId)),
      ]);
      [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
    }
    if (!user) return reply.code(500).send({ error: 'user_create_failed' });

    const [farm] = user.farm_id
      ? await db.select().from(farms).where(eq(farms.id, user.farm_id)).limit(1)
      : [];

    const token = app.jwt.sign({ sub: user.id, phone: user.phone });
    return {
      token,
      user: { id: user.id, phone: user.phone, name: user.name, language: user.language, farm_id: user.farm_id },
      farm: farm ? { id: farm.id, name: farm.name } : null,
    };
  });
};
