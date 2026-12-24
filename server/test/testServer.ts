/** The whole server on a real Postgres (PGlite, in memory), built from our migrations. */
import { randomUUID } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { buildApp, type BuildAppOptions } from '../src/app.js';
import type { Db } from '../src/db/client.js';
import * as schema from '../src/db/schema.js';
import { loadEnv } from '../src/env.js';

const env = loadEnv({ NODE_ENV: 'test', JWT_SECRET: 'test-secret-test-secret-test-secret-1234' });

export function testServer() {
  const pg = new PGlite();
  const plain = drizzle(pg, { schema });
  let turn: Promise<unknown> = Promise.resolve();
  /** Neon runs a batch as one transaction; do the same here. */
  const batch = (queries: PromiseLike<unknown>[]) => {
    const job = turn.then(async () => {
      await pg.exec('begin');
      try {
        const out: unknown[] = [];
        for (const q of queries) out.push(await q);
        await pg.exec('commit');
        return out;
      } catch (err) {
        await pg.exec('rollback');
        throw err;
      }
    });
    turn = job.catch(() => {});
    return job;
  };
  const db = Object.assign(plain, { batch }) as typeof plain;
  let app: Awaited<ReturnType<typeof buildApp>>;

  return {
    pg,
    db,
    async start(options: Partial<BuildAppOptions> = {}) {
      await migrate(plain, { migrationsFolder: './drizzle' });
      app = await buildApp({ env, db: db as unknown as Db, logger: false, ...options });
      await app.ready();
      return app;
    },
    async newFarm(name: string) {
      const user = randomUUID();
      const farm = randomUUID();
      await db.insert(schema.users).values({ id: user, name });
      await db.insert(schema.farms).values({ id: farm, farm_id: farm, name, owner_id: user });
      await db.insert(schema.farmMembers).values({ id: randomUUID(), farm_id: farm, user_id: user, role: 'owner' });
      return { user, farm, headers: { authorization: `Bearer ${app.jwt.sign({ sub: user })}` } };
    },
  };
}
