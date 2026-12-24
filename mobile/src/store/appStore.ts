import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import i18n, { type LanguageCode } from '@/i18n';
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
  // TODO: move the token to the Android Keystore (react-native-keychain) before release.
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

  setLanguage: (language: LanguageCode) => void;
  setSession: (session: { token: string; user: SessionUser; farm: SessionFarm | null }) => void;
  setLastSyncAt: (iso: string) => void;
  setProfile: (profile: Partial<Profile>) => void;
  finishOnboarding: () => void;
  setNotify: (notify: Partial<NotifySettings>) => void;
  hideNotifyNotice: () => void;
  logout: () => void;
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

      setLanguage: language => {
        void i18n.changeLanguage(language);
        set({ language });
      },
      setSession: ({ token, user, farm }) =>
        set(s =>
          s.profile.userId === user.id
            ? { token, user, farm }
            : {
                token,
                user,
                farm,
                onboarded: false,
                profile: {
                  ...EMPTY_PROFILE,
                  userId: user.id,
                  name: user.name ?? '',
                  phone: user.phone ?? '',
                },
              },
        ),
      setLastSyncAt: lastSyncAt => set({ lastSyncAt }),
      setProfile: profile => set(s => ({ profile: { ...s.profile, ...profile } })),
      finishOnboarding: () => set({ onboarded: true }),
      setNotify: notify => set(s => ({ notify: { ...s.notify, ...notify } })),
      hideNotifyNotice: () => set({ notifyNoticeHidden: true }),
      logout: () => set({ token: null, user: null, farm: null, lastSyncAt: null }),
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
      }),
      onRehydrateStorage: () => state => {
        if (state?.language) void i18n.changeLanguage(state.language);
      },
    },
  ),
);

/** Non-hook access for services (API client, sync). */
export const getAppState = () => useAppStore.getState();
