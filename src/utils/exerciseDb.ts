import { ExerciseMuscleProfile, getExerciseMuscleProfile, MuscleGroup } from './muscleRecovery';

export type EquipmentType =
  | 'barbell'
  | 'dumbbell'
  | 'machine'
  | 'cable'
  | 'bodyweight'
  | 'other';

export type ExerciseType = 'compound' | 'isolation';

export type TrackingType =
  | 'weight_reps'
  | 'bodyweight_reps'
  | 'weighted_bodyweight'
  | 'assisted_bodyweight'
  | 'duration'
  | 'distance';

export const EQUIPMENT_INCREMENTS: Record<EquipmentType, number> = {
  barbell: 2.5,
  dumbbell: 2,
  machine: 2.5,
  cable: 2.5,
  bodyweight: 0,
  other: 2.5,
};

export type WeightConvention = 'total' | 'per_hand' | 'external' | 'assistance' | 'bodyweight';

export interface ExerciseGuide {
  setup: string;
  startingPosition: string;
  execution: string;
  breathing: string;
  commonMistakes: string;
  safety: string;
  failureGuidance: string;
}

export interface ExerciseInfo {
  id: string;
  name: string;
  category: string;
  muscle: string;
  equipment: EquipmentType;
  isCompound: boolean;
  exerciseType: ExerciseType;
  trackingType: TrackingType;
  defaultRepRange: [number, number];
  defaultRestTime: number;
  weightIncrement: number;
  isUnilateral?: boolean;
  weightConvention?: WeightConvention;
  restTime?: number;
  primaryMuscles: MuscleGroup[];
  secondaryMuscles: MuscleGroup[];
  muscleInvolvement: Partial<Record<MuscleGroup, number>>;
}

export interface WorkoutSetLike {
  id?: string;
  weight: number;
  reps: number;
  completed?: boolean;
  type?: 'N' | 'W' | 'D' | 'F';
  duration?: number; // seconds for duration-based exercises
  assistanceWeight?: number; // kg assistance for assisted bodyweight exercises
  distance?: number; // meters/km for distance exercises
}

interface ExerciseSeed {
  id: string;
  name: string;
  category: string;
  muscle: string;
  equipment: EquipmentType;
  isCompound: boolean;
  trackingType?: TrackingType;
  defaultRepRange?: [number, number];
  defaultRestTime: number;
  weightIncrement?: number;
  isUnilateral?: boolean;
  weightConvention?: WeightConvention;
}

function makeEx(s: ExerciseSeed): ExerciseInfo {
  const exerciseType: ExerciseType = s.isCompound ? 'compound' : 'isolation';
  const trackingType: TrackingType =
    s.trackingType ??
    (s.equipment === 'bodyweight' ? 'bodyweight_reps' : 'weight_reps');
  const defaultRepRange: [number, number] =
    s.defaultRepRange ??
    (trackingType === 'duration'
      ? [30, 60]
      : s.isCompound
      ? [6, 10]
      : [10, 15]);
  const weightIncrement =
    s.weightIncrement !== undefined
      ? s.weightIncrement
      : s.equipment === 'dumbbell' && !s.isCompound
      ? 1
      : s.equipment === 'machine' && s.isCompound
      ? 5
      : EQUIPMENT_INCREMENTS[s.equipment];

  const weightConvention: WeightConvention =
    s.weightConvention ??
    (trackingType === 'assisted_bodyweight'
      ? 'assistance'
      : trackingType === 'weighted_bodyweight'
      ? 'external'
      : trackingType === 'bodyweight_reps'
      ? 'bodyweight'
      : s.equipment === 'dumbbell'
      ? 'per_hand'
      : 'total');

  const muscleProfile: ExerciseMuscleProfile = getExerciseMuscleProfile(s.name || s.id, s.muscle);

  return {
    id: s.id,
    name: s.name,
    category: s.category,
    muscle: s.muscle,
    equipment: s.equipment,
    isCompound: s.isCompound,
    exerciseType,
    trackingType,
    defaultRepRange,
    defaultRestTime: s.defaultRestTime,
    weightIncrement,
    isUnilateral: s.isUnilateral ?? false,
    weightConvention,
    restTime: s.defaultRestTime,
    primaryMuscles: muscleProfile.primaryMuscles,
    secondaryMuscles: muscleProfile.secondaryMuscles,
    muscleInvolvement: muscleProfile.involvement,
  };
}

