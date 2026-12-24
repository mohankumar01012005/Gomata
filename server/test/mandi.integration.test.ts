/** Buying and selling between farms, on a real Postgres. */
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as schema from '../src/db/schema.js';
import { addDays, indiaDay } from '../src/mandi/verify.js';
import { diskStorage } from '../src/media/storage.js';
import { testServer } from './testServer.js';

const { db, pg, start, newFarm } = testServer();
const dir = mkdtempSync(join(tmpdir(), 'gomata-mandi-'));
const today = indiaDay();
let app: Awaited<ReturnType<typeof start>>;
type Who = Awaited<ReturnType<typeof newFarm>>;

beforeAll(async () => {
  app = await start({ media: diskStorage(dir) });
}, 60_000);
afterAll(async () => {
  await app?.close();
  await pg.close();
  rmSync(dir, { recursive: true, force: true });
});

const call = async (who: Who, method: 'GET' | 'POST' | 'PUT', url: string, payload?: object) => {
  const res = await app.inject({ method, url, headers: who.headers, ...(payload && { payload }) });
  return { status: res.statusCode, body: res.json() };
};
const push = async (who: Who, changes: Record<string, object[]>) => {
  const stamp = (rows: object[]) =>
    rows.map(r => ({ id: randomUUID(), farm_id: who.farm, updated_at: new Date().toISOString(), ...r }));
  const res = await call(who, 'POST', '/sync/push', {
    changes: Object.fromEntries(Object.entries(changes).map(([k, v]) => [k, stamp(v)])),
  });
  expect(res.body).toMatchObject({ ok: true });
};

const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(60, 1)]);
const MP4 = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypisom'), Buffer.alloc(200, 7)]);
const upload = async (who: Who, ext: 'jpg' | 'mp4') => {
  const key = `${who.farm}/${randomUUID()}.${ext}`;
  const res = await app.inject({
    method: 'PUT',
    url: `/media/${key}`,
    headers: { ...who.headers, 'content-type': ext === 'jpg' ? 'image/jpeg' : 'video/mp4' },
    payload: ext === 'jpg' ? JPG : MP4,
  });
  expect(res.statusCode).toBe(201);
  return `media:${key}`;
};

const milk = (animal: string, days: number, { late = 0, skip = [] as number[], litres = 10 } = {}) =>
  Array.from({ length: days }, (_, i) => i + 1)
    .filter(d => !skip.includes(d))
    .map(d => ({
      animal_id: animal,
      date: addDays(today, -d),
      session: 'morning',
      litres,
      created_at: `${addDays(today, -d + late)}T04:00:00.000Z`,
    }));

/** A farm with one cow and, unless told otherwise, everything a tick needs. */
async function seller({ days = 30, late = 0, records = true, district = 'Karnal', village = 'Taraori' } = {}) {
  const who = await newFarm('Harpal');
  await db.update(schema.farms).set({ village, district }).where(eq(schema.farms.id, who.farm));
  const animal = randomUUID();
  await push(who, {
    animals: [{ id: animal, species: 'cow', breed: 'Sahiwal', name: 'Gauri', status: 'milking', birth_date: addDays(today, -1500) }],
    ...(days && { milk_entries: milk(animal, days, { late }) }),
    ...(records && {
      health_events: [{ animal_id: animal, type: 'vaccination', name: 'FMD', date: addDays(today, -40), cost: 50, vet_name: 'Dr X' }],
      breeding_events: [{ animal_id: animal, type: 'calving', date: addDays(today, -90) }],
    }),
  });
  const photos = await Promise.all([1, 2, 3].map(() => upload(who, 'jpg')));
  const video = await upload(who, 'mp4');
  const id = randomUUID();
  const post = (more: object = {}, listing = id) =>
    call(who, 'PUT', `/mandi/listings/${listing}`, {
      animal_id: animal,
      listing_type: 'general',
      price: 60000,
      location: village,
      district,
      description: null,
      phone: '98765 43210',
      milk_per_day: 12,
      photos,
      video: null,
      ...more,
    });
  const verified = () => post({ listing_type: 'verified', video });
  return { ...who, animal, photos, video, id, post, verified };
}
const browse = async (who: Who, query = '') => (await call(who, 'GET', `/mandi/listings?${query}`)).body;
const seen = async (who: Who, id: string, query = '') =>
  (await browse(who, query)).listings.find((l: { id: string }) => l.id === id);
