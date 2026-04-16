'use strict';

/**
 * fatigueEngine.js — Physiological State Model (Banister Dual-State)
 * Elite Tier v1.0 Full-Stack: Added Macro-Cycle Periodization & Bio-Feedback.
 */

const { MUSCLES, DAY_MUSCLES, normalizeMuscle } = require('./constants/muscles');
const { INTERFERENCE_MATRIX } = require('./constants/interference');

function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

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
    mState.fitness += baseStimulus * alpha;
    mState.fatigue += baseFatigue * beta;
    mState.lastTrained = 0;
    const interference = INTERFERENCE_MATRIX[m] || {};
    for (const secondM in interference) {
      if (s.muscles[secondM]) s.muscles[secondM].fatigue += (baseFatigue * beta * interference[secondM]);
    }
  });
  s.systemicFatigue += 0.25 * intensity;
  return s;
}

function initState() {
  const muscles = {};
  MUSCLES.forEach(m => {
    muscles[m] = { fitness: 0.2, fatigue: 0.0, weeklyStimulus: 0, lastTrained: 14, recoveryScale: 1.0 };
  });
  return {
    muscles, systemicFatigue: 0, fatigueMultiplier: 1.0, sessionCount: 0,
    isDeloading: false, rollingErrors: [],
    lastWorkoutDate: null,     
    coldStartSessionsRemaining: 0,
    usageHistory: {},
    pendingSpikePenalty: false, 
    weeklySpikeCount: 0,
    lastSpikeSession: 0,
    sessionsSinceOverload: 14,
    sessionsSinceDeload: 99,
    stableWeightDays: 0,
    blockWeek: 1,              
    blockSessionCount: 0,
    lastBlockUpdateDate: new Date().toISOString(),
    bioPenaltyPulse: false     
  };
}

function getSafeState(user) {
  let state;
  try {
    state = user.fatigueState && user.fatigueState.muscles 
      ? JSON.parse(JSON.stringify(user.fatigueState)) 
      : initState();
  } catch (e) {
    state = initState();
  }
  MUSCLES.forEach(m => {
    if (!state.muscles[m]) state.muscles[m] = { fitness: 0.3, fatigue: 0, lastTrained: 14 };
  });
  if (!state.usageHistory) state.usageHistory = {};
  if (state.blockWeek === undefined) state.blockWeek = 1;
  if (state.blockSessionCount === undefined) state.blockSessionCount = 0;
  if (state.lastBlockUpdateDate === undefined) state.lastBlockUpdateDate = new Date().toISOString();
  return state;
}

function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }

function normalizeState(state) {
  Object.keys(state.muscles).forEach(k => {
    const m = state.muscles[k];
    m.fitness = clamp(m.fitness || 0, 0, 1.5);
    m.fatigue = clamp(m.fatigue || 0, 0, 1.2);
  });
  state.systemicFatigue = clamp(state.systemicFatigue || 0, 0, 2.0);
  return state;
}

function applyWorkout(state, exercises, rpeMap = {}) {
  let s = getSafeState({ fatigueState: state });
  const baselineCNS = state.muscles?.cns?.fatigue || 0;

  exercises.forEach(ex => {
    const rpe = clamp(Number(rpeMap[ex.id]) || 7.5, 1, 10);
    const sets = clamp(Number(ex.targetSets) || 3, 1, 10);
    const intensity = rpe / 10;
    const fatigueFactor = Math.pow(sets, 1.2) * intensity;
    
    // ADAPTIVE RESISTANCE
    const exUsage = s.usageHistory[ex.id] || { sessionsAgo: 99, consecutive: 0 };
    let stimulusDecay = 1.0;
    if (exUsage.sessionsAgo === 1) {
        exUsage.consecutive = (exUsage.consecutive || 1) + 1;
        if (exUsage.consecutive >= 3) stimulusDecay = Math.max(0.5, 1.0 - (exUsage.consecutive - 2) * 0.1);
    } else {
        exUsage.consecutive = 1;
    }
    exUsage.sessionsAgo = 0;
    s.usageHistory[ex.id] = exUsage;

    const stimulusFactor = (sets * 5) * intensity * 0.1 * stimulusDecay; 
    const musclesToImpact = [normalizeMuscle(ex.muscleGroup || ex.muscle)];
    musclesToImpact.forEach(m => {
      const ms = s.muscles[m];
      if (!ms) return;
      const alpha = 0.1 * Math.exp(-ms.fitness);
      const beta = 0.08 * (s.fatigueMultiplier || 1.0);
      ms.fitness += stimulusFactor * alpha;
      ms.fatigue += fatigueFactor * beta;
      ms.lastTrained = 0;
      const interference = INTERFERENCE_MATRIX[m] || {};
      for (const secondM in interference) {
        if (s.muscles[secondM]) s.muscles[secondM].fatigue += (fatigueFactor * beta * interference[secondM]);
      }
    });
    s.systemicFatigue += (Math.pow(sets, 0.9) * intensity * 0.03);
  });

  const deltaCNS = s.muscles.cns.fatigue - baselineCNS;
  if (deltaCNS > 0.15 || (baselineCNS > 0.6 && deltaCNS > 0.10)) {
      if ((s.weeklySpikeCount || 0) < 2) {
          s.pendingSpikePenalty = true;
          s.weeklySpikeCount = (s.weeklySpikeCount || 0) + 1;
          s.lastSpikeSession = s.sessionCount;
      }
  }

  s.sessionCount = (s.sessionCount || 0) + 1;
  s.blockSessionCount = (s.blockSessionCount || 0) + 1;
  s.lastWorkoutDate = new Date().toISOString();
  if (s.coldStartSessionsRemaining > 0) s.coldStartSessionsRemaining--;
  s.bioPenaltyPulse = false; 
  return normalizeState(s);
}

