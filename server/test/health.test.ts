import { afterEach, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { loadEnv } from '../src/env.js';

const env = loadEnv({ NODE_ENV: 'test', JWT_SECRET: 'test-secret-test-secret-test-secret-1234' });
let app: Awaited<ReturnType<typeof buildApp>> | undefined;

afterEach(async () => {
  await app?.close();
});

describe('GET /health', () => {
  it('returns ok + connected when SELECT 1 succeeds', async () => {
    let pinged = false;
    app = await buildApp({ env, db: null, logger: false, ping: async () => { pinged = true; } });
    const res = await app.inject({ method: 'GET', url: '/health' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: 'ok', db: 'connected' });
    expect(pinged).toBe(true);
  });

  it('returns 503 + disconnected when the database is unreachable', async () => {
    app = await buildApp({ env, db: null, logger: false, ping: async () => { throw new Error('down'); } });
    const res = await app.inject({ method: 'GET', url: '/health' });
    expect(res.statusCode).toBe(503);
    expect(res.json()).toEqual({ status: 'error', db: 'disconnected' });
  });
});

describe('auth stub', () => {
  it('rejects an invalid phone number', async () => {
    app = await buildApp({ env, db: null, logger: false });
    const res = await app.inject({ method: 'POST', url: '/auth/request-otp', payload: { phone: '12345' } });
    expect(res.statusCode).toBe(400);
  });

  it('accepts a valid Indian number in dev', async () => {
    app = await buildApp({ env, db: null, logger: false });
    const res = await app.inject({ method: 'POST', url: '/auth/request-otp', payload: { phone: '98765 43210' } });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ ok: true, phone: '+919876543210' });
  });

  it('protects sync endpoints', async () => {
    app = await buildApp({ env, db: null, logger: false });
    const res = await app.inject({ method: 'GET', url: '/sync/pull' });
    expect(res.statusCode).toBe(401);
  });
});
