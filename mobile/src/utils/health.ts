import {
  insert,
  remove,
  type Animal,
  type Change,
  type HealthEvent,
  type HealthType,
  type Reminder,
  type Species,
} from '@/repositories/types';
import { addDays, daysBetween } from './date';
import { isActive } from './feed';
import { reminderChanges, type Planned } from './reminders';

const MONTH = 30.44;
const HALF_YEAR = 182;
const YEAR = 365;
const BOOSTER = 28;

export interface Vaccine {
  name: 'FMD' | 'HS' | 'BQ' | 'LSD' | 'Brucella' | 'Theileria' | 'Anthrax' | 'PPR' | 'ET' | 'Pox';
  species: Species[];
  /** Age in months at the first dose, and the last age when it can still be given. */
  from: number;
  until?: number;
  /** Days to a second dose for young animals. */
  booster?: number;
  /** Days to the next dose; null means once in a lifetime. */
  every: number | null;
  /** Not for every farm or animal: ask the vet first. */
  ask?: 'area' | 'female' | 'crossbred';
}

/**
 * Cattle and buffalo: NDDB Handbook of Good Dairy Husbandry Practices (first dose, booster and
 * repeat). LSD: goat pox vaccine from 4 months, yearly as WOAH advises.
 * Goats and sheep: ICAR-CIRG Annual Goat Health Calendar. Where it says "6 or 12 months, as the
 * maker recommends", FMD is 6 months and the others 12.
 * The farmer can always change the date, because a vet or a camp may follow another plan.
 */
export const VACCINES: Vaccine[] = [
  { name: 'FMD', species: ['cow', 'buffalo'], from: 4, booster: BOOSTER, every: HALF_YEAR },
  { name: 'HS', species: ['cow', 'buffalo'], from: 6, every: YEAR },
  { name: 'BQ', species: ['cow', 'buffalo'], from: 6, every: YEAR },
  { name: 'LSD', species: ['cow', 'buffalo'], from: 4, every: YEAR },
  {
    name: 'Brucella',
    species: ['cow', 'buffalo'],
    from: 4,
    until: 8,
    every: null,
    ask: 'female',
  },
  { name: 'Theileria', species: ['cow'], from: 3, every: null, ask: 'crossbred' },
  { name: 'Anthrax', species: ['cow', 'buffalo'], from: 4, every: YEAR, ask: 'area' },
  { name: 'PPR', species: ['goat', 'sheep'], from: 3, every: 3 * YEAR },
  { name: 'FMD', species: ['goat', 'sheep'], from: 4, booster: BOOSTER, every: HALF_YEAR },
  { name: 'ET', species: ['goat', 'sheep'], from: 4, booster: BOOSTER, every: YEAR },
  { name: 'HS', species: ['goat', 'sheep'], from: 4, booster: BOOSTER, every: YEAR },
  { name: 'Pox', species: ['goat', 'sheep'], from: 4, booster: BOOSTER, every: YEAR },
];

export const vaccinesFor = (species: Species): Vaccine[] =>
  VACCINES.filter(v => v.species.includes(species));

const key = (name: string) => name.trim().toLowerCase();
const monthsOld = (animal: Animal, on: string): number | null =>
  animal.birth_date ? daysBetween(animal.birth_date, on) / MONTH : null;

const dosesOf = (vaccine: string, animalId: string, health: HealthEvent[]) =>
  health
    .filter(
      h => h.animal_id === animalId && h.type === 'vaccination' && key(h.name) === key(vaccine),
    )
    .sort((a, b) => b.date.localeCompare(a.date));

/** Usual date of the dose after this one; null when it is given once in a lifetime. */
export function nextDose(
  vaccine: Vaccine,
  animal: Animal,
  date: string,
  health: HealthEvent[],
): string | null {
  const first = !dosesOf(vaccine.name, animal.id, health).some(h => h.date < date);
  const age = monthsOld(animal, date);
  const young = age === null ? animal.status === 'calf' : age < 12;
  if (vaccine.booster && first && young) return addDays(date, vaccine.booster);
  return vaccine.every === null ? null : addDays(date, vaccine.every);
}

