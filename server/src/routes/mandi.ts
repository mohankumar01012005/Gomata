/**
 * Mandi: buying and selling animals between farms. Everybody who is logged in can look; what a
 * listing says about the animal comes from the records of the farm, not from the request.
 */
import { randomUUID } from 'node:crypto';
import { and, asc, desc, eq, gte, ilike, inArray, isNull, lte, ne, or, sql, type SQL } from 'drizzle-orm';
import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import type { Db } from '../db/client.js';
import {
  animals,
  animalTransfers,
  breedingEvents,
  chatMessages,
  chats,
  healthEvents,
  listingMedia,
  listingReports,
  listings,
  users,
} from '../db/schema.js';
import { currentFarm } from '../farm.js';
import {
  ageInMonths,
  checkAnimal,
  isActiveAnimal,
  isPregnant,
  loadAnimals,
  refreshListing,
  refreshOld,
  reportersOf,
  type ListingRow,
} from '../mandi/listings.js';
import { addDays, indiaDay, MIN_PHOTOS, REPORTS_HIDE, REPORTS_TICK } from '../mandi/verify.js';
import type { MediaStorage } from '../media/storage.js';
import { normalizePhone } from './auth.js';

const PAGE = 20;
const MAX_PHOTOS = 6;
const MESSAGES_SHOWN = 300;
const MESSAGES_PER_MINUTE = 30;
const CALF_MONTHS = 12;

const Id = z.object({ id: z.uuid() });
const list = z
  .string()
  .max(400)
  .transform(s => s.split(',').filter(Boolean));
const flag = z.enum(['true', 'false']).transform(v => v === 'true');
const Browse = z.object({
  species: z.enum(['cow', 'buffalo', 'goat', 'sheep']).optional(),
  breeds: list.optional(),
  max_price: z.coerce.number().positive().optional(),
  min_milk: z.coerce.number().positive().optional(),
  pregnant: flag.optional(),
  verified: flag.optional(),
  my_district: flag.optional(),
  q: z.string().trim().max(60).optional(),
  sort: z.enum(['near', 'new', 'cheap', 'costly']).default('near'),
  offset: z.coerce.number().int().min(0).max(10_000).default(0),
});
const Media = z.string().regex(/^media:[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|png|webp|mp4)$/);
const isVideo = (url: string) => url.endsWith('.mp4');
const ListingBody = z.object({
  animal_id: z.uuid(),
  listing_type: z.enum(['general', 'verified']),
  price: z.number().min(1).max(10_000_000),
  location: z.string().trim().min(1).max(80),
  district: z.string().trim().max(80).nullable(),
  description: z.string().trim().max(1000).nullable(),
  phone: z.string().max(20).nullable(),
  milk_per_day: z.number().min(0).max(100).nullable(),
  photos: z.array(Media.refine(u => !isVideo(u))).min(MIN_PHOTOS).max(MAX_PHOTOS),
  video: Media.refine(isVideo).nullable(),
});
const StatusBody = z.object({ status: z.enum(['active', 'removed']) });
const SoldBody = z.object({ price: z.number().min(1).max(10_000_000), chat_id: z.uuid().nullable() });
const ReportBody = z.object({ reason: z.enum(['wrongDetails', 'notReal', 'askedMoney', 'other']) });
const MessageBody = z.object({ id: z.uuid(), text: z.string().trim().min(1).max(1000) });

const num = (v: string | null) => (v === null ? null : Number(v));
const same = (a: string | null | undefined, b: string | null | undefined) =>
  !!a?.trim() && a.trim().toLowerCase() === b?.trim().toLowerCase();
const hasTick = (l: ListingRow) => l.listing_type === 'verified' && !l.tick_lost;
const live = and(eq(listings.status, 'active'), eq(listings.hidden, false), isNull(listings.deleted_at));
/** Postgres "this value is already there", wherever the driver puts it. */
const isDuplicate = (err: unknown): boolean => {
  const e = err as { code?: string; cause?: unknown } | undefined;
  return !!e && (e.code === '23505' || isDuplicate(e.cause));
};

type Place = { village: string | null; district: string | null } | null | undefined;
const near = (l: ListingRow, me: Place) =>
  same(l.district, me?.district) || (same(l.location, me?.village) && !(l.district && me?.district))
    ? same(l.location, me?.village)
      ? 'village'
      : 'district'
    : null;

