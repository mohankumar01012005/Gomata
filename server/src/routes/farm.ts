/**
 * The farm and its people.
 * - The owner invites a phone number and sends the code there (WhatsApp or SMS app). Phone
 *   numbers are not checked by SMS yet, so knowing a number is never enough: the code is.
 * - Members see and add everything on the farm. Only the owner changes the farm or its people.
 */
import { randomInt, randomUUID } from 'node:crypto';
import { and, asc, eq, gt, isNull, sql } from 'drizzle-orm';
import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { farmInvites, farmMembers, farms, nextSeq, users } from '../db/schema.js';
import { currentFarm, farmIdsOf, publicFarm } from '../farm.js';
import { normalizePhone } from './auth.js';

const INVITE_DAYS = 7;
const MAX_OPEN_INVITES = 20;
const JOIN_WINDOW_MS = 15 * 60 * 1000;
const JOIN_MAX_FAILURES = 10;
/** No 0/O, 1/I/L: easy to read out on the phone. */
const LETTERS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const CODE_LENGTH = 8;

const newCode = () => Array.from({ length: CODE_LENGTH }, () => LETTERS[randomInt(LETTERS.length)]).join('');
export const cleanCode = (code: string) => code.toUpperCase().replace(/[^A-Z0-9]/g, '');

const text = (max: number) => z.string().trim().max(max).nullable();
const FarmBody = z.object({
  name: z.string().trim().min(1).max(80),
  village: text(80),
  district: text(80),
  phone: text(16),
  upi_id: text(100),
});
const InviteBody = z.object({ name: z.string().trim().min(1).max(80), phone: z.string().max(20) });
const JoinBody = z.object({ code: z.string().max(40) });
const Id = z.object({ id: z.uuid() });