export const EXERCISES: ExerciseInfo[] = [
  // PUSH (Chest, Shoulders, Triceps)
  makeEx({ id: 'bench_press', name: 'Bench Press', category: 'Push', muscle: 'Chest', equipment: 'barbell', isCompound: true, defaultRepRange: [5, 10], defaultRestTime: 180 }),
  makeEx({ id: 'incline_bench_press', name: 'Incline Bench Press', category: 'Push', muscle: 'Chest', equipment: 'barbell', isCompound: true, defaultRepRange: [6, 10], defaultRestTime: 180 }),
  makeEx({ id: 'decline_bench_press', name: 'Decline Bench Press', category: 'Push', muscle: 'Chest', equipment: 'barbell', isCompound: true, defaultRepRange: [6, 10], defaultRestTime: 180 }),
  makeEx({ id: 'dumbbell_press', name: 'Dumbbell Press', category: 'Push', muscle: 'Chest', equipment: 'dumbbell', isCompound: true, defaultRepRange: [8, 12], defaultRestTime: 150 }),
  makeEx({ id: 'incline_dumbbell_press', name: 'Incline Dumbbell Press', category: 'Push', muscle: 'Chest', equipment: 'dumbbell', isCompound: true, defaultRepRange: [8, 12], defaultRestTime: 150 }),
  makeEx({ id: 'chest_fly', name: 'Chest Fly', category: 'Push', muscle: 'Chest', equipment: 'dumbbell', isCompound: false, defaultRepRange: [10, 15], defaultRestTime: 90 }),
  makeEx({ id: 'machine_chest_press', name: 'Machine Chest Press', category: 'Push', muscle: 'Chest', equipment: 'machine', isCompound: true, defaultRepRange: [8, 12], defaultRestTime: 120 }),
  makeEx({ id: 'pec_deck_fly', name: 'Pec Deck Fly', category: 'Push', muscle: 'Chest', equipment: 'machine', isCompound: false, defaultRepRange: [10, 15], defaultRestTime: 90, weightIncrement: 2.5 }),
  makeEx({ id: 'cable_fly', name: 'Cable Fly', category: 'Push', muscle: 'Chest', equipment: 'cable', isCompound: false, defaultRepRange: [10, 15], defaultRestTime: 90 }),

  makeEx({ id: 'overhead_press', name: 'Overhead Press', category: 'Push', muscle: 'Shoulders', equipment: 'barbell', isCompound: true, defaultRepRange: [5, 8], defaultRestTime: 180 }),
  makeEx({ id: 'dumbbell_shoulder_press', name: 'Dumbbell Shoulder Press', category: 'Push', muscle: 'Shoulders', equipment: 'dumbbell', isCompound: true, defaultRepRange: [8, 12], defaultRestTime: 150 }),
  makeEx({ id: 'arnold_press', name: 'Arnold Press', category: 'Push', muscle: 'Shoulders', equipment: 'dumbbell', isCompound: true, defaultRepRange: [8, 12], defaultRestTime: 120 }),
  makeEx({ id: 'machine_shoulder_press', name: 'Machine Shoulder Press', category: 'Push', muscle: 'Shoulders', equipment: 'machine', isCompound: true, defaultRepRange: [8, 12], defaultRestTime: 120 }),
  makeEx({ id: 'lateral_raise', name: 'Lateral Raise', category: 'Push', muscle: 'Shoulders', equipment: 'dumbbell', isCompound: false, defaultRepRange: [12, 16], defaultRestTime: 90, weightIncrement: 1 }),
  makeEx({ id: 'front_raise', name: 'Front Raise', category: 'Push', muscle: 'Shoulders', equipment: 'dumbbell', isCompound: false, defaultRepRange: [12, 15], defaultRestTime: 90, weightIncrement: 1 }),
  makeEx({ id: 'upright_row', name: 'Upright Row', category: 'Push', muscle: 'Shoulders', equipment: 'barbell', isCompound: true, defaultRepRange: [8, 12], defaultRestTime: 120 }),

  makeEx({ id: 'tricep_pushdown', name: 'Tricep Pushdown', category: 'Push', muscle: 'Triceps', equipment: 'cable', isCompound: false, defaultRepRange: [10, 15], defaultRestTime: 90 }),
  makeEx({ id: 'overhead_tricep_extension', name: 'Overhead Tricep Extension', category: 'Push', muscle: 'Triceps', equipment: 'cable', isCompound: false, defaultRepRange: [10, 15], defaultRestTime: 90 }),
  makeEx({ id: 'skull_crusher', name: 'Skull Crusher', category: 'Push', muscle: 'Triceps', equipment: 'barbell', isCompound: false, defaultRepRange: [8, 12], defaultRestTime: 120 }),
  makeEx({ id: 'close_grip_bench_press', name: 'Close Grip Bench Press', category: 'Push', muscle: 'Triceps', equipment: 'barbell', isCompound: true, defaultRepRange: [6, 10], defaultRestTime: 150 }),
  makeEx({ id: 'dips', name: 'Dips', category: 'Push', muscle: 'Triceps', equipment: 'bodyweight', isCompound: true, trackingType: 'bodyweight_reps', defaultRepRange: [8, 15], defaultRestTime: 150, weightIncrement: 2.5 }),
  makeEx({ id: 'weighted_dip', name: 'Weighted Dip', category: 'Push', muscle: 'Triceps', equipment: 'bodyweight', isCompound: true, trackingType: 'weighted_bodyweight', defaultRepRange: [6, 10], defaultRestTime: 150, weightIncrement: 2.5 }),
  makeEx({ id: 'push_up', name: 'Push Up', category: 'Push', muscle: 'Chest', equipment: 'bodyweight', isCompound: true, trackingType: 'bodyweight_reps', defaultRepRange: [8, 20], defaultRestTime: 90, weightIncrement: 0 }),

  // PULL (Back, Biceps)
  makeEx({ id: 'pull_up', name: 'Pull Up', category: 'Pull', muscle: 'Back', equipment: 'bodyweight', isCompound: true, trackingType: 'bodyweight_reps', defaultRepRange: [5, 12], defaultRestTime: 180, weightIncrement: 2.5 }),
  makeEx({ id: 'weighted_pull_up', name: 'Weighted Pull Up', category: 'Pull', muscle: 'Back', equipment: 'bodyweight', isCompound: true, trackingType: 'weighted_bodyweight', defaultRepRange: [5, 8], defaultRestTime: 180, weightIncrement: 2.5 }),
  makeEx({ id: 'assisted_pull_up', name: 'Assisted Pull Up', category: 'Pull', muscle: 'Back', equipment: 'machine', isCompound: true, trackingType: 'assisted_bodyweight', defaultRepRange: [8, 12], defaultRestTime: 120, weightIncrement: 2.5 }),
  makeEx({ id: 'lat_pulldown', name: 'Lat Pulldown', category: 'Pull', muscle: 'Back', equipment: 'machine', isCompound: true, defaultRepRange: [8, 12], defaultRestTime: 120 }),
  makeEx({ id: 'barbell_row', name: 'Barbell Row', category: 'Pull', muscle: 'Back', equipment: 'barbell', isCompound: true, defaultRepRange: [6, 10], defaultRestTime: 180 }),
  makeEx({ id: 'dumbbell_row', name: 'Dumbbell Row', category: 'Pull', muscle: 'Back', equipment: 'dumbbell', isCompound: true, defaultRepRange: [8, 12], defaultRestTime: 120, isUnilateral: true }),
  makeEx({ id: 'seated_cable_row', name: 'Seated Cable Row', category: 'Pull', muscle: 'Back', equipment: 'cable', isCompound: true, defaultRepRange: [8, 12], defaultRestTime: 90 }),
  makeEx({ id: 't_bar_row', name: 'T-Bar Row', category: 'Pull', muscle: 'Back', equipment: 'barbell', isCompound: true, defaultRepRange: [6, 10], defaultRestTime: 150 }),
  makeEx({ id: 'chest_supported_row', name: 'Chest Supported Row', category: 'Pull', muscle: 'Back', equipment: 'machine', isCompound: true, defaultRepRange: [8, 12], defaultRestTime: 120 }),
  makeEx({ id: 'face_pull', name: 'Face Pull', category: 'Pull', muscle: 'Back', equipment: 'cable', isCompound: false, defaultRepRange: [12, 16], defaultRestTime: 60 }),
  makeEx({ id: 'reverse_fly', name: 'Reverse Fly', category: 'Pull', muscle: 'Back', equipment: 'dumbbell', isCompound: false, defaultRepRange: [12, 16], defaultRestTime: 90, weightIncrement: 1 }),

  makeEx({ id: 'barbell_curl', name: 'Barbell Curl', category: 'Pull', muscle: 'Biceps', equipment: 'barbell', isCompound: false, defaultRepRange: [8, 12], defaultRestTime: 90 }),
  makeEx({ id: 'dumbbell_curl', name: 'Dumbbell Curl', category: 'Pull', muscle: 'Biceps', equipment: 'dumbbell', isCompound: false, defaultRepRange: [10, 14], defaultRestTime: 90, weightIncrement: 1, isUnilateral: true }),
  makeEx({ id: 'hammer_curl', name: 'Hammer Curl', category: 'Pull', muscle: 'Biceps', equipment: 'dumbbell', isCompound: false, defaultRepRange: [10, 14], defaultRestTime: 90, weightIncrement: 1, isUnilateral: true }),
  makeEx({ id: 'preacher_curl', name: 'Preacher Curl', category: 'Pull', muscle: 'Biceps', equipment: 'barbell', isCompound: false, defaultRepRange: [8, 12], defaultRestTime: 90 }),
  makeEx({ id: 'cable_curl', name: 'Cable Curl', category: 'Pull', muscle: 'Biceps', equipment: 'cable', isCompound: false, defaultRepRange: [10, 15], defaultRestTime: 60 }),
  makeEx({ id: 'concentration_curl', name: 'Concentration Curl', category: 'Pull', muscle: 'Biceps', equipment: 'dumbbell', isCompound: false, defaultRepRange: [10, 15], defaultRestTime: 60, weightIncrement: 1, isUnilateral: true }),

  // LEGS
  makeEx({ id: 'squat', name: 'Squat', category: 'Legs', muscle: 'Quads', equipment: 'barbell', isCompound: true, defaultRepRange: [5, 8], defaultRestTime: 300 }),
  makeEx({ id: 'leg_press', name: 'Leg Press', category: 'Legs', muscle: 'Quads', equipment: 'machine', isCompound: true, defaultRepRange: [8, 12], defaultRestTime: 180, weightIncrement: 5 }),
  makeEx({ id: 'hack_squat', name: 'Hack Squat', category: 'Legs', muscle: 'Quads', equipment: 'machine', isCompound: true, defaultRepRange: [8, 12], defaultRestTime: 180, weightIncrement: 5 }),
  makeEx({ id: 'leg_extension', name: 'Leg Extension', category: 'Legs', muscle: 'Quads', equipment: 'machine', isCompound: false, defaultRepRange: [10, 15], defaultRestTime: 90, weightIncrement: 2.5 }),
  makeEx({ id: 'lunges', name: 'Lunges', category: 'Legs', muscle: 'Quads', equipment: 'dumbbell', isCompound: true, defaultRepRange: [8, 12], defaultRestTime: 120, isUnilateral: true }),
  makeEx({ id: 'bulgarian_split_squat', name: 'Bulgarian Split Squat', category: 'Legs', muscle: 'Quads', equipment: 'dumbbell', isCompound: true, defaultRepRange: [8, 12], defaultRestTime: 180, isUnilateral: true }),

  makeEx({ id: 'romanian_deadlift', name: 'Romanian Deadlift', category: 'Legs', muscle: 'Hamstrings', equipment: 'barbell', isCompound: true, defaultRepRange: [6, 10], defaultRestTime: 240 }),
  makeEx({ id: 'leg_curl', name: 'Leg Curl', category: 'Legs', muscle: 'Hamstrings', equipment: 'machine', isCompound: false, defaultRepRange: [10, 15], defaultRestTime: 90, weightIncrement: 2.5 }),
  makeEx({ id: 'good_morning', name: 'Good Morning', category: 'Legs', muscle: 'Hamstrings', equipment: 'barbell', isCompound: true, defaultRepRange: [8, 12], defaultRestTime: 150 }),
  makeEx({ id: 'hip_thrust', name: 'Hip Thrust', category: 'Legs', muscle: 'Glutes', equipment: 'barbell', isCompound: true, defaultRepRange: [8, 12], defaultRestTime: 180 }),
  makeEx({ id: 'glute_bridge', name: 'Glute Bridge', category: 'Legs', muscle: 'Glutes', equipment: 'barbell', isCompound: true, defaultRepRange: [10, 15], defaultRestTime: 120 }),
  makeEx({ id: 'deadlift', name: 'Deadlift', category: 'Legs', muscle: 'Posterior Chain', equipment: 'barbell', isCompound: true, defaultRepRange: [4, 6], defaultRestTime: 300 }),
  makeEx({ id: 'standing_calf_raise', name: 'Standing Calf Raise', category: 'Legs', muscle: 'Calves', equipment: 'machine', isCompound: false, defaultRepRange: [12, 20], defaultRestTime: 60, weightIncrement: 2.5 }),
  makeEx({ id: 'seated_calf_raise', name: 'Seated Calf Raise', category: 'Legs', muscle: 'Calves', equipment: 'machine', isCompound: false, defaultRepRange: [12, 20], defaultRestTime: 60, weightIncrement: 2.5 }),
  makeEx({ id: 'calf_raise', name: 'Calf Raise', category: 'Legs', muscle: 'Calves', equipment: 'machine', isCompound: false, defaultRepRange: [12, 20], defaultRestTime: 60, weightIncrement: 2.5 }),

  // CORE
  makeEx({ id: 'plank', name: 'Plank', category: 'Core', muscle: 'Core', equipment: 'bodyweight', isCompound: false, trackingType: 'duration', defaultRepRange: [30, 90], defaultRestTime: 60, weightIncrement: 0 }),
  makeEx({ id: 'ab_wheel', name: 'Ab Wheel Rollout', category: 'Core', muscle: 'Core', equipment: 'bodyweight', isCompound: true, trackingType: 'bodyweight_reps', defaultRepRange: [8, 15], defaultRestTime: 90, weightIncrement: 0 }),
  makeEx({ id: 'cable_crunch', name: 'Cable Crunch', category: 'Core', muscle: 'Core', equipment: 'cable', isCompound: false, defaultRepRange: [12, 16], defaultRestTime: 60 }),
  makeEx({ id: 'hanging_leg_raise', name: 'Hanging Leg Raise', category: 'Core', muscle: 'Core', equipment: 'bodyweight', isCompound: false, trackingType: 'bodyweight_reps', defaultRepRange: [10, 15], defaultRestTime: 60, weightIncrement: 0 }),
  makeEx({ id: 'leg_raise', name: 'Leg Raise', category: 'Core', muscle: 'Core', equipment: 'bodyweight', isCompound: false, trackingType: 'bodyweight_reps', defaultRepRange: [12, 20], defaultRestTime: 60, weightIncrement: 0 }),
  makeEx({ id: 'crunch', name: 'Crunch', category: 'Core', muscle: 'Core', equipment: 'bodyweight', isCompound: false, trackingType: 'bodyweight_reps', defaultRepRange: [15, 25], defaultRestTime: 45, weightIncrement: 0 }),
  makeEx({ id: 'russian_twist', name: 'Russian Twist', category: 'Core', muscle: 'Core', equipment: 'bodyweight', isCompound: false, trackingType: 'bodyweight_reps', defaultRepRange: [15, 25], defaultRestTime: 45, weightIncrement: 0 }),
  makeEx({ id: 'mountain_climber', name: 'Mountain Climber', category: 'Core', muscle: 'Core', equipment: 'bodyweight', isCompound: false, trackingType: 'duration', defaultRepRange: [30, 60], defaultRestTime: 45, weightIncrement: 0 }),
];