async function mediaOf(db: Db, ids: string[]) {
  const rows = ids.length
    ? await db
        .select({ listing_id: listingMedia.listing_id, url: listingMedia.url, type: listingMedia.type })
        .from(listingMedia)
        .where(and(inArray(listingMedia.listing_id, ids), isNull(listingMedia.deleted_at)))
        .orderBy(asc(listingMedia.position))
    : [];
  return (id: string) => {
    const mine = rows.filter(r => r.listing_id === id);
    return {
      photos: mine.filter(r => r.type === 'photo').map(r => r.url),
      video: mine.find(r => r.type === 'video')?.url ?? null,
    };
  };
}

/** What everybody may see. The phone number only comes with the full listing. */
const card = (l: ListingRow, photos: string[], me: Place, mine: boolean) => ({
  id: l.id,
  species: l.species,
  breed: l.breed,
  price: Number(l.price),
  location: l.location,
  district: l.district,
  listing_type: hasTick(l) ? ('verified' as const) : ('general' as const),
  status: l.status,
  pregnant: l.pregnant,
  milk_per_day: num(l.milk_per_day),
  photo: photos[0] ?? null,
  near: near(l, me),
  mine,
  created_at: l.created_at.toISOString(),
});

const full = (l: ListingRow, media: { photos: string[]; video: string | null }, me: Place, mine: boolean) => ({
  ...card(l, media.photos, me, mine),
  ...media,
  description: l.description,
  age_months: l.age_months,
  calvings: l.calvings,
  last_calving: l.last_calving,
  seller_name: l.seller_name ?? '',
  seller_phone: l.seller_phone,
  proof: hasTick(l) ? l.proof : null,
  ...(mine && {
    animal_id: l.animal_id,
    /** What was asked for; differs from listing_type while the tick is away. */
    asked_type: l.listing_type,
    tick_lost: l.tick_lost,
    hidden: l.hidden,
  }),
});

