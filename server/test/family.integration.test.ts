/** People, roles, login and photos on a real Postgres. */
import { randomUUID } from 'node:crypto';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as schema from '../src/db/schema.js';
import { diskStorage } from '../src/media/storage.js';
import { testServer } from './testServer.js';

const { db, pg, start, newFarm } = testServer();
const dir = mkdtempSync(join(tmpdir(), 'gomata-media-'));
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

const call = async (who: Who, method: 'GET' | 'POST' | 'PATCH' | 'DELETE', url: string, payload?: object) => {
  const res = await app.inject({ method, url, headers: who.headers, ...(payload && { payload }) });
  return { status: res.statusCode, body: res.json() };
};
const invite = async (owner: Who, phone = '9876543210') =>
  (await call(owner, 'POST', '/farm/invites', { name: 'Savita', phone })).body.invite as { id: string; code: string };
const family = async () => {
  const owner = await newFarm('Ramesh');
  const member = await newFarm('Savita');
  const { code } = await invite(owner);
  expect((await call(member, 'POST', '/farm/join', { code })).status).toBe(200);
  return { owner, member };
};
const cow = (farm: string, name: string) => ({
  changes: { animals: [{ id: randomUUID(), farm_id: farm, species: 'cow', name, updated_at: new Date().toISOString() }] },
});

describe('inviting family', () => {
  it('joins with the code, however it is typed, and shares the farm', async () => {
    const owner = await newFarm('Ramesh');
    const member = await newFarm('Savita');
    const { code } = await invite(owner);
    expect((await call(owner, 'GET', '/farm')).body.invites).toMatchObject([{ phone: '+919876543210', code }]);

    const typed = ` ${code.slice(0, 4).toLowerCase()}-${code.slice(4)} `;
    const joined = await call(member, 'POST', '/farm/join', { code: typed });
    expect(joined.body.farm).toMatchObject({ id: owner.farm, role: 'member' });
    expect((await call(member, 'GET', '/auth/me')).body.farm).toMatchObject({ id: owner.farm, role: 'member' });

    // What one writes, the other sees.
    expect((await call(member, 'POST', '/sync/push', cow(owner.farm, 'Gauri'))).body.ok).toBe(true);
    const seen = await call(owner, 'GET', `/sync/pull?farm_id=${owner.farm}`);
    expect(seen.body.changes.animals[0].name).toBe('Gauri');

    const farm = (await call(owner, 'GET', '/farm')).body;
    expect(farm.members).toMatchObject([
      { name: 'Ramesh', role: 'owner', you: true },
      { name: 'Savita', role: 'member', you: false },
    ]);
    expect(farm.invites).toEqual([]);
  });

  it('lets a code in only once, even when two people use it at the same moment', async () => {
    const owner = await newFarm('O');
    const [a, b] = [await newFarm('A'), await newFarm('B')];
    const { code } = await invite(owner);
    const both = await Promise.all([a, b].map(p => call(p, 'POST', '/farm/join', { code })));
    expect(both.map(r => r.status).sort()).toEqual([200, 400]);
    expect((await call(owner, 'GET', '/farm')).body.members).toHaveLength(2);
  });

  it('refuses codes that are old, taken back, replaced or guessed', async () => {
    const owner = await newFarm('O');
    const guest = await newFarm('G');
    const tryCode = async (code: string) => (await call(guest, 'POST', '/farm/join', { code })).status;

    const old = await invite(owner);
    await db.update(schema.farmInvites).set({ expires_at: new Date(0) }).where(eq(schema.farmInvites.id, old.id));
    expect(await tryCode(old.code)).toBe(400);

    const back = await invite(owner);
    await call(owner, 'DELETE', `/farm/invites/${back.id}`);
    expect(await tryCode(back.code)).toBe(400);

    const first = await invite(owner);
    const second = await invite(owner); // same number again
    expect(await tryCode(first.code)).toBe(400);

    for (let i = 0; i < 7; i++) await tryCode('AAAAAAAA');
    expect(await tryCode(second.code)).toBe(429); // too many wrong tries
  });
});

describe('owner and member', () => {
  it('keeps people and farm details in the hands of the owner', async () => {
    const { owner, member } = await family();
    const details = { name: 'Gomata Dairy', village: 'Rampur', district: null, phone: '+919876543210', upi_id: 'ramesh@upi' };
    expect((await call(member, 'PATCH', '/farm', details)).status).toBe(403);
    expect((await call(member, 'POST', '/farm/invites', { name: 'X', phone: '9876543211' })).status).toBe(403);
    expect((await call(member, 'DELETE', `/farm/members/${owner.user}`)).status).toBe(403);
    expect((await call(member, 'GET', '/farm')).body.invites).toEqual([]);

    expect((await call(owner, 'PATCH', '/farm', details)).status).toBe(200);
    expect((await call(member, 'GET', '/auth/me')).body.farm).toMatchObject({ village: 'Rampur', upi_id: 'ramesh@upi' });
    expect((await call(owner, 'DELETE', `/farm/members/${owner.user}`)).status).toBe(400); // a farm needs its owner
  });

  it('locks a removed member out at once, gives back their own farm, and lets them return', async () => {
    const { owner, member } = await family();
    await call(owner, 'DELETE', `/farm/members/${member.user}`);
    expect((await call(member, 'GET', `/sync/pull?farm_id=${owner.farm}`)).status).toBe(403);
    expect((await call(member, 'POST', '/sync/push', cow(owner.farm, 'X'))).body.rejected[0].reason).toBe('farm_forbidden');
    expect((await call(member, 'GET', '/auth/me')).body.farm).toMatchObject({ id: member.farm, role: 'owner' });

    const { code } = await invite(owner);
    expect((await call(member, 'POST', '/farm/join', { code })).body.farm).toMatchObject({ id: owner.farm, role: 'member' });
  });

  it('lets a member leave by themselves', async () => {
    const { owner, member } = await family();
    const left = await call(member, 'DELETE', `/farm/members/${member.user}`);
    expect(left.body.farm).toMatchObject({ id: member.farm, role: 'owner' });
    expect((await call(owner, 'GET', '/farm')).body.members).toHaveLength(1);
  });
});

