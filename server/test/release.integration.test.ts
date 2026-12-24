/** What a published app needs: deleting an account, crash reports, login codes, public pages. */
import { randomUUID } from 'node:crypto';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as schema from '../src/db/schema.js';
import { loadEnv } from '../src/env.js';
import { diskStorage } from '../src/media/storage.js';
import { withoutPersonal } from '../src/routes/reports.js';
import { testServer } from './testServer.js';

const dir = mkdtempSync(join(tmpdir(), 'gomata-release-'));
const { pg, db, start } = testServer();
const sendCode = vi.fn(async (_phone: string, _code: string) => {});
const env = loadEnv({ NODE_ENV: 'test', JWT_SECRET: 'x'.repeat(40), CONTACT_EMAIL: 'help@example.com' });
let app: Awaited<ReturnType<typeof start>>;
beforeAll(async () => {
  app = await start({ media: diskStorage(dir), sms: { sendCode }, env });
}, 60_000);
afterAll(async () => {
  await app?.close();
  await pg.close();
  rmSync(dir, { recursive: true, force: true });
});

const PASSWORD = 'gaushala-2026';
type Method = 'GET' | 'POST' | 'PUT';
const call = async (token: string | null, method: Method, url: string, payload?: object | Buffer, type?: string) => {
  const headers = { ...(token && { authorization: `Bearer ${token}` }), ...(type && { 'content-type': type }) };
  const res = await app.inject({ method, url, headers, ...(payload && { payload }) });
  return { status: res.statusCode, body: res.json() };
};
let n = 0;
const signUp = async (name: string) => {
  const email = `r${++n}@example.com`;
  const { body } = await call(null, 'POST', '/auth/register', { name, email, password: PASSWORD });
  return { email, token: body.token as string, user: body.user.id as string, farm: body.farm.id as string };
};
const animal = (farm: string, id = randomUUID()) => ({
  farm_id: farm,
  changes: { animals: [{ id, farm_id: farm, species: 'cow', name: 'Gauri', updated_at: new Date().toISOString() }] },
});
const rowsOf = async (table: 'animals' | 'farm_members' | 'listings', farm: string) =>
  (await pg.query(`select * from ${table} where farm_id = $1`, [farm])).rows.length;

describe('deleting an account', () => {
  it('removes the person, the farm, its records, photos and listings, and nobody else', async () => {
    const me = await signUp('Ramesh');
    const other = await signUp('Other');
    const id = randomUUID();
    await call(me.token, 'POST', '/sync/push', animal(me.farm, id));
    await call(other.token, 'POST', '/sync/push', animal(other.farm));
    const photo = `${me.farm}/${randomUUID()}.jpg`;
    const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 5, 6, 7, 8]);
    expect((await call(me.token, 'PUT', `/media/${photo}`, jpg, 'image/jpeg')).status).toBe(201);
    await db.insert(schema.listings).values({
      id: randomUUID(), farm_id: me.farm, animal_id: id, seller_id: me.user, type: 'general', species: 'cow', price: '1000', status: 'active',
    } as never);
    expect(existsSync(join(dir, photo))).toBe(true);

    expect(await call(me.token, 'POST', '/auth/delete-account', { password: 'not-this-one' })).toEqual({
      status: 403, body: { error: 'wrong_password' },
    });
    expect(await rowsOf('animals', me.farm)).toBe(1);
    expect((await call(me.token, 'POST', '/auth/delete-account', { password: PASSWORD })).status).toBe(200);

    for (const table of ['animals', 'farm_members', 'listings'] as const) expect(await rowsOf(table, me.farm)).toBe(0);
    expect(await db.select().from(schema.users).where(eq(schema.users.id, me.user))).toEqual([]);
    expect(existsSync(join(dir, me.farm))).toBe(false);
    expect(await rowsOf('animals', other.farm)).toBe(1);

    // The old login is worth nothing, and the email is free again.
    expect((await call(me.token, 'GET', '/auth/me')).status).toBe(401);
    expect((await call(me.token, 'POST', '/sync/push', animal(me.farm))).body.rejected).toMatchObject([{ reason: 'farm_forbidden' }]);
    expect((await call(null, 'POST', '/auth/login', { email: me.email, password: PASSWORD })).status).toBe(401);
    expect((await call(null, 'POST', '/auth/register', { name: 'R', email: me.email, password: PASSWORD })).status).toBeLessThan(300);
  });

  it('keeps the family farm when a member goes, and frees the member when the owner goes', async () => {
    const owner = await signUp('Owner');
    const code = async (phone: string) =>
      (await call(owner.token, 'POST', '/farm/invites', { name: 'M', phone })).body.invite.code as string;
    const [a, b] = [await signUp('A'), await signUp('B')];
    expect((await call(a.token, 'POST', '/farm/join', { code: await code('9876543210') })).status).toBe(200);
    expect((await call(b.token, 'POST', '/farm/join', { code: await code('9876543211') })).status).toBe(200);
    expect((await call(a.token, 'POST', '/sync/push', animal(owner.farm))).body).toMatchObject({ ok: true });

    expect((await call(a.token, 'POST', '/auth/delete-account', { password: PASSWORD })).status).toBe(200);
    expect(await rowsOf('animals', owner.farm)).toBe(1);
    expect((await call(owner.token, 'GET', '/farm')).body.members).toHaveLength(2);

    expect((await call(owner.token, 'POST', '/auth/delete-account', { password: PASSWORD })).status).toBe(200);
    expect((await call(b.token, 'GET', '/auth/me')).body.farm).toMatchObject({ id: b.farm, role: 'owner' });
  });

  it('cannot be tried without login or with endless passwords', async () => {
    expect((await call(null, 'POST', '/auth/delete-account', { password: PASSWORD })).status).toBe(401);
    const me = await signUp('Guess');
    for (let i = 0; i < 10; i++) await call(me.token, 'POST', '/auth/delete-account', { password: `wrong-${i}` });
    expect((await call(me.token, 'POST', '/auth/delete-account', { password: PASSWORD })).status).toBe(429);
  });
});

