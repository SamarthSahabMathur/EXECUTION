const {
  initState,
  getSafeState,
  applyWorkout,
  recover,
  getReadiness
} = require('./fatigueEngine');

const { buildAdaptiveWeek } = require('./adaptiveScheduler');
const { normalizeMuscle, DAY_MUSCLES } = require('./constants/muscles');
const { STRATEGIES } = require('./constants/strategies');
const { findBestTemplate, TEMPLATES } = require('./constants/templates');
const { INTENSITY_MAP, getIntensityForDay } = require('./constants/pacing');

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

const EXERCISES = [
  // --- CHEST ---
  { id: 'bench_bb', name: 'Barbell Bench Press', muscle: 'chest', movement: 'horizontal_push', tier: 3, equipment: 'barbell', axial: 'medium' },
  { id: 'bench_db', name: 'Dumbbell Bench Press', muscle: 'chest', movement: 'horizontal_push', tier: 2, equipment: 'dumbbell', axial: 'low' },
  { id: 'bench_mach', name: 'Machine Chest Press', muscle: 'chest', movement: 'horizontal_push', tier: 1, equipment: 'machine', axial: 'none' },
  { id: 'incline_bb', name: 'Incline Barbell Press', muscle: 'chest', movement: 'incline_push', tier: 3, equipment: 'barbell', axial: 'medium' },
  { id: 'incline_db', name: 'Incline Dumbbell Press', muscle: 'chest', movement: 'incline_push', tier: 2, equipment: 'dumbbell', axial: 'low' },
  { id: 'pushup', name: 'Push-Up', muscle: 'chest', movement: 'horizontal_push', tier: 1, equipment: 'bodyweight', axial: 'none' },
  { id: 'pec_deck', name: 'Pec Deck Fly', muscle: 'chest', movement: 'chest_iso', tier: 1, equipment: 'machine', axial: 'none' },
  { id: 'cable_fly', name: 'Cable Crossover', muscle: 'chest', movement: 'chest_iso', tier: 1, equipment: 'cable', axial: 'none' },

  // --- BACK ---
  { id: 'deadlift', name: 'Barbell Deadlift', muscle: 'back', movement: 'hinge', tier: 3, equipment: 'barbell', axial: 'high' },
  { id: 'pullup_weighted', name: 'Weighted Pull-Up', muscle: 'back', movement: 'vertical_pull', tier: 3, equipment: 'bodyweight', axial: 'medium' },
  { id: 'pullup', name: 'Pull-Up', muscle: 'back', movement: 'vertical_pull', tier: 2, equipment: 'bodyweight', axial: 'low' },
  { id: 'lat_pd_wide', name: 'Wide Grip Lat Pulldown', muscle: 'back', movement: 'vertical_pull', tier: 1, equipment: 'machine', axial: 'none' },
  { id: 'pendlay_row', name: 'Pendlay Row', muscle: 'back', movement: 'horizontal_pull', tier: 3, equipment: 'barbell', axial: 'high' },
  { id: 'bb_row', name: 'Barbell Row', muscle: 'back', movement: 'horizontal_pull', tier: 2, equipment: 'barbell', axial: 'medium' },
  { id: 'db_row', name: 'One-Arm DB Row', muscle: 'back', movement: 'horizontal_pull', tier: 2, equipment: 'dumbbell', axial: 'low' },
  { id: 'cable_row_v', name: 'Seated V-Bar Row', muscle: 'back', movement: 'horizontal_pull', tier: 1, equipment: 'cable', axial: 'none' },
  { id: 'face_pull', name: 'Face Pull', muscle: 'back', movement: 'rear_delt', tier: 1, equipment: 'cable', axial: 'none' },
  { id: 'rear_delt_fly', name: 'Reverse Pec Deck', muscle: 'back', movement: 'rear_delt', tier: 1, equipment: 'machine', axial: 'none' },

  // --- SHOULDERS ---
  { id: 'ohp_bb', name: 'Standing Barbell Press', muscle: 'shoulders', movement: 'vertical_push', tier: 3, equipment: 'barbell', axial: 'high' },
  { id: 'z_press', name: 'Z-Press', muscle: 'shoulders', movement: 'vertical_push', tier: 3, equipment: 'barbell', axial: 'high' },
  { id: 'ohp_db', name: 'Dumbbell Shoulder Press', muscle: 'shoulders', movement: 'vertical_push', tier: 2, equipment: 'dumbbell', axial: 'medium' },
  { id: 'shoulder_mach', name: 'Machine Shoulder Press', muscle: 'shoulders', movement: 'vertical_push', tier: 1, equipment: 'machine', axial: 'none' },
  { id: 'lat_raise_db', name: 'DB Lateral Raise', muscle: 'shoulders', movement: 'shoulder_iso', tier: 2, equipment: 'dumbbell', axial: 'none' },
  { id: 'lat_raise_cable', name: 'Cable Lateral Raise', muscle: 'shoulders', movement: 'shoulder_iso', tier: 1, equipment: 'cable', axial: 'none' },

  // --- LEGS ---
  { id: 'squat_low', name: 'Low Bar Back Squat', muscle: 'legs', movement: 'squat', tier: 3, equipment: 'barbell', axial: 'high' },
  { id: 'squat_high', name: 'High Bar Back Squat', muscle: 'legs', movement: 'squat', tier: 2, equipment: 'barbell', axial: 'high' },
  { id: 'leg_press', name: 'Leg Press', muscle: 'legs', movement: 'squat', tier: 1, equipment: 'machine', axial: 'low' },
  { id: 'rdl_bb', name: 'Barbell RDL', muscle: 'legs', movement: 'hinge', tier: 3, equipment: 'barbell', axial: 'high' },
  { id: 'rdl_db', name: 'Dumbbell RDL', muscle: 'legs', movement: 'hinge', tier: 2, equipment: 'dumbbell', axial: 'medium' },
  { id: 'leg_curl', name: 'Seated Leg Curl', muscle: 'legs', movement: 'hamstring_iso', tier: 1, equipment: 'machine', axial: 'none' },
  { id: 'leg_ext', name: 'Leg Extension', muscle: 'legs', movement: 'quad_iso', tier: 1, equipment: 'machine', axial: 'none' },
  { id: 'split_sq_bg', name: 'Bulgarian Split Squat', muscle: 'legs', movement: 'unilateral', tier: 2, equipment: 'dumbbell', axial: 'medium' },
  { id: 'calf_raise_mach', name: 'Machine Calf Raise', muscle: 'legs', movement: 'calf', tier: 1, equipment: 'machine', axial: 'none' },

  // --- ARMS ---
  { id: 'curl_bb', name: 'Barbell Bicep Curl', muscle: 'biceps', movement: 'bicep_iso', tier: 3, equipment: 'barbell', axial: 'none' },
  { id: 'curl_db', name: 'Dumbbell Bicep Curl', muscle: 'biceps', movement: 'bicep_iso', tier: 2, equipment: 'dumbbell', axial: 'none' },
  { id: 'curl_preacher', name: 'Machine Preacher Curl', muscle: 'biceps', movement: 'bicep_iso', tier: 1, equipment: 'machine', axial: 'none' },
  { id: 'pushdown_rope', name: 'Tricep Rope Pushdown', muscle: 'triceps', movement: 'tricep_iso', tier: 1, equipment: 'cable', axial: 'none' },
  { id: 'skull_crusher', name: 'Skull Crusher', muscle: 'triceps', movement: 'tricep_iso', tier: 2, equipment: 'barbell', axial: 'none' },
  { id: 'tricep_ext_mach', name: 'Machine Tricep Extension', muscle: 'triceps', movement: 'tricep_iso', tier: 1, equipment: 'machine', axial: 'none' },

  // --- CORE ---
  { id: 'abs_hang', name: 'Hanging Leg Raise', muscle: 'core', movement: 'core', tier: 2, equipment: 'bodyweight', axial: 'low' },
  { id: 'abs_crunch', name: 'Machine Crunch', muscle: 'core', movement: 'core', tier: 1, equipment: 'machine', axial: 'none' },
];

