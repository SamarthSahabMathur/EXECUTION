export const WEEKDAYS = [
  { key: 'monday', label: 'Monday', jsDay: 1 },
  { key: 'tuesday', label: 'Tuesday', jsDay: 2 },
  { key: 'wednesday', label: 'Wednesday', jsDay: 3 },
  { key: 'thursday', label: 'Thursday', jsDay: 4 },
  { key: 'friday', label: 'Friday', jsDay: 5 },
  { key: 'saturday', label: 'Saturday', jsDay: 6 },
  { key: 'sunday', label: 'Sunday', jsDay: 0 },
] as const;

export type WeekdayKey = (typeof WEEKDAYS)[number]['key'];

export type WeeklyScheduleSlot =
  | { type: 'auto' }
  | { type: 'rest' }
  | { type: 'routine'; routineId: string };

export type WeeklySchedule = Record<WeekdayKey, WeeklyScheduleSlot>;

export const DEFAULT_WEEKLY_SCHEDULE: WeeklySchedule = {
  monday: { type: 'auto' },
  tuesday: { type: 'auto' },
  wednesday: { type: 'auto' },
  thursday: { type: 'auto' },
  friday: { type: 'auto' },
  saturday: { type: 'auto' },
  sunday: { type: 'auto' },
};

export const normalizeWeeklySchedule = (input?: Partial<WeeklySchedule> | null): WeeklySchedule => {
  const normalized = {} as WeeklySchedule;

  WEEKDAYS.forEach(({ key }) => {
    const slot = input?.[key] as WeeklyScheduleSlot | undefined;
    if (slot?.type === 'rest' || slot?.type === 'auto') {
      normalized[key] = { type: slot.type };
    } else if (slot?.type === 'routine' && typeof slot.routineId === 'string' && slot.routineId) {
      normalized[key] = { type: 'routine', routineId: slot.routineId };
    } else {
      normalized[key] = { type: 'auto' };
    }
  });

  return normalized;
};

export const getWeekdayKey = (date: Date): WeekdayKey =>
  WEEKDAYS.find(({ jsDay }) => jsDay === date.getDay())?.key ?? 'monday';

export const removeRoutineFromWeeklySchedule = (
  schedule: WeeklySchedule | undefined,
  routineId: string
): WeeklySchedule | undefined => {
  if (!schedule) return undefined;

  const next = normalizeWeeklySchedule(schedule);
  WEEKDAYS.forEach(({ key }) => {
    if (next[key].type === 'routine' && next[key].routineId === routineId) {
      next[key] = { type: 'auto' };
    }
  });
  return next;
};
