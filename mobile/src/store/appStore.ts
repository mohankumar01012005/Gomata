import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import i18n, { type LanguageCode } from '@/i18n';
import { kvStorage } from './kvStorage';

export interface SessionUser {
  id: string;
  phone: string;
  name: string | null;
  language: LanguageCode;
  farm_id: string | null;
}

export interface SessionFarm {
  id: string;
  name: string;
}

interface AppState {
  /** null until the user picks one on first launch */
  language: LanguageCode | null;
  // TODO: move the token to the Android Keystore (react-native-keychain) before release.
  token: string | null;
  user: SessionUser | null;
  farm: SessionFarm | null;
  lastSyncAt: string | null;

  setLanguage: (language: LanguageCode) => void;
  setSession: (session: { token: string; user: SessionUser; farm: SessionFarm | null }) => void;
  setLastSyncAt: (iso: string) => void;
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

      setLanguage: language => {
        void i18n.changeLanguage(language);
        set({ language });
      },
      setSession: ({ token, user, farm }) => set({ token, user, farm }),
      setLastSyncAt: lastSyncAt => set({ lastSyncAt }),
      logout: () => set({ token: null, user: null, farm: null, lastSyncAt: null }),
    }),
    {
      name: 'app-store',
      version: 1,
      storage: createJSONStorage(() => kvStorage),
      // Hydrate manually after the database is migrated (see App.tsx).
      skipHydration: true,
      partialize: s => ({
        language: s.language,
        token: s.token,
        user: s.user,
        farm: s.farm,
        lastSyncAt: s.lastSyncAt,
      }),
      onRehydrateStorage: () => state => {
        if (state?.language) void i18n.changeLanguage(state.language);
      },
    },
  ),
);

/** Non-hook access for services (API client, sync). */
export const getAppState = () => useAppStore.getState();
