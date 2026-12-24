/** Breeding dates, vaccines and the reminders that follow from them. */
import type { Animal, BreedingEvent, Change, HealthEvent, Reminder } from '@/repositories/types';
import { addBreeding, breedingPlan, expectedCalving, removeBreeding } from '../breeding';
import {
  addHealth,
  nextDose,
  removeHealth,
  vaccinateHerd,
  vaccinesFor,
  vaccineState,
} from '../health';

const base = { farm_id: 'f', created_at: '', updated_at: '', deleted_at: null };
const NOW = '2026-12-21';
const animal = (part: Partial<Animal> = {}) =>
  ({ ...base, id: 'a', species: 'cow', status: 'milking', birth_date: null, ...part } as Animal);
const event = (type: BreedingEvent['type'], date: string, result: string | null = null) =>
  ({ ...base, id: `${type}${date}`, animal_id: 'a', type, date, result } as BreedingEvent);
const dose = (name: string, date: string, next_due_date: string | null = null) =>
  ({
    ...base,
    id: name + date,
    animal_id: 'a',
    type: 'vaccination',
    name,
    date,
    next_due_date,
  } as HealthEvent);
const vaccine = (name: string, species: Animal['species'] = 'cow') =>
  vaccinesFor(species).find(v => v.name === name)!;

/** Reminders after the changes, the way the database would hold them. */
function apply(reminders: Reminder[], changes: Change[]): Reminder[] {
  let rows = [...reminders];
  for (const c of changes) {
    if (c.table !== 'reminders') continue;
    if (c.kind === 'insert') rows.push({ ...base, ...c.row } as Reminder);
    if (c.kind === 'update' && c.patch.deleted_at) rows = rows.filter(r => r.id !== c.id);
  }
  return rows;
}
const show = (rows: Reminder[]) => rows.map(r => `${r.type} ${r.due_date}`).sort();
const input = { bull: null, result: null, calves: [] };

describe('breeding plan', () => {
  const plan = (...events: BreedingEvent[]) => breedingPlan('cow', events).map(p => p.type);
  const ai = event('ai', '2026-10-01');
  it('follows the records in date order, whatever order they were written in', () => {
    expect(plan(event('pd', '2026-12-01', 'pregnant'), ai)).toEqual(['calving']);
    expect(plan(event('calving', '2026-12-20'), ai)).toEqual([]);
    expect(plan(ai, event('pd', '2026-12-01', 'not_pregnant'))).toEqual(['heat_check']);
  });
  it('drops the calving date when heat comes back', () => {
    const back = event('heat', '2026-10-22');
    expect(expectedCalving(animal(), [ai])).toBe('2027-07-11');
    expect(expectedCalving(animal(), [ai, back])).toBeNull();
  });
  it('treats heat on the day of the AI, or just after it, as the same heat', () => {
    expect(plan(ai, event('heat', '2026-10-01'))).toContain('calving');
    expect(plan(ai, event('heat', '2026-10-03'))).toContain('calving');
  });
  it('keeps the calving date when the animal stops milking', () => {
    expect(plan(ai, event('dry_off', '2026-12-10'))).toContain('calving');
  });
  it('knows the days of each kind of animal', () => {
    const calving = (s: Animal['species']) =>
      breedingPlan(s, [event('ai', '2026-01-01')]).find(p => p.type === 'calving')?.due;
    expect([calving('cow'), calving('buffalo'), calving('goat')]).toEqual([
      '2026-10-11',
      '2026-11-07',
      '2026-05-31',
    ]);
    expect(breedingPlan('sheep', [event('heat', '2026-01-01')])[0]?.due).toBe('2026-01-18');
  });
});

describe('saving breeding records', () => {
  const ai = event('ai', '2026-12-20');
  const saved = apply(
    [],
    addBreeding(animal(), { ...input, type: 'ai', date: ai.date }, [], [], NOW),
  );
  it('makes the reminders, and takes them away with the record', () => {
    expect(show(saved)).toEqual([
      'calving 2027-09-29',
      'heat_check 2027-01-10',
      'pregnancy_check 2027-02-18',
    ]);
    expect(apply(saved, removeBreeding(animal(), ai.id, [ai], saved, NOW))).toEqual([]);
  });
  it('an old record written late changes neither reminders nor status', () => {
    const late = addBreeding(
      animal({ status: 'pregnant' }),
      { ...input, type: 'calving', date: '2025-01-01' },
      [ai],
      saved,
      NOW,
    );
    expect(show(apply(saved, late))).toEqual(show(saved));
    expect(late.some(c => c.table === 'animals')).toBe(false);
  });
  it('does not bring back a reminder that was ticked', () => {
    const ticked = saved.map(r => (r.type === 'heat_check' ? { ...r, done: true } : r));
    const more = addBreeding(animal(), { ...input, type: 'dry_off', date: NOW }, [ai], ticked, NOW);
    expect(apply(ticked, more).filter(r => r.type === 'heat_check')).toHaveLength(1);
  });
  it('gives the same reminder id on two phones', () => {
    const ids = () =>
      addBreeding(animal(), { ...input, type: 'heat', date: NOW }, [], [], NOW).flatMap(c =>
        c.table === 'reminders' && c.kind === 'insert' ? [c.row.id] : [],
      );
    expect(ids()).toEqual(ids());
  });
  it('adds the calves with mother, breed and birth date', () => {
    const changes = addBreeding(
      animal({ status: 'dry', breed: 'Gir' }),
      { ...input, type: 'calving', date: NOW, calves: ['Moti', null] },
      [],
      [],
      NOW,
    );
    const calves = changes.filter(c => c.table === 'animals' && c.kind === 'insert');
    expect(calves).toHaveLength(2);
    expect(calves[0]).toMatchObject({
      row: { name: 'Moti', status: 'calf', mother_id: 'a', breed: 'Gir', birth_date: NOW },
    });
    expect(changes).toContainEqual(
      expect.objectContaining({ table: 'animals', kind: 'update', id: 'a' }),
    );
  });
  it('makes no reminders for an animal that was sold', () => {
    const c = addBreeding(
      animal({ status: 'sold' }),
      { ...input, type: 'ai', date: NOW },
      [],
      [],
      NOW,
    );
    expect(c.map(x => x.table)).toEqual(['breeding_events']);
  });
});

