import type { Profile, SessionFarm, SessionUser } from '@/store/appStore';

/** Name the server gives a farm before the owner has chosen one. */
const DEFAULT_FARM = 'My Farm';

export const isMember = (farm: SessionFarm | null): boolean => farm?.role === 'member';

/** The part of the profile that is the same for everybody on the farm. */
export const farmPart = (p: Profile) => ({
  name: p.farmName.trim() || DEFAULT_FARM,
  village: p.village || null,
  district: p.district || null,
  phone: p.phone || null,
  upi_id: p.upiId || null,
});
export type FarmDetails = ReturnType<typeof farmPart>;

export const fromFarm = (farm: SessionFarm | null) => ({
  farmName: !farm || farm.name === DEFAULT_FARM ? '' : farm.name,
  village: farm?.village ?? '',
  district: farm?.district ?? '',
  phone: farm?.phone ?? '',
  upiId: farm?.upi_id ?? '',
});

/**
 * Profile and first-run state after logging in, joining a farm or leaving one.
 * On the same farm the phone keeps what it has (it may hold changes that are not sent yet).
 * On any other farm the server's details are used, so a new phone does not start from zero.
 */
export function nextSession(
  now: { profile: Profile; onboarded: boolean; user?: SessionUser | null },
  user: SessionUser,
  farm: SessionFarm | null,
): { profile: Profile; onboarded: boolean } {
  const sameUser = now.profile.userId === user.id;
  const sameFarm = !farm || !now.profile.farmId || now.profile.farmId === farm.id;
  const farmId = farm?.id ?? now.profile.farmId;
  // The name was changed here only if it differs from what the server said before. Otherwise
  // the server's is newer: it was changed on another phone with the same login.
  const changedHere = sameUser && now.profile.name && now.profile.name !== now.user?.name;
  const name = (changedHere ? now.profile.name : user.name || (sameUser && now.profile.name)) || '';
  if (sameUser && sameFarm && !isMember(farm)) {
    return { profile: { ...now.profile, name, farmId }, onboarded: now.onboarded };
  }
  const details = fromFarm(farm);
  return {
    profile: {
      ...details,
      phone: details.phone || (isMember(farm) ? '' : user.phone ?? ''),
      name,
      userId: user.id,
      farmId,
    },
    onboarded: isMember(farm) || !!farm?.village,
  };
}
