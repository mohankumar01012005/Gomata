import type { Profile, SessionFarm, SessionUser } from '@/store/appStore';
import { laterThan } from '../id';
import { farmPart, fromFarm, nextSession } from '../session';

const user = { id: 'u1', name: 'Ramesh', phone: null } as SessionUser;
const blank: Profile = { name: '', farmName: '', village: '', district: '', phone: '', userId: '' };
const local: Profile = {
  ...blank,
  name: 'Ramesh K',
  village: 'Rampur',
  userId: 'u1',
  farmId: 'f1',
};
const farm = (more: Partial<SessionFarm> = {}): SessionFarm => ({
  id: 'f1',
  name: 'My Farm',
  role: 'owner',
  ...more,
});

describe('profile after logging in', () => {
  it('keeps what this phone has on the same farm, also from older versions', () => {
    const now = { profile: local, onboarded: true };
    expect(nextSession(now, user, farm({ village: 'Old name' }))).toEqual(now);
    const { farmId, ...older } = local;
    expect(nextSession({ profile: older, onboarded: true }, user, farm())).toEqual({
      profile: { ...older, farmId },
      onboarded: true,
    });
  });
  it('takes a name that was changed on another phone, but never loses one changed here', () => {
    const before = { ...user, name: 'Ramesh K' };
    const renamed = { ...user, name: 'Ramesh Kumar' };
    const now = { profile: local, onboarded: true, user: before };
    expect(nextSession(now, renamed, farm()).profile.name).toBe('Ramesh Kumar');
    const mine = { ...now, profile: { ...local, name: 'R. K.' } };
    expect(nextSession(mine, before, farm()).profile.name).toBe('R. K.');
    // Nothing on the server: keep ours.
    expect(nextSession(now, { ...user, name: null }, farm()).profile.name).toBe('Ramesh K');
  });
  it('starts the first-run questions only for a farm that was never set up', () => {
    const now = { profile: blank, onboarded: false };
    expect(nextSession(now, user, farm()).onboarded).toBe(false);
    expect(nextSession(now, user, farm({ village: 'Rampur' })).onboarded).toBe(true);
    expect(nextSession(now, user, farm({ role: 'member' })).onboarded).toBe(true);
  });
  it('shows the bills of the family farm, never the UPI ID of the member', () => {
    const mine = { ...local, upiId: 'me@upi', phone: '+919000000000' };
    const shared = farm({ id: 'f2', role: 'member', name: 'Sita Dairy', upi_id: 'sita@upi' });
    expect(nextSession({ profile: mine, onboarded: true }, user, shared).profile).toMatchObject({
      name: 'Ramesh K',
      farmName: 'Sita Dairy',
      upiId: 'sita@upi',
      phone: '',
    });
  });
  it('sends and reads the same details', () => {
    const full = { ...local, farmName: 'Dairy', upiId: 'a@upi', phone: '+919876543210' };
    expect(fromFarm({ id: 'f1', ...farmPart(full) })).toMatchObject({
      farmName: 'Dairy',
      upiId: 'a@upi',
      village: 'Rampur',
    });
    expect(fromFarm(farm()).farmName).toBe('');
  });
});

it('always gives a later time than the version it replaces', () => {
  expect(laterThan('2099-01-01T00:00:00.000Z')).toBe('2099-01-01T00:00:00.001Z');
  expect(laterThan('2020-01-01T00:00:00.000Z') > '2026').toBe(true);
  expect(laterThan(null) > '2026').toBe(true);
});
