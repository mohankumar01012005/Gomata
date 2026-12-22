import { defineConfig } from 'drizzle-kit';

// Generates SQLite migrations for the on-device database (op-sqlite).
// `driver: 'expo'` makes drizzle-kit emit migrations.js that bundles the .sql files,
// which works for any React Native SQLite driver, not only Expo.
export default defineConfig({
  dialect: 'sqlite',
  driver: 'expo',
  schema: './src/db/schema.ts',
  out: './src/db/migrations',
});