describe('reports', () => {
  const error = { message: 'TypeError: x', stack: 'TypeError: x\nsecret words\n    at a\n    at b', page: 'Khata', fatal: true };
  const report = { version: '1.0.0', usage: [{ day: '2026-12-24', name: 'Khata', count: 3 }], errors: [error] };

  it('adds up counts, counts the same mistake once, and needs no login', async () => {
    expect((await call(null, 'POST', '/reports', report)).status).toBe(200);
    expect((await call(null, 'POST', '/reports', report)).status).toBe(200);
    expect(await db.select().from(schema.appUsage)).toEqual([{ day: '2026-12-24', name: 'Khata', version: '1.0.0', count: 6 }]);
    expect(await db.select().from(schema.appErrors)).toMatchObject([
      { message: 'TypeError: x', stack: '    at a\n    at b', count: 2, page: 'Khata' },
    ]);
  });

  it('takes out numbers and email addresses', async () => {
    expect(withoutPersonal('a "ramesh@example.com" +91 98765 43210 9876-543-210 line 1234')).toBe(
      'a "<email>" +<number> line 1234',
    );
  });

  it('never keeps the values of a database error', () => {
    expect(withoutPersonal('Failed query: insert into kv values (?)\nparams: Ramesh,token')).toBe('Failed query: insert into kv values (?)');
    expect(withoutPersonal('Failed query: x params: Ramesh')).not.toContain('Ramesh');
  });

  it('refuses odd content and floods', async () => {
    expect((await call(null, 'POST', '/reports', { ...report, usage: [{ day: 'x', name: 'Khata', count: 1 }] })).status).toBe(400);
    expect((await call(null, 'POST', '/reports', { ...report, usage: [{ day: '2026-12-24', name: '<b>', count: 1 }] })).status).toBe(400);
    let status = 0;
    for (let i = 0; i < 70 && status !== 429; i++) status = (await call(null, 'POST', '/reports', { ...report, usage: [], errors: [] })).status;
    expect(status).toBe(429);
  });
});

describe('login codes by SMS', () => {
  const phone = '9876500001';
  it('sends a secret code that works once, and not too often', async () => {
    expect((await call(null, 'POST', '/auth/request-otp', { phone })).body).not.toHaveProperty('otp');
    const [to, code] = sendCode.mock.lastCall!;
    expect(to).toBe('+919876500001');
    expect(code).toMatch(/^\d{6}$/);
    expect((await call(null, 'POST', '/auth/request-otp', { phone })).status).toBe(429);
    expect(sendCode).toHaveBeenCalledTimes(1);
    const wrong = code === '000000' ? '000001' : '000000';
    expect((await call(null, 'POST', '/auth/verify-otp', { phone, otp: wrong })).body.error).toBe('otp_invalid');
    expect((await call(null, 'POST', '/auth/verify-otp', { phone, otp: code })).body.user.phone).toBe('+919876500001');
    expect((await call(null, 'POST', '/auth/verify-otp', { phone, otp: code })).body.error).toBe('otp_expired');
  });

  it('says so when the SMS company does not answer', async () => {
    sendCode.mockRejectedValueOnce(new Error('down'));
    expect((await call(null, 'POST', '/auth/request-otp', { phone: '9876500002' })).status).toBe(502);
  });
});

it('shows the privacy policy and how to delete an account', async () => {
  for (const [url, words] of [['/privacy', 'What we keep'], ['/delete-account', 'What is deleted']] as const) {
    const res = await app.inject({ method: 'GET', url });
    expect(res.headers['content-type']).toContain('text/html');
    expect(res.body).toContain(words);
    expect(res.body).toContain('help@example.com');
  }
});
