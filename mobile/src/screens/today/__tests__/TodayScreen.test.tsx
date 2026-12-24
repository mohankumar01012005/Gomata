/** The real Today screen on a real SQLite database. Only the phone itself is replaced. */
import { QueryClientProvider } from '@tanstack/react-query';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';
import { queryClient } from '@/api/queryClient';
import i18n from '@/i18n';
import { refreshTables } from '@/repositories/hooks';
import { sqliteRepository as repo } from '@/repositories/sqliteRepository';
import { insert, type Change } from '@/repositories/types';
import { useAppStore } from '@/store/appStore';
import { useConnection } from '@/store/connection';
import { migrations, testDb } from '@/testing/nodeSqlite';
import { TodayScreen } from '../TodayScreen';

const mockNavigate = jest.fn();
jest.mock('@op-engineering/op-sqlite', () => require('@/testing/nodeSqlite').opSqlite);
jest.mock('@/navigation/useNav', () => ({ useNav: () => ({ navigate: mockNavigate }) }));
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ goBack: () => {} }) }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@react-native-vector-icons/material-design-icons/static', () => ({
  MaterialDesignIcons: () => null,
}));
jest.mock('@/notifications/NotifyNotice', () => ({ NotifyNotice: () => null }));
jest.mock('react-native-share', () => ({}));
jest.mock('react-native-image-picker', () => ({}));

// The first test also loads and compiles every screen.
jest.setTimeout(60_000);

const DAY = '2026-12-24';
let screen: ReactTestRenderer;

const textOf = (n: ReactTestInstance | string): string =>
  typeof n === 'string' ? n : n.children.map(textOf).join(typeof n.type === 'string' ? '' : ' ');
const page = () => textOf(screen.root).replace(/\s+/g, ' ');
const find = (id: string) => screen.root.findAll(n => n.props.testID === id)[0];
const tap = (id: string) =>
  act(async () => {
    const button = screen.root.findAll(
      n => n.props.testID === id && typeof n.props.onPress === 'function',
    )[0];
    if (!button) throw new Error(`No button ${id}`);
    button.props.onPress();
  });
/** Waits until nothing is loading. The query library tells the screens through a timer. */
const settle = async () => {
  for (let quiet = 0; quiet < 3; ) {
    await act(async () => {
      await new Promise(r => setTimeout(r, 5));
    });
    quiet = queryClient.isFetching() ? 0 : quiet + 1;
  }
};
const save = async (...changes: Change[]) => {
  await repo.commit(changes);
  await act(async () => {
    await refreshTables();
  });
  await settle();
};
const show = async (hour: number) => {
  jest.setSystemTime(new Date(2026, 11, 24, hour, 5));
  await act(async () => {
    screen = create(
      <QueryClientProvider client={queryClient}>
        <TodayScreen />
      </QueryClientProvider>,
    );
  });
  await settle();
};
const cow = (id: string) =>
  insert('animals', {
    id,
    name: id,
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
const milk = (session: 'morning' | 'evening', litres: number, date = DAY) =>
  insert('milk_entries', {
    animal_id: 'Gauri',
    date,
    session,
    litres,
    fat: null,
    snf: null,
    destination: 'dairy',
    rate: 40,
  });
const reminder = (n: number, due_date = DAY) =>
  insert('reminders', {
    id: `r${n}`,
    type: 'vaccination',
    ref_id: 'Gauri',
    due_date,
    done: false,
    label: `V${n}`,
  });

beforeAll(async () => {
  jest.useFakeTimers({
    now: new Date(2026, 11, 24, 8),
    doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask', 'setTimeout', 'clearTimeout'],
  });
  await i18n.changeLanguage('en');
  migrations().forEach(sql => testDb.exec(sql));
});
beforeEach(() => {
  for (const t of ['animals', 'milk_entries', 'reminders', 'transactions', 'outbox']) {
    testDb.exec(`DELETE FROM ${t}`);
  }
  queryClient.clear();
  mockNavigate.mockClear();
  useConnection.setState({ online: true, syncing: false });
  useAppStore.setState({
    farm: { id: 'farm-1', name: 'Farm' },
    profile: { ...useAppStore.getState().profile, name: 'Ramesh', village: 'Rampur' },
  });
});
afterEach(async () => {
  await act(async () => screen.unmount());
});
afterAll(() => {
  queryClient.clear();
  jest.useRealTimers();
});

it('a new farm sees a greeting, what to do first, and no fake zero profit', async () => {
  await show(8);
  expect(page()).toContain('Good morning, Ramesh');
  expect(page()).toContain('Rampur · 24 Dec');
  expect(page()).toContain('Add your first cow');
  expect(page()).toContain('No reminders today');
  expect(page()).toContain('Write milk or an expense to see your profit here.');
  expect(find('milk-card')).toBeUndefined();
});

it('greets without a stray comma when there is no name', async () => {
  useAppStore.setState({ profile: { ...useAppStore.getState().profile, name: ' ' } });
  await show(18);
  expect(page()).toContain('Good evening');
  expect(page()).not.toContain('Good evening,');
});

it('follows the milk through the day: late, written, profit, and a changed button', async () => {
  await repo.commit([cow('Gauri'), milk('evening', 9, '2026-12-23')]);
  await show(10);
  expect(page()).toContain('Not written yet');
  await tap('milk-morning');
  expect(mockNavigate).toHaveBeenLastCalledWith('MilkEntry', { session: 'morning' });

  await save(milk('morning', 10));
  expect(page()).not.toContain('Not written yet');
  expect(page()).toContain('Today 10 L · Yesterday 9 L');
  expect(page()).toContain('See or change milk');
  expect(page()).toContain('₹760'); // 19 litres at 40 rupees
  await tap('open-money');
  expect(mockNavigate).toHaveBeenLastCalledWith('Tabs', {
    screen: 'Khata',
    params: { tab: 'money' },
  });
});

it('keeps a long list short and counts all of it', async () => {
  await repo.commit([
    cow('Gauri'),
    ...Array.from({ length: 7 }, (_, i) => reminder(i)),
    reminder(99, '2026-12-25'), // tomorrow
  ]);
  await show(8);
  expect(page().match(/Vaccination: V\d/g)).toHaveLength(4);
  await tap('all-reminders');
  expect(page()).toContain('Show all 7 reminders');
  expect(mockNavigate).toHaveBeenLastCalledWith('Reminders');
});

it('ticking a reminder saves it and takes it off the page', async () => {
  await repo.commit([cow('Gauri'), reminder(1)]);
  await show(8);
  expect(page()).toContain('Vaccination: V1');
  await tap('reminder-r1');
  await settle();
  for (let i = 0; i < 50 && page().includes('Vaccination: V1'); i++) await settle();
  expect(page()).not.toContain('Vaccination: V1');
  expect((await repo.list('reminders'))[0]).toMatchObject({ done: true });
});

it('shows what is not synced yet, or that there is no internet, and opens the sync page', async () => {
  await repo.commit([cow('Gauri')]);
  await show(8);
  expect(page()).toContain('1 waiting to sync');
  await act(async () => useConnection.setState({ online: false }));
  expect(page()).toContain('Offline, will sync');
  await tap('sync-status');
  expect(mockNavigate).toHaveBeenLastCalledWith('Backup');
});
