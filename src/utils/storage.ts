import AsyncStorage from '@react-native-async-storage/async-storage';

const STORAGE_KEY = '@gym_notebook_state';
const MIGRATION_KEY = 'migration_v2_status';
const TMP_STORAGE_KEY = 'appState_v2_tmp';

/**
 * ── CANONICAL EXERCISE DATABASE ──
 */
export interface ExerciseInfo {
  id: string;
  name: string;
  category: string;
  muscle: string;
}

export const EXERCISES: ExerciseInfo[] = [
  // PUSH (Chest, Shoulders, Triceps)
  { id: "bench_press", name: "Bench Press", category: "Push", muscle: "Chest" },
  { id: "incline_bench_press", name: "Incline Bench Press", category: "Push", muscle: "Chest" },
  { id: "decline_bench_press", name: "Decline Bench Press", category: "Push", muscle: "Chest" },
  { id: "dumbbell_press", name: "Dumbbell Press", category: "Push", muscle: "Chest" },
  { id: "incline_dumbbell_press", name: "Incline Dumbbell Press", category: "Push", muscle: "Chest" },
  { id: "chest_fly", name: "Chest Fly", category: "Push", muscle: "Chest" },
  { id: "machine_chest_press", name: "Machine Chest Press", category: "Push", muscle: "Chest" },
  { id: "pec_deck_fly", name: "Pec Deck Fly", category: "Push", muscle: "Chest" },
  { id: "cable_fly", name: "Cable Fly", category: "Push", muscle: "Chest" },

  { id: "overhead_press", name: "Overhead Press", category: "Push", muscle: "Shoulders" },
  { id: "dumbbell_shoulder_press", name: "Dumbbell Shoulder Press", category: "Push", muscle: "Shoulders" },
  { id: "arnold_press", name: "Arnold Press", category: "Push", muscle: "Shoulders" },
  { id: "machine_shoulder_press", name: "Machine Shoulder Press", category: "Push", muscle: "Shoulders" },
  { id: "lateral_raise", name: "Lateral Raise", category: "Push", muscle: "Shoulders" },
  { id: "front_raise", name: "Front Raise", category: "Push", muscle: "Shoulders" },
  { id: "upright_row", name: "Upright Row", category: "Push", muscle: "Shoulders" },

  { id: "tricep_pushdown", name: "Tricep Pushdown", category: "Push", muscle: "Triceps" },
  { id: "overhead_tricep_extension", name: "Overhead Tricep Extension", category: "Push", muscle: "Triceps" },
  { id: "skull_crusher", name: "Skull Crusher", category: "Push", muscle: "Triceps" },
  { id: "close_grip_bench_press", name: "Close Grip Bench Press", category: "Push", muscle: "Triceps" },
  { id: "dips", name: "Dips", category: "Push", muscle: "Triceps" },

  // PULL (Back, Biceps)
  { id: "pull_up", name: "Pull Up", category: "Pull", muscle: "Back" },
  { id: "lat_pulldown", name: "Lat Pulldown", category: "Pull", muscle: "Back" },
  { id: "barbell_row", name: "Barbell Row", category: "Pull", muscle: "Back" },
  { id: "dumbbell_row", name: "Dumbbell Row", category: "Pull", muscle: "Back" },
  { id: "seated_cable_row", name: "Seated Cable Row", category: "Pull", muscle: "Back" },
  { id: "t_bar_row", name: "T-Bar Row", category: "Pull", muscle: "Back" },
  { id: "chest_supported_row", name: "Chest Supported Row", category: "Pull", muscle: "Back" },
  { id: "face_pull", name: "Face Pull", category: "Pull", muscle: "Back" },
  { id: "reverse_fly", name: "Reverse Fly", category: "Pull", muscle: "Back" },

  { id: "barbell_curl", name: "Barbell Curl", category: "Pull", muscle: "Biceps" },
  { id: "dumbbell_curl", name: "Dumbbell Curl", category: "Pull", muscle: "Biceps" },
  { id: "hammer_curl", name: "Hammer Curl", category: "Pull", muscle: "Biceps" },
  { id: "preacher_curl", name: "Preacher Curl", category: "Pull", muscle: "Biceps" },
  { id: "cable_curl", name: "Cable Curl", category: "Pull", muscle: "Biceps" },
  { id: "concentration_curl", name: "Concentration Curl", category: "Pull", muscle: "Biceps" },

  // LEGS
  { id: "squat", name: "Squat", category: "Legs", muscle: "Quads" },
  { id: "leg_press", name: "Leg Press", category: "Legs", muscle: "Quads" },
  { id: "hack_squat", name: "Hack Squat", category: "Legs", muscle: "Quads" },
  { id: "leg_extension", name: "Leg Extension", category: "Legs", muscle: "Quads" },
  { id: "lunges", name: "Lunges", category: "Legs", muscle: "Quads" },
  { id: "bulgarian_split_squat", name: "Bulgarian Split Squat", category: "Legs", muscle: "Quads" },

  { id: "romanian_deadlift", name: "Romanian Deadlift", category: "Legs", muscle: "Hamstrings" },
  { id: "leg_curl", name: "Leg Curl", category: "Legs", muscle: "Hamstrings" },
  { id: "good_morning", name: "Good Morning", category: "Legs", muscle: "Hamstrings" },
  { id: "hip_thrust", name: "Hip Thrust", category: "Legs", muscle: "Glutes" },
  { id: "glute_bridge", name: "Glute Bridge", category: "Legs", muscle: "Glutes" },
  { id: "deadlift", name: "Deadlift", category: "Legs", muscle: "Posterior Chain" },
  { id: "standing_calf_raise", name: "Standing Calf Raise", category: "Legs", muscle: "Calves" },
  { id: "seated_calf_raise", name: "Seated Calf Raise", category: "Legs", muscle: "Calves" },
  { id: "calf_raise", name: "Calf Raise", category: "Legs", muscle: "Calves" },

  // CORE
  { id: "plank", name: "Plank", category: "Core", muscle: "Core" },
  { id: "ab_wheel", name: "Ab Wheel Rollout", category: "Core", muscle: "Core" },
  { id: "cable_crunch", name: "Cable Crunch", category: "Core", muscle: "Core" },
  { id: "hanging_leg_raise", name: "Hanging Leg Raise", category: "Core", muscle: "Core" },
  { id: "leg_raise", name: "Leg Raise", category: "Core", muscle: "Core" },
  { id: "crunch", name: "Crunch", category: "Core", muscle: "Core" },
  { id: "russian_twist", name: "Russian Twist", category: "Core", muscle: "Core" },
  { id: "mountain_climber", name: "Mountain Climber", category: "Core", muscle: "Core" }
];

