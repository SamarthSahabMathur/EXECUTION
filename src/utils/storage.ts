import AsyncStorage from '@react-native-async-storage/async-storage';
import { UserGoals } from './nutrition';
import type { WeeklySchedule } from './weeklySchedule';
import type { CustomReminder, WorkoutReminderPreferences } from './workoutReminders';
import {
  EXERCISES,
  ExerciseInfo,
  EquipmentType,
  ExerciseType,
  TrackingType,
  EQUIPMENT_INCREMENTS,
  volume,
  oneRepMax,
  normalizeName,
  resolveId,
  getExerciseMeta,
  roundToIncrement,
  computeSetEffectiveLoad,
  computeSetVolume,
  computeExerciseSessionMetrics,
  getExerciseGuide,
  FAILURE_EDUCATION,
} from './exerciseDb';

export {
  EXERCISES,
  ExerciseInfo,
  EquipmentType,
  ExerciseType,
  TrackingType,
  EQUIPMENT_INCREMENTS,
  volume,
  oneRepMax,
  normalizeName,
  resolveId,
  getExerciseMeta,
  roundToIncrement,
  computeSetEffectiveLoad,
  computeSetVolume,
  computeExerciseSessionMetrics,
  getExerciseGuide,
  FAILURE_EDUCATION,
};

const STORAGE_KEY = '@gym_notebook_state';
const MIGRATION_KEY = 'migration_v2_status';
const TMP_STORAGE_KEY = 'appState_v2_tmp';

/**
 * ── DATA TYPES ──
 */
export interface WorkoutSet {
  id: string;
  weight: number;
  reps: number;
  completed: boolean;
  type: 'N' | 'W' | 'D' | 'F'; // N=Normal, W=Warmup, D=Drop, F=Failure
  duration?: number; // seconds for duration-based exercises
  assistanceWeight?: number; // kg assistance for assisted bodyweight exercises
  distance?: number; // distance tracking
  rir?: number; // optional Reps in Reserve (0, 1, 2, 3, 4+)
  rpe?: number; // optional Rate of Perceived Exertion (derived or entered)
}

export interface PlannedSet {
  targetReps: number;
  targetWeight?: number;
}

export interface PlannedExercise {
  exerciseId: string;      // canonical ID from EXERCISES
  exerciseName: string;    // display name
  sets: PlannedSet[];
  restTime: number;        // seconds
  notes?: string;
  order: number;
}

export interface Exercise {
  id: string; // Cannonical ID
  name: string; // Display name
  sets: WorkoutSet[];
  restTime: number; // in seconds
  notes?: string;
  isStarred?: boolean;
  reportedPain?: boolean;
  order?: number;
}

export interface WorkoutDay {
  id: string; // session ID
  name: string; // session name (e.g. "Push Day")
  date: number; // epoch ms
  exercises: Exercise[];
  startTime?: number | null; // tracking duration
  endTime?: number | null;
  fatigue?: number; // 1-10 scale
  sleepHours?: number;
  symptomAlert?: boolean;
  notes?: string;
}

export interface PB {
  weight: number;
  reps: number;
  date: number; // epoch ms
  estimated1RM?: number;
}

export interface Routine {
  id: string;
  name: string;
  plannedExercises: string[]; // array of canonical exercise names
  plannedDetails?: PlannedExercise[];
  sequenceOrder?: number; // explicit cyclic split position if reordered by user
}

export interface PersonalBestEntry {
  bestWeight?: PB;
  bestVolume?: PB;
  best1RM?: PB;
  bestBodyweightReps?: PB;
  bestDuration?: { duration: number; date: number };
  bestWeightPerRepRange: { [reps: number]: PB };
}

export type PersonalBestsMap = {
  [exerciseId: string]: PersonalBestEntry;
};

export interface DailyNutritionEntry {
  protein: number;
  calories: number;
  carbs?: number;
  fat?: number;
  whey_taken: boolean;
  eggs_count: number;
}

