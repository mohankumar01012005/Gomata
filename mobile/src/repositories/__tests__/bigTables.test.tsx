/** Saving on a farm with years of milk: the page changes at once, without reading it all again. */
import { QueryClientProvider } from '@tanstack/react-query';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { queryClient } from '@/api/queryClient';
import { showToast } from '@/components/Toast';
import { useAppStore } from '@/store/appStore';
import { migrations, testDb } from '@/testing/nodeSqlite';
import { useCommit, useRows } from '../hooks';
import { sqliteRepository as repo } from '../sqliteRepository';
import { insert, remove, update, type Change } from '../types';

jest.mock('@op-engineering/op-sqlite', () => require('@/testing/nodeSqlite').opSqlite);
jest.mock('@/components/Toast', () => ({ showToast: jest.fn() }));

const ROWS = 30_000;
let rows: { id: string; litres: number }[] = [];
let commit: ReturnType<typeof useCommit>;
let tree: ReactTestRenderer;

function Probe() {
  rows = useRows('milk_entries').rows;
  commit = useCommit();
  return null;
}
const settle = async () => {
  for (let quiet = 0; quiet < 3; ) {
    await act(async () => {
      await new Promise(r => setTimeout(r, 5));
    });
    quiet = queryClient.isFetching() ? 0 : quiet + 1;
  }
};
const milk = (id: string, litres: number) =>
  insert('milk_entries', {
    id,
    animal_id: null,
    date: '2026-12-24',
    session: 'morning',
    litres,
    fat: null,
    snf: null,
    rate: 45,
    destination: 'dairy',
  });
const save = async (...changes: Change[]) => {
  await act(async () => {
    expect(await commit(changes, 'Saved')).toBe(true);
  });
  await settle();
};
const litresOf = (id: string) => rows.find(r => r.id === id)?.litres;
const byId = (a: { id: string }, b: { id: string }) => (a.id < b.id ? -1 : 1);
/** The page shows exactly what is stored. */
const same = async () =>
  expect([...rows].sort(byId)).toEqual([...(await repo.list('milk_entries'))].sort(byId));

beforeAll(async () => {
  migrations().forEach(sql => testDb.exec(sql));
  useAppStore.setState({ farm: { id: 'farm-1', name: 'Farm', role: 'owner' } as never });
  testDb.exec(`WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < ${ROWS})
    INSERT INTO milk_entries (id, farm_id, created_at, updated_at, date, session, litres, destination)
    SELECT 'old' || i, 'farm-1', '2025-01-01T00:00:00.000Z', '2025-01-01T00:00:00.000Z',
      '2025-01-01', 'morning', 5, 'dairy' FROM n`);
  await act(async () => {
    tree = create(
      <QueryClientProvider client={queryClient}>
        <Probe />
      </QueryClientProvider>,
    );
  });
  await settle();
});
afterAll(() => {
  act(() => tree.unmount());
  queryClient.clear();
});

it('adds, changes, deletes and undoes, reading only the changed rows', async () => {
  expect(rows).toHaveLength(ROWS);
  const list = jest.spyOn(repo, 'list');

  await save(milk('new', 7), update('milk_entries', 'old1', { litres: 9 }));
  expect([rows.length, litresOf('new'), litresOf('old1')]).toEqual([ROWS + 1, 7, 9]);

  await save(remove('milk_entries', 'old2'), update('milk_entries', 'new', { litres: 8 }));
  expect([rows.length, litresOf('new'), litresOf('old2')]).toEqual([ROWS, 8, undefined]);

  const undo = jest.mocked(showToast).mock.lastCall![0].onUndo!;
  undo();
  await settle();
  expect([rows.length, litresOf('new'), litresOf('old2')]).toEqual([ROWS + 1, 7, 5]);

  expect(list.mock.calls.filter(([table]) => table === 'milk_entries')).toEqual([]);
  list.mockRestore();
  await same();
});

it('gives a new row without an id the same id on the page and in storage', async () => {
  const { row, ...change } = milk('x', 3) as Extract<Change, { kind: 'insert' }>;
  await save({ ...change, row: { ...row, id: undefined } });
  expect(rows).toHaveLength(ROWS + 2);
  await same();
});
