/** npm run reports: the newest crashes and what was used in the last 30 days. */
import { desc, gte, sql } from 'drizzle-orm';
import { createDb } from './db/client.js';
import { appErrors, appUsage } from './db/schema.js';
import { loadEnv } from './env.js';

const db = createDb(loadEnv().DATABASE_URL);
const since = new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10);
const total = sql<number>`sum(${appUsage.count})::int`;
const usage = await db.select({ name: appUsage.name, count: total }).from(appUsage).where(gte(appUsage.day, since)).groupBy(appUsage.name).orderBy(desc(total));
const errors = await db.select().from(appErrors).orderBy(desc(appErrors.last_seen)).limit(20);

console.log(`Used since ${since} ("open" = phones that opened the app, once a day each)`);
console.table(usage);
console.log('Newest errors');
for (const e of errors) {
  console.log(`\n${e.count}x  ${e.fatal ? 'CRASH' : 'error'}  v${e.version}  ${e.page}  last ${e.last_seen.toISOString()}\n${e.message}\n${e.stack.split('\n').slice(0, 5).join('\n')}`);
}
