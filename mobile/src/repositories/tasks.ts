import { useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';
import { useAppStore } from '@/store/appStore';
import { today } from '@/utils/date';
import { autoTasks, openReminders, type Clock, type TaskData } from '@/utils/tasks';
import { useRows } from './hooks';

const readClock = (): Clock => ({ date: today(), hour: new Date().getHours() });

/** Day and hour. Changes only when the hour does, also after the app was in the background. */
export function useClock(): Clock {
  const [clock, setClock] = useState(readClock);
  useEffect(() => {
    const check = () =>
      setClock(old => {
        const now = readClock();
        return now.date === old.date && now.hour === old.hour ? old : now;
      });
    const timer = setInterval(check, 60_000);
    const sub = AppState.addEventListener('change', s => s === 'active' && check());
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, []);
  return clock;
}

export function useTaskData() {
  const reminders = useRows('reminders');
  const animals = useRows('animals');
  const customers = useRows('milk_customers');
  const milk = useRows('milk_entries');
  const feedTypes = useRows('feed_types');
  const feedPlans = useRows('feed_plans');
  const feedTxns = useRows('feed_stock_txns');
  const data: TaskData = useMemo(
    () => ({
      reminders: reminders.rows,
      animals: animals.rows,
      customers: customers.rows,
      milk: milk.rows,
      feedTypes: feedTypes.rows,
      feedPlans: feedPlans.rows,
      feedTxns: feedTxns.rows,
    }),
    [
      reminders.rows,
      animals.rows,
      customers.rows,
      milk.rows,
      feedTypes.rows,
      feedPlans.rows,
      feedTxns.rows,
    ],
  );
  const queries = [reminders, animals, customers, milk, feedTypes, feedPlans, feedTxns].map(
    r => r.query,
  );
  return { data, queries };
}

/** What is due today or late, what comes later, and the tasks that follow from feed and milk. */
export function useTasks() {
  const { data, queries } = useTaskData();
  const clock = useClock();
  const settings = useAppStore(s => s.notify);
  return useMemo(() => {
    const open = openReminders(data);
    return {
      auto: autoTasks(data, clock, settings),
      due: open.filter(r => r.due_date <= clock.date),
      open,
      queries,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- queries change together with data
  }, [data, clock, settings]);
}
