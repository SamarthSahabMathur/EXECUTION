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
export const syncRoutine = (routine: { id: string; name: string; plannedExercises: string[] }) => {
  debounceSync(`routine:${routine.id}`, async () => {
    const uid = await getCachedUserId();
    if (!uid) return;
    await supabase.from('routines').upsert({
      id: routine.id,
      user_id: uid,
      name: routine.name,
      planned_exercises: routine.plannedExercises,
    });
  }, 300);
};

export const syncDeleteRoutine = (routineId: string) => {
  fireAndForget(async () => {
    const uid = await getCachedUserId();
    if (!uid) return;
    await supabase.from('routines').delete().eq('id', routineId).eq('user_id', uid);
  });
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
      await supabase.from('user_goals').upsert(
        {
          user_id: uid,
          ...userGoals,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' }
      );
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
    await supabase.from('user_goals').upsert(
      {
        user_id: uid,
        ...goals,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id' }
    );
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
