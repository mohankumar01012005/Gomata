import { v4 as uuidv4, v5 as uuidv5 } from 'uuid';

/** Client-generated primary key (UUID v4). Requires react-native-get-random-values (index.js). */
export const newId = (): string => uuidv4();

const FEED_USE = '0f0c7a52-6d0b-4c58-9d0e-3f6f4f1b8a11';
/** Same feed and day give the same id on every phone. */
export const feedUseId = (feedId: string, date: string): string =>
  uuidv5(`${feedId}:${date}`, FEED_USE);

const DELIVERY = '6b1f3c0e-52a7-4d8f-8a35-0c1d2e9b7f44';
/** One row for a customer, day and session, so two phones never bill the same milk twice. */
export const deliveryId = (customerId: string, date: string, session: string): string =>
  uuidv5(`${customerId}:${date}:${session}`, DELIVERY);

const REMINDER = '2d7e4b19-8c35-4f60-9a1b-7e5c3d2f1a66';
/** Two phones that write the same record make the same reminder. */
export const reminderId = (ref: string, type: string, due: string, label: string | null): string =>
  uuidv5(`${ref}:${type}:${due}:${label ?? ''}`, REMINDER);

const TAKEN_OVER = 'b7c1d0a4-3e52-4a7d-9c68-5f20e19a7d33';
/** Rows of a bought animal get the same id each time the record is taken over. */
export const takenOverId = (transferId: string, rowId: string): string =>
  uuidv5(`${transferId}:${rowId}`, TAKEN_OVER);

/** ISO-8601 timestamp used for created_at / updated_at / deleted_at. */
export const nowIso = (): string => new Date().toISOString();

/**
 * Time stamp for changing a row. Always later than the version it replaces, also when the clock
 * of this phone is behind: otherwise the change would lose against the older one.
 */
export function laterThan(previous?: string | null): string {
  const now = nowIso();
  return previous && now <= previous ? new Date(Date.parse(previous) + 1).toISOString() : now;
}

/** Local calendar date as YYYY-MM-DD (for milk entries etc.). */
export function todayLocal(d: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
