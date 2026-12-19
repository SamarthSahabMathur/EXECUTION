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

export type Meridiem = 'AM' | 'PM';

export const to12HourParts = (
  hour24: number,
  minute: number
): { hour12: number; minute: number; period: Meridiem } => {
  const h = Math.min(23, Math.max(0, Math.floor(hour24)));
  const m = Math.min(59, Math.max(0, Math.floor(minute)));
  const period: Meridiem = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return { hour12, minute: m, period };
};

export const from12HourParts = (
  hour12: number,
  minute: number,
  period: Meridiem
): { hour: number; minute: number } => {
  const clampedH12 = Math.min(12, Math.max(1, Math.floor(hour12)));
  const clampedMin = Math.min(59, Math.max(0, Math.floor(minute)));
  const hour =
    period === 'AM'
      ? clampedH12 === 12
        ? 0
        : clampedH12
      : clampedH12 === 12
      ? 12
      : clampedH12 + 12;
  return { hour, minute: clampedMin };
};

export const shiftTimeMinutes = (
  hour: number,
  minute: number,
  deltaMinutes: number
): { hour: number; minute: number } => {
  const baseH = Math.min(23, Math.max(0, Math.floor(hour)));
  const baseM = Math.min(59, Math.max(0, Math.floor(minute)));
  const total = ((baseH * 60 + baseM + Math.trunc(deltaMinutes)) % 1440 + 1440) % 1440;
  return { hour: Math.floor(total / 60), minute: total % 60 };
};

/**
 * Parses a manual hour input (supports 1–12 in 12h mode, or 0 / 13–23 in 24h mode).
 */
export const parseManualHourInput = (
  raw: string,
  currentPeriod: Meridiem
): { hour24: number; hour12: number; period: Meridiem } | null => {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return null;
  const parsed = parseInt(digits, 10);
  if (!Number.isFinite(parsed)) return null;
  if (parsed === 0) {
    return { hour24: 0, hour12: 12, period: 'AM' };
  }
  if (parsed >= 13 && parsed <= 23) {
    return { hour24: parsed, hour12: parsed - 12, period: 'PM' };
  }
  if (parsed >= 1 && parsed <= 12) {
    const converted = from12HourParts(parsed, 0, currentPeriod);
    return { hour24: converted.hour, hour12: parsed, period: currentPeriod };
  }
  return null;
};