describe('vaccines', () => {
  it('lists only vaccines for that kind of animal', () => {
    expect(vaccinesFor('goat').map(v => v.name)).toEqual(['PPR', 'FMD', 'ET', 'HS', 'Pox']);
    expect(vaccinesFor('buffalo').map(v => v.name)).not.toContain('Theileria');
  });
  it('gives a young one its second dose after 4 weeks, a grown one the normal gap', () => {
    const calf = animal({ birth_date: '2026-08-01' });
    expect(nextDose(vaccine('FMD'), calf, NOW, [])).toBe('2027-01-18');
    expect(nextDose(vaccine('FMD'), calf, NOW, [dose('FMD', '2026-11-20')])).toBe('2027-06-21');
    expect(nextDose(vaccine('FMD'), animal(), NOW, [])).toBe('2027-06-21');
    expect(nextDose(vaccine('Brucella'), calf, NOW, [])).toBeNull();
  });
  it('knows late, soon, fine, too young and no record', () => {
    const at = (h: HealthEvent[], a = animal(), v = 'FMD') =>
      vaccineState(vaccine(v), a, h, NOW)?.state;
    expect(at([dose('FMD', '2026-01-01')])).toBe('late');
    expect(at([dose(' fmd ', '2026-07-10')])).toBe('soon');
    expect(at([dose('FMD', '2026-12-01')])).toBe('ok');
    expect(at([dose('FMD', '2026-01-01'), dose('FMD', '2026-12-01')])).toBe('ok');
    expect(at([dose('FMD', '2026-01-01', '2027-06-01')])).toBe('ok'); // the date from the vet wins
    expect(at([])).toBe('none');
    expect(at([], animal({ birth_date: '2026-12-01', status: 'calf' }))).toBe('young');
    expect(at([dose('Brucella', '2020-01-01')], animal(), 'Brucella')).toBe('done');
    expect(at([], animal(), 'Brucella')).toBeUndefined(); // too late for a grown cow
    expect(at([], animal({ status: 'dead' }))).toBeUndefined();
  });
});

describe('saving health records', () => {
  const record = (date: string, next_due_date: string | null, name = 'FMD') => ({
    type: 'vaccination' as const,
    name,
    date,
    next_due_date,
    cost: null,
    vet_name: null,
  });
  const first = dose('FMD', '2026-06-20', '2026-12-25');
  const open = apply([], addHealth(animal(), record(first.date, first.next_due_date), [], []));
  it('a new dose replaces the old reminder, and deleting it brings the old one back', () => {
    const second = dose('FMD', NOW, '2027-06-21');
    const after = apply(open, addHealth(animal(), record(NOW, '2027-06-21'), [first], open));
    expect(show(after)).toEqual(['vaccination 2027-06-21']);
    const undone = apply(after, removeHealth(animal(), second.id, [first, second], after));
    expect(show(undone)).toEqual(['vaccination 2026-12-25']);
  });
  it('an older dose written late keeps the newer reminder', () => {
    const late = addHealth(animal(), record('2025-12-20', '2026-06-20'), [first], open);
    expect(show(apply(open, late))).toEqual(['vaccination 2026-12-25']);
  });
  it('leaves reminders of other vaccines alone', () => {
    const more = apply(open, addHealth(animal(), record(NOW, '2027-12-21', 'HS'), [first], open));
    expect(show(more)).toEqual(['vaccination 2026-12-25', 'vaccination 2027-12-21']);
  });
  it('writes a camp day once for each animal', () => {
    const herd = [animal(), animal({ id: 'b' })];
    const changes = vaccinateHerd(vaccine('FMD'), herd, NOW, [dose('FMD', NOW)], []);
    expect(changes.filter(c => c.table === 'health_events')).toHaveLength(1);
  });
});
