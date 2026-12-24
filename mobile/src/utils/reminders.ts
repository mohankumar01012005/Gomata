import {
  insert,
  remove,
  type Change,
  type Reminder,
  type ReminderType,
} from '@/repositories/types';
import { reminderId } from './id';

export interface Planned {
  type: ReminderType;
  due: string;
  label: string | null;
}

/**
 * Makes the open reminders of one animal match the plan worked out from its records.
 * - Reminders that no longer follow from a record go away.
 * - One the farmer already ticked is not added again.
 */
export function reminderChanges(
  refId: string,
  types: readonly ReminderType[],
  plan: Planned[],
  reminders: Reminder[],
): Change[] {
  const mine = reminders.filter(r => r.ref_id === refId && types.includes(r.type));
  const same = (r: Reminder, p: Planned) =>
    r.type === p.type && r.due_date === p.due && (r.label ?? null) === p.label;
  return [
    ...mine.filter(r => !r.done && !plan.some(p => same(r, p))).map(r => remove('reminders', r.id)),
    ...plan
      .filter(p => !mine.some(r => same(r, p)))
      .map(p =>
        insert('reminders', {
          id: reminderId(refId, p.type, p.due, p.label),
          type: p.type,
          ref_id: refId,
          due_date: p.due,
          done: false,
          label: p.label,
        }),
      ),
  ];
}