const detail = (who: Who, id: string) => call(who, 'GET', `/mandi/listings/${id}`);
const ask = (who: Who, id: string, text = 'Is it available?', msg = randomUUID()) =>
  call(who, 'POST', `/mandi/listings/${id}/messages`, { id: msg, text });

describe('posting and looking', () => {
  it('shows a general listing to other farms with details from the record', async () => {
    const s = await seller({ days: 3, records: false });
    const buyer = await newFarm('Naresh');
    expect((await s.post()).body.listing).toMatchObject({ mine: true, listing_type: 'general', seller_phone: '+919876543210' });

    const found = await seen(buyer, s.id);
    expect(found).toMatchObject({ breed: 'Sahiwal', price: 60000, milk_per_day: 12, listing_type: 'general', photo: s.photos[0] });
    expect(found.seller_phone).toBeUndefined(); // only on the full page
    expect(await seen(s, s.id)).toBeUndefined(); // own animals are under My listings
    expect((await detail(buyer, s.id)).body.listing).toMatchObject({
      seller_name: 'Harpal', seller_phone: '+919876543210', age_months: 49, photos: s.photos, proof: null, mine: false,
    });
  });

  it('refuses bad requests', async () => {
    const s = await seller({ days: 0 });
    const other = await seller({ days: 0 });
    expect((await s.post({ photos: s.photos.slice(0, 2) })).status).toBe(400);
    expect((await s.post({ photos: [s.photos[0], s.photos[0], s.photos[0]] })).body.error).toBe('invalid_media');
    expect((await s.post({ photos: other.photos })).body.error).toBe('invalid_media');
    expect((await s.post({ photos: [...s.photos.slice(0, 2), `media:${s.farm}/${randomUUID()}.jpg`] })).body.error).toBe('media_missing');
    expect((await s.post({ price: 0 })).status).toBe(400);
    expect((await s.post({ phone: '12345' })).body.error).toBe('invalid_phone');
    expect((await s.post({ animal_id: other.animal })).body.error).toBe('animal_not_found');

    expect((await s.post()).status).toBe(200);
    expect((await s.post()).status).toBe(200); // the same again changes nothing
    expect((await s.post({}, randomUUID())).body.error).toBe('already_listed');
    // Nobody can change or close somebody else's listing.
    expect((await call(other, 'PUT', `/mandi/listings/${s.id}`, { animal_id: other.animal, listing_type: 'general', price: 5, location: 'x', district: null, description: null, phone: null, milk_per_day: null, photos: other.photos, video: null })).status).toBe(404);
    for (const [path, body] of [['status', { status: 'removed' }], ['sold', { price: 5, chat_id: null }]] as const) {
      expect((await call(other, 'POST', `/mandi/listings/${s.id}/${path}`, body)).status).toBe(404);
    }
  });

  it('filters, sorts and puts the own village and district first', async () => {
    const far = await seller({ days: 0, village: 'Anand', district: 'Mandya' });
    const district = await seller({ days: 0, village: 'Other', district: ' mandya ' });
    const village = await seller({ days: 0, village: 'Maddur', district: 'Mandya' });
    await db.update(schema.farms).set({ village: 'x', district: 'Kutch' }).where(eq(schema.farms.id, far.farm));
    await village.post({ price: 90000 });
    await district.post({ price: 20000 });
    await far.post({ price: 30000, district: 'Kutch' });
    const buyer = await newFarm('Naresh');
    await db.update(schema.farms).set({ village: 'maddur', district: 'Mandya' }).where(eq(schema.farms.id, buyer.farm));
    const order = async (q: string) => {
      const ids = (await browse(buyer, q)).listings.map((l: { id: string }) => l.id);
      return [village.id, district.id, far.id].filter(i => ids.includes(i)).sort((a, b) => ids.indexOf(a) - ids.indexOf(b));
    };
    const all = await browse(buyer, 'sort=near');
    expect(all.listings.slice(0, 2).map((l: { near: string }) => l.near)).toEqual(['village', 'district']);
    expect(await order('sort=near')).toEqual([village.id, district.id, far.id]);
    expect(await order('sort=cheap')).toEqual([district.id, far.id, village.id]);
    expect(await order('sort=costly')).toEqual([village.id, far.id, district.id]);
    expect(await order('my_district=true')).toEqual([village.id, district.id]);
    expect(await order('q=kutch')).toEqual([far.id]);
    expect(await order('q=%25')).toEqual([]); // a percent sign is a letter, not "everything"
    expect(await order('max_price=25000')).toEqual([district.id]);
    expect(await order('species=goat')).toEqual([]);
    expect(await order('breeds=Gir,Sahiwal&min_milk=11&pregnant=false')).toHaveLength(3);
    expect(await order('verified=true')).toEqual([]);
  });

  it('lets buyers see the photos and parts of the video, but only while it is listed', async () => {
    const s = await seller({ days: 0 });
    const buyer = await newFarm('Naresh');
    const get = (url: string, more = {}) =>
      app.inject({ method: 'GET', url: `/media/${url.slice(6)}`, headers: { ...buyer.headers, ...more } });
    expect((await get(s.photos[0]!)).statusCode).toBe(403);
    await s.post({ video: s.video });
    expect((await get(s.photos[0]!)).rawPayload.equals(JPG)).toBe(true);
    const part = await get(s.video, { range: 'bytes=4-11' });
    expect([part.statusCode, part.body, part.headers['content-range']]).toEqual([206, 'ftypisom', `bytes 4-11/${MP4.length}`]);
    await call(s, 'POST', `/mandi/listings/${s.id}/status`, { status: 'removed' });
    expect((await get(s.photos[0]!)).statusCode).toBe(403);
    // Being able to look never means being able to replace it.
    const put = await app.inject({ method: 'PUT', url: `/media/${s.photos[0]!.slice(6)}`, headers: { ...buyer.headers, 'content-type': 'image/jpeg' }, payload: JPG });
    expect(put.statusCode).toBe(403);
  });
});