export const volume = (w: number, r: number) =>
  Math.round(Number(w) * Number(r) * 1000) / 1000;

export const oneRepMax = (w: number, r: number) => {
  if (w <= 0) return 0;
  if (r <= 1) return Math.round(w * 10) / 10;
  // Epley Formula
  return Math.round(w * (1 + r / 30));
};

export const normalizeName = (name: string) => name.toLowerCase().trim();

const ALIASES: { [key: string]: string } = {
  'bench press': 'bench_press',
  bench: 'bench_press',
  'barbell bench press': 'bench_press',
  squat: 'squat',
  deadlift: 'deadlift',
  'pull up': 'pull_up',
  'pull ups': 'pull_up',
  'pull-up': 'pull_up',
  'pull-ups': 'pull_up',
  'push up': 'push_up',
  'push ups': 'push_up',
  'push-up': 'push_up',
  'push-ups': 'push_up',
  'weighted pull-up': 'weighted_pull_up',
  'weighted pull-ups': 'weighted_pull_up',
  'weighted dip': 'weighted_dip',
  'weighted dips': 'weighted_dip',
  'assisted pull-up': 'assisted_pull_up',
  'triceps pushdown': 'tricep_pushdown',
  'overhead press': 'overhead_press',
  ohp: 'overhead_press',
  rdl: 'romanian_deadlift',
};