export interface AppState {
  version: number;
  exerciseDbVersion: number;
  currentDay: WorkoutDay;
  history: WorkoutDay[];
  routines: Routine[];
  weeklySchedule?: WeeklySchedule;
  workoutReminders?: WorkoutReminderPreferences;
  customReminders?: CustomReminder[];
  customExercises: ExerciseInfo[];
  personalBests: PersonalBestsMap;
  baselinePersonalBests?: PersonalBestsMap;
  userGoals?: UserGoals;
  nutritionLogs?: {
    [date: string]: DailyNutritionEntry;
  };
  weightLogs?: {
    [date: string]: number;
  };
  restDays?: {
    [date: string]: boolean;
  };
  syncing?: boolean;
}

/**
 * ── SOVEREIGN HELPERS ──
 */

export const generateUUID = () => {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
    var r = Math.random() * 16 | 0, v = c == 'x' ? r : (r & 0x3 | 0x8);
    return v.toString(16);
  });
};

/**
 * ── MIGRATION (V3 -> V4) ──
 */
export const migrateStateV4 = (oldState: any): AppState => {
  if (oldState.version >= 4) return oldState;

  return {
    ...oldState,
    version: 4,
    userGoals: oldState.userGoals || undefined,
    nutritionLogs: oldState.nutritionLogs || {}
  };
};

/**
 * ── MIGRATION (V2 -> V3) ──
 */
export const migrateStateV3 = (oldState: any): AppState => {
  if (oldState.version >= 3) return oldState;

  const next: AppState = {
    ...oldState,
    version: 3,
    personalBests: {}
  };

  // Ensure arrays exist
  next.routines = oldState.routines || [];
  next.customExercises = oldState.customExercises || [];
  next.history = oldState.history || [];

  // Migrate PBs to new structure
  Object.entries(oldState.personalBests || {}).forEach(([exId, val]: [string, any]) => {
    // Legacy structure might have bestWeight/bestVolume but no bestWeightPerRepRange
    const bestWeight = val.bestWeight ? { 
      ...val.bestWeight, 
      estimated1RM: val.bestWeight.estimated1RM || oneRepMax(val.bestWeight.weight, val.bestWeight.reps)
    } : undefined;

    const bestVolume = val.bestVolume ? { 
      ...val.bestVolume, 
      estimated1RM: val.bestVolume.estimated1RM || oneRepMax(val.bestVolume.weight, val.bestVolume.reps)
    } : undefined;

    const bestWeightPerRepRange: { [reps: number]: PB } = {};
    if (bestWeight) {
      bestWeightPerRepRange[bestWeight.reps] = bestWeight;
    }

    next.personalBests[exId] = {
      bestWeight,
      bestVolume,
      bestWeightPerRepRange
    };
  });

  return next;
};

/**
 * ── MIGRATION (V1 -> V2) ──
 */