describe('the tick', () => {
  it('is given only when the synced records allow it', async () => {
    const buyer = await newFarm('Naresh');
    const good = await seller();
    const res = await good.verified();
    expect(res.body.listing).toMatchObject({ listing_type: 'verified', milk_per_day: 10, proof: { average: 10, vaccinations: ['FMD'] } });
    expect(await seen(buyer, good.id, 'verified=true')).toMatchObject({ listing_type: 'verified' });
    expect((await detail(buyer, good.id)).body.listing.proof.daily).toHaveLength(30);

    const short = await seller({ days: 20 });
    expect((await short.verified()).body).toMatchObject({ error: 'not_ready', check: { days: 20, milkOk: false } });
    const filledIn = await seller({ late: 5 });
    expect((await filledIn.verified()).body).toMatchObject({ error: 'not_ready', check: { days: 0 } });
    const noRecords = await seller({ records: false });
    expect((await noRecords.verified()).body).toMatchObject({ error: 'not_ready', check: { vaccineOk: false, breedingOk: false } });
    expect((await (await seller()).post({ listing_type: 'verified' })).body).toMatchObject({ check: { videoOk: false } });
  });

  it('cannot be taken through sync', async () => {
    const s = await seller({ days: 0 });
    await s.post();
    const res = await call(s, 'POST', '/sync/push', {
      changes: { listings: [{ id: s.id, farm_id: s.farm, species: 'cow', price: 1, listing_type: 'verified', updated_at: new Date().toISOString() }] },
    });
    expect(res.body.rejected).toMatchObject([{ table: 'listings', reason: 'unknown_table' }]);
    expect((await detail(s, s.id)).body.listing).toMatchObject({ listing_type: 'general', price: 60000 });
  });

  it('upgrades a general listing later', async () => {
    const s = await seller();
    await s.post();
    expect((await s.verified()).body.listing).toMatchObject({ id: s.id, listing_type: 'verified' });
    const back = await s.post();
    expect(back.body.listing).toMatchObject({ listing_type: 'general', proof: null, milk_per_day: 12 });
  });

  it('goes when the diary stops and comes back when it is kept again', async () => {
    const buyer = await newFarm('Naresh');
    const s = await seller();
    await s.verified();
    // Three days of the diary are deleted.
    const rows = await db.select().from(schema.milkEntries).where(eq(schema.milkEntries.animal_id, s.animal));
    const last = rows.filter(r => r.date >= addDays(today, -3));
    const gone = { deleted_at: new Date().toISOString() };
    const wire = last.map(({ seq: _s, ...r }) => ({ ...r, updated_at: new Date().toISOString() }));
    await push(s, { milk_entries: wire.map(r => ({ ...r, ...gone })) });
    expect(await seen(buyer, s.id)).toMatchObject({ listing_type: 'general' });
    expect(await seen(buyer, s.id, 'verified=true')).toBeUndefined();
    expect((await detail(buyer, s.id)).body.listing.proof).toBeNull();
    expect((await call(s, 'GET', '/mandi/mine')).body.listings[0]).toMatchObject({ asked_type: 'verified', tick_lost: 'tracking' });
    await push(s, { milk_entries: wire.map(r => ({ ...r, deleted_at: null, updated_at: new Date().toISOString() })) });
    expect(await seen(buyer, s.id)).toMatchObject({ listing_type: 'verified' });
  });

  it('also goes when the phone sends nothing at all any more', async () => {
    const buyer = await newFarm('Naresh');
    const s = await seller();
    await s.verified();
    // As if three days had passed: everything in the diary is three days older.
    await pg.query(`update milk_entries set date = date - 3, created_at = created_at - interval '3 days' where animal_id = $1`, [s.animal]);
    expect(await seen(buyer, s.id)).toMatchObject({ listing_type: 'verified' }); // checked once a day
    await db.update(schema.listings).set({ checked_on: addDays(today, -1) }).where(eq(schema.listings.id, s.id));
    expect(await seen(buyer, s.id)).toMatchObject({ listing_type: 'general' });
  });

  it('goes after three different people report it, and five hide it, also after posting again', async () => {
    const s = await seller();
    await s.verified();
    const people = await Promise.all([1, 2, 3, 4, 5].map(i => newFarm(`P${i}`)));
    const report = (who: Who) => call(who, 'POST', `/mandi/listings/${s.id}/report`, { reason: 'notReal' });
    expect((await report(s)).status).toBe(403);
    for (let i = 0; i < 4; i++) await report(people[0]!); // one person counts once
    await report(people[1]!);
    expect(await seen(people[4]!, s.id)).toMatchObject({ listing_type: 'verified' });
    expect((await detail(people[0]!, s.id)).body.listing.reported).toBe(true);
    await report(people[2]!);
    expect(await seen(people[4]!, s.id)).toMatchObject({ listing_type: 'general' });
    expect((await s.verified()).body.error).toBe('reported');
    await report(people[3]!);
    await report(people[4]!);
    expect(await seen(people[4]!, s.id)).toBeUndefined();
    expect((await detail(people[4]!, s.id)).status).toBe(404);
    expect((await call(s, 'GET', '/mandi/mine')).body.listings[0]).toMatchObject({ hidden: true, tick_lost: 'reports' });

    await call(s, 'POST', `/mandi/listings/${s.id}/status`, { status: 'removed' });
    const again = randomUUID();
    expect((await s.post({}, again)).body.listing.hidden).toBe(true);
    expect(await seen(people[0]!, again)).toBeUndefined();
  });
});