export const mandiRoutes =
  (storage: MediaStorage | null): FastifyPluginAsync =>
  async app => {
    app.addHook('onRequest', app.authenticate);

    const context = async (userId: string) => {
      const db = app.requireDb();
      const mine = await currentFarm(db, userId);
      return { db, farm: mine?.farm ?? null };
    };
    const find = async (db: Db, id: string) =>
      (await db.select().from(listings).where(and(eq(listings.id, id), isNull(listings.deleted_at))).limit(1))[0];

    // ---------- looking ----------
    app.get('/listings', async (req, reply) => {
      const q = Browse.safeParse(req.query);
      if (!q.success) return reply.code(400).send({ error: 'invalid_request' });
      const f = q.data;
      const { db, farm } = await context(req.user.sub);
      await refreshOld(db);

      const lower = (col: typeof listings.location | typeof listings.district) => sql`lower(trim(${col}))`;
      const inDistrict = sql`${lower(listings.district)} = ${farm?.district?.trim().toLowerCase() || null}::text`;
      const inVillage = sql`${lower(listings.location)} = ${farm?.village?.trim().toLowerCase() || null}::text`;
      const word = f.q ? `%${f.q.replace(/[\\%_]/g, '\\$&')}%` : null;
      const where = and(
        live,
        farm ? ne(listings.farm_id, farm.id) : undefined,
        f.species && eq(listings.species, f.species),
        f.breeds?.length ? inArray(listings.breed, f.breeds) : undefined,
        f.max_price ? lte(listings.price, String(f.max_price)) : undefined,
        f.min_milk ? gte(listings.milk_per_day, String(f.min_milk)) : undefined,
        f.pregnant === undefined ? undefined : eq(listings.pregnant, f.pregnant),
        f.verified ? and(eq(listings.listing_type, 'verified'), isNull(listings.tick_lost)) : undefined,
        f.my_district ? inDistrict : undefined,
        word
          ? or(ilike(listings.breed, word), ilike(listings.location, word), ilike(listings.district, word))
          : undefined,
      );
      const order: SQL[] = {
        near: [
          sql`(coalesce(${inDistrict}, false) and coalesce(${inVillage}, false)) desc`,
          sql`coalesce(${inDistrict}, false) desc`,
          sql`coalesce(${inVillage}, false) desc`,
          desc(listings.created_at),
        ],
        new: [desc(listings.created_at)],
        cheap: [asc(listings.price)],
        costly: [desc(listings.price)],
      }[f.sort];
      const [rows, total] = await Promise.all([
        db.select().from(listings).where(where).orderBy(...order, asc(listings.id)).limit(PAGE).offset(f.offset),
        db.$count(listings, where),
      ]);
      const media = await mediaOf(db, rows.map(r => r.id));
      return {
        listings: rows.map(r => card(r, media(r.id).photos, farm, false)),
        total,
        next: f.offset + rows.length < total && rows.length ? f.offset + rows.length : null,
      };
    });

    app.get('/mine', async req => {
      const { db, farm } = await context(req.user.sub);
      if (!farm) return { listings: [] };
      const rows = await db
        .select()
        .from(listings)
        .where(and(eq(listings.farm_id, farm.id), isNull(listings.deleted_at)))
        .orderBy(desc(listings.created_at));
      const ids = rows.map(r => r.id);
      const [media, given] = await Promise.all([
        mediaOf(db, ids),
        ids.length
          ? db
              .select({ id: animalTransfers.listing_id, status: animalTransfers.status })
              .from(animalTransfers)
              .where(inArray(animalTransfers.listing_id, ids))
          : [],
      ]);
      return {
        listings: rows.map(r => ({
          ...full(r, media(r.id), farm, true),
          transfer: given.find(g => g.id === r.id)?.status ?? null,
        })),
      };
    });

    app.get('/listings/:id', async (req, reply) => {
      const p = Id.safeParse(req.params);
      if (!p.success) return reply.code(404).send({ error: 'not_found' });
      const me = req.user.sub;
      const { db, farm } = await context(me);
      await refreshOld(db);
      const row = await find(db, p.data.id);
      if (!row) return reply.code(404).send({ error: 'not_found' });
      const mine = row.farm_id === farm?.id;
      const [[chat], [report], media] = await Promise.all([
        db.select({ id: chats.id }).from(chats).where(and(eq(chats.listing_id, row.id), eq(chats.buyer_id, me))),
        db
          .select({ id: listingReports.id })
          .from(listingReports)
          .where(and(eq(listingReports.listing_id, row.id), eq(listingReports.reporter_id, me))),
        mediaOf(db, [row.id]),
      ]);
      // After it is sold or taken down, only people who were talking about it can still open it.
      const open = row.status === 'active' && !row.hidden;
      if (!mine && !open && !chat) return reply.code(404).send({ error: 'not_found' });
      return { listing: { ...full(row, media(row.id), farm, mine), chat_id: chat?.id ?? null, reported: !!report } };
    });

    // ---------- selling ----------
    /** Creates or changes a listing. The phone picks the id, so sending it twice is harmless. */
    app.put('/listings/:id', async (req, reply) => {
      const p = Id.safeParse(req.params);
      const parsed = ListingBody.safeParse(req.body);
      if (!p.success || !parsed.success) return reply.code(400).send({ error: 'invalid_request' });
      const body = parsed.data;
      const phone = body.phone ? normalizePhone(body.phone) : null;
      if (body.phone && !phone) return reply.code(400).send({ error: 'invalid_phone' });
      const { db, farm } = await context(req.user.sub);
      if (!farm) return reply.code(403).send({ error: 'no_farm' });

      const [old] = await db.select().from(listings).where(eq(listings.id, p.data.id)).limit(1);
      if (old && (old.farm_id !== farm.id || old.deleted_at)) return reply.code(404).send({ error: 'not_found' });
      if (old && (old.status !== 'active' || old.animal_id !== body.animal_id)) {
        return reply.code(409).send({ error: 'not_active' });
      }
      const known = (await loadAnimals(db, [body.animal_id])).get(body.animal_id);
      if (!known || known.animal.farm_id !== farm.id || !isActiveAnimal(known.animal)) {
        return reply.code(409).send({ error: 'animal_not_found' });
      }
      const urls = [...new Set(body.photos), ...(body.video ? [body.video] : [])];
      if (new Set(body.photos).size < MIN_PHOTOS || urls.some(u => !u.startsWith(`media:${farm.id}/`))) {
        return reply.code(400).send({ error: 'invalid_media' });
      }
      if (!storage) return reply.code(503).send({ error: 'media_not_configured' });
      const there = await Promise.all(urls.map(u => storage.size(u.slice('media:'.length))));
      if (there.includes(null)) return reply.code(400).send({ error: 'media_missing' });

      const verified = body.listing_type === 'verified';
      const people = (await reportersOf(db, [body.animal_id])).get(body.animal_id) ?? 0;
      const c = checkAnimal(known, !!body.video);
      if (verified && people >= REPORTS_TICK) return reply.code(409).send({ error: 'reported' });
      if (verified && !c.ready) {
        const { proof: _proof, ...check } = c;
        return reply.code(409).send({ error: 'not_ready', check });
      }
      const [seller] = await db.select({ name: users.name }).from(users).where(eq(users.id, req.user.sub));
      const now = new Date();
      const values = {
        ...known.facts,
        price: String(body.price),
        location: body.location,
        district: body.district || null,
        description: body.description || null,
        listing_type: body.listing_type,
        verified_at: verified ? old?.verified_at ?? now : null,
        tick_lost: null,
        checked_on: indiaDay(),
        proof: verified ? c.proof : null,
        hidden: old?.hidden || people >= REPORTS_HIDE,
        milk_per_day: verified ? String(c.proof.average) : body.milk_per_day ? String(body.milk_per_day) : null,
        seller_name: old?.seller_name ?? seller?.name ?? null,
        seller_phone: phone,
        updated_at: now,
      };
      const media = urls.map((url, position) => ({
        id: randomUUID(),
        farm_id: farm.id,
        listing_id: p.data.id,
        url,
        type: isVideo(url) ? ('video' as const) : ('photo' as const),
        position,
      }));
      try {
        await db.batch([
          db
            .insert(listings)
            .values({ ...values, id: p.data.id, farm_id: farm.id, animal_id: body.animal_id })
            .onConflictDoUpdate({ target: listings.id, set: values, setWhere: eq(listings.farm_id, farm.id) }),
          db.delete(listingMedia).where(eq(listingMedia.listing_id, p.data.id)),
          db.insert(listingMedia).values(media),
        ]);
      } catch (err) {
        if (isDuplicate(err)) return reply.code(409).send({ error: 'already_listed' });
        throw err;
      }
      const row = await find(db, p.data.id);
      return { listing: full(row!, { photos: body.photos, video: body.video }, farm, true) };
    });

    app.post('/listings/:id/status', async (req, reply) => {
      const p = Id.safeParse(req.params);
      const body = StatusBody.safeParse(req.body);
      if (!p.success || !body.success) return reply.code(400).send({ error: 'invalid_request' });
      const { db, farm } = await context(req.user.sub);
      const row = await find(db, p.data.id);
      if (!row || row.farm_id !== farm?.id) return reply.code(404).send({ error: 'not_found' });
      if (row.status === body.data.status) return { ok: true };
      const now = new Date();
      if (body.data.status === 'removed') {
        if (row.status !== 'active') return reply.code(409).send({ error: 'not_active' });
        await db.update(listings).set({ status: 'removed', updated_at: now }).where(eq(listings.id, row.id));
        return { ok: true };
      }
      const known = row.animal_id ? (await loadAnimals(db, [row.animal_id])).get(row.animal_id) : undefined;
      if (!known || !isActiveAnimal(known.animal)) return reply.code(409).send({ error: 'animal_not_found' });
      const [given] = await db.select().from(animalTransfers).where(eq(animalTransfers.listing_id, row.id));
      if (given?.status === 'accepted') return reply.code(409).send({ error: 'already_transferred' });
      try {
        await db.batch([
          db.update(listings).set({ status: 'active', sold_at: null, updated_at: now }).where(eq(listings.id, row.id)),
          db
            .delete(animalTransfers)
            .where(and(eq(animalTransfers.listing_id, row.id), ne(animalTransfers.status, 'accepted'))),
        ]);
      } catch (err) {
        if (isDuplicate(err)) return reply.code(409).send({ error: 'already_listed' });
        throw err;
      }
      await refreshListing(db, row.id);
      return { ok: true };
    });

    /** Sold. With a chat, the buyer in that chat may take over the animal's record. */
    app.post('/listings/:id/sold', async (req, reply) => {
      const p = Id.safeParse(req.params);
      const body = SoldBody.safeParse(req.body);
      if (!p.success || !body.success) return reply.code(400).send({ error: 'invalid_request' });
      const { db, farm } = await context(req.user.sub);
      const row = await find(db, p.data.id);
      if (!row || row.farm_id !== farm?.id) return reply.code(404).send({ error: 'not_found' });
      if (row.status === 'removed') return reply.code(409).send({ error: 'not_active' });
      let buyer: string | null = null;
      if (body.data.chat_id) {
        const [chat] = await db
          .select({ buyer_id: chats.buyer_id })
          .from(chats)
          .where(and(eq(chats.id, body.data.chat_id), eq(chats.listing_id, row.id)));
        if (!chat || !row.animal_id) return reply.code(400).send({ error: 'invalid_buyer' });
        buyer = chat.buyer_id;
      }
      const now = new Date();
      const sold = db
        .update(listings)
        .set({ status: 'sold', sold_at: row.sold_at ?? now, updated_at: now })
        .where(eq(listings.id, row.id));
      if (!buyer) {
        await sold;
        return { ok: true };
      }
      const offer = { to_user_id: buyer, price: String(body.data.price), status: 'offered', updated_at: now };
      await db.batch([
        sold,
        db
          .insert(animalTransfers)
          .values({ ...offer, id: randomUUID(), listing_id: row.id, animal_id: row.animal_id! })
          .onConflictDoUpdate({
            target: animalTransfers.listing_id,
            set: offer,
            setWhere: ne(animalTransfers.status, 'accepted'),
          }),
      ]);
      return { ok: true };
    });

    // ---------- reports ----------
    app.post('/listings/:id/report', async (req, reply) => {
      const p = Id.safeParse(req.params);
      const body = ReportBody.safeParse(req.body);
      if (!p.success || !body.success) return reply.code(400).send({ error: 'invalid_request' });
      const { db, farm } = await context(req.user.sub);
      const row = await find(db, p.data.id);
      if (!row) return reply.code(404).send({ error: 'not_found' });
      if (row.farm_id === farm?.id) return reply.code(403).send({ error: 'own_listing' });
      await db
        .insert(listingReports)
        .values({
          id: randomUUID(),
          listing_id: row.id,
          animal_id: row.animal_id,
          reporter_id: req.user.sub,
          reason: body.data.reason,
        })
        .onConflictDoNothing();
      await refreshListing(db, row.id);
      return { ok: true };
    });

    // ---------- chat ----------
    const sent = new Map<string, { n: number; resetAt: number }>();
    const tooFast = (userId: string) => {
      const now = Date.now();
      const s = sent.get(userId);
      if (!s || s.resetAt < now) {
        if (sent.size > 10_000) sent.clear();
        sent.set(userId, { n: 1, resetAt: now + 60_000 });
        return false;
      }
      return ++s.n > MESSAGES_PER_MINUTE;
    };

    const say = async (db: Db, chat: string, sender: string, fromSeller: boolean, m: z.infer<typeof MessageBody>) => {
      await db.batch([
        db
          .insert(chatMessages)
          .values({ id: m.id, chat_id: chat, sender_id: sender, from_seller: fromSeller, text: m.text })
          .onConflictDoNothing(),
        db
          .update(chats)
          .set({ last_message_at: new Date() })
          .where(eq(chats.id, chat)),
      ]);
    };

    /** My side of a chat, or null when it is not mine. */
    const myChat = async (db: Db, id: string, userId: string, farmId: string | undefined) => {
      const [chat] = await db.select().from(chats).where(eq(chats.id, id)).limit(1);
      if (!chat) return null;
      if (chat.buyer_id === userId) return { chat, as: 'buyer' as const };
      return chat.seller_farm_id === farmId ? { chat, as: 'seller' as const } : null;
    };

    /** The first message to a seller opens the chat, so there are no empty ones. */
    app.post('/listings/:id/messages', async (req, reply) => {
      const p = Id.safeParse(req.params);
      const body = MessageBody.safeParse(req.body);
      if (!p.success || !body.success) return reply.code(400).send({ error: 'invalid_request' });
      const me = req.user.sub;
      if (tooFast(me)) return reply.code(429).send({ error: 'too_many_messages' });
      const { db, farm } = await context(me);
      const row = await find(db, p.data.id);
      if (!row) return reply.code(404).send({ error: 'not_found' });
      if (row.farm_id === farm?.id) return reply.code(403).send({ error: 'own_listing' });
      const existing = and(eq(chats.listing_id, row.id), eq(chats.buyer_id, me));
      let [chat] = await db.select({ id: chats.id }).from(chats).where(existing);
      if (!chat) {
        if (row.status !== 'active' || row.hidden) return reply.code(409).send({ error: 'not_active' });
        await db
          .insert(chats)
          .values({ id: randomUUID(), listing_id: row.id, seller_farm_id: row.farm_id, buyer_id: me })
          .onConflictDoNothing();
        [chat] = await db.select({ id: chats.id }).from(chats).where(existing);
      }
      await say(db, chat!.id, me, false, body.data);
      return reply.code(201).send({ chat_id: chat!.id });
    });

    app.post('/chats/:id/messages', async (req, reply) => {
      const p = Id.safeParse(req.params);
      const body = MessageBody.safeParse(req.body);
      if (!p.success || !body.success) return reply.code(400).send({ error: 'invalid_request' });
      const me = req.user.sub;
      if (tooFast(me)) return reply.code(429).send({ error: 'too_many_messages' });
      const { db, farm } = await context(me);
      const found = await myChat(db, p.data.id, me, farm?.id);
      if (!found) return reply.code(404).send({ error: 'not_found' });
      await say(db, found.chat.id, me, found.as === 'seller', body.data);
      return reply.code(201).send({ chat_id: found.chat.id });
    });

    app.get('/chats', async req => {
      const me = req.user.sub;
      const { db, farm } = await context(me);
      const asBuyer = sql<boolean>`${chats.buyer_id} = ${me}`;
      const rows = await db
        .select({
          chat: chats,
          listing: listings,
          buyer: users.name,
          as_buyer: asBuyer,
          last: sql<string | null>`(select m.text from chat_messages m where m.chat_id = ${chats.id}
            order by m.created_at desc, m.id limit 1)`,
          unread: sql<number>`(select count(*)::int from chat_messages m where m.chat_id = ${chats.id}
            and m.from_seller = (${chats.buyer_id} = ${me})
            and m.created_at > coalesce(case when ${chats.buyer_id} = ${me}
              then ${chats.buyer_read_at} else ${chats.seller_read_at} end, 'epoch'))`,
        })
        .from(chats)
        .innerJoin(listings, eq(listings.id, chats.listing_id))
        .innerJoin(users, eq(users.id, chats.buyer_id))
        .where(farm ? or(eq(chats.buyer_id, me), eq(chats.seller_farm_id, farm.id)) : eq(chats.buyer_id, me))
        .orderBy(desc(chats.last_message_at))
        .limit(200);
      const offers = await db
        .select({ transfer: animalTransfers, listing: listings })
        .from(animalTransfers)
        .innerJoin(listings, eq(listings.id, animalTransfers.listing_id))
        .where(and(eq(animalTransfers.to_user_id, me), eq(animalTransfers.status, 'offered')))
        .orderBy(desc(animalTransfers.created_at));
      const media = await mediaOf(db, [...new Set([...rows, ...offers].map(r => r.listing.id))]);
      const small = (l: ListingRow) => card(l, media(l.id).photos, farm, l.farm_id === farm?.id);
      return {
        chats: rows.map(r => ({
          id: r.chat.id,
          as: r.as_buyer ? 'buyer' : 'seller',
          person_name: (r.as_buyer ? r.listing.seller_name : r.buyer) ?? '',
          listing: small(r.listing),
          last: r.last,
          unread: r.unread,
        })),
        offers: offers.map(o => ({
          id: o.transfer.id,
          price: Number(o.transfer.price),
          seller_name: o.listing.seller_name ?? '',
          listing: small(o.listing),
        })),
      };
    });

    /** Messages, newest first. Opening a chat marks it as read. */
    app.get('/chats/:id', async (req, reply) => {
      const p = Id.safeParse(req.params);
      if (!p.success) return reply.code(404).send({ error: 'not_found' });
      const { db, farm } = await context(req.user.sub);
      const found = await myChat(db, p.data.id, req.user.sub, farm?.id);
      if (!found) return reply.code(404).send({ error: 'not_found' });
      const { chat, as } = found;
      const messages = await db
        .select()
        .from(chatMessages)
        .where(eq(chatMessages.chat_id, chat.id))
        .orderBy(desc(chatMessages.created_at), asc(chatMessages.id))
        .limit(MESSAGES_SHOWN);
      const newest = messages[0]?.created_at;
      const readAt = as === 'buyer' ? chat.buyer_read_at : chat.seller_read_at;
      if (newest && (!readAt || readAt < newest)) {
        // Postgres keeps microseconds and JavaScript does not, so take the time from the row itself.
        const upTo = sql`(select max(created_at) from chat_messages where chat_id = ${chat.id}
          and date_trunc('milliseconds', created_at) <= ${newest.toISOString()}::timestamptz)`;
        await db
          .update(chats)
          .set(as === 'buyer' ? { buyer_read_at: upTo } : { seller_read_at: upTo })
          .where(eq(chats.id, chat.id));
      }
      return {
        messages: messages.map(m => ({
          id: m.id,
          mine: m.from_seller === (as === 'seller'),
          text: m.text,
          created_at: m.created_at.toISOString(),
        })),
      };
    });

    // ---------- the animal's record goes with it ----------
    /**
     * The buyer takes the record. It can be asked for again, because the phone may lose the
     * answer; it saves the rows under fixed ids, so nothing doubles.
     * The milk diary, costs and names of the vet stay with the seller.
     */
    app.post('/transfers/:id/accept', async (req, reply) => {
      const p = Id.safeParse(req.params);
      if (!p.success) return reply.code(404).send({ error: 'not_found' });
      const me = req.user.sub;
      const { db, farm } = await context(me);
      const [t] = await db
        .select()
        .from(animalTransfers)
        .where(and(eq(animalTransfers.id, p.data.id), eq(animalTransfers.to_user_id, me)));
      if (!t || t.status === 'declined') return reply.code(404).send({ error: 'not_found' });
      if (!farm) return reply.code(403).send({ error: 'no_farm' });
      if (t.status === 'accepted' && t.to_farm_id !== farm.id) return reply.code(409).send({ error: 'other_farm' });

      const [[animal], breeding, health, known, media, listing] = await Promise.all([
        db.select().from(animals).where(eq(animals.id, t.animal_id)),
        db
          .select()
          .from(breedingEvents)
          .where(and(eq(breedingEvents.animal_id, t.animal_id), isNull(breedingEvents.deleted_at)))
          .orderBy(asc(breedingEvents.date)),
        db
          .select()
          .from(healthEvents)
          .where(and(eq(healthEvents.animal_id, t.animal_id), isNull(healthEvents.deleted_at)))
          .orderBy(asc(healthEvents.date)),
        loadAnimals(db, [t.animal_id]),
        mediaOf(db, [t.listing_id]),
        find(db, t.listing_id),
      ]);
      if (!animal || !listing) return reply.code(404).send({ error: 'not_found' });
      await db
        .update(animalTransfers)
        .set({ status: 'accepted', to_farm_id: farm.id, updated_at: new Date() })
        .where(eq(animalTransfers.id, t.id));

      const today = indiaDay();
      const soldOn = indiaDay(listing.sold_at ?? t.created_at);
      const age = ageInMonths(animal.birth_date, today);
      const milked = known.get(animal.id)?.records.milk.some(m => m.litres > 0 && m.date >= addDays(soldOn, -10));
      const status = milked
        ? 'milking'
        : isPregnant(breeding)
          ? 'pregnant'
          : age !== null && age < CALF_MONTHS
            ? 'calf'
            : 'dry';
      return {
        record: {
          transfer_id: t.id,
          price: Number(t.price),
          sold_on: soldOn,
          animal: {
            species: animal.species,
            name: animal.name,
            breed: animal.breed,
            tag_no: animal.tag_no,
            birth_date: animal.birth_date,
            photo_url: media(t.listing_id).photos[0] ?? null,
            status,
          },
          breeding: breeding.map(b => ({
            id: b.id,
            type: b.type,
            date: b.date,
            bull_or_semen: b.bull_or_semen,
            result: b.result,
            expected_date: b.expected_date,
          })),
          health: health.map(h => ({
            id: h.id,
            type: h.type,
            name: h.name,
            date: h.date,
            next_due_date: h.next_due_date,
            withdrawal_until: h.withdrawal_until,
          })),
        },
      };
    });

    app.post('/transfers/:id/decline', async (req, reply) => {
      const p = Id.safeParse(req.params);
      if (!p.success) return reply.code(404).send({ error: 'not_found' });
      const db = app.requireDb();
      await db
        .update(animalTransfers)
        .set({ status: 'declined', updated_at: new Date() })
        .where(
          and(
            eq(animalTransfers.id, p.data.id),
            eq(animalTransfers.to_user_id, req.user.sub),
            eq(animalTransfers.status, 'offered'),
          ),
        );
      return { ok: true };
    });
  };
