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
const { mpcChooseDay } = require('./mpcScheduler');
const { normalizeMuscle } = require('./constants/muscles');
const { STRATEGIES } = require('./constants/strategies');

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

// ─────────────────────────────────────────────────────────────────────────────
// STEP 3: EXERCISE DATABASE
// ─────────────────────────────────────────────────────────────────────────────

const EXERCISES = [
  // PUSH
  { id: 'bench', name: 'Bench Press', muscle: 'chest', movement: 'horizontal_push', type: 'compound', secondaryMuscles: { triceps: 0.6, shoulders: 0.4 }, tags: ['gym', 'barbell'] },
  { id: 'incline_db', name: 'Incline DB Press', muscle: 'chest', movement: 'incline_push', type: 'compound', secondaryMuscles: { triceps: 0.5, shoulders: 0.5 }, tags: ['gym', 'home', 'dumbbell'] },
  { id: 'pushup', name: 'Push-Up', muscle: 'chest', movement: 'horizontal_push', type: 'compound', secondaryMuscles: { triceps: 0.4, shoulders: 0.3 }, tags: ['home', 'gym', 'bodyweight'] },
  { id: 'db_press', name: 'Dumbbell Press', muscle: 'chest', movement: 'horizontal_push', type: 'compound', secondaryMuscles: { triceps: 0.5, shoulders: 0.4 }, tags: ['home', 'gym', 'dumbbell'] },
  { id: 'ohp', name: 'Overhead Press', muscle: 'shoulders', movement: 'vertical_push', type: 'compound', secondaryMuscles: { triceps: 0.6 }, tags: ['gym', 'barbell', 'dumbbell'] },
  { id: 'lat_raise', name: 'Lateral Raise', muscle: 'shoulders', movement: 'shoulder_iso', type: 'isolation', tags: ['home', 'gym', 'dumbbell'] },
  { id: 'front_raise', name: 'Front Raise', muscle: 'shoulders', movement: 'shoulder_iso', type: 'isolation', tags: ['home', 'gym', 'dumbbell'] },
  { id: 'pushdown', name: 'Tricep Pushdown', muscle: 'triceps', movement: 'tricep_iso', type: 'isolation', tags: ['gym', 'cable'] },
  { id: 'skull', name: 'Skull Crusher', muscle: 'triceps', movement: 'tricep_iso', type: 'isolation', tags: ['gym', 'barbell'] },
  { id: 'cable_fly', name: 'Cable Fly', muscle: 'chest', movement: 'chest_iso', type: 'isolation', tags: ['gym', 'cable'] },
  { id: 'db_fly', name: 'DB Fly', muscle: 'chest', movement: 'chest_iso', type: 'isolation', tags: ['home', 'gym', 'dumbbell'] },

  // PULL
  { id: 'row', name: 'Barbell Row', muscle: 'back', movement: 'horizontal_pull', type: 'compound', secondaryMuscles: { biceps: 0.5 }, tags: ['gym', 'barbell'] },
  { id: 'db_row', name: 'One-Arm DB Row', muscle: 'back', movement: 'horizontal_pull', type: 'compound', secondaryMuscles: { biceps: 0.5 }, tags: ['home', 'gym', 'dumbbell'] },
  { id: 'lat_pulldown', name: 'Lat Pulldown', muscle: 'back', movement: 'vertical_pull', type: 'compound', secondaryMuscles: { biceps: 0.6 }, tags: ['gym', 'cable'] },
  { id: 'pullup', name: 'Pull-Up', muscle: 'back', movement: 'vertical_pull', type: 'compound', secondaryMuscles: { biceps: 0.6 }, tags: ['home', 'gym', 'bodyweight'] },
  { id: 'seated_row', name: 'Seated Cable Row', muscle: 'back', movement: 'horizontal_pull', type: 'compound', secondaryMuscles: { biceps: 0.5 }, tags: ['gym', 'cable'] },
  { id: 'face_pull', name: 'Face Pull', muscle: 'shoulders', movement: 'rear_delt', type: 'isolation', tags: ['gym', 'cable'] },
  { id: 'rear_delt', name: 'Rear Delt Fly', muscle: 'shoulders', movement: 'rear_delt', type: 'isolation', tags: ['home', 'gym', 'dumbbell'] },
  { id: 'curl', name: 'DB Bicep Curl', muscle: 'biceps', movement: 'bicep_iso', type: 'isolation', tags: ['home', 'gym', 'dumbbell'] },
  { id: 'hammer_curl', name: 'Hammer Curl', muscle: 'biceps', movement: 'bicep_iso', type: 'isolation', tags: ['home', 'gym', 'dumbbell'] },

  // LEGS
  { id: 'sq', name: 'Back Squat', muscle: 'legs', movement: 'squat', type: 'compound', secondaryMuscles: { core: 0.3 }, tags: ['gym', 'barbell'] },
  { id: 'front_sq', name: 'Front Squat', muscle: 'legs', movement: 'squat', type: 'compound', secondaryMuscles: { core: 0.4 }, tags: ['gym', 'barbell'] },
  { id: 'leg_press', name: 'Leg Press', muscle: 'legs', movement: 'squat', type: 'compound', secondaryMuscles: { core: 0.2 }, tags: ['gym', 'machine'] },
  { id: 'rdl', name: 'Romanian Deadlift', muscle: 'legs', movement: 'hinge', type: 'compound', secondaryMuscles: { back: 0.4, core: 0.4 }, tags: ['gym', 'home', 'barbell', 'dumbbell'] },
  { id: 'deadlift', name: 'Deadlift', muscle: 'legs', movement: 'hinge', type: 'compound', secondaryMuscles: { back: 0.5, core: 0.5 }, tags: ['gym', 'barbell'] },
  { id: 'split_sq', name: 'Bulgarian Split Squat', muscle: 'legs', movement: 'unilateral', type: 'compound', secondaryMuscles: { core: 0.2 }, tags: ['home', 'gym', 'dumbbell'] },
  { id: 'leg_curl', name: 'Leg Curl', muscle: 'legs', movement: 'hamstring_iso', type: 'isolation', tags: ['gym', 'machine'] },
  { id: 'leg_ext', name: 'Leg Extension', muscle: 'legs', movement: 'quad_iso', type: 'isolation', tags: ['gym', 'machine'] },
  { id: 'calf_raise', name: 'Standing Calf Raise', muscle: 'legs', movement: 'calf', type: 'isolation', tags: ['home', 'gym'] },

  // CORE
  { id: 'plank', name: 'Plank', muscle: 'core', movement: 'core', type: 'isolation', tags: ['home', 'gym', 'bodyweight'] },
  { id: 'ab_wheel', name: 'Ab Wheel Rollout', muscle: 'core', movement: 'core', type: 'isolation', tags: ['home', 'gym'] },
  { id: 'cable_crunch', name: 'Cable Crunch', muscle: 'core', movement: 'core', type: 'isolation', tags: ['gym', 'cable'] },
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

function getRuleSet(user) {
  const goalKey = String(user.goal || 'hypertrophy').toLowerCase();
  const strategy = STRATEGIES[goalKey] || STRATEGIES.hypertrophy;
  const level = String(user.experienceLevel || 'Beginner').toLowerCase();

  return {
    strategy,
    repTarget: [Math.round(8 * strategy.repBias), Math.round(12 * strategy.repBias)],
    setsTarget: level.includes('advanced') ? 4 : 3,
    restMultiplier: strategy.restBias,
    exerciseCount: level.includes('advanced') ? 6 : level.includes('intermediate') ? 5 : 4
  };
}

function buildDayExercises(dayType, trainingFocus, equipment, sessionTime, ruleSet, fatigueState = null) {
  const dt = Object.keys(TEMPLATES).find(k => k.toLowerCase() === String(dayType).toLowerCase()) || 'Full Body';
  const template = TEMPLATES[dt] || TEMPLATES['Full Body'];
  
  // sessionTime rough heuristic: ~10 mins per exercise + rest
  const timeLimit = Math.max(3, Math.floor(sessionTime / 12)); 
  const targetCount = Math.min(ruleSet.exerciseCount, template.length, timeLimit);
  
  const selected = [];
  const eq = String(equipment || 'gym').toLowerCase();
  
  for (let i = 0; i < targetCount; i++) {
    const movement = template[i % template.length]; // cycle if needed
    
    let candidates = EXERCISES.filter(e => e.movement === movement);
    if (!candidates.length) continue;
    
    if (eq !== 'gym') {
      const specialized = candidates.filter(e => e.tags.includes(eq));
      if (specialized.length > 0) candidates = specialized;
    }
    
    const ex = candidates[0]; 
    
    // DELOAD logic: Cap sets at 2 and reduce reps by 30%
    let sets = ruleSet.setsTarget;
    const isDeload = fatigueState && fatigueState.isDeloading;
    
    if (isDeload) {
      sets = 2;
    } else if (fatigueState && fatigueState.muscles) {
        // Fatigue-adjusted volume with clamped floor
        const mFatigue = fatigueState.muscles[ex.muscle]?.fatigue || 0;
        if (mFatigue > 0.4) {
           const volumeFactor = Math.max(0.6, Math.min(1.0, 1 - mFatigue * 0.5));
           sets = Math.max(2, Math.round(sets * volumeFactor));
        }
    }

    // Capped Rep Scaling: Ensure usability
    const rMin = clamp(Math.round(ruleSet.repTarget[0] * (isDeload ? 0.7 : 1.0)), 3, 15);
    const rMax = clamp(Math.round(ruleSet.repTarget[1] * (isDeload ? 0.7 : 1.0)), 5, 20);

    const muscleGroup = normalizeMuscle(ex.muscle);
    const secondaryMuscles = {};
    Object.keys(ex.secondaryMuscles || {}).forEach(sm => {
        secondaryMuscles[normalizeMuscle(sm)] = ex.secondaryMuscles[sm];
    });

    selected.push({
      id: ex.id,
      name: ex.name,
      muscleGroup: muscleGroup,
      secondaryMuscles: secondaryMuscles,
      isCompound: ex.type === 'compound',
      targetSets: sets,
      repRange: [rMin, rMax],
      targetWeight: ex.type === 'compound' ? 40 : 15 
    });
  }
  
  return selected;
}

// ─────────────────────────────────────────
// ADD THIS HELPER
// ─────────────────────────────────────────
function mapDayType(type) {
  switch (String(type).toLowerCase()) {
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
  
  // ── MPC-Lite: intercept Day 0 decision if confidence allows ──────────────  
  // Pull the last 2–3 scheduled day types from recent logs for MPC overlap penalty
  // Logs store dayName as 'PUSH Day', 'PULL Day' etc — parse back to 'Push', 'Pull'
  const recentDays = (user.workoutLogs || [])
    .slice(-3)
    .map(log => {
      if (!log.dayName) return null;
      const raw = String(log.dayName).replace(/\s*day\s*/i, '').trim().toLowerCase();
      // Title-case to match DAY_MUSCLES keys: 'push' -> 'Push', 'full body' -> 'Full Body'
      return raw.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
    })
    .filter(Boolean);

  const mpcDecision = mpcChooseDay(user, fatigueState, recentDays);
  let mpcEnabled = false;

  const { DAY_MUSCLES, normalizeMuscle } = require('./constants/muscles');

  if (mpcDecision && adaptiveWeek.length > 0) {
    const firstWorkoutIdx = adaptiveWeek.findIndex(d => !d.isRest);
    if (firstWorkoutIdx !== -1 && adaptiveWeek[firstWorkoutIdx].dayType !== mpcDecision) {
      // Conflict guard 1: Check against PREVIOUS session (from logs)
      const mpcKey = String(mpcDecision).toLowerCase();
      const mpcMusclesList = (DAY_MUSCLES[mpcKey] || []).map(normalizeMuscle);
      const mpcMuscles = new Set(mpcMusclesList);

      const lastSessionType = recentDays.length > 0 ? String(recentDays[recentDays.length - 1]).toLowerCase() : null;
      const prevMuscles = lastSessionType ? (DAY_MUSCLES[lastSessionType] || []).map(normalizeMuscle) : [];
      const pastConflict = prevMuscles.some(m => mpcMuscles.has(m));

      // Conflict guard 2: Check against NEXT session in same week
      const nextWorkoutIdx = adaptiveWeek.findIndex((d, i) => i > firstWorkoutIdx && !d.isRest);
      const nextKey = nextWorkoutIdx !== -1 ? String(adaptiveWeek[nextWorkoutIdx].dayType).toLowerCase() : null;
      const nextMuscles = nextKey ? (DAY_MUSCLES[nextKey] || []).map(normalizeMuscle) : [];
      const futureConflict = nextMuscles.some(m => mpcMuscles.has(m));

      if (!pastConflict && !futureConflict) {
        adaptiveWeek[firstWorkoutIdx].dayType = mpcDecision;
        adaptiveWeek[firstWorkoutIdx].reason = 'MPC-Lite Optimized Placement';
        mpcEnabled = true;
      }
    }
  }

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
      ruleSet,
      fatigueState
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
    adjustments: mpcEnabled
      ? ['Adaptive scheduling enabled', 'MPC-Lite: Optimal path selected']
      : ['Adaptive scheduling enabled'],
    mpcEnabled,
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