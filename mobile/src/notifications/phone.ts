/**
 * The only file that talks to the notification library. Everything is scheduled on the phone
 * itself, so it works without internet and while the app is closed.
 */
import notifee, {
  AlarmType,
  AndroidImportance,
  AndroidStyle,
  AuthorizationStatus,
  EventType,
  TriggerType,
  type Event,
} from 'react-native-notify-kit';

export type Channel = 'tasks' | 'milk';
export interface PhoneNotification {
  id: string;
  /** Local time in milliseconds. */
  at: number;
  title: string;
  body: string;
  channel: Channel;
  /** Milk session to open; empty for the reminder list. */
  session: string;
}

let queue: Promise<unknown> = Promise.resolve();
/** One change at a time, so an older plan can never overwrite a newer one. */
function inOrder(job: () => Promise<void>): Promise<void> {
  const next = queue.then(job);
  queue = next.catch(err => console.warn('Notifications failed', err));
  return next.catch(() => {});
}

/** Makes the alarms on the phone match the list exactly. */
export const schedule = (
  list: PhoneNotification[],
  finished: string[],
  channelNames: Record<Channel, string>,
): Promise<void> =>
  inOrder(async () => {
    for (const id of ['tasks', 'milk'] as const) {
      await notifee.createChannel({
        id,
        name: channelNames[id],
        importance: AndroidImportance.HIGH,
      });
    }
    const wanted = new Set(list.map(n => n.id));
    // An alarm whose time has come may still be on its way: Android can deliver it late. Only
    // stop it when its work is done.
    const old = (await notifee.getTriggerNotifications()).flatMap(({ notification, trigger }) => {
      const id = notification.id ?? '';
      const isAhead = 'timestamp' in trigger && trigger.timestamp > Date.now();
      return !wanted.has(id) && (isAhead || finished.includes(id)) ? [id] : [];
    });
    if (old.length) await notifee.cancelTriggerNotifications(old);
    if (finished.length) await notifee.cancelDisplayedNotifications(finished);
    for (const n of list) {
      // The time can pass while the list is being worked through.
      if (n.at <= Date.now()) continue;
      await notifee.createTriggerNotification(
        {
          id: n.id,
          title: n.title,
          body: n.body,
          data: { session: n.session },
          android: {
            channelId: n.channel,
            smallIcon: 'ic_notification',
            color: '#FF7A1A',
            pressAction: { id: 'default', launchActivity: 'default' },
            style: { type: AndroidStyle.BIGTEXT, text: n.body },
          },
        },
        {
          type: TriggerType.TIMESTAMP,
          timestamp: n.at,
          // Rings even when the phone sleeps. Android may deliver it up to an hour late, but it
          // saves battery and needs no special permission.
          alarmManager: { type: AlarmType.SET_AND_ALLOW_WHILE_IDLE },
        },
      );
    }
  });

/** After logging out nothing about the farm may show up any more. */
export const clearAll = (): Promise<void> => inOrder(() => notifee.cancelAllNotifications());

export const isAllowed = async (): Promise<boolean> =>
  (await notifee.getNotificationSettings()).authorizationStatus >= AuthorizationStatus.AUTHORIZED;

/** Asks Android. When it no longer shows its question, opens the settings page instead. */
export async function askPermission(): Promise<boolean> {
  const asked = Date.now();
  const status = (await notifee.requestPermission()).authorizationStatus;
  if (status >= AuthorizationStatus.AUTHORIZED) return true;
  // Android answers at once, without a question, after "Don't allow" was chosen twice.
  if (Date.now() - asked < 400) await notifee.openNotificationSettings();
  return false;
}

/** Calls back with the milk session (or '') of a notification the farmer taps. */
export function onTap(open: (session: string) => void): () => void {
  const read = (e?: Pick<Event, 'detail'> | null) =>
    String(e?.detail.notification?.data?.session ?? '');
  notifee
    .getInitialNotification()
    .then(first => first && open(read({ detail: first })))
    .catch(() => {});
  return notifee.onForegroundEvent(e => {
    if (e.type === EventType.PRESS) open(read(e));
  });
}

/** The library wants a handler; the tap itself is read when the app opens. */
export const registerBackground = () => notifee.onBackgroundEvent(async () => {});