describe('ending a listing', () => {
  it('closes by itself when the animal is sold, dead or deleted on the farm', async () => {
    const buyer = await newFarm('Naresh');
    for (const [change, status] of [
      [{ status: 'sold' }, 'sold'],
      [{ status: 'dead' }, 'removed'],
      [{ status: 'milking', deleted_at: new Date().toISOString() }, 'removed'],
    ] as const) {
      const s = await seller({ days: 0 });
      await s.post();
      await push(s, { animals: [{ id: s.animal, species: 'cow', ...change }] });
      expect(await seen(buyer, s.id)).toBeUndefined();
      expect((await call(s, 'GET', '/mandi/mine')).body.listings[0].status).toBe(status);
      expect((await call(s, 'POST', `/mandi/listings/${s.id}/status`, { status: 'active' })).body.error).toBe('animal_not_found');
    }
  });

  it('can be taken down and posted again', async () => {
    const buyer = await newFarm('Naresh');
    const s = await seller({ days: 0 });
    await s.post();
    const set = (status: string) => call(s, 'POST', `/mandi/listings/${s.id}/status`, { status });
    await set('removed');
    expect((await detail(buyer, s.id)).status).toBe(404);
    expect((await s.post()).body.error).toBe('not_active');
    expect((await set('active')).status).toBe(200);
    expect(await seen(buyer, s.id)).toBeDefined();
  });
});

