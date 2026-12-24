/** What changes in the farm's own records when an animal is sold or bought. */
import type { AnimalRecord } from '@/api/mandi';
import {
  insert,
  remove,
  update,
  type Animal,
  type BreedingEvent,
  type Change,
  type HealthEvent,
  type Reminder,
} from '@/repositories/types';
import { breedingReminders } from '@/utils/breeding';
import { healthReminders } from '@/utils/health';
import { takenOverId } from '@/utils/id';

/** Seller: the animal leaves the herd, its reminders stop and the money is written down. */
export function sellAnimal(
  animal: Animal,
  price: number,
  reminders: Reminder[],
  name: string,
  date: string,
): Change[] {
  return [
    ...reminders.filter(r => r.ref_id === animal.id && !r.done).map(r => remove('reminders', r.id)),
    update('animals', animal.id, { status: 'sold' }),
    ...(price > 0
      ? [
          insert('transactions', {
            type: 'income',
            category: 'animal_sale',
            amount: price,
            date,
            animal_id: animal.id,
            note: name,
          }),
        ]
      : []),
  ];
}

/**
 * Buyer: the animal with its health and breeding history, and the reminders that follow from
 * it. Ids are worked out from the hand-over, so taking it twice changes nothing.
 */
export function takeOver(record: AnimalRecord, today: string): Change[] {
  const id = takenOverId(record.transfer_id, 'animal');
  const row = {
    ...record.animal,
    id,
    mother_id: null,
    purchase_price: record.price,
    purchase_date: record.sold_on,
  };
  const breeding = record.breeding.map(e => ({
    ...e,
    id: takenOverId(record.transfer_id, e.id),
    animal_id: id,
  }));
  const health = record.health.map(e => ({
    ...e,
    id: takenOverId(record.transfer_id, e.id),
    animal_id: id,
    cost: null,
    vet_name: null,
  }));
  const animal = row as unknown as Animal;
  return [
    insert('animals', row),
    ...breeding.map(e => insert('breeding_events', e)),
    ...health.map(e => insert('health_events', e)),
    ...breedingReminders(animal, breeding as unknown as BreedingEvent[], [], today),
    ...healthReminders(animal, health as unknown as HealthEvent[], []),
  ];
}
