import type { TFunction } from 'i18next';
import type { Reminder } from '@/repositories/types';
import { formatDate } from '@/utils/date';
import type { PlanLine, PlannedNotification } from '@/utils/tasks';
import type { PhoneNotification } from './phone';

const MAX_LINES = 6;

const timeOf = (date: string, hour: number) => {
  const [y = 1970, m = 1, d = 1] = date.split('-').map(Number);
  return new Date(y, m - 1, d, hour).getTime();
};

/** Turns the plan into what the farmer reads. Animals with the same task share one line. */
export function toPhone(
  plan: PlannedNotification[],
  t: TFunction,
  nameOf: (r: Reminder) => string,
): PhoneNotification[] {
  const what = (l: PlanLine): string => {
    if (l.kind === 'feed') return t('notify.feed', { date: formatDate(l.runsOut) });
    const { type, label, due_date } = l.reminder;
    if (l.kind === 'calvingSoon') return t('notify.calvingSoon', { date: formatDate(due_date) });
    const task = label ? `${t(`reminderType.${type}`)} (${label})` : t(`reminderType.${type}`);
    return l.kind === 'again' ? t('notify.again', { task }) : task;
  };
  return plan.map(n => {
    const at = timeOf(n.date, n.hour);
    if (n.kind === 'milk') {
      return {
        id: n.id,
        at,
        title: t(`notify.milk_${n.session}`),
        body: t('notify.milkText'),
        channel: 'milk',
        session: n.session,
      };
    }
    const groups = new Map<string, string[]>();
    for (const l of n.lines) {
      const names = groups.get(what(l)) ?? [];
      names.push(l.kind === 'feed' ? l.feed.name : nameOf(l.reminder));
      groups.set(what(l), names);
    }
    const lines = [...groups].map(([task, names]) => `${task}: ${names.join(', ')}`);
    const more = lines.length - MAX_LINES;
    return {
      id: n.id,
      at,
      title: n.lines.length === 1 ? t('notify.one') : t('notify.many', { n: n.lines.length }),
      body: [
        ...lines.slice(0, MAX_LINES),
        ...(more > 0 ? [t('notify.more', { n: more })] : []),
      ].join('\n'),
      channel: 'tasks',
      session: '',
    };
  });
}
