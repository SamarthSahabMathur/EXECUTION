'use strict';

/**
 * fatigueEngine.js — Physiological State Model (Banister Dual-State)
 * Tracks adaptation (fitness) and suppression (fatigue) separately.
 */

const { MUSCLES, DAY_MUSCLES, normalizeMuscle } = require('./constants/muscles');
const { INTERFERENCE_MATRIX } = require('./constants/interference');

function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

/** 
 * simulateWorkout — THE ONE PHYSICS ENGINE 
 * Unifies all forward-simulation logic for scheduler, MPC, and tests.
 */
function simulateWorkout(state, dayType, intensity = 1.0) {
  const s = deepClone(state);
  const dtKey = String(dayType).toLowerCase();
  const muscles = DAY_MUSCLES[dtKey] || [];

  muscles.forEach(mName => {
    const m = normalizeMuscle(mName);
    const mState = s.muscles[m];
    if (!mState) return;

    const baseStimulus = 0.08 * intensity;
    const baseFatigue = 0.12 * intensity;

    const alpha = 0.1 * Math.exp(-mState.fitness);
    const beta = 0.08 * (s.fatigueMultiplier || 1.0);

    // Apply primary load
    mState.fitness += baseStimulus * alpha;
    mState.fatigue += baseFatigue * beta;
    mState.lastTrained = 0;

    // VECTOR PROPAGATION: Fatigue interference
    const interference = INTERFERENCE_MATRIX[m] || {};
    for (const secondM in interference) {
      const targetM = s.muscles[secondM];
      if (targetM) {
        const factor = interference[secondM];
        // Propagate fatigue only (interference doesn't grow fitness)
        targetM.fatigue += (baseFatigue * beta * factor);
      }
    }
  });

  // Unified Systemic Fatigue Cost
  const systemicMap = {
    push: 0.25,
    pull: 0.25,
    legs: 0.35,
    upper: 0.30,
    lower: 0.30,
    full: 0.40
  };

  s.systemicFatigue += (systemicMap[dtKey] || 0.25) * intensity;

  return s;
}

/** 
 * Lazy initializer for user state. 
 * Starts with baseline fitness of 0.3 for new users.
 */
function initState() {
  const muscles = {};
  MUSCLES.forEach(m => {
    muscles[m] = {
      fitness: 0.2, 
      fatigue: 0.0,
      weeklyStimulus: 0,
      lastTrained: 14, // Fixed: Start fresh (not 0) to avoid recency penalty
      lastForced: 99, 
      recoveryScale: 1.0
    };
  });

  return {
    muscles,
    systemicFatigue: 0,
    confidence: 0.3,
    fatigueMultiplier: 1.0,
    sessionCount: 0,
    stableStreak: 0,
    unstableStreak: 0,
    lastConfidenceBumpDay: 0,
    pushPhase: { active: false, day: 0, calendarStart: 0, abortedDay: 0, type: null },
    isDeloading: false,
    deloadStartedDay: 0,
    rollingErrors: [],
    plateauStreak: 0,
    lastCoachAnalysisDay: 0,
    coachHistory: [],
    lastRecommendationType: null
  };
}

/** 
 * Ensure state matches current schema and is safely cloned.
 * Implements HYBRID MIGRATION for old pure-fatigue states.
 */
