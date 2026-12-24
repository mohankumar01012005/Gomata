/** From a saved record to the alarm on the phone: real SQLite, engine, words and phone layer. */
import i18n from '@/i18n';
import { clearAll, schedule } from '@/notifications/phone';
import { toPhone } from '@/notifications/words';
import { migrations, testDb } from '@/testing/nodeSqlite';
import { addBreeding } from '@/utils/breeding';
import { vaccinateHerd, vaccinesFor } from '@/utils/health';
import {
  DEFAULT_NOTIFY,
  finishedToday,
  planNotifications,
  type NotifySettings,
  type TaskData,
} from '@/utils/tasks';
import { insert, update } from '../types';

/** The phone: what is set to ring, and what is on the screen now. */
const mockAlarms = new Map<string, { title: string; body: string; at: number }>();
const mockShown = new Set<string>();
const mockSession = { farm: { id: 'farm-1' }, user: null };
jest.mock('@op-engineering/op-sqlite', () => require('@/testing/nodeSqlite').opSqlite);
jest.mock('@/store/appStore', () => ({ getAppState: () => mockSession }));
jest.mock('@/sync/syncService', () => ({ KEY_LAST_PUSHED: 'sync.last_pushed_at' }));
jest.mock('react-native-notify-kit', () => ({
  __esModule: true,
  AlarmType: { SET_AND_ALLOW_WHILE_IDLE: 1 },
  AndroidImportance: { HIGH: 4 },
  AndroidStyle: { BIGTEXT: 1 },
  TriggerType: { TIMESTAMP: 0 },
  default: {
    createChannel: async () => '',
    getTriggerNotifications: async () =>
      [...mockAlarms].map(([id, a]) => ({ notification: { id }, trigger: { timestamp: a.at } })),
    cancelTriggerNotifications: async (ids: string[]) => ids.forEach(i => mockAlarms.delete(i)),
    cancelDisplayedNotifications: async (ids: string[]) => ids.forEach(i => mockShown.delete(i)),
    cancelAllNotifications: async () => {
      mockAlarms.clear();
      mockShown.clear();
    },
    createTriggerNotification: async (
      n: { id: string; title: string; body: string },
      trigger: { timestamp: number },
    ) => mockAlarms.set(n.id, { title: n.title, body: n.body, at: trigger.timestamp }),
  },
}));

const { sqliteRepository: repo } =
  require('../sqliteRepository') as typeof import('../sqliteRepository');

const DAY = '2026-12-24';
const load = async (): Promise<TaskData> => ({
  reminders: await repo.list('reminders'),
  animals: await repo.list('animals'),
  customers: await repo.list('milk_customers'),
  milk: await repo.list('milk_entries'),
  feedTypes: await repo.list('feed_types'),
  feedPlans: await repo.list('feed_plans'),
  feedTxns: await repo.list('feed_stock_txns'),
});
/** What NotificationCenter does after every save. */
async function refresh(settings: Partial<NotifySettings> = {}, hour = 6) {
  const s = { ...DEFAULT_NOTIFY, ...settings };
  const data = await load();
  const clock = { date: DAY, hour };
  const nameOf = (r: { ref_id: string | null }) =>
    data.animals.find(a => a.id === r.ref_id)?.name ?? '';
  await schedule(
    toPhone(planNotifications(data, clock, s), i18n.t, nameOf),
    finishedToday(data, clock, s),
    { tasks: 'Reminders', milk: 'Milk' },
  );
}
const ids = (start: string) => [...mockAlarms.keys()].filter(k => k.startsWith(start)).sort();
const animal = (id: string, name: string) =>
  insert('animals', {
    id,
    name,
    species: 'cow',
    breed: null,
    tag_no: null,
    birth_date: null,
    photo_url: null,
    status: 'milking',
    mother_id: null,
    purchase_price: null,
    purchase_date: null,
  });

