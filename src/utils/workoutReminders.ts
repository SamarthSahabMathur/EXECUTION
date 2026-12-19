import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import type { WeeklySchedule } from './weeklySchedule';
import { normalizeWeeklySchedule, WEEKDAYS } from './weeklySchedule';
import {
  CustomReminder,
  CUSTOM_REMINDER_PRESETS,
  formatReminderTime12h,
  describeCustomReminder,
} from './customReminderHelpers';

export type { CustomReminder };
export { CUSTOM_REMINDER_PRESETS, formatReminderTime12h, describeCustomReminder };

export interface WorkoutReminderPreferences {
  enabled: boolean;
  hour: number;
  minute: number;
}

export const DEFAULT_WORKOUT_REMINDERS: WorkoutReminderPreferences = {
  enabled: false,
  hour: 8,
  minute: 0,
};

const REMINDER_TAG = 'weekly-workout-reminder';
const REMINDER_CHANNEL = 'workout-reminders-v2';
const CUSTOM_REMINDER_TAG = 'custom-user-reminder';
const CUSTOM_REMINDER_CHANNEL = 'custom-reminders-v2';
const REST_TIMER_TAG = 'active-rest-timer';
const REST_TIMER_CHANNEL = 'rest-timers-v2';
let reminderSyncQueue: Promise<void> = Promise.resolve();

type ReminderRoutine = { id: string; name: string };

const ensureNotificationHandler = () => {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
};

if (Platform.OS !== 'web') {
  ensureNotificationHandler();
}

const ensureAndroidChannels = async () => {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(REMINDER_CHANNEL, {
    name: 'Workout reminders',
    importance: Notifications.AndroidImportance.MAX,
    sound: 'default',
    enableVibrate: true,
    vibrationPattern: [0, 250, 150, 250],
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
  });
  await Notifications.setNotificationChannelAsync(CUSTOM_REMINDER_CHANNEL, {
    name: 'Custom reminders',
    importance: Notifications.AndroidImportance.MAX,
    sound: 'default',
    enableVibrate: true,
    vibrationPattern: [0, 250, 150, 250],
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
  });
};

export const getReminderPermissionStatus = async (): Promise<{
  granted: boolean;
  canAskAgain: boolean;
  scheduledCount: number;
}> => {
  if (Platform.OS === 'web') {
    return { granted: false, canAskAgain: false, scheduledCount: 0 };
  }
  try {
    const perm = await Notifications.getPermissionsAsync();
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    return {
      granted: perm.status === 'granted',
      canAskAgain: perm.canAskAgain ?? true,
      scheduledCount: scheduled.length,
    };
  } catch {
    return { granted: false, canAskAgain: true, scheduledCount: 0 };
  }
};

export const requestWorkoutReminderPermission = async (): Promise<boolean> => {
  if (Platform.OS === 'web') return false;

  await ensureAndroidChannels();

  const existing = await Notifications.getPermissionsAsync();
  const permission = existing.status === 'granted'
    ? existing
    : await Notifications.requestPermissionsAsync();

  if (permission.status !== 'granted') return false;

  ensureNotificationHandler();
  return true;
};

export const sendTestReminderNotification = async (): Promise<{
  ok: boolean;
  error?: string;
}> => {
  if (Platform.OS === 'web') {
    return { ok: false, error: 'Device notifications only fire on Android or iOS.' };
  }
  try {
    const granted = await requestWorkoutReminderPermission();
    if (!granted) {
      return {
        ok: false,
        error: 'Notification permission is off. Enable notifications in phone Settings.',
      };
    }
    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Execution · Notifications Working',
        body: 'Your custom and workout reminders are active and ready.',
        sound: true,
        priority: Notifications.AndroidNotificationPriority.MAX,
        data: { tag: CUSTOM_REMINDER_TAG, test: true },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: new Date(Date.now() + 3000),
        channelId: CUSTOM_REMINDER_CHANNEL,
      },
    });
    return { ok: true };
  } catch (e: any) {
    return {
      ok: false,
      error: e?.message || 'Could not schedule test notification.',
    };
  }
};

export const syncWorkoutReminders = (
  preferences: WorkoutReminderPreferences | undefined,
  weeklySchedule: WeeklySchedule | undefined,
  routines: ReminderRoutine[]
): Promise<void> => {
  if (Platform.OS === 'web') return Promise.resolve();

  const reconcile = async () => {
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    const appReminders = scheduled.filter(
      (notification) => notification.content.data?.tag === REMINDER_TAG
    );
    await Promise.all(
      appReminders.map((notification) =>
        Notifications.cancelScheduledNotificationAsync(notification.identifier)
      )
    );

    if (!preferences?.enabled) return;

    const permission = await Notifications.getPermissionsAsync();
    if (permission.status !== 'granted') return;

    ensureNotificationHandler();
    await ensureAndroidChannels();

    const schedule = normalizeWeeklySchedule(weeklySchedule);
    const routineById = new Map(routines.map((routine) => [routine.id, routine]));
    const validHour = Math.min(23, Math.max(0, Math.floor(preferences.hour)));
    const validMinute = Math.min(59, Math.max(0, Math.floor(preferences.minute)));

    for (const weekday of WEEKDAYS) {
      const slot = schedule[weekday.key];
      if (slot.type !== 'routine') continue;

      const routine = routineById.get(slot.routineId);
      if (!routine) continue;

      await Notifications.scheduleNotificationAsync({
        content: {
          title: `Workout reminder · ${routine.name}`,
          body: `${routine.name} is on your training schedule for today.`,
          sound: true,
          priority: Notifications.AndroidNotificationPriority.MAX,
          data: { tag: REMINDER_TAG, routineId: routine.id },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
          weekday: weekday.jsDay === 0 ? 1 : weekday.jsDay + 1,
          hour: validHour,
          minute: validMinute,
          channelId: REMINDER_CHANNEL,
        },
      });
    }
  };

  reminderSyncQueue = reminderSyncQueue.catch(() => undefined).then(reconcile);
  return reminderSyncQueue;
};

