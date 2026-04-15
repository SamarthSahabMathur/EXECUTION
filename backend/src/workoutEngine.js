'use strict';

const {
  initState,
  getSafeState,
  applyWorkout,
  recover,
  getReadiness
} = require('./fatigueEngine');

const {
  buildAdaptiveWeek
} = require('./adaptiveScheduler');

// ─────────────────────────────────────────────────────────────────────────────
// STEP 3: EXERCISE DATABASE
// ─────────────────────────────────────────────────────────────────────────────

const EXERCISES = [
  { id: 'bench', name: 'Bench Press', muscle: 'Chest', movement: 'horizontal_push', type: 'compound', tags: ['gym', 'barbell'] },
  { id: 'incline_db', name: 'Incline DB Press', muscle: 'Chest', movement: 'incline_push', type: 'compound', tags: ['gym', 'home', 'dumbbell'] },
  { id: 'pushup', name: 'Push-Up', muscle: 'Chest', movement: 'horizontal_push', type: 'compound', tags: ['home', 'gym', 'bodyweight'] },
  { id: 'db_press', name: 'Dumbbell Press', muscle: 'Chest', movement: 'horizontal_push', type: 'compound', tags: ['home', 'gym', 'dumbbell'] },
  { id: 'ohp', name: 'Overhead Press', muscle: 'Shoulders', movement: 'vertical_push', type: 'compound', tags: ['gym', 'barbell', 'dumbbell'] },
  { id: 'lat_raise', name: 'Lateral Raise', muscle: 'Shoulders', movement: 'shoulder_iso', type: 'isolation', tags: ['home', 'gym', 'dumbbell'] },
  { id: 'front_raise', name: 'Front Raise', muscle: 'Shoulders', movement: 'shoulder_iso', type: 'isolation', tags: ['home', 'gym', 'dumbbell'] },
  { id: 'pushdown', name: 'Tricep Pushdown', muscle: 'Arms', movement: 'tricep_iso', type: 'isolation', tags: ['gym', 'cable'] },
  { id: 'skull', name: 'Skull Crusher', muscle: 'Arms', movement: 'tricep_iso', type: 'isolation', tags: ['gym', 'barbell'] },
  { id: 'cable_fly', name: 'Cable Fly', muscle: 'Chest', movement: 'chest_iso', type: 'isolation', tags: ['gym', 'cable'] },
  { id: 'db_fly', name: 'DB Fly', muscle: 'Chest', movement: 'chest_iso', type: 'isolation', tags: ['home', 'gym', 'dumbbell'] },
  { id: 'row', name: 'Barbell Row', muscle: 'Back', movement: 'horizontal_pull', type: 'compound', tags: ['gym', 'barbell'] },
  { id: 'db_row', name: 'One-Arm DB Row', muscle: 'Back', movement: 'horizontal_pull', type: 'compound', tags: ['home', 'gym', 'dumbbell'] },
  { id: 'lat_pulldown', name: 'Lat Pulldown', muscle: 'Back', movement: 'vertical_pull', type: 'compound', tags: ['gym', 'cable'] },
  { id: 'pullup', name: 'Pull-Up', muscle: 'Back', movement: 'vertical_pull', type: 'compound', tags: ['home', 'gym', 'bodyweight'] },
  { id: 'seated_row', name: 'Seated Cable Row', muscle: 'Back', movement: 'horizontal_pull', type: 'compound', tags: ['gym', 'cable'] },
  { id: 'face_pull', name: 'Face Pull', muscle: 'Shoulders', movement: 'rear_delt', type: 'isolation', tags: ['gym', 'cable'] },
  { id: 'rear_delt', name: 'Rear Delt Fly', muscle: 'Shoulders', movement: 'rear_delt', type: 'isolation', tags: ['home', 'gym', 'dumbbell'] },
  { id: 'curl', name: 'DB Bicep Curl', muscle: 'Arms', movement: 'bicep_iso', type: 'isolation', tags: ['home', 'gym', 'dumbbell'] },
  { id: 'hammer_curl', name: 'Hammer Curl', muscle: 'Arms', movement: 'bicep_iso', type: 'isolation', tags: ['home', 'gym', 'dumbbell'] },
  { id: 'sq', name: 'Back Squat', muscle: 'Legs', movement: 'squat', type: 'compound', tags: ['gym', 'barbell'] },
  { id: 'front_sq', name: 'Front Squat', muscle: 'Legs', movement: 'squat', type: 'compound', tags: ['gym', 'barbell'] },
  { id: 'leg_press', name: 'Leg Press', muscle: 'Legs', movement: 'squat', type: 'compound', tags: ['gym', 'machine'] },
  { id: 'rdl', name: 'Romanian Deadlift', muscle: 'Legs', movement: 'hinge', type: 'compound', tags: ['gym', 'home', 'barbell', 'dumbbell'] },
  { id: 'deadlift', name: 'Deadlift', muscle: 'Legs', movement: 'hinge', type: 'compound', tags: ['gym', 'barbell'] },
  { id: 'split_sq', name: 'Bulgarian Split Squat', muscle: 'Legs', movement: 'unilateral', type: 'compound', tags: ['home', 'gym', 'dumbbell'] },
  { id: 'leg_curl', name: 'Leg Curl', muscle: 'Legs', movement: 'hamstring_iso', type: 'isolation', tags: ['gym', 'machine'] },
  { id: 'leg_ext', name: 'Leg Extension', muscle: 'Legs', movement: 'quad_iso', type: 'isolation', tags: ['gym', 'machine'] },
  { id: 'calf_raise', name: 'Standing Calf Raise', muscle: 'Legs', movement: 'calf', type: 'isolation', tags: ['home', 'gym'] },
  { id: 'plank', name: 'Plank', muscle: 'Core', movement: 'core', type: 'isolation', tags: ['home', 'gym', 'bodyweight'] },
  { id: 'ab_wheel', name: 'Ab Wheel Rollout', muscle: 'Core', movement: 'core', type: 'isolation', tags: ['home', 'gym'] },
  { id: 'cable_crunch', name: 'Cable Crunch', muscle: 'Core', movement: 'core', type: 'isolation', tags: ['gym', 'cable'] },
];

