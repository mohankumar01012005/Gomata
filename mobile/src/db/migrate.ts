/**
 * Applies drizzle-kit SQLite migrations (src/db/migrations) on app start.
 * Each migration runs in one transaction and is recorded in __drizzle_migrations.
 */
import { getRawDb } from './client';
import bundled from './migrations/migrations';

export async function runMigrations(): Promise<void> {
  const conn = getRawDb();
  await conn.execute(
    `CREATE TABLE IF NOT EXISTS __drizzle_migrations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tag TEXT NOT NULL UNIQUE,
      created_at INTEGER NOT NULL
    )`,
  );
  const done = await conn.execute('SELECT tag FROM __drizzle_migrations');
  const applied = new Set(done.rows.map(r => String(r.tag)));

  const entries = [...bundled.journal.entries].sort((a, b) => a.idx - b.idx);
  for (const entry of entries) {
    if (applied.has(entry.tag)) continue;
    const key = `m${String(entry.idx).padStart(4, '0')}`;
    const sql = bundled.migrations[key];
    if (!sql) throw new Error(`Migration ${entry.tag} (${key}) is missing from migrations.js`);

    const statements = sql
      .split('--> statement-breakpoint')
      .map(s => s.trim())
      .filter(Boolean);

    await conn.transaction(async tx => {
      for (const stmt of statements) {
        await tx.execute(stmt);
      }
      await tx.execute('INSERT INTO __drizzle_migrations (tag, created_at) VALUES (?, ?)', [
        entry.tag,
        Date.now(),
      ]);
    });
  }
}
