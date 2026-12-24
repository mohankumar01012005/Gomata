import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import i18n, { type LanguageCode } from '@/i18n';
import { nextSession } from '@/utils/session';
import { DEFAULT_NOTIFY, type NotifySettings } from '@/utils/tasks';
import { kvStorage } from './kvStorage';

export interface SessionUser {
  id: string;
  email: string | null;
  phone: string | null;
  name: string | null;
  language: LanguageCode;
  farm_id: string | null;
}

export interface SessionFarm {
  id: string;
  name: string;
  village?: string | null;
  district?: string | null;
  phone?: string | null;
  upi_id?: string | null;
  /** Missing in sessions saved by older versions: those are always the owner. */
  role?: 'owner' | 'member';
}

/** Filled in during first-run setup, editable under More. */
export interface Profile {
  name: string;
  farmName: string;
  village: string;
  district: string;
  /** Contact number shown on bills and Mandi listings (optional). */
  phone: string;
  /** For the QR code on milk bills. */
  upiId?: string;
  /** User the profile belongs to, so another login starts its own setup. */
  userId: string;
  farmId?: string;
}

const EMPTY_PROFILE: Profile = {
  name: '',
  farmName: '',
  village: '',
  district: '',
  phone: '',
  userId: '',
};

interface AppState {
  /** null until the user picks one on first launch */
  language: LanguageCode | null;
  // In the database of the app, which other apps cannot read and Android does not back up
  // (allowBackup=false). The farm records lie next to it, so more would not protect more.
  token: string | null;
  user: SessionUser | null;
  farm: SessionFarm | null;
  lastSyncAt: string | null;
  profile: Profile;
  /** First-run setup (name, farm, animal count) is finished. */
  onboarded: boolean;
  notify: NotifySettings;
  /** The farmer chose "Not now" on the Today screen. */
  notifyNoticeHidden: boolean;
  /** Crashes and page counts may be sent to us (see src/reports). */
  shareUsage: boolean;

  setLanguage: (language: LanguageCode) => void;
  setSession: (session: { token: string; user: SessionUser; farm: SessionFarm | null }) => void;
  setLastSyncAt: (iso: string) => void;
  setProfile: (profile: Partial<Profile>) => void;
  finishOnboarding: () => void;
  setNotify: (notify: Partial<NotifySettings>) => void;
  hideNotifyNotice: () => void;
  setShareUsage: (on: boolean) => void;
  logout: () => void;
  /** After deleting the account: nothing of it stays, only the language of the phone. */
  forgetAccount: () => void;
}

export const useAppStore = create<AppState>()(
  persist(
    set => ({
      language: null,
      token: null,
      user: null,
      farm: null,
      lastSyncAt: null,
      profile: EMPTY_PROFILE,
      onboarded: false,
      notify: DEFAULT_NOTIFY,
      notifyNoticeHidden: false,
      shareUsage: true,

      setLanguage: language => {
        void i18n.changeLanguage(language);
        set({ language });
      },
      setSession: ({ token, user, farm }) =>
        set(s => ({ token, user, farm, ...nextSession(s, user, farm) })),
      setLastSyncAt: lastSyncAt => set({ lastSyncAt }),
      setProfile: profile => set(s => ({ profile: { ...s.profile, ...profile } })),
      finishOnboarding: () => set({ onboarded: true }),
      setNotify: notify => set(s => ({ notify: { ...s.notify, ...notify } })),
      hideNotifyNotice: () => set({ notifyNoticeHidden: true }),
      setShareUsage: shareUsage => set({ shareUsage }),
      logout: () => set({ token: null, user: null, farm: null, lastSyncAt: null }),
      forgetAccount: () =>
        set({
          token: null,
          user: null,
          farm: null,
          lastSyncAt: null,
          profile: EMPTY_PROFILE,
          onboarded: false,
          notify: DEFAULT_NOTIFY,
        }),
    }),
    {
      name: 'app-store',
      version: 2,
      // v1 keyed the profile by login phone; v2 keys it by user id (email login).
      migrate: (persisted, version) => {
        const state = persisted as Partial<AppState>;
        if (version < 2 && state.profile) {
          state.profile = { ...state.profile, userId: state.user?.id ?? '' };
        }
        return state as AppState;
      },
      storage: createJSONStorage(() => kvStorage),
      // Hydrate manually after the database is migrated (see App.tsx).
      skipHydration: true,
      partialize: s => ({
        language: s.language,
        token: s.token,
        user: s.user,
        farm: s.farm,
        lastSyncAt: s.lastSyncAt,
        profile: s.profile,
        onboarded: s.onboarded,
        notify: s.notify,
        notifyNoticeHidden: s.notifyNoticeHidden,
        shareUsage: s.shareUsage,
      }),
      onRehydrateStorage: () => state => {
        if (state?.language) void i18n.changeLanguage(state.language);
      },
    },
  ),
);

/** Non-hook access for services (API client, sync). */
export const getAppState = () => useAppStore.getState();