export const SOON_DAYS = 30;
export type VaccineState = 'late' | 'soon' | 'none' | 'ok' | 'young' | 'done';

/** Where one animal stands with one vaccine, or null when it does not apply to the animal. */
export function vaccineState(
  vaccine: Vaccine,
  animal: Animal,
  health: HealthEvent[],
  today: string,
): { state: VaccineState; due: string | null } | null {
  if (!vaccine.species.includes(animal.species) || !isActive(animal)) return null;
  const last = dosesOf(vaccine.name, animal.id, health)[0];
  if (last) {
    const due =
      last.next_due_date ?? (vaccine.every === null ? null : addDays(last.date, vaccine.every));
    if (!due) return { state: 'done', due: null };
    if (due < today) return { state: 'late', due };
    return { state: due <= addDays(today, SOON_DAYS) ? 'soon' : 'ok', due };
  }
  const age = monthsOld(animal, today);
  if (vaccine.until !== undefined) {
    // Only for calves of the right age; a grown animal without a record is not a problem.
    if (age === null ? animal.status !== 'calf' : age > vaccine.until) return null;
  }
  if (animal.birth_date && age !== null && age < vaccine.from) {
    const due = addDays(animal.birth_date, Math.round(vaccine.from * MONTH));
    return { state: due <= addDays(today, SOON_DAYS) ? 'soon' : 'young', due };
  }
  return { state: 'none', due: null };
}

type Dose = Pick<HealthEvent, 'type' | 'name' | 'date' | 'next_due_date'>;
const HEALTH_REMINDERS = ['vaccination', 'deworming'] as const;

/** The next date of every vaccine and dewormer, from the latest dose of each. */
export function healthPlan(doses: Dose[]): Planned[] {
  const latest = new Map<string, Dose>();
  for (const d of doses) {
    if (d.type === 'treatment') continue;
    const id = `${d.type}:${key(d.name)}`;
    const old = latest.get(id);
    if (!old || d.date >= old.date) latest.set(id, d);
  }
  return [...latest.values()].flatMap(d =>
    d.next_due_date
      ? [{ type: d.type as 'vaccination' | 'deworming', due: d.next_due_date, label: d.name }]
      : [],
  );
}

/** Makes the open reminders of an animal follow its doses. */
export const healthReminders = (animal: Animal, doses: Dose[], reminders: Reminder[]) =>
  reminderChanges(
    animal.id,
    HEALTH_REMINDERS,
    isActive(animal) ? healthPlan(doses) : [],
    reminders,
  );

export interface NewHealth {
  type: HealthType;
  name: string;
  date: string;
  next_due_date: string | null;
  cost: number | null;
  vet_name: string | null;
}

/** Everything that changes when a health record is saved. */
export function addHealth(
  animal: Animal,
  input: NewHealth,
  health: HealthEvent[],
  reminders: Reminder[],
): Change[] {
  const event = {
    ...input,
    next_due_date: input.type === 'treatment' ? null : input.next_due_date,
  };
  const mine = health.filter(h => h.animal_id === animal.id);
  return [
    insert('health_events', { ...event, animal_id: animal.id, withdrawal_until: null }),
    ...healthReminders(animal, [...mine, event], reminders),
  ];
}

/** Deletes a record; the reminder goes back to what the dose before it says. */
export function removeHealth(
  animal: Animal,
  id: string,
  health: HealthEvent[],
  reminders: Reminder[],
): Change[] {
  const left = health.filter(h => h.animal_id === animal.id && h.id !== id);
  return [remove('health_events', id), ...healthReminders(animal, left, reminders)];
}

/** One vaccine for many animals, as on a vaccination camp day. */
export function vaccinateHerd(
  vaccine: Vaccine,
  animals: Animal[],
  date: string,
  health: HealthEvent[],
  reminders: Reminder[],
): Change[] {
  return animals
    .filter(a => !dosesOf(vaccine.name, a.id, health).some(h => h.date === date))
    .flatMap(a =>
      addHealth(
        a,
        {
          type: 'vaccination',
          name: vaccine.name,
          date,
          next_due_date: nextDose(vaccine, a, date, health),
          cost: null,
          vet_name: null,
        },
        health,
        reminders,
      ),
    );
}