const TARGET_MOVEMENTS = {
  push: ['horizontal_push', 'incline_push', 'vertical_push', 'shoulder_iso', 'tricep_iso'],
  pull: ['vertical_pull', 'horizontal_pull', 'rear_delt', 'bicep_iso'],
  legs: ['squat', 'hinge', 'unilateral', 'hamstring_iso', 'quad_iso', 'calf'],
  upper: ['horizontal_push', 'horizontal_pull', 'vertical_push', 'vertical_pull', 'bicep_iso', 'tricep_iso'],
  lower: ['squat', 'hinge', 'unilateral', 'calf'],
  full: ['squat', 'horizontal_push', 'horizontal_pull', 'hinge', 'vertical_push', 'bicep_iso']
};

function scaleSets(baseSets, level) {
  const l = String(level).toLowerCase();
  if (l.includes('beginner')) return Math.max(1, Math.floor(baseSets * 0.8));
  if (l.includes('advanced')) return Math.ceil(baseSets * 1.2);
  return Math.round(baseSets * 1.0);
}

function getRuleSet(user) {
  const state = user.fatigueState || {};
  const weightReached = user.current_weight && user.target_weight && (Number(user.current_weight) <= Number(user.target_weight));
  if (weightReached) state.stableWeightDays = (state.stableWeightDays || 0) + 1;
  else state.stableWeightDays = 0;
  
  const isMaintenance = state.stableWeightDays >= 7;
  const goalKey = isMaintenance ? 'maintenance' : String(user.goal || 'hypertrophy').toLowerCase();
  const strategy = STRATEGIES[goalKey] || STRATEGIES.hypertrophy;
  const level = String(user.experienceLevel || 'Beginner').toLowerCase();

  let setsTarget = scaleSets(level.includes('advanced') ? 4 : 3, level);
  if (isMaintenance) setsTarget = Math.max(1, Math.floor(setsTarget * 0.9));

  // Periodization Multipliers with forced UI distinction
  let blockMultiplier = 1.0;
  const week = state.blockWeek || 1;
  if (week === 1) blockMultiplier = 0.80; // Acclimation
  else if (week === 3) blockMultiplier = 1.15; // Peak
  else if (week === 4) blockMultiplier = 0.6; // Deload

  let finalMultiplier = blockMultiplier;
  if (state.sessionsSinceDeload === 1) finalMultiplier *= 0.7;
  if (state.coldStartSessionsRemaining > 0) finalMultiplier *= 0.75; 

  const finalSets = (week === 1) ? Math.floor(setsTarget * finalMultiplier) : Math.round(setsTarget * finalMultiplier);

  return {
    strategy, isMaintenance, blockWeek: week,
    isReentry: state.sessionsSinceDeload === 1,
    isColdStart: !!state.coldStartSessionsRemaining,
    bioPenalty: !!state.bioPenaltyPulse,
    repTarget: [Math.round(8 * strategy.repBias), Math.round(12 * strategy.repBias)],
    setsTarget: Math.max(1, finalSets),
    restMultiplier: strategy.restBias,
    exerciseCount: level.includes('advanced') ? 6 : level.includes('intermediate') ? 5 : 4
  };
}

