import { useQuery } from '@tanstack/react-query';
import { useCallback, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { AppState } from 'react-native';
import { queryClient } from '@/api/queryClient';
import { showToast } from '@/components/Toast';
import { useAppStore } from '@/store/appStore';
import { syncSoon } from '@/sync/soon';
import { todayLocal } from '@/utils/id';
import { repository } from './index';
import type { Change, TableName, Tables } from './types';

const EMPTY: never[] = [];

/** Live list of one table. Screens re-render after every commit that touches it. */
export function useRows<K extends TableName>(table: K) {
  // The farm is part of the key, so logging in to another account never shows cached rows
  // of the previous one. refreshTables() still matches by the ["rows", table] prefix.
  const farmId = useAppStore(s => s.farm?.id ?? s.user?.farm_id ?? null);
  const query = useQuery({
    queryKey: ['rows', table, farmId],
    queryFn: () => repository.list(table),
    networkMode: 'always', // on-device data: never waits for the internet
    staleTime: Infinity,
  });
  return { rows: query.data ?? (EMPTY as Tables[K][]), query };
}

export function usePendingCount(): number {
  return (
    useQuery({
      queryKey: ['pending'],
      queryFn: () => repository.pendingCount(),
      networkMode: 'always',
    }).data ?? 0
  );
}

export async function refreshTables(tables?: Iterable<TableName>): Promise<void> {
  const names = tables ? new Set(tables) : null;
  // A new plan, feed or animal also changes what is used from stock today.
  if (names?.has('feed_plans') || names?.has('feed_types') || names?.has('animals')) {
    names.add('feed_stock_txns');
  }
  const jobs = names
    ? [...names].map(t => queryClient.invalidateQueries({ queryKey: ['rows', t] }))
    : [queryClient.invalidateQueries({ queryKey: ['rows'] })];
  await Promise.all([...jobs, queryClient.invalidateQueries({ queryKey: ['pending'] })]);
}

/** The app was left open overnight: take the new day's feed out of stock. */
export function useNewDayRefresh() {
  useEffect(() => {
    let day = todayLocal();
    const sub = AppState.addEventListener('change', s => {
      if (s !== 'active' || day === todayLocal()) return;
      day = todayLocal();
      void refreshTables(['feed_stock_txns']);
    });
    return () => sub.remove();
  }, []);
}

/**
 * Save changes, refresh the screens, then show a message with Undo.
 * Resolves to false (and shows an error) when saving fails.
 */
export function useCommit() {
  const { t } = useTranslation();
  return useCallback(
    async (changes: Change[], message?: string): Promise<boolean> => {
      const tables = changes.map(c => c.table);
      try {
        const undo = await repository.commit(changes);
        await refreshTables(tables);
        syncSoon();
        if (message) {
          showToast({
            message,
            tone: 'success',
            onUndo: () => {
              undo()
                .then(() => refreshTables(tables))
                .then(syncSoon)
                .catch(() => showToast({ message: t('common.error'), tone: 'danger' }));
            },
          });
        }
        return true;
      } catch (err) {
        console.warn('Save failed', err);
        showToast({ message: t('common.saveFailed'), tone: 'danger' });
        return false;
      }
    },
    [t],
  );
}
