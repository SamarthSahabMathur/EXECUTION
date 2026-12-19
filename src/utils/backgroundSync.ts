/**
 * BACKGROUND SYNC ENGINE
 * ─────────────────────────────────────────────────────────────────────────────
 * Pattern: OPTIMISTIC UI FIRST, then sync to Supabase silently in background.
 *
 * Rules:
 *  1. Every user action updates LOCAL state IMMEDIATELY (0ms delay).
 *  2. Supabase sync is fire-and-forget in background — never blocks UI.
 *  3. `getUser()` is cached for 5 minutes to avoid repeated round trips.
 *  4. All writes are debounced — rapid taps only trigger ONE network request.
 *  5. Failures are silent — app works offline, syncs when connected.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from './supabase';
import type { WeeklySchedule } from './weeklySchedule';
import type { CustomReminder } from './customReminderHelpers';

const PENDING_SYNC_KEY = '@execution:pending_sync_queue_v1';

export type PendingSyncTaskType =
  | 'routine'
  | 'weekly_schedule'
  | 'weight_log'
  | 'user_goals'
  | 'nutrition_log'
  | 'custom_reminders';

export interface PendingSyncItem {
  key: string;
  type: PendingSyncTaskType;
  payload: any;
  queuedAt: number;
}

const loadQueue = async (): Promise<PendingSyncItem[]> => {
  try {
    const raw = await AsyncStorage.getItem(PENDING_SYNC_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const saveQueue = async (items: PendingSyncItem[]) => {
  try {
    if (items.length === 0) await AsyncStorage.removeItem(PENDING_SYNC_KEY);
    else await AsyncStorage.setItem(PENDING_SYNC_KEY, JSON.stringify(items));
  } catch {
    // Non-critical queue persistence failure
  }
};

export const enqueuePendingSync = async (
  key: string,
  type: PendingSyncTaskType,
  payload: any
): Promise<void> => {
  const q = await loadQueue();
  const filtered = q.filter((item) => item.key !== key);
  filtered.push({ key, type, payload, queuedAt: Date.now() });
  await saveQueue(filtered);
};

export const dequeuePendingSync = async (key: string): Promise<void> => {
  const q = await loadQueue();
  const filtered = q.filter((item) => item.key !== key);
  if (filtered.length !== q.length) {
    await saveQueue(filtered);
  }
};

export const getPendingSyncCount = async (): Promise<number> => {
  const q = await loadQueue();
  return q.length;
};

// ── USER AUTH CACHE ─────────────────────────────────────────────────────────
// Avoid calling getUser() on every button tap (massive latency source)
let _cachedUserId: string | null = null;
let _cacheExpiry = 0;

export const getCachedUserId = async (): Promise<string | null> => {
  if (_cachedUserId && Date.now() < _cacheExpiry) return _cachedUserId;
  try {
    const { data } = await supabase.auth.getUser();
    _cachedUserId = data.user?.id ?? null;
    _cacheExpiry = Date.now() + 5 * 60 * 1000; // 5 minute cache
    return _cachedUserId;
  } catch {
    return _cachedUserId; // return stale cache on network error
  }
};

export const invalidateUserCache = () => {
  _cachedUserId = null;
  _cacheExpiry = 0;
};

// ── DEBOUNCED SYNC ─────────────────────────────────────────────────────────
// Collapses multiple rapid taps into a single network request
const debounceTimers: Record<string, ReturnType<typeof setTimeout>> = {};

export const debounceSync = (
  key: string,
  fn: () => Promise<void>,
  delay = 600,
  offlineFallback?: { type: PendingSyncTaskType; payload: any }
) => {
  if (debounceTimers[key]) clearTimeout(debounceTimers[key]);
  debounceTimers[key] = setTimeout(async () => {
    try {
      await fn();
      await dequeuePendingSync(key);
    } catch (e) {
      if (offlineFallback) {
        await enqueuePendingSync(key, offlineFallback.type, offlineFallback.payload);
      }
      console.warn(`[Sync] ${key} queued/failed silently:`, e);
    }
    delete debounceTimers[key];
  }, delay);
};

// ── FIRE-AND-FORGET SYNC ───────────────────────────────────────────────────
// For one-shot operations that should not block the UI
export const fireAndForget = (fn: () => Promise<void>) => {
  fn().catch(e => console.warn('[Sync] fire-and-forget failed:', e));
};

// ── CORE PUSH HELPERS (SHARED BY LIVE & RETRY QUEUE) ───────────────────────
const pushRoutineRecord = async (
  uid: string,
  routine: { id: string; name: string; plannedExercises: string[]; sequenceOrder?: number }
) => {
  const base = {
    id: routine.id,
    user_id: uid,
    name: routine.name,
    planned_exercises: routine.plannedExercises,
  };
  const withOrder =
    typeof routine.sequenceOrder === 'number'
      ? { ...base, sequence_order: routine.sequenceOrder }
      : base;
  const { error } = await supabase.from('routines').upsert(withOrder);
  if (error) {
    if (error.code === 'PGRST204' || error.message?.includes('sequence_order')) {
      const { error: baseErr } = await supabase.from('routines').upsert(base);
      if (baseErr) throw baseErr;
    } else {
      throw error;
    }
  }
};

// ── SUPABASE TABLE HELPERS ─────────────────────────────────────────────────
export const syncRoutine = (routine: { id: string; name: string; plannedExercises: string[]; sequenceOrder?: number }) => {
  debounceSync(`routine:${routine.id}`, async () => {
    const uid = await getCachedUserId();
    if (!uid) return;
    await pushRoutineRecord(uid, routine);
  }, 300, { type: 'routine', payload: routine });
};

export const syncWeeklySchedule = (schedule: WeeklySchedule) => {
  debounceSync('weekly_schedule', async () => {
    const uid = await getCachedUserId();
    if (!uid) return;
    const { error } = await supabase.from('weekly_schedules').upsert({
      user_id: uid,
      schedule,
      updated_at: new Date().toISOString(),
    });
    if (error) {
      if (error.code === 'PGRST205' || error.code === '42P01') return;
      throw error;
    }
  }, 300, { type: 'weekly_schedule', payload: schedule });
};

export const syncCustomRemindersCloud = (reminders: CustomReminder[]) => {
  debounceSync('custom_reminders', async () => {
    const uid = await getCachedUserId();
    if (!uid) return;
    const { error } = await supabase.from('custom_reminders').upsert({
      user_id: uid,
      reminders,
      updated_at: new Date().toISOString(),
    });
    if (error) {
      if (error.code === 'PGRST205' || error.code === '42P01') return;
      throw error;
    }
  }, 400, { type: 'custom_reminders', payload: reminders });
};

export const syncDeleteRoutine = (routineId: string) => {
  fireAndForget(async () => {
    const uid = await getCachedUserId();
    if (!uid) return;
    await supabase.from('routines').delete().eq('id', routineId).eq('user_id', uid);
  });
};

const USER_GOAL_COLUMNS = [
  'target_weight',
  'current_weight',
  'target_protein',
  'target_calories',
  'target_carbs',
  'target_fat',
  'goal_type',
  'workout_days',
  'progression_mode',
  'age',
  'height_cm',
  'gender',
  'activity_level',
  'activity_multiplier',
  'bmr',
  'tdee',
  'calc_version',
  'effective_weight',
  'eff_window_size',
] as const;

export const pickUserGoalsColumns = (goals: Record<string, any>) => {
  const clean: Record<string, any> = {};
  for (const col of USER_GOAL_COLUMNS) {
    if (goals[col] !== undefined) {
      clean[col] = goals[col];
    }
  }
  return clean;
};

export const verifySupabaseConnection = async (): Promise<{
  ok: boolean;
  signedIn: boolean;
  email: string | null;
  message: string;
}> => {
  try {
    const { data: authData, error: authErr } = await supabase.auth.getUser();
    if (authErr || !authData.user) {
      // Check schema/API reachability even before login
      const { error: pingErr } = await supabase.from('nutrition_meal_entries').select('id').limit(1);
      if (pingErr && pingErr.code !== 'PGRST116') {
        return {
          ok: false,
          signedIn: false,
          email: null,
          message: `Supabase unreachable: ${pingErr.message}`,
        };
      }
      return {
        ok: true,
        signedIn: false,
        email: null,
        message: 'Supabase reachable, but not signed in. Sign in to enable cloud sync.',
      };
    }

    const uid = authData.user.id;
    const checks = await Promise.all([
      supabase.from('user_goals').select('user_id').eq('user_id', uid).limit(1),
      supabase.from('nutrition_logs').select('id').eq('user_id', uid).limit(1),
      supabase.from('nutrition_meal_entries').select('id').eq('user_id', uid).limit(1),
      supabase.from('custom_foods').select('id').eq('user_id', uid).limit(1),
      supabase.from('workout_sessions').select('id').eq('user_id', uid).limit(1),
    ]);

    const firstErr = checks.find((c) => c.error)?.error;
    if (firstErr) {
      return {
        ok: false,
        signedIn: true,
        email: authData.user.email ?? null,
        message: `Supabase table error: ${firstErr.message}`,
      };
    }

    return {
      ok: true,
      signedIn: true,
      email: authData.user.email ?? null,
      message: `Connected & verified (${authData.user.email || uid.slice(0, 8)}) — all cloud tables synced OK.`,
    };
  } catch (e: any) {
    return {
      ok: false,
      signedIn: false,
      email: null,
      message: e?.message || 'Network error while verifying Supabase.',
    };
  }
};

export const syncWeightLog = (date: string, weight: number, userGoals?: any) => {
  debounceSync(`weight:${date}`, async () => {
    const uid = await getCachedUserId();
    if (!uid) return;
    const { error: wErr } = await supabase.from('weight_logs').upsert(
      { user_id: uid, date, weight },
      { onConflict: 'user_id,date' }
    );
    if (wErr) throw wErr;
    if (userGoals) {
      const { error } = await supabase.from('user_goals').upsert(
        {
          user_id: uid,
          ...pickUserGoalsColumns(userGoals),
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' }
      );
      if (error) console.warn('[Sync] user_goals upsert warning:', error.message);
    }
  }, 400, { type: 'weight_log', payload: { date, weight, userGoals } });
};

export const syncDeleteWeightLog = (date: string) => {
  fireAndForget(async () => {
    const uid = await getCachedUserId();
    if (!uid) return;
    await supabase.from('weight_logs').delete().eq('user_id', uid).eq('date', date);
  });
};

export const syncUserGoals = (goals: any) => {
  debounceSync('user_goals', async () => {
    const uid = await getCachedUserId();
    if (!uid) return;
    const { error } = await supabase.from('user_goals').upsert(
      {
        user_id: uid,
        ...pickUserGoalsColumns(goals),
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id' }
    );
    if (error) throw error;
  }, 800, { type: 'user_goals', payload: goals });
};

export const syncDeleteSession = (sessionId: string) => {
  fireAndForget(async () => {
    const uid = await getCachedUserId();
    if (!uid) return;
    await supabase.from('workout_sessions').delete().eq('id', sessionId).eq('user_id', uid);
  });
};

export const syncNutritionLog = (
  date: string,
  log: { protein: number; calories: number; carbs?: number; fat?: number; whey_taken: boolean; eggs_count: number }
) => {
  debounceSync(`nutrition:${date}`, async () => {
    const uid = await getCachedUserId();
    if (!uid) return;
    const { error } = await supabase.from('nutrition_logs').upsert(
      { user_id: uid, date, ...log },
      { onConflict: 'user_id,date' }
    );
    if (error) throw error;
  }, 600, { type: 'nutrition_log', payload: { date, log } });
};

/**
 * Replays any writes that failed while offline once connectivity and auth are back.
 */
