import {
  insert,
  remove,
  update,
  type Animal,
  type AnimalStatus,
  type BreedingEvent,
  type BreedingType,
  type Change,
  type NewRow,
  type Reminder,
  type Species,
} from '@/repositories/types';
import { addDays, daysBetween } from './date';
import { isActive } from './feed';
import { newId } from './id';
import { reminderChanges, type Planned } from './reminders';

export const GESTATION_DAYS: Record<Species, number> = {
  cow: 283,
  buffalo: 310,
  goat: 150,
  sheep: 150,
};
/** Days from one heat to the next. */
export const HEAT_DAYS: Record<Species, number> = { cow: 21, buffalo: 21, goat: 21, sheep: 17 };
export const PREGNANCY_CHECK_DAYS = 60;
/** A heat written this soon after the AI is still the same heat. */
const SAME_HEAT_DAYS = 10;

const BREEDING_REMINDERS = ['heat_check', 'pregnancy_check', 'calving'] as const;
/** Order of events on the same day: AI is done because of the heat, not the other way round. */
const RANK: Record<BreedingType, number> = { heat: 0, ai: 1, pd: 2, dry_off: 3, calving: 4 };

type Event = Pick<BreedingEvent, 'type' | 'date' | 'result'>;

/** What comes next, worked out from all breeding records of one animal. */
export function breedingPlan(species: Species, events: Event[]): Planned[] {
  const plan = (type: Planned['type'], date: string, days: number): Planned => ({
    type,
    due: addDays(date, days),
    label: null,
  });
  let next: Planned[] = [];
  let lastAi: string | null = null;
  const ordered = [...events].sort(
    (a, b) => a.date.localeCompare(b.date) || RANK[a.type] - RANK[b.type],
  );
  for (const e of ordered) {
    const heatCheck = plan('heat_check', e.date, HEAT_DAYS[species]);
    if (e.type === 'heat') {
      if (lastAi && daysBetween(lastAi, e.date) < SAME_HEAT_DAYS) continue;
      next = [heatCheck];
    } else if (e.type === 'ai') {
      lastAi = e.date;
      next = [
        heatCheck,
        plan('pregnancy_check', e.date, PREGNANCY_CHECK_DAYS),
        plan('calving', e.date, GESTATION_DAYS[species]),
      ];
    } else if (e.type === 'pd') {
      next = e.result === 'pregnant' ? next.filter(p => p.type === 'calving') : [heatCheck];
    } else if (e.type === 'calving') {
      lastAi = null;
      next = [];
    }
  }
  return next;
}

export const expectedCalving = (animal: Animal, events: BreedingEvent[]): string | null =>
  breedingPlan(
    animal.species,
    events.filter(e => e.animal_id === animal.id),
  ).find(p => p.type === 'calving')?.due ?? null;

/** Makes the open reminders of an animal follow its breeding records. */
export function breedingReminders(
  animal: Animal,
  events: Event[],
  reminders: Reminder[],
  today: string,
) {
  // Dates that passed before the record was written are of no use as a reminder.
  const plan = isActive(animal) ? breedingPlan(animal.species, events) : [];
  const open = (p: Planned) =>
    p.due >= today ||
    reminders.some(r => r.ref_id === animal.id && r.type === p.type && r.due_date === p.due);
  return reminderChanges(animal.id, BREEDING_REMINDERS, plan.filter(open), reminders);
}

function statusAfter(animal: Animal, e: Event): AnimalStatus | null {
  if (!isActive(animal)) return null;
  if (e.type === 'calving') return 'milking';
  if (e.type === 'dry_off') return 'dry';
  if (e.type === 'pd' && e.result === 'pregnant')
    return animal.status === 'dry' ? 'pregnant' : null;
  // Not pregnant after all.
  if (e.type === 'heat' || e.type === 'pd') return animal.status === 'pregnant' ? 'dry' : null;
  return null;
}

export interface NewBreeding {
  type: BreedingType;
  date: string;
  bull: string | null;
  result: 'pregnant' | 'not_pregnant' | null;
  /** Names for the calves to add; only used for a calving. */
  calves: (string | null)[];
}

/** Everything that changes when a breeding record is saved. */
export function addBreeding(
  animal: Animal,
  input: NewBreeding,
  events: BreedingEvent[],
  reminders: Reminder[],
  today: string,
): Change[] {
  const mine = events.filter(e => e.animal_id === animal.id);
  const event = {
    type: input.type,
    date: input.date,
    bull_or_semen: input.type === 'ai' ? input.bull : null,
    result: input.type === 'pd' ? input.result : null,
  };
  const changes: Change[] = [
    insert('breeding_events', {
      ...event,
      animal_id: animal.id,
      expected_date:
        input.type === 'ai' ? addDays(input.date, GESTATION_DAYS[animal.species]) : null,
    }),
    ...breedingReminders(animal, [...mine, event], reminders, today),
  ];
  // An old record written late must not change what the animal is now.
  const status = mine.some(e => e.date > input.date) ? null : statusAfter(animal, event);
  if (status && status !== animal.status) {
    changes.push(update('animals', animal.id, { status }));
  }
  if (input.type === 'calving') {
    for (const name of input.calves) {
      const calf: NewRow<Animal> & { id: string } = {
        id: newId(),
        species: animal.species,
        name,
        breed: animal.breed,
        tag_no: null,
        birth_date: input.date,
        photo_url: null,
        status: 'calf',
        mother_id: animal.id,
        purchase_price: null,
        purchase_date: null,
      };
      changes.push(insert('animals', calf));
    }
  }
  return changes;
}

/** Deletes a record together with the reminders that came from it. */
export function removeBreeding(
  animal: Animal,
  id: string,
  events: BreedingEvent[],
  reminders: Reminder[],
  today: string,
): Change[] {
  const left = events.filter(e => e.animal_id === animal.id && e.id !== id);
  return [remove('breeding_events', id), ...breedingReminders(animal, left, reminders, today)];
}