function recover(state) {
  let s = getSafeState({ fatigueState: state });
  Object.keys(s.muscles).forEach(m => {
    let tau = 0.80; 
    if (m === 'legs') tau = 0.85; else if (m === 'cns') tau = 0.90;
    s.muscles[m].fitness *= 0.99;
    s.muscles[m].fatigue *= tau;
    s.muscles[m].lastTrained += 1;
  });
  s.systemicFatigue *= 0.75;
  
  if (state.isDeloading) {
    s.deloadDaysCount = (s.deloadDaysCount || 0) + 1;
    if (s.deloadDaysCount >= 7 && s.systemicFatigue < 0.3) { s.isDeloading = false; s.deloadDaysCount = 0; }
    s.sessionsSinceDeload = 0;
  } else {
    s.sessionsSinceDeload = (s.sessionsSinceDeload || 0) + 1;
    s.pendingSpikePenalty = false; 
  }
  s.sessionsSinceOverload = (s.sessionsSinceOverload || 0) + 1;
  if (s.sessionCount - (s.lastSpikeSession || 0) >= 7) s.weeklySpikeCount = 0;
  
  // BLOCK PERIODIZATION (Hybrid 7d/3s)
  const daysSinceBlockStart = (new Date() - new Date(s.lastBlockUpdateDate || 0)) / (1000 * 60 * 60 * 24);
  const minSessionsMet = s.blockSessionCount >= 3;
  if (daysSinceBlockStart >= 7 && (minSessionsMet || daysSinceBlockStart >= 10)) {
      s.blockWeek = (s.blockWeek || 1) + 1;
      if (s.blockWeek > 4) s.blockWeek = 1; 
      s.blockSessionCount = 0;
      s.lastBlockUpdateDate = new Date().toISOString();
      console.log(`[ELITE] Periodization Block Transition: Week ${s.blockWeek}`);
  }

  if (s.usageHistory) Object.keys(s.usageHistory).forEach(id => { s.usageHistory[id].sessionsAgo++; });
  return normalizeState(s);
}

function getReadiness(state) {
  const readiness = 1 - (state.systemicFatigue / 2);
  return clamp(readiness, 0.1, 1.0);
}

function getReadinessLabel(state) {
  const cns = state.muscles?.cns?.fatigue || 0;
  if (cns > 0.9 || state.isDeloading) return 'Recovery Mode';
  if (cns > 0.7 || state.pendingSpikePenalty) return 'Low Readiness';
  return 'High Readiness';
}

function applyBioFeedback(state, { soreness, sleep, stress }) {
    let s = getSafeState({ fatigueState: state });
    const score = (clamp(sleep, 1, 5) + (6 - clamp(soreness, 1, 5)) + (6 - clamp(stress, 1, 5))) / 3;
    if (score < 3.0) s.bioPenaltyPulse = true;
    return s;
}

/**
 * smoothRPE
 * Exponential Moving Average (EMA) for RPE to filter transient performance noise.
 */
function smoothRPE(prev, current) {
    const alpha = 0.3;
    return (alpha * current) + (1 - alpha) * (prev || current);
}

module.exports = {
  initState, getSafeState, applyWorkout, simulateWorkout, recover, getReadiness, getReadinessLabel, applyBioFeedback, smoothRPE
};