/**
 * Reconciles user-created custom reminders (daily, selected weekdays, or one-time)
 * locally with device notifications without interfering with weekly workout reminders.
 */
export const syncCustomReminders = (
  reminders: CustomReminder[] | undefined
): Promise<void> => {
  if (Platform.OS === 'web') return Promise.resolve();

  const reconcile = async () => {
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    const existingCustom = scheduled.filter(
      (n) => n.content.data?.tag === CUSTOM_REMINDER_TAG
    );
    await Promise.all(
      existingCustom.map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier))
    );

    const active = (reminders || []).filter((r) => r.enabled && r.title.trim().length > 0);
    if (active.length === 0) return;

    const permission = await Notifications.getPermissionsAsync();
    if (permission.status !== 'granted') return;

    ensureNotificationHandler();
    await ensureAndroidChannels();

    const nowMs = Date.now();
    for (const reminder of active) {
      const hour = Math.min(23, Math.max(0, Math.floor(reminder.hour)));
      const minute = Math.min(59, Math.max(0, Math.floor(reminder.minute)));
      const title = reminder.title.trim();
      const body = reminder.body?.trim() || `Execution reminder · ${title}`;

      if (reminder.repeatType === 'once') {
        let targetDate: Date;
        if (typeof reminder.fireAtMs === 'number' && reminder.fireAtMs > nowMs + 1000) {
          targetDate = new Date(reminder.fireAtMs);
        } else {
          targetDate = new Date();
          targetDate.setHours(hour, minute, 0, 0);
          if (targetDate.getTime() <= nowMs) {
            targetDate.setDate(targetDate.getDate() + 1);
          }
        }
        await Notifications.scheduleNotificationAsync({
          content: {
            title,
            body,
            sound: true,
            priority: Notifications.AndroidNotificationPriority.MAX,
            data: { tag: CUSTOM_REMINDER_TAG, customReminderId: reminder.id },
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: targetDate,
            channelId: CUSTOM_REMINDER_CHANNEL,
          },
        });
      } else if (
        reminder.repeatType === 'weekdays' &&
        reminder.weekdays &&
        reminder.weekdays.length > 0
      ) {
        for (const dayKey of reminder.weekdays) {
          const dayMeta = WEEKDAYS.find((w) => w.key === dayKey);
          if (!dayMeta) continue;
          await Notifications.scheduleNotificationAsync({
            content: {
              title,
              body,
              sound: true,
              priority: Notifications.AndroidNotificationPriority.MAX,
              data: { tag: CUSTOM_REMINDER_TAG, customReminderId: reminder.id },
            },
            trigger: {
              type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
              weekday: dayMeta.jsDay === 0 ? 1 : dayMeta.jsDay + 1,
              hour,
              minute,
              channelId: CUSTOM_REMINDER_CHANNEL,
            },
          });
        }
      } else {
        await Notifications.scheduleNotificationAsync({
          content: {
            title,
            body,
            sound: true,
            priority: Notifications.AndroidNotificationPriority.MAX,
            data: { tag: CUSTOM_REMINDER_TAG, customReminderId: reminder.id },
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DAILY,
            hour,
            minute,
            channelId: CUSTOM_REMINDER_CHANNEL,
          },
        });
      }
    }
  };

  reminderSyncQueue = reminderSyncQueue.catch(() => undefined).then(reconcile);
  return reminderSyncQueue;
};

/**
 * Schedules a one-shot background rest timer notification so locking the phone
 * between sets still alerts the user when rest finishes.
 */
export const scheduleRestTimerAlert = async (
  seconds: number,
  exerciseName: string
): Promise<void> => {
  if (Platform.OS === 'web') return;
  const safeSecs = Math.max(5, Math.round(seconds));
  try {
    await cancelRestTimerAlert();
    const permission = await Notifications.getPermissionsAsync();
    if (permission.status !== 'granted') return;

    ensureNotificationHandler();
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(REST_TIMER_CHANNEL, {
        name: 'Rest timer alerts',
        importance: Notifications.AndroidImportance.HIGH,
        sound: 'default',
        enableVibrate: true,
        vibrationPattern: [0, 350, 150, 350],
      });
    }

    await Notifications.scheduleNotificationAsync({
      content: {
        title: `Rest done · ${exerciseName || 'Next set'}`,
        body: 'Rest period complete — ready for your next working set.',
        sound: true,
        priority: Notifications.AndroidNotificationPriority.MAX,
        data: { tag: REST_TIMER_TAG },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: new Date(Date.now() + safeSecs * 1000),
        channelId: REST_TIMER_CHANNEL,
      },
    });
  } catch {
    // Non-critical background chime
  }
};

export const cancelRestTimerAlert = async (): Promise<void> => {
  if (Platform.OS === 'web') return;
  try {
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    const restNotifs = scheduled.filter(
      (n) => n.content.data?.tag === REST_TIMER_TAG
    );
    await Promise.all(
      restNotifs.map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier))
    );
  } catch {
    // Ignore cleanup errors
  }
};
