import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { localDate } from './events';
import type { ScheduleEvent } from '../types/schedule';

// Reminders are scheduled on the phone itself, so they work offline and need nothing from the server.
// The schedule is rebuilt from the user's events whenever they change (a booked table is also an event).
const LEAD_MINUTES = 60;
// iOS keeps at most 64 scheduled notifications; the soonest ones are the useful ones.
const MAX_REMINDERS = 60;
const CHANNEL_ID = 'reminders';

type Translate = (message: string, values?: Record<string, string | number>) => string;

const supported = Platform.OS === 'ios' || Platform.OS === 'android';

if (supported) {
  // Show the reminder as a banner even while the app is open.
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
  });
}

/** Asks for permission when needed. Resolves to false if the user said no, or on the web. */
export async function enableReminders(): Promise<boolean> {
  if (!supported) return false;
  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
        name: 'Reminders',
        importance: Notifications.AndroidImportance.HIGH,
      });
    }
    const current = await Notifications.getPermissionsAsync();
    if (current.granted) return true;
    if (!current.canAskAgain) return false;
    return (await Notifications.requestPermissionsAsync()).granted;
  } catch {
    return false;
  }
}

// Runs one change at a time, so two quick edits cannot leave a mix of old and new reminders.
let queue: Promise<void> = Promise.resolve();

function enqueue(work: () => Promise<void>) {
  queue = queue.then(work, work).catch(() => undefined);
  return queue;
}

/** Removes every reminder, e.g. when the setting is turned off or the user signs out. */
export function clearReminders() {
  if (!supported) return Promise.resolve();
  return enqueue(() => Notifications.cancelAllScheduledNotificationsAsync());
}

/** Replaces all reminders with one per upcoming event or booked table, 1 hour before it starts. */
export function syncReminders(events: ScheduleEvent[], t: Translate) {
  if (!supported) return Promise.resolve();
  return enqueue(async () => {
    if (!(await Notifications.getPermissionsAsync()).granted) return;
    await Notifications.cancelAllScheduledNotificationsAsync();

    const now = Date.now();
    const due = events
      .map(event => {
        const start = localDate(event.date, event.startTime);
        return { event, at: new Date(start.getTime() - LEAD_MINUTES * 60_000) };
      })
      // A reminder whose time has passed is skipped, so reopening the app never repeats it.
      .filter(({ at }) => at.getTime() > now)
      .sort((a, b) => a.at.getTime() - b.at.getTime())
      .slice(0, MAX_REMINDERS);

    for (const { event, at } of due) {
      const details = [event.location, event.booking ? t('{count} guests', { count: event.booking.guests }) : undefined].filter(Boolean);
      await Notifications.scheduleNotificationAsync({
        content: {
          title: event.bookingId ? t('Table booked: {title}', { title: event.title }) : event.title,
          body: [t('Starts at {time}', { time: event.startTime }), ...details].join(' · '),
        },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, channelId: CHANNEL_ID },
      });
    }
  });
}
