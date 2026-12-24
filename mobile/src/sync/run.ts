import { apiErrorCode } from '@/api/client';
import { showToast } from '@/components/Toast';
import i18n from '@/i18n';
import { repository } from '@/repositories';
import { sendReports } from '@/reports/reports';
import { refreshTables } from '@/repositories/hooks';
import { getAppState } from '@/store/appStore';
import { useConnection } from '@/store/connection';
import { takeTouched } from './syncService';

/** False for the development mode without a server. */
export const canSync = (): boolean => {
  const { token, onboarded } = getAppState();
  return !!token && token !== 'dev-offline' && onboarded;
};

/** One sync with everything around it: status on Today, fresh screens. Returns if it worked. */
export async function runSync(): Promise<boolean> {
  if (!canSync()) return false;
  useConnection.setState({ syncing: true });
  let moved = false;
  try {
    const { movedTo, rejected } = await repository.sync();
    useConnection.setState({ online: true, rejected });
    moved = !!movedTo;
    if (movedTo) {
      showToast({
        message: i18n.t(movedTo.role === 'member' ? 'family.joined' : 'family.backOnOwn'),
      });
    }
    void sendReports();
    return true;
  } catch (err) {
    if (apiErrorCode(err) === 'network') useConnection.setState({ online: false });
    else console.warn('Sync failed', err);
    return false;
  } finally {
    // Also after an error: part of the work may be done. Only what changed is read again:
    // after two years a farm has more than 10,000 milk entries.
    const changed = takeTouched();
    await refreshTables(moved ? undefined : changed);
    useConnection.setState({ syncing: false });
  }
}
