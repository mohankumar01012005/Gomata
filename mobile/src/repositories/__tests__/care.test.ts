/** Breeding, health and profit through the real database: save, undo, delete. */
import { migrations, testDb } from '@/testing/nodeSqlite';
import { addBreeding, expectedCalving, removeBreeding } from '@/utils/breeding';
import { addHealth, vaccinateHerd, vaccinesFor, vaccineState } from '@/utils/health';
import { farmProfit } from '@/utils/profit';
import { insert, type Animal } from '../types';

const mockSession = { farm: { id: 'farm-1' }, user: null };
jest.mock('@op-engineering/op-sqlite', () => require('@/testing/nodeSqlite').opSqlite);
jest.mock('@/store/appStore', () => ({ getAppState: () => mockSession }));
jest.mock('@/sync/syncService', () => ({ KEY_LAST_PUSHED: 'sync.last_pushed_at' }));

const { sqliteRepository: repo } =
  require('../sqliteRepository') as typeof import('../sqliteRepository');

const NOW = '2026-12-21';
const NEW: Omit<Animal, 'id' | 'farm_id' | 'created_at' | 'updated_at' | 'deleted_at'> = {
  species: 'cow',
  name: 'Gauri',
  breed: 'Gir',
  tag_no: null,
  birth_date: null,
  photo_url: null,
  status: 'dry',
  mother_id: null,
  purchase_price: null,
  purchase_date: null,
};
const find = async (id: string) => (await repo.list('animals')).find(a => a.id === id) as Animal;
const breed = async (
  type: 'heat' | 'ai' | 'pd' | 'calving',
  date: string,
  more: { result?: 'pregnant'; calves?: string[] } = {},
) =>
  repo.commit(
    addBreeding(
      await find('gauri'),
      { type, date, bull: null, result: more.result ?? null, calves: more.calves ?? [] },
      await repo.list('breeding_events'),
      await repo.list('reminders'),
      NOW,
    ),
  );
const open = async () =>
  (await repo.list('reminders'))
    .filter(r => !r.done)
    .map(r => `${r.type} ${r.due_date}`)
    .sort();

beforeAll(() => migrations().forEach(sql => testDb.exec(sql)));
beforeEach(async () => {
  for (const t of ['animals', 'breeding_events', 'health_events', 'reminders', 'milk_entries']) {
    testDb.exec(`DELETE FROM ${t}`);
  }
  await repo.commit([
    insert('animals', { ...NEW, id: 'gauri' }),
    insert('animals', { ...NEW, id: 'radha', name: 'Radha' }),
  ]);
});

describe('breeding in SQLite', () => {
  it('goes from AI to a calf on the farm', async () => {
    await breed('ai', '2026-03-01');
    await breed('pd', '2026-05-05', { result: 'pregnant' });
    expect((await find('gauri')).status).toBe('pregnant');
    const undo = await breed('calving', '2026-12-09', { calves: ['Moti'] });
    expect((await find('gauri')).status).toBe('milking');
    const calf = (await repo.list('animals')).find(a => a.name === 'Moti');
    expect(calf).toMatchObject({ mother_id: 'gauri', status: 'calf', birth_date: '2026-12-09' });
    expect(expectedCalving(await find('gauri'), await repo.list('breeding_events'))).toBeNull();

    await undo(); // one tap takes back the calf, the record and the status together
    expect((await repo.list('animals')).map(a => a.name).sort()).toEqual(['Gauri', 'Radha']);
    expect((await find('gauri')).status).toBe('pregnant');
  });

  it('keeps reminders in step with the records', async () => {
    await breed('ai', '2026-12-20');
    expect(await open()).toEqual([
      'calving 2027-09-29',
      'heat_check 2027-01-10',
      'pregnancy_check 2027-02-18',
    ]);
    const events = await repo.list('breeding_events');
    const undo = await repo.commit(
      removeBreeding(await find('gauri'), events[0]!.id, events, await repo.list('reminders'), NOW),
    );
    expect(await open()).toEqual([]);
    await undo();
    expect(await open()).toHaveLength(3);
  });
});

describe('health in SQLite', () => {
  const fmd = vaccinesFor('cow').find(v => v.name === 'FMD')!;
  const camp = async () =>
    repo.commit(
      vaccinateHerd(
        fmd,
        await repo.list('animals'),
        NOW,
        await repo.list('health_events'),
        await repo.list('reminders'),
      ),
    );
  it('saves a camp day for the whole herd once', async () => {
    await camp();
    await camp();
    const health = await repo.list('health_events');
    expect(health).toHaveLength(2);
    expect(await open()).toEqual(['vaccination 2027-06-21', 'vaccination 2027-06-21']);
    expect(vaccineState(fmd, await find('radha'), health, NOW)).toEqual({
      state: 'ok',
      due: '2027-06-21',
    });
  });

  it('counts the vet cost against that animal only', async () => {
    await repo.commit([
      insert('milk_entries', {
        animal_id: 'gauri',
        date: NOW,
        session: 'morning',
        litres: 10,
        destination: 'dairy',
        rate: 40,
        fat: null,
        snf: null,
      }),
      ...addHealth(
        await find('gauri'),
        {
          type: 'treatment',
          name: 'Mastitis',
          date: NOW,
          next_due_date: null,
          cost: 150,
          vet_name: null,
        },
        [],
        [],
      ),
    ]);
    const profit = farmProfit(
      {
        animals: await repo.list('animals'),
        milk: await repo.list('milk_entries'),
        health: await repo.list('health_events'),
        transactions: [],
        customers: [],
        deliveries: [],
        feedTypes: [],
        feedPlans: [],
        feedTxns: [],
      },
      '2026-12-01',
      NOW,
    );
    expect(profit.animals.map(a => [a.animal.name, a.profit])).toEqual([
      ['Gauri', 250],
      ['Radha', 0],
    ]);
    expect(profit).toMatchObject({ rest: 0, costPerLitre: 15, earnPerLitre: 40 });
  });
});