describe('chat', () => {
  it('goes both ways, counts what is new and never doubles', async () => {
    const s = await seller({ days: 0 });
    await s.post();
    const buyer = await newFarm('Naresh');
    const stranger = await newFarm('Someone');
    const first = randomUUID();
    const { chat_id } = (await ask(buyer, s.id, 'Is it available?', first)).body;
    expect((await ask(buyer, s.id, 'Is it available?', first)).body.chat_id).toBe(chat_id);
    expect((await ask(s, s.id)).body.error).toBe('own_listing');

    const chats = async (who: Who) => (await call(who, 'GET', '/mandi/chats')).body.chats;
    expect(await chats(s)).toMatchObject([{ id: chat_id, as: 'seller', person_name: 'Naresh', unread: 1, last: 'Is it available?' }]);
    expect(await chats(buyer)).toMatchObject([{ as: 'buyer', person_name: 'Harpal', unread: 0 }]);
    expect((await call(s, 'GET', `/mandi/chats/${chat_id}`)).body.messages).toMatchObject([{ mine: false }]);
    expect((await chats(s))[0].unread).toBe(0);
    await call(s, 'POST', `/mandi/chats/${chat_id}/messages`, { id: randomUUID(), text: 'Yes' });
    expect((await chats(buyer))[0]).toMatchObject({ unread: 1, last: 'Yes' });
    expect((await call(buyer, 'GET', `/mandi/chats/${chat_id}`)).body.messages.map((m: { mine: boolean }) => m.mine)).toEqual([false, true]);
    expect((await detail(buyer, s.id)).body.listing.chat_id).toBe(chat_id);

    expect((await call(stranger, 'GET', `/mandi/chats/${chat_id}`)).status).toBe(404);
    expect((await call(stranger, 'POST', `/mandi/chats/${chat_id}/messages`, { id: randomUUID(), text: 'x' })).status).toBe(404);
    expect((await ask(buyer, s.id, '   ')).status).toBe(400);
    expect(await chats(stranger)).toEqual([]);
  });

  it('stops floods and new chats about closed listings', async () => {
    const s = await seller({ days: 0 });
    await s.post();
    const buyer = await newFarm('Naresh');
    const late = await newFarm('Late');
    const codes: number[] = [];
    for (let i = 0; i < 31; i++) codes.push((await ask(buyer, s.id, `m${i}`)).status);
    expect(codes.filter(c => c === 201)).toHaveLength(30);
    expect(codes.at(-1)).toBe(429);
    await call(s, 'POST', `/mandi/listings/${s.id}/status`, { status: 'removed' });
    expect((await ask(late, s.id)).body.error).toBe('not_active');
  });
});