export const resolveId = (name: string) => {
  const norm = normalizeName(name);
  if (ALIASES[norm]) return ALIASES[norm];

  const match = EXERCISES.find((e) => normalizeName(e.name) === norm);
  if (match) return match.id;

  return norm.replace(/\s+/g, '_');
};

export const isSecondaryOrCustomExercise = (idOrName: string): boolean => {
  const norm = normalizeName(idOrName);
  const resId = resolveId(idOrName);
  return !EXERCISES.some((e) => e.id === idOrName || e.id === resId || normalizeName(e.name) === norm);
};

export const getExerciseMeta = (
  idOrName: string,
  customExercises: ExerciseInfo[] = []
): ExerciseInfo => {
  const norm = normalizeName(idOrName);
  const resId = resolveId(idOrName);
  const found =
    EXERCISES.find((e) => e.id === idOrName || e.id === resId || normalizeName(e.name) === norm) ||
    customExercises.find((e) => e.id === idOrName || e.id === resId || normalizeName(e.name) === norm);

  if (found) return found;

  // Fallback metadata derived cautiously from name
  const isDumbbell = norm.includes('dumbbell') || norm.includes('db ');
  const isCable = norm.includes('cable');
  const isMachine = norm.includes('machine') || norm.includes('pulldown') || norm.includes('leg press');
  const isDuration = norm.includes('plank') || norm.includes('hold');
  const isBodyweight =
    isDuration ||
    norm.includes('pull up') ||
    norm.includes('push up') ||
    norm.includes('dip') ||
    norm.includes('crunch') ||
    norm.includes('leg raise');

  const equipment: EquipmentType = isBodyweight
    ? 'bodyweight'
    : isDumbbell
    ? 'dumbbell'
    : isCable
    ? 'cable'
    : isMachine
    ? 'machine'
    : 'barbell';

  return makeEx({
    id: resId,
    name: idOrName,
    category: 'Other',
    muscle: 'Full Body',
    equipment,
    isCompound: true,
    trackingType: isDuration ? 'duration' : isBodyweight ? 'bodyweight_reps' : 'weight_reps',
    defaultRestTime: 90,
  });
};