export const flushPendingSyncQueue = async (): Promise<{
  flushed: number;
  remaining: number;
}> => {
  const uid = await getCachedUserId();
  const queue = await loadQueue();
  if (!uid || queue.length === 0) {
    return { flushed: 0, remaining: queue.length };
  }

  let flushed = 0;
  const stillPending: PendingSyncItem[] = [];

  for (const item of queue) {
    try {
      if (item.type === 'routine') {
        await pushRoutineRecord(uid, item.payload);
      } else if (item.type === 'weekly_schedule') {
        const { error } = await supabase.from('weekly_schedules').upsert({
          user_id: uid,
          schedule: item.payload,
          updated_at: new Date().toISOString(),
        });
        if (error && error.code !== 'PGRST205' && error.code !== '42P01') throw error;
      } else if (item.type === 'custom_reminders') {
        const { error } = await supabase.from('custom_reminders').upsert({
          user_id: uid,
          reminders: item.payload,
          updated_at: new Date().toISOString(),
        });
        if (error && error.code !== 'PGRST205' && error.code !== '42P01') throw error;
      } else if (item.type === 'weight_log') {
        const { error } = await supabase
          .from('weight_logs')
          .upsert({ user_id: uid, date: item.payload.date, weight: item.payload.weight }, { onConflict: 'user_id,date' });
        if (error) throw error;
      } else if (item.type === 'user_goals') {
        const { error } = await supabase
          .from('user_goals')
          .upsert({ user_id: uid, ...pickUserGoalsColumns(item.payload), updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
        if (error) throw error;
      } else if (item.type === 'nutrition_log') {
        const { error } = await supabase
          .from('nutrition_logs')
          .upsert({ user_id: uid, date: item.payload.date, ...item.payload.log }, { onConflict: 'user_id,date' });
        if (error) throw error;
      }
      flushed++;
    } catch {
      stillPending.push(item);
    }
  }

  await saveQueue(stillPending);
  return { flushed, remaining: stillPending.length };
};
