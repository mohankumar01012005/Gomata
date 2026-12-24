import type { Animal, Reminder } from '@/repositories/types';
import {
  autoTasks,
  DEFAULT_NOTIFY as S,
  finishedToday,
  MILK_DAYS,
  openReminders,
  planNotifications,
  type TaskData,
} from '../tasks';

const base = { farm_id: 'f', created_at: '', updated_at: '', deleted_at: null };
const DAY = '2026-12-24';
const at = (hour: number, date = DAY) => ({ date, hour });
const animal = (id: string, status: Animal['status'] = 'dry') =>
  ({ ...base, id, species: 'cow', status, name: id } as Animal);
const remind = (due_date: string, more: Partial<Reminder> = {}) =>
  ({
    ...base,
    id: `${due_date}${more.type}${more.ref_id}`,
    type: 'vaccination',
    ref_id: 'a',
    due_date,
    done: false,
    label: 'FMD',
    ...more,
  } as Reminder);
const farm = (part: Partial<TaskData> = {}): TaskData => ({
  reminders: [],
  animals: [animal('a')],
  customers: [],
  milk: [],
  feedTypes: [],
  feedPlans: [],
  feedTxns: [],
  ...part,
});
const milk = (session: string, date = DAY) =>
  ({ ...base, id: session, date, session, litres: 5 } as TaskData['milk'][number]);
/** 10 kg a day eaten, `days` days of it left. */
const feed = (days: number): Partial<TaskData> => ({
  feedTypes: [{ ...base, id: 's', name: 'Straw' } as TaskData['feedTypes'][number]],
  feedPlans: [{ ...base, id: 'p', feed_type_id: 's', animal_id: 'a', qty_per_day: 10 } as never],
  feedTxns: [
    { ...base, id: 't', feed_type_id: 's', type: 'purchase', qty: days * 10, date: DAY } as never,
  ],
});
const show = (d: TaskData, now = at(6), s = S) => planNotifications(d, now, s).map(n => n.id);

describe('daily message', () => {
  it('puts all animals of one day in one message', () => {
    const d = farm({
      animals: [animal('a'), animal('b')],
      reminders: [remind('2026-12-30'), remind('2026-12-30', { ref_id: 'b' })],
    });
    const plan = planNotifications(d, at(6), S);
    expect(plan.map(n => n.id)).toEqual(['tasks-2026-12-30', 'tasks-2027-01-02']);
    expect(plan[0]).toMatchObject({ hour: 7, lines: [{ kind: 'due' }, { kind: 'due' }] });
    expect(plan[1]).toMatchObject({ lines: [{ kind: 'again' }, { kind: 'again' }] });
  });
  it('is not set for a time that has passed', () => {
    const d = farm({ reminders: [remind(DAY)] });
    expect(show(d, at(6))[0]).toBe(`tasks-${DAY}`);
    expect(show(d, at(7))).toEqual(['tasks-2026-12-27']);
  });
  it('tells about calving a week early too', () => {
    const d = farm({ reminders: [remind('2027-01-10', { type: 'calving', label: null })] });
    expect(show(d)).toEqual(['tasks-2027-01-03', 'tasks-2027-01-10', 'tasks-2027-01-13']);
  });
  it('leaves out done reminders and animals or customers that are gone', () => {
    const reminders = [
      remind(DAY, { done: true }),
      remind(DAY, { ref_id: 'sold' }),
      remind(DAY, { ref_id: 'deleted' }),
      remind(DAY, { ref_id: 'c', type: 'payment' }),
    ];
    const d = farm({
      reminders,
      animals: [animal('sold', 'sold')],
      customers: [{ ...base, id: 'c' } as never],
    });
    expect(openReminders(d).map(r => r.ref_id)).toEqual(['c']);
  });
  it('is silent when switched off', () => {
    const d = farm({ animals: [animal('a', 'milking')], reminders: [remind('2026-12-30')] });
    expect(show(d, at(6), { ...S, on: false })).toEqual([]);
  });
});

describe('feed', () => {
  it('warns 7, 3 and 1 days before it is finished', () => {
    expect(show(farm(feed(10)))).toEqual([
      'tasks-2026-12-27',
      'tasks-2026-12-31',
      'tasks-2027-01-02',
    ]);
  });
  it('is a task in the app from 3 days on', () => {
    expect(autoTasks(farm(feed(4)), at(6), S)).toEqual([]);
    expect(autoTasks(farm(feed(3)), at(6), S)).toMatchObject([
      { kind: 'feed', daysLeft: 3, runsOut: '2026-12-27' },
    ]);
  });
});

describe('milk not written', () => {
  const herd = { animals: [animal('a', 'milking')] };
  it('asks morning and evening, but not for milk that is written', () => {
    expect(show(farm(herd))).toHaveLength(MILK_DAYS * 2);
    const ids = show(farm({ ...herd, milk: [milk('morning')] }));
    expect(ids).not.toContain(`milk-morning-${DAY}`);
    expect(ids).toContain(`milk-evening-${DAY}`);
    expect(ids).toContain('milk-morning-2026-12-25');
  });
  it('never asks a farm without milking animals', () => {
    expect(show(farm())).toEqual([]);
    expect(autoTasks(farm(), at(22), S)).toEqual([]);
  });
  it('can be switched off alone', () => {
    const d = farm({ ...herd, reminders: [remind('2026-12-30')] });
    expect(show(d, at(6), { ...S, milk: false })).toHaveLength(2);
  });
  it('becomes a task in the app only after its time', () => {
    const tasks = (hour: number, rows: TaskData['milk'] = []) =>
      autoTasks(farm({ ...herd, milk: rows }), at(hour), S).map(
        x => x.kind === 'milk' && x.session,
      );
    expect(tasks(8)).toEqual([]);
    expect(tasks(9)).toEqual(['morning']);
    expect(tasks(20)).toEqual(['morning', 'evening']);
    expect(tasks(20, [milk('morning')])).toEqual(['evening']);
  });
});

it('takes a message off the screen once its work is done', () => {
  const late = [remind('2026-12-20')];
  expect(finishedToday(farm({ milk: [milk('morning')], reminders: late }), at(10), S)).toEqual([
    `milk-morning-${DAY}`,
  ]);
  expect(finishedToday(farm(), at(10), S)).toEqual([`tasks-${DAY}`]);
});