export const roundToIncrement = (weight: number, increment = 2.5): number => {
  if (weight <= 0) return 0;
  if (increment <= 0) return Math.round(weight * 10) / 10;
  return Math.round((Math.round(weight / increment) * increment) * 100) / 100;
};

/**
 * Effective load for a set given tracking type and optional user bodyweight.
 * Never invents a bodyweight when none is provided.
 */
export const computeSetEffectiveLoad = (
  set: WorkoutSetLike,
  trackingType: TrackingType = 'weight_reps',
  userBodyweightKg?: number
): number => {
  const bw = userBodyweightKg && userBodyweightKg > 0 ? userBodyweightKg : 0;
  const external = Math.max(0, Number(set.weight) || 0);
  const assistance = Math.max(0, Number(set.assistanceWeight ?? 0) || 0);

  if (trackingType === 'duration' || trackingType === 'distance') return 0;

  if (trackingType === 'assisted_bodyweight' || (trackingType === 'bodyweight_reps' && assistance > 0)) {
    const assistVal = assistance > 0 ? assistance : external;
    return bw > 0 ? Math.max(0, bw - assistVal) : 0;
  }

  if (trackingType === 'weighted_bodyweight') {
    return bw > 0 ? bw + external : external;
  }

  if (trackingType === 'bodyweight_reps') {
    if (external > 0) {
      return bw > 0 ? bw + external : external;
    }
    return bw > 0 ? bw : 0;
  }

  return external;
};