const TEMPLATES = {
  Push: ['horizontal_push', 'incline_push', 'vertical_push', 'shoulder_iso', 'tricep_iso'],
  Pull: ['vertical_pull', 'horizontal_pull', 'rear_delt', 'bicep_iso'],
  Legs: ['squat', 'hinge', 'unilateral', 'hamstring_iso', 'calf', 'core'],
  Upper: ['horizontal_push', 'horizontal_pull', 'vertical_push', 'vertical_pull', 'bicep_iso', 'tricep_iso'],
  Lower: ['squat', 'hinge', 'unilateral', 'calf', 'core'],
  'Full Body': ['squat', 'horizontal_push', 'horizontal_pull', 'hinge', 'vertical_push', 'bicep_iso'],
  'Full Body Heavy': ['squat', 'hinge', 'horizontal_push', 'horizontal_pull', 'vertical_push', 'vertical_pull'],
};

// (ALL YOUR ORIGINAL LOGIC KEPT SAME: runDecisionEngine, getRuleSet, buildDayExercises etc.)

// ─────────────────────────────────────────
// ADD THIS HELPER
// ─────────────────────────────────────────
function mapDayType(type) {
  switch (type) {
    case 'push': return 'Push';
    case 'pull': return 'Pull';
    case 'legs': return 'Legs';
    case 'upper': return 'Upper';
    case 'lower': return 'Lower';
    case 'full': return 'Full Body';
    default: return 'Full Body';
  }
}

// ─────────────────────────────────────────
// 🔥 ONLY CHANGE: generateRoutine
// ─────────────────────────────────────────

function generateRoutine(user) {
  const trainingFocus = user.trainingFocus || 'Hypertrophy';
  const equipment = user.equipment || 'Gym';
  const sessionTime = Number(user.sessionTime) || 45;
  const ruleSet = getRuleSet(user);

  const fatigueState = getSafeState(user);
  const adaptiveWeek = buildAdaptiveWeek(user, fatigueState);

  const week = adaptiveWeek.map(day => {
    if (day.isRest) {
      return {
        dayName: 'Rest Day',
        isRest: true,
        exercises: [],
        reason: day.reason
      };
    }

    const exercises = buildDayExercises(
      mapDayType(day.dayType),
      trainingFocus,
      equipment,
      sessionTime,
      ruleSet
    );

    return {
      dayName: `${day.dayType.toUpperCase()} Day`,
      isRest: false,
      exercises,
      reason: day.reason
    };
  });

  return {
    days: week,
    splitType: 'adaptive',
    finalDays: week.filter(d => !d.isRest).length,
    adjustments: ['Adaptive scheduling enabled'],
    generatedAt: new Date().toISOString(),
    routineId: `adaptive_${Date.now()}`
  };
}

module.exports = {
  generateRoutine,
  buildDayExercises,
  getRuleSet,
  initState,
  getSafeState,
  applyWorkout,
  recover,
  getReadiness
};