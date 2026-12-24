import type { MilkEntry } from '@/repositories/types';
import { DEFAULT_NOTIFY } from '../tasks';
import { milkToday, partOfDay } from '../today';

const DAY = '2026-12-24';
const milk = (session: string, litres: number, date = DAY) =>
  ({ id: `${session}${litres}${date}`, session, litres, date } as MilkEntry);
const at = (hour: number, rows: MilkEntry[] = []) =>
  milkToday(rows, { date: DAY, hour }, DEFAULT_NOTIFY);

it('greets by the time of day', () => {
  expect([0, 11, 12, 16, 17, 23].map(partOfDay)).toEqual([
    'morning',
    'morning',
    'afternoon',
    'afternoon',
    'evening',
    'evening',
  ]);
});

describe('milk card', () => {
  const late = (hour: number, rows?: MilkEntry[]) =>
    at(hour, rows)
      .sessions.filter(s => s.late)
      .map(s => s.session);
  it('marks a session late only from its reminder time, until it is written', () => {
    expect(late(8)).toEqual([]);
    expect(late(9)).toEqual(['morning']);
    expect(late(20)).toEqual(['morning', 'evening']);
    expect(late(20, [milk('morning', 5)])).toEqual(['evening']);
  });
  it('adds all animals of a session and of the day', () => {
    const card = at(21, [milk('morning', 5), milk('morning', 4.5), milk('evening', 3)]);
    expect(card.sessions.map(s => s.litres)).toEqual([9.5, 3]);
    expect(card.total).toBe(12.5);
  });
  it('compares with yesterday, also over a new month', () => {
    expect(at(9).yesterday).toBeNull();
    expect(at(9, [milk('evening', 7, '2026-12-23')])).toMatchObject({ yesterday: 7, total: 0 });
    const first = milkToday(
      [milk('morning', 3, '2026-12-31')],
      { date: '2027-01-01', hour: 9 },
      DEFAULT_NOTIFY,
    );
    expect(first.yesterday).toBe(3);
  });
  it('opens the session the farmer most likely means', () => {
    const next = (hour: number, rows?: MilkEntry[]) => at(hour, rows).next.session;
    expect(next(7)).toBe('morning');
    expect(next(19)).toBe('evening');
    expect(next(19, [milk('evening', 3)])).toBe('morning'); // the morning was forgotten
    expect(next(7, [milk('morning', 3)])).toBe('morning'); // to correct it, evening is far off
    expect(at(19, [milk('evening', 3), milk('morning', 3)]).next.written).toBe(true);
  });
});