export const computeSetVolume = (
  set: WorkoutSetLike,
  meta?: ExerciseInfo,
  userBodyweightKg?: number
): number => {
  const tracking = meta?.trackingType ?? 'weight_reps';
  if (tracking === 'duration' || tracking === 'distance') return 0;
  const reps = Math.max(0, Number(set.reps) || 0);
  if (reps <= 0) return 0;
  const load = computeSetEffectiveLoad(set, tracking, userBodyweightKg);
  return volume(load, reps);
};

export interface ExerciseSessionMetrics {
  workingSetsCount: number;
  totalVolume: number;
  externalVolume: number;
  totalReps: number;
  totalDurationSec: number;
  totalDistance: number;
  isDurationBased: boolean;
  isBodyweightBased: boolean;
  hasActivity: boolean;
}

export const computeExerciseSessionMetrics = (
  sets: WorkoutSetLike[],
  meta?: ExerciseInfo,
  userBodyweightKg?: number
): ExerciseSessionMetrics => {
  const tracking = meta?.trackingType ?? 'weight_reps';
  const isDurationBased = tracking === 'duration';
  const isBodyweightBased =
    tracking === 'bodyweight_reps' ||
    tracking === 'weighted_bodyweight' ||
    tracking === 'assisted_bodyweight';

  let workingSetsCount = 0;
  let totalVolume = 0;
  let externalVolume = 0;
  let totalReps = 0;
  let totalDurationSec = 0;
  let totalDistance = 0;

  for (const s of sets) {
    if (!s.completed || s.type === 'W') continue;

    if (isDurationBased) {
      const dur = Math.max(0, Number(s.duration ?? s.reps) || 0);
      if (dur > 0) {
        workingSetsCount++;
        totalDurationSec += dur;
      }
      continue;
    }

    if (tracking === 'distance') {
      const dist = Math.max(0, Number(s.distance ?? s.reps) || 0);
      if (dist > 0) {
        workingSetsCount++;
        totalDistance += dist;
      }
      continue;
    }

    const reps = Math.max(0, Number(s.reps) || 0);
    if (reps <= 0) continue;

    workingSetsCount++;
    totalReps += reps;
    totalVolume += computeSetVolume(s, meta, userBodyweightKg);
    externalVolume += volume(Math.max(0, Number(s.weight) || 0), reps);
  }

  return {
    workingSetsCount,
    totalVolume: Math.round(totalVolume * 10) / 10,
    externalVolume: Math.round(externalVolume * 10) / 10,
    totalReps,
    totalDurationSec,
    totalDistance,
    isDurationBased,
    isBodyweightBased,
    hasActivity: workingSetsCount > 0,
  };
};

