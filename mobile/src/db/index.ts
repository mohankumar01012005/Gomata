import { runMigrations } from './migrate';

export { db } from './client';

let ready: Promise<void> | null = null;

/** Open the database and apply migrations once per app launch. */
export function initDb(): Promise<void> {
  if (!ready) {
    ready = runMigrations().catch(err => {
      ready = null;
      throw err;
    });
  }
  return ready;
}
