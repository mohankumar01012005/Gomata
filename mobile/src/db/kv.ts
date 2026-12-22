import { eq } from 'drizzle-orm';
import { db } from './client';
import { kv } from './schema';

export async function kvGet(key: string): Promise<string | null> {
  const row = await db.select().from(kv).where(eq(kv.key, key)).get();
  return row?.value ?? null;
}

export async function kvSet(key: string, value: string): Promise<void> {
  await db.insert(kv).values({ key, value }).onConflictDoUpdate({ target: kv.key, set: { value } });
}

export async function kvDelete(key: string): Promise<void> {
  await db.delete(kv).where(eq(kv.key, key));
}
