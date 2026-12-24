/**
 * Login.
 * - Email + password (what the app uses now): POST /auth/register, POST /auth/login.
 * - Phone + OTP: ready, but the app does not use it until an SMS provider is chosen (src/sms.ts).
 *   While developing no SMS is sent and the code is always 123456.
 */
import { randomInt, randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { getDummyHash, hashPassword, verifyPassword } from '../auth/password.js';
import { farmMembers, farms, users } from '../db/schema.js';
import { isDev } from '../env.js';
import { currentFarm, publicFarm } from '../farm.js';
import type { MediaStorage } from '../media/storage.js';
import type { SmsSender } from '../sms.js';

export const DEV_OTP = '123456';
const OTP_TTL_MS = 5 * 60 * 1000;
const MAX_ATTEMPTS = 5;
/** Every SMS costs money: a code at most twice a minute and five times an hour for one number. */
const OTP_WAIT_MS = 30 * 1000;
const OTP_MAX_PER_HOUR = 5;

export const PASSWORD_MIN = 8;
const PASSWORD_MAX = 128;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_FAILURES = 10;

/** Accepts 10-digit Indian numbers with or without +91 / 0 prefix. Returns +91XXXXXXXXXX. */
export function normalizePhone(input: string): string | null {
  const digits = input.replace(/\D/g, '');
  const local = digits.length === 12 && digits.startsWith('91') ? digits.slice(2)
    : digits.length === 11 && digits.startsWith('0') ? digits.slice(1)
    : digits;
  return /^[6-9]\d{9}$/.test(local) ? `+91${local}` : null;
}

/** Trimmed + lowercase, or null when it is not a plausible email address. */
export function normalizeEmail(input: string): string | null {
  const email = input.trim().toLowerCase();
  return email.length <= 254 && z.email().safeParse(email).success ? email : null;
}

const Language = z.enum(['en', 'hi', 'te', 'ta', 'kn']);
const PhoneBody = z.object({ phone: z.string().min(10).max(16) });
const VerifyBody = PhoneBody.extend({
  otp: z.string().regex(/^\d{6}$/),
  name: z.string().max(80).optional(),
  language: Language.optional(),
});
const RegisterBody = z.object({
  email: z.string().max(254),
  password: z.string().max(PASSWORD_MAX),
  name: z.string().trim().min(1).max(80),
  language: Language.optional(),
});
const LoginBody = z.object({
  email: z.string().max(254),
  password: z.string().min(1).max(PASSWORD_MAX),
});

const DeleteBody = z.object({ password: z.string().min(1).max(PASSWORD_MAX) });
const MeBody = z.object({ name: z.string().trim().min(1).max(80), language: Language });
/** A phone that syncs regularly gets a new login pass in time and is never logged out. */
const RENEW_AFTER_S = 24 * 60 * 60;

type UserRow = typeof users.$inferSelect;

/** Creates the user, their farm and the owner membership in one transaction. */
async function createAccount(
  app: FastifyInstance,
  values: { email?: string; password_hash?: string; phone?: string; name?: string; language: UserRow['language'] },
): Promise<UserRow | undefined> {
  const db = app.requireDb();
  const now = new Date();
  const userId = randomUUID();
  const farmId = randomUUID();
  await db.batch([
    db.insert(users).values({ id: userId, ...values, created_at: now, updated_at: now }),
    db.insert(farms).values({ id: farmId, farm_id: farmId, name: 'My Farm', owner_id: userId, created_at: now, updated_at: now }),
    db.insert(farmMembers).values({ id: randomUUID(), farm_id: farmId, user_id: userId, role: 'owner', created_at: now, updated_at: now }),
    db.update(users).set({ farm_id: farmId }).where(eq(users.id, userId)),
  ]);
  const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  return user;
}

/** Token + the public parts of the user and their farm. Never includes password_hash. */
async function sessionFor(app: FastifyInstance, user: UserRow) {
  const mine = await currentFarm(app.requireDb(), user.id);
  return {
    token: app.jwt.sign({ sub: user.id }),
    user: {
      id: user.id,
      email: user.email,
      phone: user.phone,
      name: user.name,
      language: user.language,
      farm_id: mine?.farm.id ?? null,
    },
    farm: mine && publicFarm(mine),
  };
}

const isUniqueViolation = (err: unknown): boolean => {
  for (let e: unknown = err; e && typeof e === 'object'; e = (e as { cause?: unknown }).cause) {
    if ((e as { code?: unknown }).code === '23505') return true;
  }
  return false;
};

export const authRoutes = (storage: MediaStorage | null, sms: SmsSender | null): FastifyPluginAsync => async app => {
  // In-memory stores are fine for a single process. Move to Redis/DB when the API scales out.
  const pending = new Map<string, { otp: string; expiresAt: number; attempts: number }>();
  const sentTo = new Map<string, number[]>();
  const failures = new Map<string, { count: number; resetAt: number }>();

  const isLocked = (email: string) => {
    const f = failures.get(email);
    if (f && f.resetAt < Date.now()) failures.delete(email);
    return (failures.get(email)?.count ?? 0) >= LOGIN_MAX_FAILURES;
  };
  const recordFailure = (email: string) => {
    const f = failures.get(email);
    if (f) f.count += 1;
    else failures.set(email, { count: 1, resetAt: Date.now() + LOGIN_WINDOW_MS });
  };

  // ---- Email + password ----------------------------------------------------------------

  app.post('/register', async (req, reply) => {
    const body = RegisterBody.safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: 'invalid_request' });
    const email = normalizeEmail(body.data.email);
    if (!email) return reply.code(400).send({ error: 'invalid_email' });
    if (body.data.password.length < PASSWORD_MIN) {
      return reply.code(400).send({ error: 'weak_password' });
    }

    const db = app.requireDb();
    const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
    if (existing) return reply.code(409).send({ error: 'email_taken' });

    let user: UserRow | undefined;
    try {
      user = await createAccount(app, {
        email,
        password_hash: await hashPassword(body.data.password),
        name: body.data.name,
        language: body.data.language ?? 'en',
      });
    } catch (err) {
      // Two sign-ups with the same email at once: the unique index catches the second one.
      if (isUniqueViolation(err)) return reply.code(409).send({ error: 'email_taken' });
      throw err;
    }
    if (!user) return reply.code(500).send({ error: 'user_create_failed' });
    return reply.code(201).send(await sessionFor(app, user));
  });

  app.post('/login', async (req, reply) => {
    const body = LoginBody.safeParse(req.body);
    const email = body.success ? normalizeEmail(body.data.email) : null;
    if (!body.success || !email) return reply.code(400).send({ error: 'invalid_request' });
    if (isLocked(email)) return reply.code(429).send({ error: 'too_many_attempts' });

    const db = app.requireDb();
    const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
    // Same work and same answer whether the email is unknown or the password is wrong.
    const ok = await verifyPassword(body.data.password, user?.password_hash ?? (await getDummyHash()));
    if (!user || !user.password_hash || !ok) {
      recordFailure(email);
      return reply.code(401).send({ error: 'invalid_credentials' });
    }
    failures.delete(email);
    return sessionFor(app, user);
  });

  // ---- Who am I ------------------------------------------------------------------------

  app.get('/me', { onRequest: app.authenticate }, async (req, reply) => {
    const db = app.requireDb();
    const [user] = await db.select().from(users).where(eq(users.id, req.user.sub)).limit(1);
    if (!user || user.deleted_at) return reply.code(401).send({ error: 'unauthorized' });
    const { token, ...rest } = await sessionFor(app, user);
    const age = Date.now() / 1000 - ((req.user as { iat?: number }).iat ?? 0);
    return age > RENEW_AFTER_S ? { token, ...rest } : rest;
  });

  app.patch('/me', { onRequest: app.authenticate }, async (req, reply) => {
    const body = MeBody.safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: 'invalid_request' });
    await app
      .requireDb()
      .update(users)
      .set({ ...body.data, updated_at: new Date() })
      .where(eq(users.id, req.user.sub));
    return { ok: true };
  });

  /**
   * Deletes the account for good, with the user's own farm, its records, photos and listings.
   * On a family farm of somebody else, what this user wrote stays with that farm.
   */
  app.post('/delete-account', { onRequest: app.authenticate }, async (req, reply) => {
    const body = DeleteBody.safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: 'invalid_request' });
    const db = app.requireDb();
    const [user] = await db.select().from(users).where(eq(users.id, req.user.sub)).limit(1);
    if (!user?.password_hash) return reply.code(401).send({ error: 'unauthorized' });
    const lock = `delete:${user.id}`;
    if (isLocked(lock)) return reply.code(429).send({ error: 'too_many_attempts' });
    // Somebody holding the unlocked phone must not be able to do this.
    if (!(await verifyPassword(body.data.password, user.password_hash))) {
      recordFailure(lock);
      return reply.code(403).send({ error: 'wrong_password' });
    }
    const own = await db.select({ id: farms.id }).from(farms).where(eq(farms.owner_id, user.id));
    // Rows that belong to the farm or the user go with them (ON DELETE CASCADE).
    await db.batch([
      db.delete(farms).where(eq(farms.owner_id, user.id)),
      db.delete(users).where(eq(users.id, user.id)),
    ]);
    for (const farm of own) {
      await storage?.removeFarm(farm.id).catch(err => app.log.error(err, `files of farm ${farm.id} are left`));
    }
    return { ok: true };
  });

  // ---- Phone + OTP (not used by the app yet) -------------------------------------------

  app.post('/request-otp', async (req, reply) => {
    const body = PhoneBody.safeParse(req.body);
    const phone = body.success ? normalizePhone(body.data.phone) : null;
    if (!phone) return reply.code(400).send({ error: 'invalid_phone' });

    if (!sms && !isDev(app.env)) {
      return reply.code(501).send({ error: 'sms_not_configured' });
    }
    const otp = sms ? String(randomInt(1_000_000)).padStart(6, '0') : DEV_OTP;
    if (sms) {
      const now = Date.now();
      const sent = (sentTo.get(phone) ?? []).filter(at => at > now - 60 * 60 * 1000);
      if (sent.length >= OTP_MAX_PER_HOUR || now - (sent.at(-1) ?? 0) < OTP_WAIT_MS) {
        return reply.code(429).send({ error: 'too_many_codes' });
      }
      sentTo.set(phone, [...sent, now]);
      try {
        await sms.sendCode(phone, otp);
      } catch (err) {
        app.log.error(err, 'SMS was not sent');
        return reply.code(502).send({ error: 'sms_failed' });
      }
    } else {
      app.log.info(`[DEV OTP] ${phone} -> ${DEV_OTP}`);
    }
    pending.set(phone, { otp, expiresAt: Date.now() + OTP_TTL_MS, attempts: 0 });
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
    user ??= await createAccount(app, { phone, name: body.data.name, language: body.data.language ?? 'en' });
    if (!user) return reply.code(500).send({ error: 'user_create_failed' });
    return sessionFor(app, user);
  });
};