const SPECIFIC_GUIDES: Record<string, ExerciseGuide> = {
  bench_press: {
    setup: 'Lie flat on bench with eyes under bar. Set safety pins/spotter if lifting heavy. Plant feet flat and retract shoulder blades.',
    startingPosition: 'Grip bar slightly wider than shoulder width with wrists stacked over forearms; unrack with locked elbows over upper chest.',
    execution: 'Lower bar under control to mid/lower chest (~2s), pause briefly without bouncing, then press up cleanly.',
    breathing: 'Inhale and brace core before lowering; exhale after sticking point on the way up.',
    commonMistakes: 'Bouncing bar off chest, flaring elbows 90 degrees, or lifting hips off bench.',
    safety: 'Use safety catches or a reliable spotter when training alone; never use collar clips when benching alone without safeties.',
    failureGuidance: 'Stop 1–2 clean reps before bar speed stalls or shoulder position collapses.',
  },
  squat: {
    setup: 'Set rack hooks at mid-chest height and safety rails just below bottom squat depth.',
    startingPosition: 'Rest bar evenly on upper back/traps, step back with feet roughly shoulder-width, toes slightly out.',
    execution: 'Break at hips and knees together, sit between hips to parallel or comfortable depth, then drive evenly through mid-foot.',
    breathing: 'Take a deep belly breath (brace core 360°) at top before descending; exhale near top of lockout.',
    commonMistakes: 'Heels lifting, knees caving inward aggressively, or rounding lower back at the bottom.',
    safety: 'Always use rack safety pins when training alone; warm up progressively with empty bar first.',
    failureGuidance: 'For squats, stop at technical breakdown (~2 reps in reserve) rather than grinding to failure.',
  },
  deadlift: {
    setup: 'Place barbell over mid-foot with plates resting on floor or mats.',
    startingPosition: 'Feet hip-width, grip bar just outside knees, drop hips slightly so shins touch bar, chest proud and lats engaged.',
    execution: 'Take slack out of bar before pulling, push floor away while keeping bar close to shins and thighs, lock hips cleanly without hyperextending.',
    breathing: 'Inhale and brace core before every single rep; reset breath on the floor between reps.',
    commonMistakes: 'Pulling with a rounded lower back, yanking bar off floor, or letting bar drift forward away from shins.',
    safety: 'Stop the set immediately if lower back begins rounding or sharp back discomfort occurs.',
    failureGuidance: 'Never train heavy deadlifts to sloppy failure; end the set when bar speed slows sharply.',
  },
  overhead_press: {
    setup: 'Set rack hooks at upper chest/collarbone height.',
    startingPosition: 'Grip just outside shoulders, stack forearms vertically, squeeze glutes and brace core to protect lower back.',
    execution: 'Press bar straight overhead moving chin slightly back to clear face, finishing with biceps by ears.',
    breathing: 'Brace before pressing; exhale overhead or upon lowering under control.',
    commonMistakes: 'Excessive lower-back arching or pressing bar forward away from center of mass.',
    safety: 'Keep ribs tucked and stop if shoulder impingement/pinching occurs.',
    failureGuidance: 'Stop before arching lower back excessively to force another rep.',
  },
  assisted_pull_up: {
    setup: 'Select counterbalance assistance weight first (higher weight = more help). Test pin placement before kneeling.',
    startingPosition: 'Grab handles slightly wider than shoulder width, step/kneel smoothly on pad, hang with controlled shoulders.',
    execution: 'Pull chest toward bar by driving elbows down, then lower with full 2s control.',
    breathing: 'Exhale while pulling up; inhale on controlled descent.',
    commonMistakes: 'Half-reps without full stretch, shrugging shoulders toward ears, or swinging.',
    safety: 'Dismount carefully when weighted platform returns to top position so knees are clear.',
    failureGuidance: 'Log your assistance weight accurately — reducing assistance next cycle is progression.',
  },
  plank: {
    setup: 'Use a mat in clear floor space.',
    startingPosition: 'Rest on forearms (elbows directly under shoulders) and toes, forming a straight line from head to heels.',
    execution: 'Squeeze glutes and brace abs like preparing for a light tap while holding steady without hip sag.',
    breathing: 'Breathe steadily through nose and mouth — never hold your breath for the entire hold.',
    commonMistakes: 'Letting hips sag (lower back strain) or piking hips too high.',
    safety: 'End the hold as soon as lower back starts feeling the load instead of abs.',
    failureGuidance: 'Stop at technical form loss (hip sag/shake), then add 5–10s next session.',
  },
};