describe('handing over the record', () => {
  it('gives the buyer the health and breeding history, without private parts', async () => {
    const s = await seller();
    await s.verified();
    const buyer = await newFarm('Naresh');
    const stranger = await newFarm('Someone');
    const { chat_id } = (await ask(buyer, s.id)).body;
    const other = await seller({ days: 0 });
    await other.post();
    const wrong = (await ask(buyer, other.id)).body.chat_id;
    const sold = (chat: string | null) => call(s, 'POST', `/mandi/listings/${s.id}/sold`, { price: 55000, chat_id: chat });
    expect((await sold(wrong)).body.error).toBe('invalid_buyer');
    expect((await sold(chat_id)).status).toBe(200);
    expect((await sold(chat_id)).status).toBe(200);

    const offers = (await call(buyer, 'GET', '/mandi/chats')).body.offers;
    expect(offers).toMatchObject([{ price: 55000, seller_name: 'Harpal', listing: { id: s.id, status: 'sold' } }]);
    const accept = (who: Who) => call(who, 'POST', `/mandi/transfers/${offers[0].id}/accept`);
    expect((await accept(stranger)).status).toBe(404);
    expect((await accept(s)).status).toBe(404);
    const { record } = (await accept(buyer)).body;
    expect(record).toMatchObject({
      price: 55000,
      animal: { species: 'cow', name: 'Gauri', breed: 'Sahiwal', status: 'milking', photo_url: s.photos[0] },
      breeding: [{ type: 'calving' }],
      health: [{ name: 'FMD' }],
    });
    expect(JSON.stringify(record)).not.toMatch(/cost|Dr X|litres/);
    expect((await accept(buyer)).body.record).toEqual(record); // a lost answer can be asked for again
    expect((await call(buyer, 'GET', '/mandi/chats')).body.offers).toEqual([]);
    // Once handed over it cannot be offered to somebody else or sold again.
    expect((await call(s, 'POST', `/mandi/listings/${s.id}/status`, { status: 'active' })).body.error).toBe('already_transferred');
    // The buyer still sees the listing and its photos.
    expect((await detail(buyer, s.id)).body.listing).toMatchObject({ status: 'sold', proof: { average: 10 } });
    expect((await detail(stranger, s.id)).status).toBe(404);
  });

  it('can be refused, and is withdrawn when the sale falls through', async () => {
    const s = await seller({ days: 0 });
    await s.post();
    const buyer = await newFarm('Naresh');
    const { chat_id } = (await ask(buyer, s.id)).body;
    const offers = async () => (await call(buyer, 'GET', '/mandi/chats')).body.offers;
    const sell = () => call(s, 'POST', `/mandi/listings/${s.id}/sold`, { price: 1000, chat_id });
    await sell();
    const [offer] = await offers();
    await call(buyer, 'POST', `/mandi/transfers/${offer.id}/decline`);
    expect(await offers()).toEqual([]);
    expect((await call(buyer, 'POST', `/mandi/transfers/${offer.id}/accept`)).status).toBe(404);
    await sell();
    expect(await offers()).toHaveLength(1);
    await call(s, 'POST', `/mandi/listings/${s.id}/status`, { status: 'active' });
    expect(await offers()).toEqual([]);
  });
});
