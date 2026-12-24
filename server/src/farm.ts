/** Who may use which farm. Every route asks here, so a removed member is locked out at once. */
import { and, desc, eq, isNull, sql } from 'drizzle-orm';
import type { Db } from './db/client.js';
import { farmMembers, farms, users } from './db/schema.js';

export type FarmRow = typeof farms.$inferSelect;
export interface MyFarm {
  farm: FarmRow;
  role: 'owner' | 'member';
}

const asRole = (role: string): MyFarm['role'] => (role === 'owner' ? 'owner' : 'member');

/** Farms this user belongs to right now. */
export async function farmIdsOf(db: Db, userId: string): Promise<string[]> {
  const rows = await db
    .select({ farm_id: farmMembers.farm_id })
    .from(farmMembers)
    .where(and(eq(farmMembers.user_id, userId), isNull(farmMembers.deleted_at)));
  return rows.map(r => r.farm_id);
}

/** The farm the user works on: the one they joined last, otherwise their own. */
export async function currentFarm(db: Db, userId: string): Promise<MyFarm | null> {
  const [row] = await db
    .select({ farm: farms, role: farmMembers.role })
    .from(farmMembers)
    .innerJoin(farms, eq(farms.id, farmMembers.farm_id))
    .innerJoin(users, eq(users.id, farmMembers.user_id))
    .where(and(eq(farmMembers.user_id, userId), isNull(farmMembers.deleted_at), isNull(farms.deleted_at)))
    .orderBy(
      desc(sql`coalesce(${farms.id} = ${users.farm_id}, false)`),
      desc(sql`coalesce(${farms.owner_id} = ${users.id}, false)`),
    )
    .limit(1);
  return row ? { farm: row.farm, role: asRole(row.role) } : null;
}

/** What the phone may know about the farm. */
export const publicFarm = ({ farm, role }: MyFarm) => ({
  id: farm.id,
  name: farm.name,
  village: farm.village,
  district: farm.district,
  phone: farm.phone,
  upi_id: farm.upi_id,
  role,
});
