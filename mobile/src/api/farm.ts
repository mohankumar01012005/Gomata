import type { SessionFarm } from '@/store/appStore';
import type { FarmDetails } from '@/utils/session';
import { api } from './client';

export interface FarmPerson {
  user_id: string;
  name: string | null;
  role: 'owner' | 'member';
  you: boolean;
}
export interface FarmInvite {
  id: string;
  name: string;
  phone: string;
  code: string;
  expires_at: string;
}
export interface FarmPeople {
  farm: SessionFarm;
  members: FarmPerson[];
  invites: FarmInvite[];
}

export const fetchPeople = async (): Promise<FarmPeople> => (await api.get('/farm')).data;

export const saveFarm = async (farm: FarmDetails): Promise<void> => {
  await api.patch('/farm', farm);
};

export const invitePerson = async (who: { name: string; phone: string }): Promise<FarmInvite> =>
  (await api.post('/farm/invites', who)).data.invite;

export const cancelInvite = async (id: string): Promise<void> => {
  await api.delete(`/farm/invites/${id}`);
};

export const joinFarm = async (code: string): Promise<SessionFarm> =>
  (await api.post('/farm/join', { code })).data.farm;

/** The owner removes somebody, or a member leaves. Returns the farm you are on afterwards. */
export const removePerson = async (userId: string): Promise<SessionFarm | null> =>
  (await api.delete(`/farm/members/${userId}`)).data.farm;
