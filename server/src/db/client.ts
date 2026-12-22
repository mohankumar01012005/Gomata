import { neon } from '@neondatabase/serverless';
import { sql } from 'drizzle-orm';
import { drizzle, type NeonHttpDatabase } from 'drizzle-orm/neon-http';
import * as schema from './schema.js';

export type Db = NeonHttpDatabase<typeof schema>;

/** Neon over HTTP: stateless, no pool to manage, works well for an API like this. */
export function createDb(databaseUrl: string): Db {
  if (!databaseUrl) {
    throw new Error('DATABASE_URL is empty. Paste your Neon connection string into server/.env');
  }
  return drizzle(neon(databaseUrl), { schema });
}

export async function pingDb(db: Db): Promise<void> {
  await db.execute(sql`select 1`);
}
