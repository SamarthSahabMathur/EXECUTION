/**
 * coachLogic.js — Fixed & Extended
 *
 * FIXES:
 *   F1: proteinTargetGrams now uses experienceLevel (Beginner 1.6, Intermediate 1.8, Advanced 2.1 g/kg)
 *       instead of goal only — per scientific recommendations.
 *   F2: weeklyBumpKg now accepts isCompound flag and caps isolation exercises at 1.25 kg
 *       (was 2.5 kg minimum for all, which is dangerous for curls / laterals).
 *   F3: restGuidanceFromRepRange kept for backward compat but restGuidanceFromExercise
 *       added (compound → 90-120s, isolation → 30-60s) as the primary function.
 */

const STEP_COMPOUND  = 2.5;  // kg per week for compound lifts
const STEP_ISOLATION = 1.25; // kg per week cap for isolation exercises

function roundHalf(x) {
  return Math.round(x * 2) / 2;
}

// ── Rest Guidance ──────────────────────────────────────────────────────────────

/**
 * Primary rest guidance — driven by compound vs isolation flag.
 *   Compound → 90-120 s (spec requirement)
 *   Isolation → 30-60 s  (spec requirement)
 *   Core → 30-45 s
 */
function restGuidanceFromExercise(ex) {
  const mg = String(ex?.muscleGroup || '').toLowerCase();
  if (mg === 'core') {
    return { label: 'Rest 30–45 s', secondsMin: 30, secondsMax: 45 };
  }
  if (ex?.isCompound) {
    return { label: 'Rest 90–120 s', secondsMin: 90, secondsMax: 120 };
  }
  return { label: 'Rest 30–60 s', secondsMin: 30, secondsMax: 60 };
}

/**
 * Legacy helper — kept so server.js mergePrevious doesn't break.
 * Prefer restGuidanceFromExercise.
 */
function restGuidanceFromRepRange(repRange) {
  const hi = Array.isArray(repRange)
    ? Number(repRange[1] ?? repRange[0] ?? 10)
    : 10;
  if (hi <= 6) return { label: 'Rest 3–5 min',  secondsMin: 180, secondsMax: 300 };
  if (hi <= 10) return { label: 'Rest 90–120 s', secondsMin: 90,  secondsMax: 120 };
  return { label: 'Rest 60–90 s', secondsMin: 60, secondsMax: 90 };
}

// ── Session Stats ──────────────────────────────────────────────────────────────

function detailStats(ex) {
  const sets = ex.sets || [];
  let repSum = 0, maxR = 0, maxW = 0, n = 0;
  for (const s of sets) {
    if (!s.completed) continue;
    const r = Number(s.reps)   || 0;
    const w = Number(s.weight) || 0;
    repSum += r;
    maxR = Math.max(maxR, r);
    maxW = Math.max(maxW, w);
    n += 1;
  }
  return { avgReps: n ? repSum / n : 0, maxReps: maxR, maxW, setCount: n };
}

function normalizeEffort(raw) {
  const e = String(raw || '').toLowerCase();
  if (e === 'easy') return 'easy';
  if (e === 'max' || e === 'max effort' || e === 'maxeffort') return 'max';
  return 'challenging';
}

// ── Drop / Deload Logic ────────────────────────────────────────────────────────

function isSessionDrop(prevEx, curEx) {
  if (!prevEx) return false;
  const a = detailStats(prevEx);
  const b = detailStats(curEx);
  if (!b.setCount) return false;
  if (b.maxW < a.maxW - 0.25 && b.avgReps <= a.avgReps + 0.25) return true;
  if (b.avgReps < a.avgReps - 1.25 && b.maxW <= a.maxW + 0.25) return true;
  return false;
}

function findRoutineExerciseRefs(user, exerciseId) {
  const refs = [];
  for (const day of user.routine || []) {
    for (const ex of day.exercises || []) {
      if (ex.id === exerciseId) refs.push(ex);
    }
  }
  return refs;
}

function applyLocalDeload(user, exerciseId) {
  for (const ex of findRoutineExerciseRefs(user, exerciseId)) {
    const tw = Number(ex.targetWeight) || 0;
    if (tw > 0) ex.targetWeight = roundHalf(Math.max(2.5, tw * 0.9));
    ex.targetSets = Math.max(1, (ex.targetSets || 3) - 1);
  }
}

function getPoorEntry(user, id) {
  const arr = user.exercisePoorStreaks || [];
  let row = arr.find((x) => x.exerciseId === id);
  if (!row) {
    row = { exerciseId: id, streak: 0 };
    arr.push(row);
    user.exercisePoorStreaks = arr;
  }
  return row;
}

