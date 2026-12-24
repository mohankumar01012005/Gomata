import { describe, expect, it } from 'vitest';
import { addDays, check, indiaDay, tickLost, type Records } from '../src/mandi/verify.js';
import { isPregnant } from '../src/mandi/listings.js';
import { parseRange } from '../src/routes/media.js';

const TODAY = '2026-12-24';
const written = (date: string, late = 0) => new Date(`${addDays(date, late)}T06:00:00Z`);
const diary = (days: number, { skip = [] as number[], late = 0, litres = 10 } = {}): Records => ({
  milk: Array.from({ length: days }, (_, i) => i + 1)
    .filter(d => !skip.includes(d))
    .map(d => addDays(TODAY, -d))
    .map(date => ({ date, litres, created_at: written(date, late) })),
  vaccinations: ['FMD'],
  hasBreeding: true,
  hasVideo: true,
});

describe('verification', () => {
  it('needs 30 days and forgives two', () => {
    expect(check(diary(30), TODAY)).toMatchObject({ days: 30, missed: 0, ready: true });
    expect(check(diary(29), TODAY)).toMatchObject({ days: 29, ready: false });
    expect(check(diary(30, { skip: [4, 9] }), TODAY).ready).toBe(true);
    expect(check(diary(40, { skip: [4, 9, 12] }), TODAY)).toMatchObject({ missed: 3, ready: false });
    // A gap at the very start of the month counts too, when the diary is older.
    expect(check(diary(40, { skip: [28, 29, 30] }), TODAY).ready).toBe(false);
  });

  it('does not count days that were filled in much later', () => {
    expect(check(diary(30, { late: 2 }), TODAY).ready).toBe(true);
    expect(check(diary(30, { late: 3 }), TODAY)).toMatchObject({ days: 0, ready: false });
  });

  it('adds morning and evening and averages only days with milk', () => {
    const r = diary(30, { skip: [5] });
    r.milk.push({ date: addDays(TODAY, -1), litres: 4, created_at: written(TODAY) });
    const { proof } = check(r, TODAY);
    expect(proof.daily).toHaveLength(30);
    expect(proof.daily.at(-1)).toBe(14);
    expect(proof.daily[25]).toBe(0);
    expect(proof.average).toBe(10.1);
  });

  it('ignores today, needs all records and the video', () => {
    const r = diary(30);
    r.milk.push({ date: TODAY, litres: 90, created_at: written(TODAY) });
    expect(check(r, TODAY).proof.average).toBe(10);
    expect(check({ ...r, vaccinations: [] }, TODAY).ready).toBe(false);
    expect(check({ ...r, hasBreeding: false }, TODAY).ready).toBe(false);
    expect(check({ ...r, hasVideo: false }, TODAY).ready).toBe(false);
    expect(check({ ...r, milk: [] }, TODAY)).toMatchObject({ days: 0, ready: false });
  });

  it('says why a tick goes', () => {
    expect(tickLost(check(diary(30), TODAY), 2)).toBeNull();
    expect(tickLost(check(diary(30), TODAY), 3)).toBe('reports');
    expect(tickLost(check(diary(30, { skip: [1, 2, 3] }), TODAY), 0)).toBe('tracking');
    expect(tickLost(check({ ...diary(30), vaccinations: [] }, TODAY), 0)).toBe('records');
  });

  it('uses the day in India', () => {
    expect(indiaDay(new Date('2026-12-23T18:29:00Z'))).toBe('2026-12-23');
    expect(indiaDay(new Date('2026-12-23T18:31:00Z'))).toBe('2026-12-24');
  });
});

describe('small helpers', () => {
  const e = (type: string, date: string, result: string | null = null) => ({ type, date, result }) as never;
  it('knows when an animal is pregnant', () => {
    expect(isPregnant([e('ai', '2026-01-01')])).toBe(false);
    expect(isPregnant([e('pd', '2026-03-01', 'pregnant'), e('ai', '2026-01-01'), e('dry_off', '2026-07-01')])).toBe(true);
    expect(isPregnant([e('pd', '2026-03-01', 'pregnant'), e('calving', '2026-10-01')])).toBe(false);
    expect(isPregnant([e('pd', '2026-03-01', 'not_pregnant')])).toBe(false);
  });
  it('reads the part of a file a player asks for', () => {
    expect(parseRange('bytes=0-', 100)).toEqual({ start: 0, end: 99 });
    expect(parseRange('bytes=10-19', 100)).toEqual({ start: 10, end: 19 });
    expect(parseRange('bytes=90-500', 100)).toEqual({ start: 90, end: 99 });
    expect(parseRange('bytes=-10', 100)).toEqual({ start: 90, end: 99 });
    for (const bad of [undefined, 'bytes=-', 'bytes=100-', 'bytes=5-2', 'lines=1-2']) {
      expect(parseRange(bad, 100)).toBeNull();
    }
  });
});