export const FAILURE_EDUCATION = {
  completedAllReps: {
    title: 'All Prescribed Reps Completed',
    meaning: 'You finished every target rep with clean technique and ~1–3 reps left in reserve (RIR). This is the ideal baseline for steady progress.',
  },
  technicalFailure: {
    title: 'Technical Failure (Form Limit)',
    meaning: 'The point where lifting posture, tempo, or joint alignment starts slipping. Beginners & compound lifts should stop here.',
  },
  muscularFailure: {
    title: 'Muscular Failure (Zero Reps Left)',
    meaning: 'Target muscle can no longer move the weight through full range even with effort. Reserve selectively for safe isolation/machine exercises.',
  },
  missedReps: {
    title: 'Missed Prescribed Reps',
    meaning: 'Finishing below the minimum target range — a helpful signal to maintain weight, improve rest, or lighten load rather than forcing extra weight.',
  },
};

export function getExerciseGuide(
  idOrName: string,
  customExercises: ExerciseInfo[] = []
): ExerciseGuide {
  const meta = getExerciseMeta(idOrName, customExercises);
  if (SPECIFIC_GUIDES[meta.id]) {
    return SPECIFIC_GUIDES[meta.id];
  }

  const equipTip =
    meta.equipment === 'barbell'
      ? 'Confirm collars are secure and use safety pins/spotter for heavy compound sets.'
      : meta.equipment === 'dumbbell'
      ? `Log weight per dumbbell (${meta.isUnilateral ? 'start with your weaker side first and match reps symmetrically' : 'keep both sides moving evenly'}).`
      : meta.equipment === 'cable'
      ? 'Check pin engagement in cable stack and clear pulley path before pulling or pressing.'
      : meta.equipment === 'machine'
      ? 'Adjust seat and pad alignment so your working joint lines up comfortably with the machine pivot.'
      : meta.trackingType === 'duration'
      ? 'Hold neutral spine position and stop when form breaks.'
      : 'Control full range of motion without swinging or momentum.';

  return {
    setup: equipTip,
    startingPosition: `Brace your torso, stabilize shoulders/hips, and establish controlled tension in ${meta.muscle} before moving.`,
    execution:
      meta.trackingType === 'duration'
        ? 'Maintain steady tension and clean alignment for the full duration.'
        : 'Move the load smoothly through a comfortable range of motion (~1s concentric, ~2s controlled lowering).',
    breathing: 'Exhale on the effort/lifting phase and inhale calmly during the lowering phase.',
    commonMistakes: 'Using momentum, rushing the lowering phase, or cutting range of motion short just to add weight.',
    safety: meta.isCompound
      ? 'Warm up with 1–2 lighter sets first. Stop immediately if you feel sharp joint pain, dizziness, or pinching.'
      : 'Control weight smoothly at end ranges and avoid snapping joints into hard lockout.',
    failureGuidance: meta.isCompound
      ? 'Stop at technical failure (1–2 clean reps left in the tank) to keep form crisp and protect joints.'
      : 'Aim close to technical failure (0–2 reps left) while keeping movement strictly on the target muscle.',
  };
}
