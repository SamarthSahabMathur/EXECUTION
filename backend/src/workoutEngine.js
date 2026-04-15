const {
  initState,
  getSafeState,
  applyWorkout,
  recover,
  getReadiness
} = require('./fatigueEngine');

const {
  scheduleWeek
} = require('./scheduler');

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

// ─────────────────────────────────────────────────────────────────────────────
// STEP 1: DECISION ENGINE
// ─────────────────────────────────────────────────────────────────────────────

function runDecisionEngine(user) {
  const experience = String(user.experienceLevel || 'beginner').toLowerCase();
  const goal = String(user.goal || 'maintenance').toLowerCase();
  const requestedDays = Math.min(6, Math.max(2, Number(user.daysPerWeek) || 3));

  let finalDays = requestedDays;
  let splitType = '';
  const adjustments = [];

  if (experience === 'beginner' && requestedDays >= 5) {
    finalDays = 4;
    adjustments.push(`Scaling to ${finalDays} days to ensure CNS recovery.`);
  }

  // Split Logic
  if (finalDays <= 3) splitType = 'full_body';
  else if (finalDays === 4) splitType = 'upper_lower';
  else splitType = 'ppl';

  return { finalDays, splitType, adjustments };
}

// ─────────────────────────────────────────────────────────────────────────────
// STEP 5: THE CONSTRAINT ENGINE (The Brain)
// ─────────────────────────────────────────────────────────────────────────────

const MIN_SETS = 2;

const PRIMARY_BY_DAY = {
  Upper: 'horizontal_push',   // Bench
  Lower: 'squat',             // Squat
  Push:  'horizontal_push',
  Pull:  'vertical_pull',     // if no hinge that day
  Legs:  'squat',
  'Full Body': 'squat'
};

function getRuleSet(user) {
  const isBeginner = user.experience === 'beginner' || user.experienceLevel === 'beginner';
  const isFatLoss  = user.goal === 'fat_loss';
  const isActive   = user.activityLevel === 'active';
  const highFreq   = (Number(user.daysPerWeek) || 3) >= 6;
  const isStrength = (user.trainingFocus || '').toLowerCase() === 'strength';

  let volumeMultiplier = 1.0;
  if (isFatLoss && highFreq) volumeMultiplier *= 0.8;
  if (isActive)              volumeMultiplier *= 0.9;

  return {
    maxExercises: isBeginner ? 5 : 6,
    enforceRest: isFatLoss && highFreq,
    avoidHeavySequence: isActive,
    strengthBeginner: isBeginner && isStrength,
    volumeMultiplier
  };
}

function applyVolume(sets, multiplier) {
  return Math.max(MIN_SETS, Math.round(sets * multiplier));
}

function repRangeFor(isCompound, trainingFocus) {
  const focus = String(trainingFocus || '').toLowerCase();
  if (focus.includes('strength')) {
    return isCompound ? [3, 5] : [8, 10];
  }
  if (focus.includes('endurance')) {
    return [12, 20];
  }
  return isCompound ? [6, 10] : [10, 15];
}

function buildDayExercises(dayType, trainingFocus, equipment, sessionTime, ruleSet) {
  const baseExCount = sessionTime <= 30 ? 4 : sessionTime <= 45 ? 5 : 6;
  const maxEx = Math.min(baseExCount, ruleSet.maxExercises);

  const equipTag = String(equipment || 'Gym').toLowerCase() === 'home' ? 'home' : 'gym';
  const pool = EXERCISES.filter(e => e.tags.includes(equipTag));

  const templateSlots = TEMPLATES[dayType] || TEMPLATES['Full Body'];
  const picked = [];
  const usedIds = new Set();

  for (const slot of templateSlots) {
    if (picked.length >= maxEx) break;
    const chosen = pool.find(e => e.movement === slot && !usedIds.has(e.id));
    if (chosen) {
      picked.push(chosen);
      usedIds.add(chosen.id);
    }
  }

  const primaryMove = PRIMARY_BY_DAY[dayType];
  const primary = picked.find(e => e.movement === primaryMove) 
                || picked.find(e => e.type === 'compound');

  return picked.map(e => {
    const isCompound = e.type === 'compound';
    
    let sets = 3;
    let repRange = repRangeFor(isCompound, trainingFocus);

    if (ruleSet.strengthBeginner && e.id === primary?.id) {
       sets = 5;
       repRange = [5, 5];
    } else if (isCompound) {
       sets = 3; 
       repRange = [6, 10];
    } else {
       sets = 2;
       repRange = [10, 12];
    }

    sets = applyVolume(sets, ruleSet.volumeMultiplier);

    return {
      id: e.id,
      name: e.name,
      muscleGroup: e.muscle,
      movement: e.movement,
      isCompound,
      repRange,
      targetSets: sets,
      targetWeight: 0,
      restGuidance: isCompound ? { label: 'Rest 2–3 min', secondsMin: 120, secondsMax: 180 } 
                               : { label: 'Rest 60–90 s', secondsMin: 60, secondsMax: 90 },
    };
  });
}

function generateRoutine(user) {
  const trainingFocus = user.trainingFocus || 'Hypertrophy';
  const equipment = user.equipment || 'Gym';
  const sessionTime = Number(user.sessionTime) || 45;
  const ruleSet = getRuleSet(user);

  const { finalDays, splitType, adjustments } = runDecisionEngine(user);

  const week = scheduleWeek(splitType, finalDays, ruleSet, trainingFocus, equipment, sessionTime, buildDayExercises);

  return {
    days: week.map(d => ({
       ...d,
       exercises: d.exercises || []
    })),
    splitType,
    finalDays,
    adjustments,
    generatedAt: new Date().toISOString(),
    routineId: `rtn_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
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