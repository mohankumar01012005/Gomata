/**
 * The reminder engine: what the farmer has to do, worked out from the records.
 * - Breeding, vaccines and payments are saved reminders that can be ticked.
 * - Feed that runs out and milk that is not written are looked up each time. They go away by
 *   themselves once the feed is bought or the milk is written.
 */
import type {
  Animal,
  Customer,
  FeedPlan,
  FeedTxn,
  FeedType,
  MilkEntry,
  MilkSession,
  Reminder,
} from '@/repositories/types';
import { addDays } from './date';
import { CRITICAL_DAYS, feedStatus, isActive } from './feed';

export interface NotifySettings {
  on: boolean;
  /** Hours of the day, 0 to 23. */
  tasksHour: number;
  morningHour: number;
  eveningHour: number;
  /** Ask for milk that is not written yet. */
  milk: boolean;
}
export const DEFAULT_NOTIFY: NotifySettings = {
  on: true,
  tasksHour: 7,
  morningHour: 9,
  eveningHour: 20,
  milk: true,
};

export interface TaskData {
  reminders: Reminder[];
  animals: Animal[];
  customers: Customer[];
  milk: MilkEntry[];
  feedTypes: FeedType[];
  feedPlans: FeedPlan[];
  feedTxns: FeedTxn[];
}

/** Local day and hour. */
export interface Clock {
  date: string;
  hour: number;
}

export interface FeedTask {
  kind: 'feed';
  feed: FeedType;
  runsOut: string;
  daysLeft: number;
}
export interface MilkTask {
  kind: 'milk';
  session: MilkSession;
}
export type AutoTask = FeedTask | MilkTask;

const SESSIONS: MilkSession[] = ['morning', 'evening'];
const sessionHour = (session: MilkSession, s: NotifySettings) =>
  session === 'morning' ? s.morningHour : s.eveningHour;

/** Open reminders whose animal or customer is still on the farm, oldest first. */
export function openReminders(d: TaskData): Reminder[] {
  const refs = new Set([
    ...d.animals.filter(isActive).map(a => a.id),
    ...d.customers.map(c => c.id),
  ]);
  return d.reminders
    .filter(r => !r.done && (!r.ref_id || refs.has(r.ref_id)))
    .sort((a, b) => a.due_date.localeCompare(b.due_date));
}

function feedTasks(d: TaskData, today: string): FeedTask[] {
  return d.feedTypes.flatMap(feed => {
    const s = feedStatus(feed.id, d.feedTxns, d.feedPlans, d.animals, today);
    return s.daysLeft === null || s.runsOut === null
      ? []
      : [{ kind: 'feed' as const, feed, runsOut: s.runsOut, daysLeft: s.daysLeft }];
  });
}

const isWritten = (milk: MilkEntry[], date: string, session: MilkSession) =>
  milk.some(e => e.date === date && e.session === session);
const hasMilking = (animals: Animal[]) => animals.some(a => a.status === 'milking');

/** Milk that should be written by now, and feed that is nearly finished. */
export function autoTasks(d: TaskData, now: Clock, s: NotifySettings): AutoTask[] {
  const milk: AutoTask[] = hasMilking(d.animals)
    ? SESSIONS.filter(x => now.hour >= sessionHour(x, s) && !isWritten(d.milk, now.date, x)).map(
        session => ({ kind: 'milk', session }),
      )
    : [];
  return [
    ...milk,
    ...feedTasks(d, now.date)
      .filter(f => f.daysLeft <= CRITICAL_DAYS)
      .sort((a, b) => a.daysLeft - b.daysLeft),
  ];
}

// ---- Phone notifications ----------------------------------------------------------------

/** How far ahead notifications are set, for a phone on which the app is not opened. */
export const TASK_DAYS = 30;
export const MILK_DAYS = 14;
/** Told again when it is still not done. */
const AGAIN_AFTER_DAYS = 3;
/** Time to get the place and a vet's number ready. */
const CALVING_EARLY_DAYS = 7;
const FEED_AT_DAYS_LEFT = [7, 3, 1];

export type PlanLine =
  | { kind: 'due' | 'again' | 'calvingSoon'; reminder: Reminder }
  | { kind: 'feed'; feed: FeedType; runsOut: string };

export type PlannedNotification = { id: string; date: string; hour: number } & (
  | { kind: 'tasks'; lines: PlanLine[] }
  | { kind: 'milk'; session: MilkSession }
);

/**
 * Everything the phone should say in the coming weeks. All tasks of one day are one
 * notification, so vaccinating a whole herd does not ring twenty times.
 */
export function planNotifications(
  d: TaskData,
  now: Clock,
  s: NotifySettings,
): PlannedNotification[] {
  if (!s.on) return [];
  const isAhead = (date: string, hour: number) =>
    date > now.date || (date === now.date && hour > now.hour);
  const open = openReminders(d);
  const feeds = feedTasks(d, now.date);
  const out: PlannedNotification[] = [];

  for (let i = 0; i < TASK_DAYS; i++) {
    const date = addDays(now.date, i);
    if (!isAhead(date, s.tasksHour)) continue;
    const lines: PlanLine[] = [
      ...open.flatMap((reminder): PlanLine[] => {
        if (reminder.due_date === date) return [{ kind: 'due', reminder }];
        if (addDays(reminder.due_date, AGAIN_AFTER_DAYS) === date) {
          return [{ kind: 'again', reminder }];
        }
        const early = addDays(reminder.due_date, -CALVING_EARLY_DAYS) === date;
        return reminder.type === 'calving' && early ? [{ kind: 'calvingSoon', reminder }] : [];
      }),
      ...feeds
        .filter(f => FEED_AT_DAYS_LEFT.some(left => addDays(f.runsOut, -left) === date))
        .map((f): PlanLine => ({ kind: 'feed', feed: f.feed, runsOut: f.runsOut })),
    ];
    if (lines.length)
      out.push({ id: `tasks-${date}`, date, hour: s.tasksHour, kind: 'tasks', lines });
  }

  if (s.milk && hasMilking(d.animals)) {
    for (let i = 0; i < MILK_DAYS; i++) {
      const date = addDays(now.date, i);
      for (const session of SESSIONS) {
        const hour = sessionHour(session, s);
        if (!isAhead(date, hour) || isWritten(d.milk, date, session)) continue;
        out.push({ id: milkId(date, session), date, hour, kind: 'milk', session });
      }
    }
  }
  return out;
}

const milkId = (date: string, session: MilkSession) => `milk-${session}-${date}`;

/** Notifications of today that may still be on the screen although the work is done. */
export function finishedToday(d: TaskData, now: Clock, s: NotifySettings): string[] {
  const ids = SESSIONS.filter(x => isWritten(d.milk, now.date, x)).map(x => milkId(now.date, x));
  const left =
    openReminders(d).some(r => r.due_date <= now.date) ||
    autoTasks(d, now, s).some(t => t.kind === 'feed');
  return left ? ids : [...ids, `tasks-${now.date}`];
}