function scoreExercises(candidates, ruleSet, fatigueState, intensityType, experienceLevel, weekAxialCount) {
    const level = String(experienceLevel).toLowerCase();
    const rules = INTENSITY_MAP[intensityType] || INTENSITY_MAP['moderate'];

    return candidates.map(ex => {
        let score = 50;
        const usage = fatigueState?.usageHistory?.[ex.id] || { sessionsAgo: 99, consecutive: 0 };
        
        // 1. Tier Capping
        const maxLevelTier = level.includes('advanced') ? 3 : level.includes('intermediate') ? 2 : 1;
        if (ex.tier > maxLevelTier) score -= 100;
        
        // 2. Fatigue Hard Gating
        const mFatigue = fatigueState?.muscles?.[ex.muscle]?.fatigue || 0;
        const fatigueThreshold = level.includes('beginner') ? 0.80 : 0.85;
        if (ex.tier === 3 && mFatigue > fatigueThreshold) score -= 150; 

        // 3. Axial Safety
        if (level.includes('beginner')) {
            if (ex.axial === 'high' && weekAxialCount.heavy >= 2) score -= 80;
            if (ex.axial !== 'none' && weekAxialCount.total >= 3) score -= 60;
        }

        // 4. Wave Bias
        if (intensityType === 'light') { if (ex.tier === 1) score += 25; if (ex.tier === 3) score -= 25; }
        else if (intensityType === 'heavy') { if (ex.tier === 3) score += 25; if (ex.tier === 1) score -= 15; }

        // 5. Variety & Platinum Decay
        if (usage.sessionsAgo > 5) score += 10;
        else if (usage.sessionsAgo === 1) score -= (10 * usage.consecutive); 
        if (fatigueState?.pendingSpikePenalty) { if (ex.tier === 1) score += 20; if (ex.tier === 3) score -= 30; }

        score += (Math.random() * 5);
        return { ...ex, finalScore: score };
    }).sort((a,b) => b.finalScore - a.finalScore);
}

