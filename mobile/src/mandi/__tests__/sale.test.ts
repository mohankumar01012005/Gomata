import type { AnimalRecord } from '@/api/mandi';
import { browseParams } from '@/api/mandi';
import type { Animal, Change, Reminder } from '@/repositories/types';
import { filterCount, NO_FILTERS } from '../hooks';
import { sellAnimal, takeOver } from '../sale';

jest.mock('@op-engineering/op-sqlite', () => require('@/testing/nodeSqlite').opSqlite);

const TODAY = '2026-12-24';
const rows = (changes: Change[], table: string) =>
  changes.flatMap(c => (c.kind === 'insert' && c.table === table ? [c.row] : []));

describe('selling', () => {
  const animal = { id: 'a', status: 'milking' } as Animal;
  const reminders = [
    { id: 'open', ref_id: 'a', done: false },
    { id: 'done', ref_id: 'a', done: true },
    { id: 'other', ref_id: 'b', done: false },
  ] as Reminder[];
  it('marks it sold, stops only its open reminders and writes the money once', () => {
    const changes = sellAnimal(animal, 55000, reminders, 'Gauri', TODAY);
    expect(
      changes.filter(c => c.table === 'reminders').map(c => c.kind === 'update' && c.id),
    ).toEqual(['open']);
    expect(changes).toContainEqual({
      kind: 'update',
      table: 'animals',
      id: 'a',
      patch: { status: 'sold' },
    });
    expect(rows(changes, 'transactions')).toEqual([
      {
        type: 'income',
        category: 'animal_sale',
        amount: 55000,
        date: TODAY,
        animal_id: 'a',
        note: 'Gauri',
      },
    ]);
  });
  it('writes no money when no price is given', () => {
    expect(rows(sellAnimal(animal, 0, [], 'Gauri', TODAY), 'transactions')).toEqual([]);
  });
});

describe('taking over the record', () => {
  const event = { bull_or_semen: null, result: null, expected_date: null };
  const record: AnimalRecord = {
    transfer_id: 't1',
    price: 55000,
    sold_on: '2026-12-20',
    animal: {
      species: 'cow',
      name: 'Gauri',
      breed: 'Gir',
      tag_no: '7',
      birth_date: '2022-01-01',
      photo_url: 'media:f/p.jpg',
      status: 'milking',
    },
    breeding: [
      { ...event, id: 'b1', type: 'ai', date: '2026-12-10', bull_or_semen: 'HF 12' },
      { ...event, id: 'b0', type: 'calving', date: '2026-08-01' },
    ],
    health: [
      {
        id: 'h1',
        type: 'vaccination',
        name: 'FMD',
        date: '2026-10-01',
        next_due_date: '2027-04-01',
        withdrawal_until: null,
      },
    ],
  };
  const changes = takeOver(record, TODAY);

  it('adds the animal as bought, with its history', () => {
    const [animal] = rows(changes, 'animals');
    expect(animal).toMatchObject({
      name: 'Gauri',
      purchase_price: 55000,
      purchase_date: '2026-12-20',
      mother_id: null,
    });
    expect(rows(changes, 'breeding_events').map(r => r.animal_id)).toEqual([
      animal!.id,
      animal!.id,
    ]);
    expect(rows(changes, 'health_events')[0]).toMatchObject({
      name: 'FMD',
      cost: null,
      vet_name: null,
    });
  });
  it('sets the reminders that follow from it', () => {
    expect(
      rows(changes, 'reminders')
        .map(r => [r.type, r.due_date])
        .sort(),
    ).toEqual([
      ['calving', '2027-09-19'],
      ['heat_check', '2026-12-31'],
      ['pregnancy_check', '2027-02-08'],
      ['vaccination', '2027-04-01'],
    ]);
  });
  it('gives the same rows again, so taking it twice makes no second cow', () => {
    expect(takeOver(record, TODAY)).toEqual(changes);
    const other = takeOver({ ...record, transfer_id: 't2' }, TODAY);
    expect(rows(other, 'animals')[0]!.id).not.toBe(rows(changes, 'animals')[0]!.id);
  });
});

it('sends only the filters that are on', () => {
  expect(browseParams(NO_FILTERS, 0)).toEqual({ sort: 'near', offset: '0' });
  const f = {
    ...NO_FILTERS,
    species: 'cow' as const,
    breeds: ['Gir', 'HF Cross'],
    pregnant: 'no' as const,
    verified: true,
    myDistrict: true,
    maxPrice: 50000,
    search: ' karnal ',
  };
  expect(browseParams(f, 20)).toEqual({
    sort: 'near',
    offset: '20',
    species: 'cow',
    breeds: 'Gir,HF Cross',
    pregnant: 'false',
    verified: 'true',
    my_district: 'true',
    max_price: '50000',
    q: 'karnal',
  });
  expect([filterCount(NO_FILTERS), filterCount(f)]).toEqual([0, 4]);
});
