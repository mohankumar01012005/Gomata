import { v4 as uuidv4 } from 'uuid';

/** Client-generated primary key (UUID v4). Requires react-native-get-random-values (index.js). */
export const newId = (): string => uuidv4();

/** ISO-8601 timestamp used for created_at / updated_at / deleted_at. */
export const nowIso = (): string => new Date().toISOString();

/** Local calendar date as YYYY-MM-DD (for milk entries etc.). */
export function todayLocal(d: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
