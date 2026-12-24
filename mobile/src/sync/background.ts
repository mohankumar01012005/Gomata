/**
 * Sync with the app closed. Android starts this (SyncWorker.kt) once there is internet, for
 * entries that were written without it.
 */
import { AppRegistry, AppState } from 'react-native';
import { initDb } from '@/db';
import { usePhotoFiles } from '@/media/photos';
import { repository } from '@/repositories';
import { useAppStore } from '@/store/appStore';
import { canSync, runSync } from './run';

export async function backgroundSync(): Promise<void> {
  if (AppState.currentState === 'active') return; // useAutoSync is at work
  await initDb();
  if (!useAppStore.persist.hasHydrated()) await useAppStore.persist.rehydrate();
  if (!usePhotoFiles.persist.hasHydrated()) await usePhotoFiles.persist.rehydrate();
  if (canSync() && (await repository.pendingCount())) await runSync();
}

export const registerBackgroundSync = () =>
  AppRegistry.registerHeadlessTask('BackgroundSync', () => backgroundSync);
