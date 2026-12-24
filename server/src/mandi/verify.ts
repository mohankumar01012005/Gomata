/**
 * Who gets the tick. The same rules as `eligibility` in the app (mobile/src/utils/animals.ts),
 * but worked out here from the synced records, so a changed app cannot give itself one.
 *
 * - 30 days of milk entries that end yesterday, at most 2 days missed
 * - an entry counts only when it was written on its day or at most 2 days later: filling in a
 *   whole month in one evening is not a milk diary
 * - a vaccination record, a breeding record and a milking video
 */
import type { ListingProof } from '../db/schema.js';

export const TRACK_DAYS = 30;
export const MISSED_ALLOWED = 2;
export const LATE_DAYS = 2;
/** Different people, not reports. */
export const REPORTS_TICK = 3;
export const REPORTS_HIDE = 5;
export const MIN_PHOTOS = 3;

export type TickLost = 'tracking' | 'records' | 'reports';

export interface MilkDay {
  date: string;
  litres: number;
  created_at: Date;
}
export interface Records {
  milk: MilkDay[];
  vaccinations: string[];
  hasBreeding: boolean;
  hasVideo: boolean;
}
export interface Check {
  days: number;
  missed: number;
  milkOk: boolean;
  vaccineOk: boolean;
  breedingOk: boolean;
  videoOk: boolean;
  ready: boolean;
  proof: ListingProof;
}

/** Calendar day in India. Farms are there, the server may be anywhere. */
export const indiaDay = (at: Date = new Date()): string =>
  new Date(at.getTime() + 5.5 * 3_600_000).toISOString().slice(0, 10);

export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
const oneDecimal = (n: number) => Math.round(n * 10) / 10;

export function check(records: Records, today: string): Check {
  const byDay = new Map<string, number>();
  for (const e of records.milk) {
    if (indiaDay(e.created_at) > addDays(e.date, LATE_DAYS)) continue;
    byDay.set(e.date, (byDay.get(e.date) ?? 0) + e.litres);
  }
  const since = [...byDay.keys()].sort()[0] ?? null;
  const windowStart = addDays(today, -TRACK_DAYS);
  const from = since && since > windowStart ? since : windowStart;
  const length = since && since < today ? daysBetween(from, today) : 0;
  const daily = Array.from({ length }, (_, i) => oneDecimal(byDay.get(addDays(from, i)) ?? 0));
  const given = daily.filter(l => l > 0);
  const missed = daily.length - given.length;
  const milkOk = daily.length >= TRACK_DAYS && missed <= MISSED_ALLOWED;
  const vaccineOk = records.vaccinations.length > 0;
  return {
    days: given.length,
    missed,
    milkOk,
    vaccineOk,
    breedingOk: records.hasBreeding,
    videoOk: records.hasVideo,
    ready: milkOk && vaccineOk && records.hasBreeding && records.hasVideo,
    proof: {
      average: given.length ? oneDecimal(given.reduce((n, l) => n + l, 0) / given.length) : 0,
      daily,
      tracked_since: since,
      vaccinations: records.vaccinations,
    },
  };
}

/** Why a verified listing must lose its tick now, or null when it keeps it. */
export function tickLost(c: Check, reporters: number): TickLost | null {
  if (reporters >= REPORTS_TICK) return 'reports';
  if (!c.milkOk) return 'tracking';
  return c.ready ? null : 'records';
}
