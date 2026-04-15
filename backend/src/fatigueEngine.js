'use strict';

/**
 * fatigueEngine.js — Physiological State Model
 * Handles muscle-specific fatigue, systemic (CNS) fatigue, and stimulus tracking.
 */

const MUSCLES = [
  'chest', 'back', 'shoulders', 'triceps', 'biceps',
  'quads', 'hamstrings', 'glutes', 'calves', 'core'
];

/** 
 * Lazy initializer for user state. 
 * Use this to ensure safe data structures.
 */
function initState() {
  const muscles = {};
  MUSCLES.forEach(m => {
    muscles[m] = {
      fatigue: 0,
      weeklyStimulus: 0,
      lastTrained: 0,
    };
  });

  return {
    muscles,
    systemicFatigue: 0,
  };
}

/** Ensure state matches current schema and is safely cloned */
function getSafeState(user) {
  if (!user.fatigueState || !user.fatigueState.muscles) {
    return initState();
  }
  // Deep clone to prevent unintended mutations
  try {
    return JSON.parse(JSON.stringify(user.fatigueState));
  } catch (e) {
    return initState();
  }
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

/** Sanitize RPE to a safe multiplier range */
function getIntensity(rpe = 7) {
  const val = Number(rpe);
  const safeRPE = isNaN(val) ? 7 : clamp(val, 5, 10);
  return safeRPE / 10;
}

/** 
 * Maps exercise muscle groups to the internal fatigue tracker.
 * Compounds have higher fatigue/systemic costs.
 */
function getMuscleImpact(ex) {
  const m = String(ex.muscleGroup || '').toLowerCase();
  
  // Normalized muscle names mapping
  const muscleMap = {
    'chest': 'chest',
    'back': 'back',
    'shoulders': 'shoulders',
    'triceps': 'triceps',
    'biceps': 'biceps',
    'arms': 'biceps', // simplistic fallback
    'legs': 'quads', // will act as master leg fatigue
    'quads': 'quads',
    'hamstrings': 'hamstrings',
    'glutes': 'glutes',
    'calves': 'calves',
    'core': 'core'
  };

  const target = muscleMap[m] || 'core';

  return {
    stimulus: { [target]: 1 },
    fatigue:  { [target]: ex.isCompound ? 1.2 : 0.6 },
    systemic: ex.isCompound ? 0.3 : 0.05
  };
}

/** 
 * SMOOTHING: Prevents erratic progression from inaccurate user RPE.
 * Exponential moving average (70/30).
 */
function smoothRPE(prevRPE, currentRPE) {
  if (prevRPE === undefined || prevRPE === null) return currentRPE;
  return (Number(prevRPE) * 0.7) + (Number(currentRPE) * 0.3);
}

/** 
 * NORMALIZE: Prevents state drift over long periods.
 * Ensures values stay within physiologically realistic bounds.
 */
function normalizeState(state) {
  Object.values(state.muscles).forEach(m => {
    m.fatigue = Math.max(0, Math.min(1.2, m.fatigue));
    m.weeklyStimulus = Math.max(0, Math.min(25, m.weeklyStimulus));
  });

  state.systemicFatigue = Math.max(0, Math.min(1, state.systemicFatigue));
  return state;
}

/** 
 * Injects stimulus and fatigue into the state.
 * Called after a workout is logged.
 */
function applyWorkout(state, exercises, rpeMap = {}) {
  let s = JSON.parse(JSON.stringify(state));

  exercises.forEach(ex => {
    const rpe = rpeMap[ex.id] || 7;
    const intensity = getIntensity(rpe);
    const sets = Number(ex.targetSets) || 3;

    const impact = getMuscleImpact(ex);

    Object.keys(impact.stimulus).forEach(m => {
      if (!s.muscles[m]) return;

      const stim = impact.stimulus[m] * sets * intensity;
      const fat  = impact.fatigue[m]  * sets * intensity;

      s.muscles[m].weeklyStimulus += stim;
      s.muscles[m].fatigue = s.muscles[m].fatigue + fat;
      s.muscles[m].lastTrained = 0;
    });

    s.systemicFatigue = s.systemicFatigue + (impact.systemic * sets * intensity);
  });

  return normalizeState(s);
}

/** 
 * Natural decay of fatigue over time (daily).
 * Also rolls over weekly volume stimulus.
 */
function recover(state) {
  let s = JSON.parse(JSON.stringify(state));

  Object.keys(s.muscles).forEach(m => {
    s.muscles[m].fatigue *= 0.6; // ~40% drop per period
    s.muscles[m].lastTrained += 1;
    // ROLLING VOLUME RESET: Decay weekly stimulus (approx 7-day window)
    s.muscles[m].weeklyStimulus *= 0.8; 
  });

  s.systemicFatigue *= 0.7; // CNS recovers slightly faster than deep tissue

  return normalizeState(s);
}

/** Readiness acts as the master signal for scheduling intensity */
function getReadiness(state) {
  const muscles = Object.values(state.muscles);
  const avgFatigue = muscles.reduce((sum, m) => sum + m.fatigue, 0) / muscles.length;
  
  // Clamping systemic fatigue for normalization
  const sys = Math.min(1, state.systemicFatigue);
  const readiness = 1 - (avgFatigue * 0.7 + sys * 0.3);
  return clamp(readiness, 0, 1);
}

module.exports = {
  initState,
  getSafeState,
  applyWorkout,
  recover,
  getReadiness,
  smoothRPE
};