function updatePoorStreaksAndMaybeDeload(user, lastSnap, normalized) {
  const deloads = [];
  const prevById = new Map((lastSnap || []).map((e) => [e.id, e]));
  const state = user.fatigueState || {};

  for (const cur of normalized || []) {
    const prev = prevById.get(cur.id);
    if (!prev) continue;
    const entry = getPoorEntry(user, cur.id);
    
    if (isSessionDrop(prev, cur)) {
      entry.streak = (entry.streak || 0) + 1;
      
      let isFatigued = false;
      if (state.systemicFatigue > 1.0) isFatigued = true;
      
      const m = String(cur.muscleGroup || '').toLowerCase();
      // map to targets (simplified)
      const targetMap = { 'arms':'biceps' };
      const t = targetMap[m] || m;
      if (state.muscles && state.muscles[t] && state.muscles[t].fatigue > 0.70) {
        isFatigued = true;
      }

      if (entry.streak >= 2 && isFatigued) {
        applyLocalDeload(user, cur.id);
        deloads.push({ exerciseId: cur.id, exerciseName: cur.name || 'Exercise' });
        entry.streak = 0;
      }
    } else {
      entry.streak = 0;
    }
  }
  return { deloads };
}

function sessionHasAnyDrop(lastSnap, normalized) {
  const prevById = new Map((lastSnap || []).map((e) => [e.id, e]));
  for (const cur of normalized || []) {
    const prev = prevById.get(cur.id);
    if (prev && isSessionDrop(prev, cur)) return true;
  }
  return false;
}

// ── Strength Peaks ────────────────────────────────────────────────────────────

function maxHistoricalWeightForId(user, exerciseId, excludeLastLog) {
  let m = 0;
  const logs = user.workoutLogs || [];
  const n = logs.length - (excludeLastLog ? 1 : 0);
  for (let i = 0; i < n; i++) {
    const ex = (logs[i].exercises || []).find((e) => e.id === exerciseId);
    if (!ex) continue;
    for (const s of ex.sets || []) {
      if (!s.completed) continue;
      m = Math.max(m, Number(s.weight) || 0);
    }
  }
  return m;
}

function computeStrengthPeaks(user, normalized) {
  const out = [];
  if (!user.workoutLogs || user.workoutLogs.length === 0) return out;
  for (const ex of normalized || []) {
    const tw = Number(ex.targetWeight) || 0;
    if (tw <= 0) continue;
    let m = 0;
    for (const s of ex.sets || []) {
      if (!s.completed) continue;
      m = Math.max(m, Number(s.weight) || 0);
    }
    const prev = maxHistoricalWeightForId(user, ex.id, false);
    if (m > prev + 0.001) {
      out.push({ type: 'peak', exerciseName: ex.name, delta: roundHalf(m) });
    }
  }
  return out;
}

// ── Nutrition ─────────────────────────────────────────────────────────────────

function todayKeyUtc() {
  return new Date().toISOString().slice(0, 10);
}

function resetNutritionIfNewDay(user) {
  const t = todayKeyUtc();
  if (user.nutritionDayKey !== t) {
    user.nutritionDayKey   = t;
    user.proteinGramsToday = 0;
    user.dietOnTrackToday  = false;
  }
  if (user.calorieDayKey !== t) {
    user.calorieDayKey       = t;
    user.caloriesLoggedToday = 0;
  }
}

/**
 * FIX F1: Protein target is now based on experienceLevel, not goal alone.
 *
 * Scientific basis (ISSN position stand):
 *   Beginner    → 1.6 g/kg  (lower due to higher muscle protein synthesis response)
 *   Intermediate→ 1.8 g/kg
 *   Advanced    → 2.0–2.2 g/kg (higher need to drive further adaptation)
 *
 * The upper bound also increases slightly for fat loss (preserve LBM).
 */
function proteinTargetGrams(user) {
  const bw    = Number(user.weight) || 75;
  const level = String(user.experienceLevel || '').toLowerCase();
  const goal  = String(user.goal || '').toLowerCase();

  let mult;
  if (level.includes('advanced')) {
    mult = goal.includes('fat') ? 2.2 : 2.0;
  } else if (level.includes('intermediate')) {
    mult = goal.includes('fat') ? 2.0 : 1.8;
  } else {
    // beginner
    mult = goal.includes('fat') ? 1.8 : 1.6;
  }

  return Math.round(bw * mult);
}

function buildNutritionPayload(user) {
  resetNutritionIfNewDay(user);
  const proteinTarget  = proteinTargetGrams(user);
  const proteinLogged  = Number(user.proteinGramsToday) || 0;
  const calTarget      = Number(user.targetCalories) || 0;
  const calLogged      = Number(user.caloriesLoggedToday) || 0;
  return {
    proteinTargetGrams:     proteinTarget,
    proteinLoggedGrams:     proteinLogged,
    proteinRemainingGrams:  Math.max(0, proteinTarget - proteinLogged),
    dietOnTrack:            !!user.dietOnTrackToday,
    calorieTarget:          calTarget,
    caloriesLogged:         calLogged,
    caloriesRemaining:      Math.max(0, calTarget - calLogged),
  };
}