export const farmRoutes: FastifyPluginAsync = async app => {
  app.addHook('onRequest', app.authenticate);
  const failures = new Map<string, { count: number; resetAt: number }>();

  app.get('/', async (req, reply) => {
    const db = app.requireDb();
    const mine = await currentFarm(db, req.user.sub);
    if (!mine) return reply.code(404).send({ error: 'no_farm' });
    const members = await db
      .select({ user_id: farmMembers.user_id, name: users.name, role: farmMembers.role })
      .from(farmMembers)
      .innerJoin(users, eq(users.id, farmMembers.user_id))
      .where(and(eq(farmMembers.farm_id, mine.farm.id), isNull(farmMembers.deleted_at)))
      .orderBy(asc(farmMembers.created_at));
    const invites =
      mine.role === 'owner'
        ? await db
            .select({
              id: farmInvites.id,
              name: farmInvites.name,
              phone: farmInvites.phone,
              code: farmInvites.code,
              expires_at: farmInvites.expires_at,
            })
            .from(farmInvites)
            .where(
              and(
                eq(farmInvites.farm_id, mine.farm.id),
                isNull(farmInvites.deleted_at),
                isNull(farmInvites.accepted_at),
                gt(farmInvites.expires_at, new Date()),
              ),
            )
            .orderBy(asc(farmInvites.created_at))
        : [];
    return {
      farm: publicFarm(mine),
      members: members.map(m => ({
        ...m,
        role: m.role === 'owner' ? 'owner' : 'member',
        you: m.user_id === req.user.sub,
      })),
      invites,
    };
  });

  app.patch('/', async (req, reply) => {
    const body = FarmBody.safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: 'invalid_request' });
    const db = app.requireDb();
    const mine = await currentFarm(db, req.user.sub);
    if (mine?.role !== 'owner') return reply.code(403).send({ error: 'owner_only' });
    await db
      .update(farms)
      .set({ ...body.data, updated_at: new Date() })
      .where(eq(farms.id, mine.farm.id));
    return { farm: publicFarm({ ...mine, farm: { ...mine.farm, ...body.data } }) };
  });

  app.post('/invites', async (req, reply) => {
    const body = InviteBody.safeParse(req.body);
    const phone = body.success ? normalizePhone(body.data.phone) : null;
    if (!body.success || !phone) return reply.code(400).send({ error: 'invalid_phone' });
    const db = app.requireDb();
    const mine = await currentFarm(db, req.user.sub);
    if (mine?.role !== 'owner') return reply.code(403).send({ error: 'owner_only' });

    const now = new Date();
    const open = and(
      eq(farmInvites.farm_id, mine.farm.id),
      isNull(farmInvites.deleted_at),
      isNull(farmInvites.accepted_at),
      gt(farmInvites.expires_at, now),
    );
    const invited = await db.select({ phone: farmInvites.phone }).from(farmInvites).where(open);
    if (invited.filter(i => i.phone !== phone).length >= MAX_OPEN_INVITES) {
      return reply.code(429).send({ error: 'too_many_invites' });
    }
    const invite = {
      id: randomUUID(),
      name: body.data.name,
      phone,
      code: newCode(),
      expires_at: new Date(now.getTime() + INVITE_DAYS * 86_400_000),
    };
    // Asking again for the same number replaces the old code.
    await db.batch([
      db.update(farmInvites).set({ deleted_at: now, updated_at: now }).where(and(open, eq(farmInvites.phone, phone))),
      db.insert(farmInvites).values({ ...invite, farm_id: mine.farm.id, created_at: now, updated_at: now }),
    ]);
    return reply.code(201).send({ invite });
  });

  app.delete('/invites/:id', async (req, reply) => {
    const params = Id.safeParse(req.params);
    if (!params.success) return reply.code(400).send({ error: 'invalid_request' });
    const db = app.requireDb();
    const mine = await currentFarm(db, req.user.sub);
    if (mine?.role !== 'owner') return reply.code(403).send({ error: 'owner_only' });
    const now = new Date();
    await db
      .update(farmInvites)
      .set({ deleted_at: now, updated_at: now })
      .where(and(eq(farmInvites.id, params.data.id), eq(farmInvites.farm_id, mine.farm.id)));
    return { ok: true };
  });

  app.post('/join', async (req, reply) => {
    const userId = req.user.sub;
    const seen = failures.get(userId);
    if (seen && seen.resetAt < Date.now()) failures.delete(userId);
    if ((failures.get(userId)?.count ?? 0) >= JOIN_MAX_FAILURES) {
      return reply.code(429).send({ error: 'too_many_attempts' });
    }
    const body = JoinBody.safeParse(req.body);
    const code = body.success ? cleanCode(body.data.code) : '';
    const db = app.requireDb();
    const [invite] = code
      ? await db.select().from(farmInvites).where(eq(farmInvites.code, code)).limit(1)
      : [];
    const good = invite && !invite.deleted_at && !invite.accepted_at && invite.expires_at > new Date();
    if (!good) {
      const f = failures.get(userId);
      if (f) f.count += 1;
      else failures.set(userId, { count: 1, resetAt: Date.now() + JOIN_WINDOW_MS });
      return reply.code(400).send({ error: 'invalid_code' });
    }
    if ((await farmIdsOf(db, userId)).includes(invite.farm_id)) {
      return reply.code(409).send({ error: 'already_member' });
    }
    // One statement, so a code can never let two people in and never gets lost half way.
    const joined = await db.execute(sql`
      with used as (
        update ${farmInvites} set accepted_at = now(), accepted_by = ${userId}, updated_at = now()
        where id = ${invite.id} and accepted_at is null and deleted_at is null and expires_at > now()
        returning farm_id
      ), added as (
        insert into ${farmMembers} (id, farm_id, user_id, role)
        select ${randomUUID()}::uuid, farm_id, ${userId}::uuid, 'member' from used
        on conflict (farm_id, user_id) do update
          set deleted_at = null, role = 'member', updated_at = now(), seq = ${nextSeq}
        returning farm_id
      )
      update ${users} set farm_id = added.farm_id, updated_at = now()
      from added where ${users.id} = ${userId} returning ${users.id}`);
    if (!joined.rows.length) return reply.code(400).send({ error: 'invalid_code' });
    failures.delete(userId);
    const mine = await currentFarm(db, userId);
    return { farm: mine && publicFarm(mine) };
  });

  /** The owner removes somebody, or a member leaves. Their entries stay on the farm. */
  app.delete('/members/:id', async (req, reply) => {
    const params = Id.safeParse(req.params);
    if (!params.success) return reply.code(400).send({ error: 'invalid_request' });
    const who = params.data.id;
    const db = app.requireDb();
    const mine = await currentFarm(db, req.user.sub);
    if (!mine) return reply.code(404).send({ error: 'no_farm' });
    if (mine.role !== 'owner' && who !== req.user.sub) return reply.code(403).send({ error: 'owner_only' });
    if (who === mine.farm.owner_id) return reply.code(400).send({ error: 'owner_stays' });
    const now = new Date();
    await db
      .update(farmMembers)
      .set({ deleted_at: now, updated_at: now, seq: nextSeq })
      .where(
        and(eq(farmMembers.farm_id, mine.farm.id), eq(farmMembers.user_id, who), isNull(farmMembers.deleted_at)),
      );
    const next = await currentFarm(db, req.user.sub);
    return { farm: next && publicFarm(next) };
  });
};