describe('login', () => {
  const account = { name: 'Asha', email: 'asha@example.com', password: 'gaushala-2026' };
  it('signs up, logs in and says who you are', async () => {
    const up = await app.inject({ method: 'POST', url: '/auth/register', payload: account });
    expect(up.statusCode).toBe(201);
    expect(up.body).not.toContain('password');
    const again = await app.inject({ method: 'POST', url: '/auth/register', payload: account });
    expect(again.json().error).toBe('email_taken');
    const wrong = await app.inject({ method: 'POST', url: '/auth/login', payload: { ...account, password: 'nope-nope' } });
    expect(wrong.statusCode).toBe(401);
    const inn = (await app.inject({ method: 'POST', url: '/auth/login', payload: account })).json();
    expect(inn.farm).toMatchObject({ role: 'owner', village: null });

    const me = await app.inject({ url: '/auth/me', headers: { authorization: `Bearer ${inn.token}` } });
    expect(me.json()).toMatchObject({ user: { name: 'Asha', farm_id: inn.farm.id } });
    expect(me.json().token).toBeUndefined(); // still fresh
  });
  it('renews an older login pass, and refuses a missing one', async () => {
    const f = await newFarm('Old');
    const iat = Math.floor(Date.now() / 1000) - 3 * 86_400;
    const token = app.jwt.sign({ sub: f.user, iat } as never);
    const me = await app.inject({ url: '/auth/me', headers: { authorization: `Bearer ${token}` } });
    expect(me.json().token).toEqual(expect.any(String));
    for (const url of ['/auth/me', '/farm', `/media/${f.farm}/${randomUUID()}.jpg`]) {
      expect((await app.inject({ url })).statusCode).toBe(401);
    }
  });
});

describe('photos and videos', () => {
  const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(5000, 7)]);
  const put = (who: Who, key: string, payload: Buffer, type = 'image/jpeg') =>
    app.inject({ method: 'PUT', url: `/media/${key}`, headers: { ...who.headers, 'content-type': type }, payload });

  it('shares a photo with the family and nobody else', async () => {
    const { owner, member } = await family();
    const stranger = await newFarm('S');
    const key = `${owner.farm}/${randomUUID()}.jpg`;
    expect((await put(member, key, JPG)).json()).toEqual({ key });
    expect((await put(member, key, JPG)).statusCode).toBe(201); // sent twice is fine
    const got = await app.inject({ url: `/media/${key}`, headers: owner.headers });
    expect(got.headers['content-type']).toBe('image/jpeg');
    expect(got.rawPayload.equals(JPG)).toBe(true);
    expect((await app.inject({ url: `/media/${key}`, headers: stranger.headers })).statusCode).toBe(403);
    expect((await put(stranger, key, JPG)).statusCode).toBe(403);
  });

  it('takes a video', async () => {
    const f = await newFarm('V');
    const mp4 = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypmp42'), Buffer.alloc(9 * 1024 * 1024)]);
    expect((await put(f, `${f.farm}/${randomUUID()}.mp4`, mp4, 'video/mp4')).statusCode).toBe(201);
  });

  it('refuses other files, big photos and strange names, and leaves nothing behind', async () => {
    const f = await newFarm('X');
    const id = randomUUID();
    expect((await put(f, `${f.farm}/${id}.jpg`, Buffer.from('<html><script>alert(1)</script>'))).statusCode).toBe(415);
    expect((await put(f, `${f.farm}/${id}.jpg`, Buffer.alloc(0))).statusCode).toBe(415);
    expect((await put(f, `${f.farm}/${id}.jpg`, Buffer.concat([JPG, Buffer.alloc(9 * 1024 * 1024)]))).statusCode).toBe(413);
    for (const name of ['a.jpg', `${id}.exe`, '..%2F..%2F.env']) {
      expect((await put(f, `${f.farm}/${name}`, JPG)).statusCode).toBe(400);
    }
    expect((await app.inject({ url: `/media/${f.farm}/${id}.jpg`, headers: f.headers })).statusCode).toBe(404);
    expect(readdirSync(join(dir, f.farm))).toEqual([]);
  });
});
