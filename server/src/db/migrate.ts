/** Applies SQL migrations from ./drizzle to Neon (over HTTP). Run: npm run db:migrate */
import { migrate } from 'drizzle-orm/neon-http/migrator';
import { createDb } from './client.js';

const db = createDb(process.env.DATABASE_URL ?? '');
console.log('Running migrations…');
await migrate(db, { migrationsFolder: './drizzle' });
console.log('Migrations applied.');