export const migrateStateV2 = (oldState: any): any => {
  if (oldState.version >= 2) return oldState;

  const next: AppState = {
    version: 2,
    exerciseDbVersion: 1,
    routines: oldState.routines || [],
    customExercises: oldState.customExercises || [],
    currentDay: {
      id: generateUUID(),
      name: oldState.currentDay?.name || 'Workout Session',
      date: typeof oldState.currentDay?.date === 'string' ? new Date(oldState.currentDay.date).getTime() : Date.now(),
      startTime: oldState.currentDay?.startTime || null,
      exercises: (oldState.currentDay?.exercises || []).map((ex: any) => ({
        ...ex,
        id: resolveId(ex.name),
        restTime: ex.restTime || 60,
        sets: (ex.sets || []).map((s: any) => ({ ...s, type: s.type || 'N' }))
      }))
    },
    history: (oldState.history || []).map((day: any) => ({
      ...day,
      id: day.id || generateUUID(),
      name: day.name || 'Workout Session',
      date: typeof day.date === 'string' ? new Date(day.date).getTime() : (day.date || Date.now()),
      startTime: day.startTime || null,
      exercises: (day.exercises || []).map((ex: any) => ({
        ...ex,
        id: resolveId(ex.name),
        restTime: ex.restTime || 60,
        sets: (ex.sets || []).map((s: any) => ({ ...s, type: s.type || 'N' }))
      }))
    })),
    personalBests: oldState.personalBests || {}
  };

  // Convert old PersonalBests (keyed by name) to new (keyed by ID, with weight/volume split)
  Object.entries(oldState.personalBests || {}).forEach(([name, val]: [string, any]) => {
    const id = resolveId(name);
    const date = typeof val.date === 'string' ? new Date(val.date).getTime() : Date.now();
    
    // In legacy, we just had one PB. We'll populate both bestWeight and bestVolume from it as a baseline.
    next.personalBests[id] = {
      bestWeight: { weight: val.weight, reps: val.reps, date, estimated1RM: oneRepMax(val.weight, val.reps) },
      bestVolume: { weight: val.weight, reps: val.reps, date, estimated1RM: oneRepMax(val.weight, val.reps) },
      bestWeightPerRepRange: {
        [val.reps]: { weight: val.weight, reps: val.reps, date, estimated1RM: oneRepMax(val.weight, val.reps) }
      }
    };
  });

  return next;
};

/**
 * ── PERSISTENCE (SERIALIZED QUEUE) ──
 */
let writeQueue = Promise.resolve();
let pending: AppState | null = null;