/**
 * ── DATA TYPES ──
 */
export interface Set {
  id: string;
  weight: number;
  reps: number;
  completed: boolean;
}

export interface Exercise {
  id: string; // Cannonical ID
  name: string; // Display name
  sets: Set[];
}

export interface WorkoutDay {
  id: string; // session ID
  date: number; // epoch ms
  exercises: Exercise[];
}

export interface PB {
  weight: number;
  reps: number;
  date: number; // epoch ms
}

export interface AppState {
  version: number;
  exerciseDbVersion: number;
  currentDay: WorkoutDay;
  history: WorkoutDay[];
  personalBests: { 
    [exerciseId: string]: { 
      bestWeight?: PB; 
      bestVolume?: PB; 
    } 
  };
}

/**
 * ── SOVEREIGN HELPERS ──
 */
export const volume = (w: number, r: number) => 
  Math.round((Number(w) * Number(r)) * 1000) / 1000;

export const normalizeName = (name: string) => name.toLowerCase().trim();

const ALIASES: { [key: string]: string } = {
  "bench press": "bench_press",
  "bench": "bench_press",
  "barbell bench press": "bench_press",
  "squat": "squat",
  "deadlift": "deadlift",
  "pull up": "pull_up",
  "overhead press": "overhead_press"
};

export const resolveId = (name: string) => {
  const norm = normalizeName(name);
  if (ALIASES[norm]) return ALIASES[norm];
  
  // Exact match in DB
  const match = EXERCISES.find(e => normalizeName(e.name) === norm);
  if (match) return match.id;

  // Fallback: Stable Slug
  return norm.replace(/\s+/g, '_');
};

/**
 * ── MIGRATION (V1 -> V2) ──
 * Pure, idempotent transformation.
 */
export const migrateStateV2 = (oldState: any): AppState => {
  if (oldState.version >= 2) return oldState;

  const next: AppState = {
    version: 2,
    exerciseDbVersion: 1,
    currentDay: {
      id: Math.random().toString(36).substr(2, 9),
      date: typeof oldState.currentDay?.date === 'string' ? new Date(oldState.currentDay.date).getTime() : Date.now(),
      exercises: (oldState.currentDay?.exercises || []).map((ex: any) => ({
        ...ex,
        id: resolveId(ex.name)
      }))
    },
    history: (oldState.history || []).map((day: any) => ({
      id: Math.random().toString(36).substr(2, 9),
      date: typeof day.date === 'string' ? new Date(day.date).getTime() : Date.now(),
      exercises: (day.exercises || []).map((ex: any) => ({
        ...ex,
        id: resolveId(ex.name)
      }))
    })),
    personalBests: {}
  };

  // Convert old PersonalBests (keyed by name) to new (keyed by ID, with weight/volume split)
  Object.entries(oldState.personalBests || {}).forEach(([name, val]: [string, any]) => {
    const id = resolveId(name);
    const date = typeof val.date === 'string' ? new Date(val.date).getTime() : Date.now();
    
    // In legacy, we just had one PB. We'll populate both bestWeight and bestVolume from it as a baseline.
    next.personalBests[id] = {
      bestWeight: { weight: val.weight, reps: val.reps, date },
      bestVolume: { weight: val.weight, reps: val.reps, date }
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
    if (baseState.version < 2) {
      // One-time normal migration
      await AsyncStorage.setItem(MIGRATION_KEY, 'STARTED');
      const next = migrateStateV2(baseState);
      await AsyncStorage.setItem(TMP_STORAGE_KEY, JSON.stringify(next));
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      await AsyncStorage.removeItem(TMP_STORAGE_KEY);
      await AsyncStorage.setItem(MIGRATION_KEY, 'DONE');
      return next;
    }

    return baseState;
  } catch (e) {
    console.error('Failed to load storage', e);
    return null;
  }
};