function getSafeState(user) {
  let state;
  try {
    state = user.fatigueState && user.fatigueState.muscles 
      ? JSON.parse(JSON.stringify(user.fatigueState)) 
      : initState();
  } catch (e) {
    state = initState();
  }

  // Hybrid Migration for existing users
  MUSCLES.forEach(m => {
    if (!state.muscles[m]) {
      state.muscles[m] = { fitness: 0.3, fatigue: 0, weeklyStimulus: 0, lastTrained: 0, recoveryScale: 1.0 };
    }
    // If old schema (no fitness defined, but fatigue might be)
    if (state.muscles[m].fitness === undefined) {
      const oldFatigue = Number(state.muscles[m].fatigue) || 0;
      state.muscles[m].fitness = 0.3; // Baseline hybrid
      state.muscles[m].fatigue = clamp(oldFatigue * 0.7, 0, 1.5); // Discounted old fatigue
      state.muscles[m].weeklyStimulus = Number(state.muscles[m].weeklyStimulus) || 0;
      state.muscles[m].lastTrained = Number(state.muscles[m].lastTrained) || 0;
    }
    if (state.muscles[m].recoveryScale === undefined) {
      state.muscles[m].recoveryScale = 1.0;
    }
  });

  if (state.systemicFatigue === undefined) {
    state.systemicFatigue = 0;
  }
  if (state.confidence === undefined) state.confidence = 0.3;
  if (state.fatigueMultiplier === undefined) state.fatigueMultiplier = 1.0;
  if (state.sessionCount === undefined) state.sessionCount = Number(user.workoutLogs?.length || 0);
  if (state.stableStreak === undefined) state.stableStreak = 0;
  if (state.unstableStreak === undefined) state.unstableStreak = 0;
  if (state.lastConfidenceBumpDay === undefined) state.lastConfidenceBumpDay = 0;
  if (state.pushPhase === undefined) state.pushPhase = { active: false, day: 0, calendarStart: 0, abortedDay: 0, type: null };
  if (state.pushPhase.calendarStart === undefined) state.pushPhase.calendarStart = 0;
  if (state.pushPhase.abortedDay === undefined) state.pushPhase.abortedDay = 0;
  if (state.isDeloading === undefined) state.isDeloading = false;
  if (state.deloadStartedDay === undefined) state.deloadStartedDay = 0;
  if (!Array.isArray(state.rollingErrors)) state.rollingErrors = [];

  // Pattern Memory & Overlap Chain Tracker
  if (!state.usageHistory) state.usageHistory = {};
  MUSCLES.forEach(m => {
    if (!state.usageHistory[m]) state.usageHistory[m] = [];
    // Ensure lastTrained is healthy
    if (!state.muscles[m] || state.muscles[m].lastTrained === 0 && state.sessionCount === 0) {
       state.muscles[m].lastTrained = 14; 
    }
  });

  if (state.lastRecommendationType === undefined) state.lastRecommendationType = null;

  return state;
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

function getMuscleImpact(ex) {
  const target = normalizeMuscle(ex.muscleGroup || ex.muscle);
  return {
    target,
    isCompound: !!ex.isCompound,
    secondaryMuscles: ex.secondaryMuscles || {}
  };
}

/** 
 * NORMALIZE: Ensure bounds
 */
function normalizeState(state) {
  Object.keys(state.muscles).forEach(k => {
    // Runtime Guard: Muscle key integrity
    if (!MUSCLES.includes(k)) {
        throw new Error(`Invalid muscle key detected: ${k}`);
    }

    const m = state.muscles[k];
    m.fitness = clamp(Math.max(0, m.fitness), 0, 1.5);
    
    // Accelerated Saturation Recovery (breaks plateaus near ceiling)
    if (m.fatigue > 0.9) {
        const drop = Math.min(0.1, m.fatigue * 0.1); 
        m.fatigue -= drop;
    }
    m.fatigue = clamp(Math.max(0, m.fatigue), 0, 1.2);
    
    // Safety Kill Switch: Abort Push Phase if absolute limits breached
    if (state.pushPhase.active) {
        if (m.fatigue > 0.92 || state.systemicFatigue > 1.85) {
            state.pushPhase.active = false;
            state.pushPhase.abortedDay = (state.sessionCount || 0); 
            state.isDeloading = true; 
            state.deloadStartedDay = (state.sessionCount || 0);
        }
    }
    
    m.weeklyStimulus = Math.max(0, m.weeklyStimulus);
    m.recoveryScale = clamp(m.recoveryScale || 1.0, 0.8, 1.2);
  });
  
  // Systemic Guard
  state.systemicFatigue = clamp(state.systemicFatigue || 0, 0, 2.0);
  state.confidence = clamp(state.confidence || 0.3, 0.1, 1.0);
  state.fatigueMultiplier = clamp(state.fatigueMultiplier || 1.0, 0.8, 1.5);

  // Mandatory Exit: Force deload after 10 days of pushing
  if (state.pushPhase && state.pushPhase.active && state.pushPhase.day >= 10) {
      state.pushPhase.active = false;
      state.isDeloading = true;
  }
  
  if (state.rollingErrors && state.rollingErrors.length > 5) {
      state.rollingErrors = state.rollingErrors.slice(-5);
  }
  
  return state;
}

/** 
 * Injects stimulus and fatigue into the state. (Banister dual-state update)
 */
function applyWorkout(state, exercises, rpeMap = {}) {
  let s = JSON.parse(JSON.stringify(state));
  
  let totalSessionError = 0;
  let totalSessionRPE = 0;
  let exCount = 0;
  let sessionRepSpread = 4;

  exercises.forEach(ex => {
    const rpe = Number(rpeMap[ex.id]) || 7;
    const safeRPE = clamp(rpe, 1, 10);
    const sets = clamp(Number(ex.targetSets) || 3, 1, 10);
    
    // Effective Reps Calculation
    let avgReps = 10;
    let completedSets = 0;
    if (ex.sets && ex.sets.length > 0) {
       let repSum = 0;
       ex.sets.forEach(set => { if (set.completed) { repSum += Number(set.reps) || 0; completedSets++; } });
       if (completedSets > 0) avgReps = repSum / completedSets;
    }
    const actualSets = completedSets > 0 ? completedSets : sets;

    const repMax = Array.isArray(ex.repRange) ? (ex.repRange[1] || ex.repRange[0]) : 12;
    const repMin = Array.isArray(ex.repRange) ? (ex.repRange[0] || 8) : 8;
    const repSpread = Math.max(2, repMax - repMin);
    const targetReps = repMax; 
    const error = avgReps - targetReps;
    
    // Track for session-level update
    totalSessionError += error;
    totalSessionRPE += safeRPE;
    exCount++;
    sessionRepSpread = repSpread;

    const intensity = safeRPE / 10;
    const fatigueFactor = Math.pow(actualSets, 1.2) * intensity;
    const effectiveRepsPerSet = Math.max(0.5, avgReps - (10 - safeRPE + 4)); 
    const stimulusFactor = (effectiveRepsPerSet * actualSets) * intensity * 0.1; 
    
    const impact = getMuscleImpact(ex);
    const primaryTarget = impact.target;
    const secondaryTargets = impact.secondaryMuscles || {};
    
    let rawWeights = { [primaryTarget]: 1.0 };
    for (let sm in secondaryTargets) {
      const normalizedSM = normalizeMuscle(sm);
      rawWeights[normalizedSM] = (rawWeights[normalizedSM] || 0) + Number(secondaryTargets[sm]);
    }

    const sumWeights = Object.values(rawWeights).reduce((a, b) => a + b, 0);
    const normalizationFactor = sumWeights > 2.0 ? (2.0 / sumWeights) : 1.0;

    for (const m in rawWeights) {
      const finalWeight = rawWeights[m] * normalizationFactor;
      const muscleState = s.muscles[m];
      if (muscleState) {
        const alpha = 0.1 * Math.exp(-muscleState.fitness); 
        const beta = 0.08 * (s.fatigueMultiplier || 1.0);
        const compMult = impact.isCompound ? 1.2 : 0.8;
        
        muscleState.fitness += (stimulusFactor * finalWeight) * alpha * compMult;
        muscleState.fatigue += (fatigueFactor * finalWeight) * beta * compMult;
        
        // VECTOR PROPAGATION
        const interference = INTERFERENCE_MATRIX[m] || {};
        for (const secondM in interference) {
          const targetM = s.muscles[secondM];
          if (targetM) {
            targetM.fatigue += (fatigueFactor * finalWeight * beta * compMult * interference[secondM]);
          }
        }

        if (m === primaryTarget) {
          muscleState.weeklyStimulus += stimulusFactor;
          muscleState.lastTrained = 0;
          muscleState.lastForced = 0;
        }
      }
    }

    const sysImpact = impact.isCompound ? 0.05 : 0.01;
    s.systemicFatigue += (Math.pow(actualSets, 0.9) * intensity * sysImpact);
  });

  // ONE-TIME SESSION LEVEL UPDATES
  if (exCount > 0) {
    const avgError = totalSessionError / exCount;
    const avgRPE = totalSessionRPE / exCount;
    const targetScale = 10;
    
    // EMA Control Loop for fatigue multiplier (Adaptive Alpha)
    let idealEstimate = 1.0 - (avgError / targetScale); 
    idealEstimate = clamp(idealEstimate, 0.5, 2.0);
    
    if (!Array.isArray(s.rollingErrors)) s.rollingErrors = [];
    s.rollingErrors.push(avgError);
    if (s.rollingErrors.length > 5) s.rollingErrors.shift();

    const rawVariance = s.rollingErrors.length >= 2
      ? s.rollingErrors.reduce((a, b) => a + Math.pow(b - (s.rollingErrors.reduce((x, y) => x + y, 0) / s.rollingErrors.length), 2), 0) / s.rollingErrors.length
      : 0;
    const adaptiveAlpha = clamp(0.05 + Math.sqrt(rawVariance) * 0.1, 0.05, 0.2);
    s.fatigueMultiplier = ((1 - adaptiveAlpha) * (s.fatigueMultiplier || 1.0)) + (adaptiveAlpha * idealEstimate);

    // Confidence Control Loop (Mean + Variance)
    if (s.rollingErrors.length >= 3) {
      const meanError = s.rollingErrors.reduce((a, b) => a + b, 0) / s.rollingErrors.length;
      const variance = s.rollingErrors.reduce((a, b) => a + Math.pow(b - meanError, 2), 0) / s.rollingErrors.length;
      const stdDev = Math.sqrt(variance);

      const isStable = stdDev < 2.5 && Math.abs(meanError) <= sessionRepSpread;
      const isVeryUnstable = stdDev > 4.5 || Math.abs(meanError) > sessionRepSpread * 2.5;

      if (isStable) {
        s.stableStreak = (s.stableStreak || 0) + 1;
        s.unstableStreak = 0;
      } else if (isVeryUnstable) {
        s.unstableStreak = (s.unstableStreak || 0) + 1;
        s.stableStreak = 0;
      } else {
        s.stableStreak = 0;
        s.unstableStreak = 0;
      }
    }
    
    // Push Phase Counter: Only on workout days
    if (s.pushPhase && s.pushPhase.active) {
        s.pushPhase.day += 1;
        if (!s.pushPhase.calendarStart) s.pushPhase.calendarStart = s.sessionCount;
    }
  }

  return normalizeState(s);
}

/** 
 * Muscle-specific daily recovery of fitness/fatigue.
 */
function recover(state) {
  let s = JSON.parse(JSON.stringify(state));

  Object.keys(s.muscles).forEach(m => {
    let tau_fitness = 0.99; 
    let tau_fatigue = 0.80; 
    
    // Muscle-specific fatigue decay
    if (['chest', 'shoulders', 'back'].includes(m)) tau_fatigue = 0.82;
    else if (m === 'legs') tau_fatigue = 0.85; 
    else if (['biceps', 'triceps', 'core'].includes(m)) tau_fatigue = 0.75; 

    // Adaptive Recovery Controller with tight bounds
    let rScale = s.muscles[m].recoveryScale || 1.0;
    if (s.muscles[m].fatigue > 0.4) {
      rScale = clamp(rScale + 0.03, 0.8, 1.2); 
    } else if (s.muscles[m].fatigue < 0.2) {
      rScale = clamp(rScale - 0.015, 0.8, 1.2); 
    }
    s.muscles[m].recoveryScale = rScale;

    const actualTau = Math.min(0.95, tau_fatigue * rScale);

    s.muscles[m].fitness *= tau_fitness;
    s.muscles[m].fatigue *= actualTau;
    s.muscles[m].lastTrained += 1;
    s.muscles[m].weeklyStimulus *= 0.8; 
  });

  s.systemicFatigue *= 0.75; 

  // Confidence Hysteresis logic (Symmetric & Noise-Resilient)
  const currentDay = s.sessionCount || 0;
  if (s.stableStreak >= 2 && (currentDay - (s.lastConfidenceBumpDay || 0)) >= 1) {
      s.confidence = clamp(s.confidence + 0.02, 0.2, 0.9);
      s.lastConfidenceBumpDay = currentDay;
  }
  if (s.unstableStreak >= 3) { // Require 3 errors to decay (handles 15% noise better)
      s.confidence = clamp(s.confidence - 0.015, 0.2, 0.9);
  }

  // Push Phase State Machine
  if (s.pushPhase.active) {
      // 10-workout session limit is the primary governor
      if (s.pushPhase.day >= 10) {
          s.pushPhase.active = false;
          s.isDeloading = true;
          s.deloadStartedDay = currentDay;
      }
  }
  
  // Deload Duration Guard (min 3 days)
  if (s.isDeloading && (currentDay - (s.deloadStartedDay || 0)) >= 3) {
      if (s.systemicFatigue < 0.5) {
          const allRecovered = Object.values(s.muscles).every(m => m.fatigue < 0.3);
          if (allRecovered) s.isDeloading = false;
      }
  }

  return normalizeState(s);
}

/** Performance = fitness - fatigue. Used by scheduler as readiness. */
function getReadiness(state) {
  const muscles = Object.values(state.muscles);
  const avgFatigue = muscles.reduce((sum, m) => sum + Math.max(0, m.fatigue - m.fitness), 0) / muscles.length;
  const sys = Math.min(1.5, state.systemicFatigue) / 1.5; // Scale to ~1
  const readiness = 1 - (avgFatigue * 0.5 + sys * 0.5);
  return clamp(readiness, 0.1, 1.0);
}

function smoothRPE(prevRPE, currentRPE) {
  if (prevRPE === undefined || prevRPE === null) return currentRPE;
  return (Number(prevRPE) * 0.7) + (Number(currentRPE) * 0.3);
}

module.exports = {
  initState,
  getSafeState,
  applyWorkout,
  simulateWorkout,
  recover,
  getReadiness,
  smoothRPE
};