function buildDayExercises(dayType, equipment, ruleSet, fatigueState, intensityType = 'moderate', experienceLevel = 'intermediate', weekAxialCount = { heavy: 0, total: 0 }) {
  const movements = TARGET_MOVEMENTS[String(dayType).toLowerCase()] || TARGET_MOVEMENTS['full'];
  const targetCount = Math.min(ruleSet.exerciseCount, movements.length);
  const selected = [];

  for (let i = 0; i < targetCount; i++) {
    const movement = movements[i];
    let candidates = EXERCISES.filter(e => e.movement === movement);
    if (!candidates.length) continue;

    const scored = scoreExercises(candidates, ruleSet, fatigueState, intensityType, experienceLevel, weekAxialCount);
    const ex = scored[0];
    if (!ex) continue;

    if (ex.axial === 'high') weekAxialCount.heavy++;
    if (ex.axial !== 'none') weekAxialCount.total++;

    const intensityRules = INTENSITY_MAP[intensityType] || INTENSITY_MAP['moderate'];
    selected.push({
      id: ex.id, name: ex.name, muscleGroup: normalizeMuscle(ex.muscle),
      tier: ex.tier, targetSets: ruleSet.setsTarget, repRange: ruleSet.repTarget, intensityNote: intensityRules.focus.toUpperCase()
    });
  }
  return selected;
}

function getSubstitute(exerciseId, equipment, fatigueState, experienceLevel = 'intermediate') {
    const current = EXERCISES.find(e => e.id === exerciseId);
    if (!current) return null;
    
    const candidates = EXERCISES.filter(e => e.movement === current.movement && e.id !== exerciseId);
    if (!candidates.length) return null;

    const dummyRules = { exerciseCount: 1, setsTarget: 3, repTarget: [8, 12] };
    const scored = scoreExercises(candidates, dummyRules, fatigueState, 'moderate', experienceLevel, { heavy: 0, total: 0 });
    const ex = scored[0];

    return ex ? {
      id: ex.id, name: ex.name, muscleGroup: normalizeMuscle(ex.muscle),
      tier: ex.tier, targetSets: 3, repRange: [8, 12], intensityNote: 'MODERATE'
    } : null;
}

function generateRoutine(user) {
  const fatigueState = getSafeState(user);
  const ruleSet = getRuleSet(user);
  const { findBestTemplate } = require('./constants/templates');
  const { getIntensityForDay } = require('./constants/pacing');

  const template = findBestTemplate(Number(user.daysPerWeek) || 3, user.goal, user.experienceLevel);
  const weekLayout = buildAdaptiveWeek(user, fatigueState, template);
  let lastWorkoutType = null;
  let weekAxialCount = { heavy: 0, total: 0 };

  const routine = weekLayout.map((day, idx) => {
    if (day.isRest) { lastWorkoutType = 'rest'; return { dayName: 'Rest Day', isRest: true, exercises: [] }; }

    let intensity = getIntensityForDay(idx, Number(user.daysPerWeek) === 6, lastWorkoutType, day.dayType);
    if (ruleSet.bioPenalty || fatigueState.pendingSpikePenalty || ruleSet.isReentry || ruleSet.isColdStart || ruleSet.blockWeek === 4) {
        if (intensity === 'heavy') intensity = 'moderate';
        else if (intensity === 'moderate') intensity = 'light';
    }

    const exercises = buildDayExercises(day.dayType, user.equipment, ruleSet, fatigueState, intensity, user.experienceLevel, weekAxialCount);
    lastWorkoutType = day.dayType;
    return { dayName: `${day.dayType.toUpperCase()} Day`, isRest: false, exercises, reason: `Block ${ruleSet.blockWeek} | ${intensity.toUpperCase()}` };
  });

  return { days: routine, splitType: template.id, blockWeek: ruleSet.blockWeek, generatedAt: new Date().toISOString() };
}

module.exports = {
  generateRoutine, getSubstitute, getRuleSet, initState, getSafeState, applyWorkout, recover, getReadiness
};
