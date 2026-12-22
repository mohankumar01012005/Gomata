import { afterEach, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { hashPassword, verifyPassword } from '../src/auth/password.js';
import { loadEnv } from '../src/env.js';
import { normalizeEmail } from '../src/routes/auth.js';

const env = loadEnv({ NODE_ENV: 'test', JWT_SECRET: 'test-secret-test-secret-test-secret-1234' });
let app: Awaited<ReturnType<typeof buildApp>> | undefined;

afterEach(async () => {
  await app?.close();
});

describe('password hashing', () => {
  it('verifies the right password and rejects a wrong one', async () => {
    const stored = await hashPassword('gaushala-2026');
    expect(stored.startsWith('scrypt$')).toBe(true);
    expect(stored).not.toContain('gaushala-2026');
    expect(await verifyPassword('gaushala-2026', stored)).toBe(true);
    expect(await verifyPassword('gaushala-2027', stored)).toBe(false);
  });

  it('salts every hash', async () => {
    expect(await hashPassword('same-password')).not.toBe(await hashPassword('same-password'));
  });

  it('rejects malformed stored hashes', async () => {
    expect(await verifyPassword('x', 'not-a-hash')).toBe(false);
  });
});

describe('normalizeEmail', () => {
  it('trims and lowercases', () => {
    expect(normalizeEmail('  Ramesh@Example.COM ')).toBe('ramesh@example.com');
  });
  it('rejects non-emails', () => {
    expect(normalizeEmail('ramesh')).toBeNull();
    expect(normalizeEmail('ramesh@')).toBeNull();
  });
});

describe('email auth validation', () => {
  it('rejects a bad email on register', async () => {
    app = await buildApp({ env, db: null, logger: false });
    const res = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: { email: 'nope', password: 'longenough', name: 'Ramesh' },
    });
    expect(res.statusCode).toBe(400);
    expect(res.json()).toEqual({ error: 'invalid_email' });
  });

  it('rejects a short password on register', async () => {
    app = await buildApp({ env, db: null, logger: false });
    const res = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: { email: 'ramesh@example.com', password: 'short', name: 'Ramesh' },
    });
    expect(res.statusCode).toBe(400);
    expect(res.json()).toEqual({ error: 'weak_password' });
  });

  it('rejects login without a password', async () => {
    app = await buildApp({ env, db: null, logger: false });
    const res = await app.inject({
      method: 'POST',
      url: '/auth/login',
      payload: { email: 'ramesh@example.com', password: '' },
    });
    expect(res.statusCode).toBe(400);
  });
});