export const saveAppState = (next: AppState) => {
  pending = next; // Coalesce to latest
  writeQueue = writeQueue.then(async () => {
    if (!pending) return;
    const payload = pending;
    pending = null;
    try {
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch (e) {
      console.error('Failed to save storage', e);
    }
  });
  return writeQueue;
};

export const loadAppState = async (): Promise<AppState | null> => {
  try {
    const status = await AsyncStorage.getItem(MIGRATION_KEY);
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    
    if (!raw) return null;
    const baseState = JSON.parse(raw);

    // ── TWO-PHASE COMMIT RECOVERY ──
    if (status === 'STARTED' && baseState.version < 2) {
      console.log('Partial migration detected. Re-running migration safely...');
      const next = migrateStateV2(baseState);
      
      // Perform write order commit
      await AsyncStorage.setItem(TMP_STORAGE_KEY, JSON.stringify(next));
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      await AsyncStorage.removeItem(TMP_STORAGE_KEY);
      await AsyncStorage.setItem(MIGRATION_KEY, 'DONE');
      
      return next;
    }

    // Normal path
    let activeState = baseState;
    if (activeState.version < 2) {
      activeState = migrateStateV2(activeState);
    }
    if (activeState.version < 3) {
      activeState = migrateStateV3(activeState);
      // Persist the migration
      saveAppState(activeState);
    }
    if (activeState.version < 4) {
      activeState = migrateStateV4(activeState);
      saveAppState(activeState);
    }

    // Defensive Hydration Patch
    if (!activeState.routines) activeState.routines = [];
    if (!activeState.customReminders) activeState.customReminders = [];
    if (!activeState.customExercises) activeState.customExercises = [];
    if (!activeState.personalBests) activeState.personalBests = {};

    return activeState;
  } catch (e) {
    console.error('Failed to load storage', e);
    return null;
  }
};

/**
 * ── 8. SUPABASE RELATIONAL SYNC ENGINE ──
 */
import { supabase } from './supabase';

export const syncToCloud = async () => {
    console.log('[Sync] Deprecated: Legacy sync triggered but ignored. Use targeted upserts instead.');
};

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const saveSessionToSupabase = async (session: WorkoutDay) => {
  try {
    const { data: authData, error: authErr } = await supabase.auth.getUser();
    if (authErr || !authData.user) {
        // Silent fail — app saves locally and will sync later if user logs in
        return;
    }

    const userId = authData.user.id;
    const sessionId = UUID_REGEX.test(session.id) ? session.id : generateUUID();
    const sessionDuration = session.endTime && session.startTime 
      ? Math.floor((session.endTime - session.startTime) / 1000) 
      : 0;
      
    let totalVol = 0;
    let maxWeight = 0;
    
    const setsWithRirPayload: any[] = [];
    const setsPayload: any[] = [];
    const baseSetsPayload: any[] = [];
    
    // Normalize and prepare relational payload (includes bodyweight/duration/warmup sets)
    session.exercises.forEach(ex => {
        const cleanName = ex.name.toLowerCase().trim();
        ex.sets.forEach(set => {
            const hasActivity = set.reps > 0 || (set.duration ?? 0) > 0;
            if (set.completed && hasActivity) {
                totalVol += volume(set.weight, set.reps);
                if (set.weight > maxWeight) maxWeight = set.weight;
                
                baseSetsPayload.push({
                   session_id: sessionId,
                   user_id: userId,
                   exercise: cleanName,
                   reps: set.reps || set.duration || 0,
                   weight: set.weight
                });

                const coreExtended = {
                   session_id: sessionId,
                   user_id: userId,
                   exercise: cleanName,
                   reps: set.reps || set.duration || 0,
                   weight: set.weight,
                   set_type: set.type || 'N',
                   duration_sec: set.duration ?? null,
                   assistance_weight: set.assistanceWeight ?? null,
                };
                setsPayload.push(coreExtended);
                setsWithRirPayload.push({
                   ...coreExtended,
                   rir: set.rir ?? null,
                   rpe: set.rpe ?? null,
                });
            }
        });
    });

    const baseSessionPayload = {
        id: sessionId,
        user_id: userId,
        date: new Date(session.date).toISOString(), // Postgres robust timestamp mapping
        name: session.name,
        duration: sessionDuration,
        total_volume: totalVol,
        max_weight: maxWeight,
        fatigue: session.fatigue || 5,
        notes: session.notes || ''
    };
    const sessionPayload =
      typeof session.sleepHours === 'number'
        ? { ...baseSessionPayload, sleep_hours: session.sleepHours }
        : baseSessionPayload;

    // Upsert session (with PGRST204 fallback if sleep_hours column not migrated yet)
    const { error: sessionErr } = await supabase
        .from('workout_sessions')
        .upsert(sessionPayload);
        
    if (sessionErr) {
        if (sessionErr.code === 'PGRST204' || sessionErr.message?.includes('sleep_hours')) {
            const { error: fallbackSesErr } = await supabase
                .from('workout_sessions')
                .upsert(baseSessionPayload);
            if (fallbackSesErr) throw fallbackSesErr;
        } else {
            throw sessionErr;
        }
    }

    if (setsPayload.length > 0) {
        const { error: delErr } = await supabase.from('workout_sets').delete().eq('session_id', sessionId);
        if (delErr) throw delErr;
        const { error: rirErr } = await supabase.from('workout_sets').insert(setsWithRirPayload);
        if (rirErr) {
            if (rirErr.code === 'PGRST204' || rirErr.message?.includes('rir') || rirErr.message?.includes('rpe') || rirErr.message?.includes('set_type') || rirErr.message?.includes('duration_sec')) {
                const { error: setsErr } = await supabase.from('workout_sets').insert(setsPayload);
                if (setsErr) {
                    if (setsErr.code === 'PGRST204' || setsErr.message?.includes('set_type') || setsErr.message?.includes('duration_sec')) {
                        const { error: fallbackErr } = await supabase.from('workout_sets').insert(baseSetsPayload);
                        if (fallbackErr) throw fallbackErr;
                    } else {
                        throw setsErr;
                    }
                }
            } else {
                throw rirErr;
            }
        }
    }

    console.log('[Sync] Relational push completed to Supabase -> session:', sessionId);
  } catch (error) {
    console.error('[Sync] Relational Sync Error:', error);
  }
};
