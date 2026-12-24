import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { navigationRef } from '@/navigation/navigationRef';
import { useAnimalName } from '@/repositories/farm';
import { useClock, useTaskData } from '@/repositories/tasks';
import { useAppStore } from '@/store/appStore';
import { finishedToday, planNotifications } from '@/utils/tasks';
import { clearAll, onTap, schedule } from './phone';
import { toPhone } from './words';

/** Saving many rows at once should set the alarms once. */
const WAIT_MS = 800;

/**
 * Shown only while logged in. Keeps the phone's alarms in step with the farm's records, and
 * opens the right screen when a notification is tapped.
 */
export function NotificationCenter() {
  const { t, i18n } = useTranslation();
  const { data, queries } = useTaskData();
  const clock = useClock();
  const settings = useAppStore(s => s.notify);
  const animalName = useAnimalName();
  const last = useRef('');
  const loaded = queries.every(q => q.isSuccess);

  useEffect(() => {
    if (!loaded) return; // half the data would cancel alarms that are still needed
    const timer = setTimeout(() => {
      const list = toPhone(
        planNotifications(data, clock, settings),
        t,
        r =>
          data.customers.find(c => c.id === r.ref_id)?.name ??
          animalName(data.animals.find(a => a.id === r.ref_id)),
      );
      const finished = finishedToday(data, clock, settings);
      const key = JSON.stringify([list, finished]);
      if (key === last.current) return;
      last.current = key;
      void schedule(list, finished, {
        tasks: t('reminders.title'),
        milk: t('notify.milkChannel'),
      });
    }, WAIT_MS);
    return () => clearTimeout(timer);
  }, [loaded, data, clock, settings, t, i18n.language, animalName]);

  useEffect(
    () =>
      onTap(session => {
        if (!navigationRef.isReady()) return;
        if (session === 'morning' || session === 'evening') {
          navigationRef.navigate('MilkEntry', { session });
        } else {
          navigationRef.navigate('Reminders');
        }
      }),
    [],
  );
  // Logging out takes this component away.
  useEffect(
    () => () => {
      void clearAll();
    },
    [],
  );
  return null;
}
