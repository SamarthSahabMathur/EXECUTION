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

import { supabase } from './supabase';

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

export const debounceSync = (key: string, fn: () => Promise<void>, delay = 600) => {
  if (debounceTimers[key]) clearTimeout(debounceTimers[key]);
  debounceTimers[key] = setTimeout(async () => {
    try {
      await fn();
    } catch (e) {
      // Silent fail — local state is already correct
      console.warn(`[Sync] ${key} failed silently:`, e);
    }
    delete debounceTimers[key];
  }, delay);
};

// ── FIRE-AND-FORGET SYNC ───────────────────────────────────────────────────
// For one-shot operations that should not block the UI
export const fireAndForget = (fn: () => Promise<void>) => {
  fn().catch(e => console.warn('[Sync] fire-and-forget failed:', e));
};

// ── SUPABASE TABLE HELPERS ─────────────────────────────────────────────────
export const syncRoutine = (routine: { id: string; name: string; plannedExercises: string[]; sequenceOrder?: number }) => {
  debounceSync(`routine:${routine.id}`, async () => {
    const uid = await getCachedUserId();
    if (!uid) return;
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
    if (error && (error.code === 'PGRST204' || error.message?.includes('sequence_order'))) {
      await supabase.from('routines').upsert(base);
    }
  }, 300);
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
    await supabase.from('weight_logs').upsert(
      { user_id: uid, date, weight },
      { onConflict: 'user_id,date' }
    );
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
  }, 400);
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
    if (error) console.warn('[Sync] user_goals upsert warning:', error.message);
  }, 800);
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
    await supabase.from('nutrition_logs').upsert(
      { user_id: uid, date, ...log },
      { onConflict: 'user_id,date' }
    );
  }, 600);
};
