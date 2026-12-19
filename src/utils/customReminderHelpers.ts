import type { WeekdayKey } from './weeklySchedule';

export interface CustomReminder {
  id: string;
  title: string;
  body?: string;
  hour: number;
  minute: number;
  repeatType: 'daily' | 'weekdays' | 'once';
  weekdays?: WeekdayKey[];
  enabled: boolean;
  createdAt: number;
  /** Optional explicit epoch timestamp for relative/one-time reminders (e.g. "in 20 minutes") */
  fireAtMs?: number;
}

export const CUSTOM_REMINDER_PRESETS: Array<{
  title: string;
  body: string;
  hour: number;
  minute: number;
  repeatType: CustomReminder['repeatType'];
}> = [
  { title: 'Take Creatine', body: 'Daily 3–5g creatine + full glass of water.', hour: 21, minute: 0, repeatType: 'daily' },
  { title: 'Morning Weigh-in', body: 'Quick check-in before breakfast for your 7-day trend.', hour: 7, minute: 30, repeatType: 'daily' },
  { title: 'Hydration Check', body: 'Drink water to support training recovery.', hour: 15, minute: 0, repeatType: 'daily' },
  { title: 'Protein Check-in', body: 'Verify if you are close to today’s protein goal.', hour: 20, minute: 0, repeatType: 'daily' },
  { title: 'Evening Stretch', body: '5 minutes of light mobility work.', hour: 21, minute: 30, repeatType: 'daily' },
];

export const formatReminderTime12h = (hour: number, minute: number): string => {
  const h = Math.min(23, Math.max(0, Math.floor(hour)));
  const m = Math.min(59, Math.max(0, Math.floor(minute)));
  const period = h >= 12 ? 'PM' : 'AM';
  const displayHour = h % 12 === 0 ? 12 : h % 12;
  return `${displayHour}:${String(m).padStart(2, '0')} ${period}`;
};

export const describeCustomReminder = (reminder: CustomReminder): string => {
  const timeStr = formatReminderTime12h(reminder.hour, reminder.minute);
  if (reminder.repeatType === 'once') {
    return `Once at ${timeStr}`;
  }
  if (reminder.repeatType === 'weekdays' && reminder.weekdays && reminder.weekdays.length > 0) {
    const shortDays = reminder.weekdays
      .map((d) => d.slice(0, 3).replace(/^\w/, (c) => c.toUpperCase()))
      .join(', ');
    return `${shortDays} · ${timeStr}`;
  }
  return `Daily · ${timeStr}`;
};
