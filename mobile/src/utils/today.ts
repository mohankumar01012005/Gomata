import type { MilkEntry, MilkSession } from '@/repositories/types';
import { sumLitres } from './animals';
import { addDays } from './date';
import type { Clock, NotifySettings } from './tasks';

export type PartOfDay = 'morning' | 'afternoon' | 'evening';
export const partOfDay = (hour: number): PartOfDay =>
  hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening';

/** Until this hour a farmer who opens milk entry means the morning milk. */
export const EVENING_FROM = 14;

export interface SessionMilk {
  session: MilkSession;
  written: boolean;
  litres: number;
  /** Should be written by now. */
  late: boolean;
}

/** What the milk card shows. */
export function milkToday(entries: MilkEntry[], now: Clock, s: NotifySettings) {
  const rows = entries.filter(e => e.date === now.date);
  const read = (session: MilkSession, lateFrom: number): SessionMilk => {
    const mine = rows.filter(e => e.session === session);
    const written = mine.length > 0;
    return { session, written, litres: sumLitres(mine), late: !written && now.hour >= lateFrom };
  };
  const morning = read('morning', s.morningHour);
  const evening = read('evening', s.eveningHour);
  const current = now.hour < EVENING_FROM ? morning : evening;
  // In the evening a forgotten morning is offered once the evening is written.
  const next = current.written && !morning.written ? morning : current;
  const before = entries.filter(e => e.date === addDays(now.date, -1));
  return {
    sessions: [morning, evening],
    /** The session the button opens. */
    next,
    total: sumLitres(rows),
    /** null when nothing was written yesterday. */
    yesterday: before.length ? sumLitres(before) : null,
  };
}
