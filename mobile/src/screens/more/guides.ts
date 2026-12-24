import type { IconName } from '@/components';
import type { AppStackParamList } from '@/navigation/types';

/** Where the button under a guide goes: the page itself, so the farmer can start right away. */
type Target = {
  [K in keyof AppStackParamList]: { screen: K; params?: AppStackParamList[K] };
}[keyof AppStackParamList];

/** Texts: help.clip_<name> is the title, help.steps_<name> has one step per line. */
export const GUIDES = {
  animal: { icon: 'cow', to: { screen: 'AnimalForm' } },
  milk: { icon: 'water', to: { screen: 'MilkEntry' } },
  feed: { icon: 'sack', to: { screen: 'Dhaana' } },
  bill: {
    icon: 'receipt',
    to: { screen: 'Tabs', params: { screen: 'Khata', params: { tab: 'customers' } } },
  },
  sell: { icon: 'storefront', to: { screen: 'CreateListing' } },
  family: { icon: 'account-group', to: { screen: 'Family' } },
  offline: { icon: 'cloud-sync-outline', to: { screen: 'Backup' } },
} as const satisfies Record<string, { icon: IconName; to: Target }>;

export type GuideName = keyof typeof GUIDES;
export const GUIDE_NAMES = Object.keys(GUIDES) as GuideName[];