// ── Progressive Overload Bump ────────────────────────────────────────────────

/**
 * FIX F2: weeklyBumpKg now accepts isCompound.
 *   Compound lifts: max 2.5 kg bump (was already correct).
 *   Isolation lifts: capped at 1.25 kg (was also 2.5 kg — too aggressive).
 *
 * Under effort-based scaling:
 *   max effort  → smaller bump (recovery at limit)
 *   easy        → normal step (already maxed)
 *   challenging → normal step (sweet spot)
 *   grind       → 0 (skip until technique recovers)
 */
function weeklyBumpKg(efforts, anyGrind, isCompound = true) {
  if (anyGrind) return 0;

  const STEP = isCompound ? STEP_COMPOUND : STEP_ISOLATION;

  const list = (efforts || []).map((e) => normalizeEffort(e)).filter(Boolean);
  if (!list.length) return STEP;
  if (list.includes('max')) return STEP / 2;   // half step at limit
  return STEP;                                  // easy or challenging → full step
}

/**
 * RPE-driven load progression.
 *   RPE <= 7:   Strong progress → increase weight (capped at 3 consecutive increases)
 *   RPE 7.5-9: Sweet spot   → maintain/small bump if consistent
 *   RPE >= 9.5: Overreached  → decrease or hold
 */
function adjustWeight(prevWeight, avgRPE, recentIncreases = 0) {
  const w = Number(prevWeight) || 0;
  if (w <= 0) return 20; // Default bar

  const val = Number(avgRPE);
  const rpe = isNaN(val) ? 7 : val;

  // PROGRESSION CAP: Mimics real plateau behavior. 
  // Hold weight after 3 consecutive increases to consolidate gains.
  if (recentIncreases >= 3) return w;

  if (rpe <= 7)   return roundHalf(w + 2.5);
  if (rpe >= 9.5) return roundHalf(Math.max(2.5, w - 2.5));
  return w;
}

/** 
 * Physiological Equilibrium Classifier.
 * Distinguishes between Optimum Training, Plateau, and Overreach.
 */
function getEquilibriumState(user, state, logs) {
    if (!state || !logs || logs.length < 3) return 'STABLE_OPTIMUM';

    const recentLogs = logs.slice(-5);
    const systemicFatigue = state.systemicFatigue || 0;
    
    // Performance Slope Calculation (Last 3 sessions)
    const performanceTrend = calculatePerformanceTrend(recentLogs);
    const plateauDuration = state.plateauCounter || 0;

    // 1. OVERREACH: High Fatigue + Negative Performance Trend
    if (systemicFatigue > 1.2 && performanceTrend < -0.05) {
        return 'OVERREACH';
    }

    // 2. PLATEAU: Plateau Performance + Low/Stable Fatigue
    // We check if performance has stayed within a +/- 2% band
    const isPerformanceFlat = Math.abs(performanceTrend) < 0.02;
    if (isPerformanceFlat && systemicFatigue < 0.9) {
        // Hysteresis: Only classify as PLATEAU after 3 consistent sessions
        if (plateauDuration >= 3) return 'PLATEAU';
    }

    return 'STABLE_OPTIMUM';
}

/**
 * calculatePerformanceTrend
 * Heuristic: averages the max weight change across compound lifts over last 3 sessions.
 */
function calculatePerformanceTrend(logs) {
    if (logs.length < 3) return 0;
    const getSessionVolume = (log) => (log.exercises || []).reduce((sum, ex) => {
        return sum + (ex.sets || []).reduce((s, set) => s + (set.completed ? (Number(set.weight) * Number(set.reps)) : 0), 0);
    }, 0);

    const v1 = getSessionVolume(logs[logs.length-1]);
    const v2 = getSessionVolume(logs[logs.length-3]);
    
    if (v2 === 0) return 0;
    return (v1 - v2) / v2;
}

/** 
 * Physiological Deload Trigger.
 * DUAL CONDITION: Prevents hyper-sensitive deloading.
 */
function shouldDeload(state, equilibrium) {
  if (!state) return false;
  const systemicExhausted = state.systemicFatigue > 1.25;
  
  // Escalated correction: If OVERREACH is confirmed by the classifier, 
  // we deload even if systemic fatigue is slightly lower than the hard limit.
  if (equilibrium === 'OVERREACH') return true;
  
  return systemicExhausted;
}

// ─── EXPORTS ──────────────────────────────────────────────────────────────────

module.exports = {
  restGuidanceFromRepRange,
  restGuidanceFromExercise,
  detailStats,
  normalizeEffort,
  isSessionDrop,
  updatePoorStreaksAndMaybeDeload,
  sessionHasAnyDrop,
  computeStrengthPeaks,
  resetNutritionIfNewDay,
  buildNutritionPayload,
  proteinTargetGrams,
  weeklyBumpKg,
  roundHalf,
  adjustWeight,
  shouldDeload,
  getEquilibriumState
};