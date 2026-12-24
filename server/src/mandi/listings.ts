/**
 * Keeps listings in step with the farm's records: animal details, the tick, and closing a
 * listing when the animal is sold, dead or deleted. Buyers see only what is worked out here.
 */
import { and, count, countDistinct, eq, gte, inArray, isNull, lt, or, sql, type SQL } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import {
  animals,
  breedingEvents,
  healthEvents,
  listingMedia,
  listingReports,
  listings,
  milkEntries,
} from '../db/schema.js';
import { addDays, check, indiaDay, REPORTS_HIDE, tickLost, TRACK_DAYS, type Check, type Records } from './verify.js';

export type ListingRow = typeof listings.$inferSelect;
type AnimalRow = typeof animals.$inferSelect;
type BreedingRow = typeof breedingEvents.$inferSelect;

const DAYS_PER_MONTH = 30.44;
/** Old entries only matter for "tracked since". */
const HISTORY_DAYS = 400;
const REFRESH_AT_ONCE = 200;

export const isActiveAnimal = (a: AnimalRow | undefined): a is AnimalRow =>
  !!a && !a.deleted_at && a.status !== 'sold' && a.status !== 'dead';

export function isPregnant(events: Pick<BreedingRow, 'type' | 'date' | 'result'>[]): boolean {
  let pregnant = false;
  for (const e of [...events].sort((a, b) => a.date.localeCompare(b.date))) {
    if (e.type === 'pd') pregnant = e.result === 'pregnant';
    else if (e.type !== 'dry_off') pregnant = false;
  }
  return pregnant;
}

export const ageInMonths = (birth: string | null, today: string): number | null =>
  birth ? Math.max(0, Math.floor((Date.parse(today) - Date.parse(birth)) / 86_400_000 / DAYS_PER_MONTH)) : null;

function factsOf(animal: AnimalRow, events: BreedingRow[], today: string) {
  const calvings = events.filter(e => e.type === 'calving').map(e => e.date).sort();
  return {
    species: animal.species,
    breed: animal.breed,
    age_months: ageInMonths(animal.birth_date, today),
    calvings: calvings.length || null,
    last_calving: calvings.at(-1) ?? null,
    pregnant: animal.status === 'pregnant' || isPregnant(events),
  };
}

export interface AnimalFacts {
  animal: AnimalRow;
  facts: ReturnType<typeof factsOf>;
  records: Omit<Records, 'hasVideo'>;
}

/** Everything the listings of these animals need, in one trip to the database. */
export async function loadAnimals(db: Db, ids: string[], today = indiaDay()): Promise<Map<string, AnimalFacts>> {
  if (!ids.length) return new Map();
  const [rows, milk, health, breeding] = await db.batch([
    db.select().from(animals).where(inArray(animals.id, ids)),
    db
      .select({
        animal_id: milkEntries.animal_id,
        date: milkEntries.date,
        litres: milkEntries.litres,
        created_at: milkEntries.created_at,
      })
      .from(milkEntries)
      .where(
        and(
          inArray(milkEntries.animal_id, ids),
          isNull(milkEntries.deleted_at),
          gte(milkEntries.date, addDays(today, -HISTORY_DAYS)),
          lt(milkEntries.date, today),
        ),
      ),
    db
      .selectDistinct({ animal_id: healthEvents.animal_id, name: healthEvents.name })
      .from(healthEvents)
      .where(
        and(
          inArray(healthEvents.animal_id, ids),
          eq(healthEvents.type, 'vaccination'),
          isNull(healthEvents.deleted_at),
        ),
      )
      .orderBy(healthEvents.name),
    db
      .select()
      .from(breedingEvents)
      .where(and(inArray(breedingEvents.animal_id, ids), isNull(breedingEvents.deleted_at))),
  ]);
  return new Map(
    rows.map(animal => {
      const events = breeding.filter(b => b.animal_id === animal.id);
      return [
        animal.id,
        {
          animal,
          facts: factsOf(animal, events, today),
          records: {
            milk: milk
              .filter(m => m.animal_id === animal.id)
              .map(m => ({ date: m.date, litres: Number(m.litres), created_at: m.created_at })),
            vaccinations: health.filter(h => h.animal_id === animal.id).map(h => h.name),
            hasBreeding: events.length > 0,
          },
        },
      ];
    }),
  );
}

export const checkAnimal = (a: AnimalFacts, hasVideo: boolean, today = indiaDay()): Check =>
  check({ ...a.records, hasVideo }, today);

/** How many different people reported this animal, also on earlier listings of it. */
export async function reportersOf(db: Db, animalIds: string[]): Promise<Map<string, number>> {
  if (!animalIds.length) return new Map();
  const rows = await db
    .select({ id: listingReports.animal_id, n: countDistinct(listingReports.reporter_id) })
    .from(listingReports)
    .where(inArray(listingReports.animal_id, animalIds))
    .groupBy(listingReports.animal_id);
  return new Map(rows.map(r => [r.id!, r.n]));
}

/** Works the given active listings out again from the records of today. */
async function refresh(db: Db, which: SQL): Promise<void> {
  const today = indiaDay();
  const rows = await db
    .select()
    .from(listings)
    .where(and(eq(listings.status, 'active'), isNull(listings.deleted_at), which))
    .orderBy(sql`${listings.checked_on} asc nulls first`)
    .limit(REFRESH_AT_ONCE);
  if (!rows.length) return;
  const ids = [...new Set(rows.flatMap(r => (r.animal_id ? [r.animal_id] : [])))];
  const [found, reporters, videos] = await Promise.all([
    loadAnimals(db, ids, today),
    reportersOf(db, ids),
    db
      .select({ id: listingMedia.listing_id, n: count() })
      .from(listingMedia)
      .where(
        and(
          inArray(listingMedia.listing_id, rows.map(r => r.id)),
          eq(listingMedia.type, 'video'),
          isNull(listingMedia.deleted_at),
        ),
      )
      .groupBy(listingMedia.listing_id),
  ]);
  const updates = rows.map(row => {
    const known = row.animal_id ? found.get(row.animal_id) : undefined;
    let set: Partial<ListingRow>;
    if (!known || !isActiveAnimal(known.animal)) {
      const sold = known?.animal.status === 'sold' && !known.animal.deleted_at;
      set = { status: sold ? 'sold' : 'removed', sold_at: sold ? new Date() : null };
    } else {
      const people = reporters.get(row.animal_id!) ?? 0;
      set = { ...known.facts, checked_on: today, hidden: row.hidden || people >= REPORTS_HIDE };
      if (row.listing_type === 'verified') {
        const c = checkAnimal(known, videos.some(v => v.id === row.id), today);
        set.tick_lost = tickLost(c, people);
        set.proof = c.proof;
        if (c.proof.average) set.milk_per_day = String(c.proof.average);
      }
    }
    return db
      .update(listings)
      .set(set)
      .where(and(eq(listings.id, row.id), eq(listings.status, 'active')));
  });
  await db.batch(updates as unknown as Parameters<Db['batch']>[0]);
}

/** After a phone has sent records. */
export const refreshFarm = (db: Db, farmIds: string[]) => refresh(db, inArray(listings.farm_id, farmIds));

export const refreshListing = (db: Db, id: string) => refresh(db, eq(listings.id, id));

/** Once a day for each listing: a diary that is no longer kept is also a change. */
export const refreshOld = (db: Db) =>
  refresh(db, or(isNull(listings.checked_on), lt(listings.checked_on, indiaDay()))!);