beforeAll(async () => {
  jest.useFakeTimers({ now: new Date(2026, 11, 24, 6), doNotFake: ['nextTick', 'setImmediate'] });
  await i18n.changeLanguage('en');
  migrations().forEach(sql => testDb.exec(sql));
});
afterAll(() => jest.useRealTimers());
beforeEach(async () => {
  for (const t of ['animals', 'health_events', 'breeding_events', 'reminders', 'milk_entries']) {
    testDb.exec(`DELETE FROM ${t}`);
  }
  await clearAll();
  await repo.commit([animal('gauri', 'Gauri'), animal('radha', 'Radha')]);
});

it('a vaccination camp becomes one message with all names, at the chosen hour', async () => {
  const fmd = vaccinesFor('cow').find(v => v.name === 'FMD')!;
  const data = await load();
  // Given half a year ago, so the next dose is due in a few days.
  await repo.commit(vaccinateHerd(fmd, data.animals, '2026-07-01', [], []));
  await refresh({ tasksHour: 8 });
  const alarm = mockAlarms.get('tasks-2026-12-30');
  expect(alarm).toEqual({
    title: '2 things to do today',
    body: 'Vaccination (FMD): Gauri, Radha',
    at: new Date(2026, 11, 30, 8).getTime(),
  });

  // One is ticked: the message is changed, not doubled.
  const [first] = await repo.list('reminders');
  await repo.commit([update('reminders', first!.id, { done: true })]);
  await refresh();
  expect(mockAlarms.get('tasks-2026-12-30')?.title).toBe('1 thing to do today');
});

it('writing milk removes its alarm and its message; undo brings the alarm back', async () => {
  await refresh();
  const id = `milk-morning-${DAY}`;
  expect(mockAlarms.has(id)).toBe(true);
  mockShown.add(id);
  const undo = await repo.commit([
    insert('milk_entries', {
      animal_id: 'gauri',
      date: DAY,
      session: 'morning',
      litres: 5,
      fat: null,
      snf: null,
      destination: 'dairy',
      rate: 40,
    }),
  ]);
  await refresh();
  expect(mockAlarms.has(id)).toBe(false);
  expect(mockShown.has(id)).toBe(false);
  await undo();
  await refresh();
  expect(mockAlarms.has(id)).toBe(true);
});

it('an alarm that Android delivers late is not cancelled when its hour begins', async () => {
  await refresh();
  const id = `milk-morning-${DAY}`;
  jest.setSystemTime(new Date(2026, 11, 24, 9, 0, 30));
  await refresh({}, 9); // the app is open and sees the new hour
  expect(mockAlarms.has(id)).toBe(true);
  jest.setSystemTime(new Date(2026, 11, 24, 6));
});

it('heat coming back replaces the pregnancy check alarm', async () => {
  const add = async (type: 'ai' | 'heat', date: string) => {
    const d = await load();
    await repo.commit(
      addBreeding(
        d.animals.find(a => a.id === 'gauri')!,
        { type, date, bull: null, result: null, calves: [] },
        await repo.list('breeding_events'),
        d.reminders,
        DAY,
      ),
    );
    await refresh();
  };
  await add('ai', '2026-11-04'); // check after 60 days: 3 January
  expect(mockAlarms.get('tasks-2027-01-03')?.body).toBe('Pregnancy check: Gauri');
  await add('heat', '2026-12-20'); // next heat: 10 January
  expect(mockAlarms.get('tasks-2027-01-03')).toBeUndefined();
  expect(mockAlarms.get('tasks-2027-01-10')?.body).toBe('Check for heat: Gauri');
});

it('switching off, and logging out, leave nothing on the phone', async () => {
  await refresh();
  expect(ids('milk')).toHaveLength(28);
  await refresh({ milk: false });
  expect(ids('milk')).toEqual([]);
  await refresh();
  await refresh({ on: false });
  expect(mockAlarms.size).toBe(0);
  await refresh();
  const late = clearAll(); // logging out while a change is still being worked on
  await late;
  expect(mockAlarms.size).toBe(0);
});
