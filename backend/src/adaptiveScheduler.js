'use strict';

/**
 * adaptiveScheduler.js — Decision Engine
 * Maps user state (fatigue, lastTrained) and goals to an optimal 7-day layout.
 */

const { DAY_MUSCLES, normalizeMuscle } = require('./constants/muscles');
const { INTERFERENCE_MATRIX } = require('./constants/interference');
const { simulateWorkout } = require('./fatigueEngine');
const { STRATEGIES } = require('./constants/strategies');

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function scoreDayType(dayType, state) {
  if (dayType === 'Rest') {
      return (state.systemicFatigue || 0) * 8; 
  }

  const dtKey = String(dayType).toLowerCase();
  const muscles = DAY_MUSCLES[dtKey] || [];
  if (muscles.length === 0) return 0;

  const targetDays = Number(state.targetDaysPerWeek) || 3;
  
  let score = 0;
  let maxFatigue = 0;
  
  const isPushing = !!(state.pushPhase && state.pushPhase.active);
  const fatigueScaling = isPushing ? 0.85 : 1.0;

  muscles.forEach(mName => {
      const m = normalizeMuscle(mName);
      const mState = state.muscles[m] || { fitness: 0, fatigue: 0, lastTrained: 0 };
      if (mState.fatigue > maxFatigue) maxFatigue = mState.fatigue;

      const readiness = mState.fitness - mState.fatigue;

      // 1. Priming Bonus
      const sigmoidRead = 1 / (1 + Math.exp(-readiness * 5));
      const primingBonus = sigmoidRead * (1 - Math.min(1, mState.fatigue)) * 20;

      // 2. Base Memory Penalty (Smoothed)
      const basePenalty = Math.max(40, Math.min(80, 40 + mState.fatigue * 40));
      const memDecay = Math.exp(-mState.lastTrained / 2.0);
      const memoryPenalty = (mState.fatigue * 80 + basePenalty) * memDecay;

      // 3. ELITE ADAPTIVE PENALTY: Relaxed for high frequency
      let adaptivePenalty = 0;
      if (mState.lastTrained <= 1) {
        const pFactor = targetDays >= 5 ? 12 : 40;
        adaptivePenalty = (mState.fatigue * 100 + pFactor) * Math.exp(-mState.lastTrained / 2);
      }
      
      // 4. ANTI-STARVATION (Balanced for stability)
      let starvationBonus = 0;
      const starvationStart = targetDays >= 5 ? 1.5 : 3.5; 
      if (mState.lastTrained > starvationStart) {
        starvationBonus = Math.min(75, (mState.lastTrained - starvationStart) * 25); 
      }
      
      const readinessBonus = primingBonus - (memoryPenalty * fatigueScaling) - adaptivePenalty + starvationBonus;
      
      // 5. SECONDARY INTERFERENCE (VECTOR CHECK)
      let interferenceCost = 0;
      const interferenceMap = INTERFERENCE_MATRIX[m] || {};
      for (const secondM in interferenceMap) {
         const smState = state.muscles[secondM];
         if (smState && smState.fatigue > 0.45) {
             interferenceCost += (smState.fatigue * 12 * interferenceMap[secondM]);
         }
      }

      score += (readiness * 4) + readinessBonus - (interferenceCost * 0.9);
  });

  score = (score / muscles.length); 
  if (maxFatigue > 1.2) score -= 80; 

  return score;
}

/**
 * ExpectedTomorrow Score (Pessimism-Aware Heuristic)
 * 0.6 * avg(top 2) + 0.4 * avg(all)
 */
function getExpectedTomorrowScore(state, allowedTypes) {
    const scores = allowedTypes.map(t => scoreDayType(t, state)).sort((a,b) => b - a);
    if (scores.length === 0) return 0;
    
    const topAvg = (scores[0] + (scores[1] || scores[0])) / 2;
    const allAvg = scores.reduce((a, b) => a + b, 0) / scores.length;
    
    return (0.6 * topAvg) + (0.4 * allAvg);
}

/**
 * λ Auto-tuning (Stability Guard)
 */
function calculateLambda(state, baseLevel = 'beginner') {
    const base = baseLevel === 'advanced' ? 0.7 : 0.4;
    
    // Use rolling error variance as instability proxy
    let instability = 0;
    if (state.rollingErrors && state.rollingErrors.length >= 2) {
       const mean = state.rollingErrors.reduce((a,b) => a+b, 0) / state.rollingErrors.length;
       const variance = state.rollingErrors.reduce((a,b) => a + Math.pow(b - mean, 2), 0) / state.rollingErrors.length;
       instability = Math.sqrt(variance) / 5; // Scale to ~0.1-0.3
    }

    return base * clamp(1 + instability, 0.8, 1.25);
}

/**
 * Orthogonal Chain Memory (Pattern Defense)
 * Prevents multi-day overlap chains independently of raw fatigue.
 */
/**
 * Orthogonal Chain Memory (Pattern Defense)
 * Prevents multi-day overlap chains independently of raw fatigue.
 */
function getChainPenalty(dayType, currentState) {
    if (dayType === 'Rest') return 0;
    const { DAY_MUSCLES } = require('./constants/muscles');
    const history = currentState.usageHistory || {};
    let penalty = 0;

    const primaryMuscles = DAY_MUSCLES[dayType.toLowerCase()] || [];
    const interferenceMap = INTERFERENCE_MATRIX[dayType.toLowerCase()] || {};

    // 1. Strict Primary Collision (Yesterday check)
    primaryMuscles.forEach(m => {
        const mHist = history[m] || [];
        if (mHist[0] === 1) penalty += 150; // Massively penalize if hit yesterday
        if (mHist.slice(0, 3).filter(h => h === 1).length >= 2) penalty += 200; // Block 3-peats
    });

    // 2. Secondary Overlap Density
    for (const sm in interferenceMap) {
        const smHist = history[sm] || [];
        const recentUsage = smHist.slice(0, 3).filter(h => h === 1).length;
        if (recentUsage >= 2) penalty += (interferenceMap[sm] * 60); // Scaled penalty
    }

    return penalty;
}

function buildAdaptiveWeek(user, fatigueState) {
  const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  
  let maxDays = Number(user.daysPerWeek) || 3;
  if (user.isDeloading) maxDays = Math.min(maxDays, 3);

  const week = [];
  let consecutiveWork = 0;
  let consecutiveRest = 0;
  let daysScheduled = 0;

  let currentState = JSON.parse(JSON.stringify(fatigueState));
  currentState.userGoal = user.goal;
  currentState.targetDaysPerWeek = maxDays;

  // Default muscles & Pattern Memory Initialization
  if (!currentState.usageHistory) currentState.usageHistory = {};
  Object.keys(DAY_MUSCLES).forEach(dt => DAY_MUSCLES[dt].forEach(m => {
    const mKey = normalizeMuscle(m);
    if (!currentState.muscles[mKey]) currentState.muscles[mKey] = { fitness:0.3, fatigue:0.0, lastTrained:2 };
    if (!currentState.usageHistory[mKey]) currentState.usageHistory[mKey] = [];
  }));

  const allowedTypes = maxDays >= 5 ? ['push', 'pull', 'legs', 'upper', 'lower'] : ['full', 'upper', 'lower'];

  for (let i = 0; i < 7; i++) {
      const daysLeft = 7 - i;
      const workoutsNeeded = maxDays - daysScheduled;
      
      let mustRest = false;
      if (daysScheduled >= maxDays) mustRest = true;

      let forceWork = false;
      if (workoutsNeeded >= daysLeft) forceWork = true;

      // HARD FREQUENCY ANCHOR (Mid-week aggressive pull)
      if (maxDays >= 5) {
          // By end of Day 2, we should have 2 sessions. By Day 4, 4 sessions.
          if (i === 2 && daysScheduled < 2) forceWork = true;
          if (i === 4 && daysScheduled < 4) forceWork = true; // Tightened: 4 by Friday
          if (i === 5 && daysScheduled < 5) forceWork = true; // Hard anchor: 5 by Saturday
      }

      const workLimit = maxDays >= 5 ? 5 : 3; 
      if (consecutiveWork >= workLimit && !forceWork) mustRest = true;
      if (currentState.systemicFatigue > 1.4 && !forceWork) mustRest = true;

      const λ = calculateLambda(currentState, user.experienceLevel || 'beginner');
      let bestDay = 'Rest';
      let bestScore = -Infinity;

      if (!mustRest) {
          allowedTypes.forEach(type => {
               // 1. Scoring Today
              const scoreToday = scoreDayType(type, currentState);
              const chainPenalty = getChainPenalty(type, currentState);
              
              // 2. Predictive Lookahead (MPC Lite)
              const stateAfterToday = simulateWorkout(currentState, type, 1.0);
              const scoreTomorrow = getExpectedTomorrowScore(stateAfterToday, allowedTypes);

              let combinedScore = (scoreToday - chainPenalty) + (λ * scoreTomorrow);
              
              // 3. Anchors & Biases
              if (maxDays >= 5) combinedScore += 30.0; // Higher frequency commitment
              if (consecutiveRest > 0) combinedScore += 25.0; // Strong Anti-clumping

              // MID-WEEK PACING: Prefer a break if worked 2+ days early in week
              if (i < 4 && consecutiveWork >= 2) combinedScore -= 40.0;

              if (combinedScore > bestScore) {
                  bestScore = combinedScore;
                  bestDay = type;
              }
          });
      }

      const restScore = (currentState.systemicFatigue || 0) * 12; // Higher rest priority to balance starvation
      
      // PACING: Increase rest priority midweek if pushing hard
      const paceFactor = (i < 4 && consecutiveWork >= 2) ? 1.5 : 1.0;
      if (bestDay !== 'Rest' && bestScore < (restScore * paceFactor) && !forceWork && workoutsNeeded < daysLeft) {
          bestDay = 'Rest';
      }
      
      // HARD FREQUENCY ANCHOR: If we are falling behind target, ignore 'BestScore' and force the top candidate
      if (forceWork && (bestDay === 'Rest')) {
          const validSubstitutes = allowedTypes.map(t => ({ type: t, score: scoreDayType(t, currentState) }))
              .sort((a,b) => b.score - a.score);
          bestDay = validSubstitutes[0]?.type || allowedTypes[0];
      }

      if (bestDay === 'Rest') {
          consecutiveWork = 0;
          consecutiveRest++;
          week.push({ dayType: 'Rest', isRest: true, reason: 'Systemic Recovery' });
      } else {
          consecutiveWork++;
          consecutiveRest = 0;
          daysScheduled++;
          
          // Human-Readable Adaptive Reasoning
          let reasoning = 'Adaptive Placement';
          if (currentState.systemicFatigue > 0.8) reasoning = 'Frequency Optimization';
          const interference = INTERFERENCE_MATRIX[bestDay] || {};
          Object.keys(interference).forEach(sm => {
             if (currentState.muscles[sm]?.fatigue > 0.45) reasoning = 'Overlap Preservation';
          });

          week.push({ dayType: bestDay, isRest: false, reason: reasoning });
          currentState = simulateWorkout(currentState, bestDay, 1.0);
          
          // Register Usage in pattern memory
          const targetMuscles = DAY_MUSCLES[bestDay.toLowerCase()] || [];
          targetMuscles.forEach(m => {
             if (!currentState.usageHistory[m]) currentState.usageHistory[m] = [];
             currentState.usageHistory[m].unshift(0); // Used today
          });
      }
      
      // Daily Recovery & History Decay
      Object.keys(currentState.muscles).forEach(m => {
          const mKey = normalizeMuscle(m);
          const tau = (['chest', 'shoulders', 'back', 'legs'].includes(mKey)) ? 0.85 : 0.75;
          currentState.muscles[mKey].fatigue *= tau;
          currentState.muscles[mKey].lastTrained += 1;
          
          if (currentState.usageHistory[mKey]) {
             currentState.usageHistory[mKey] = currentState.usageHistory[mKey]
               .map(h => h + 1)
               .filter(h => h < 7); // Only track 7-day window
          }
      });
      currentState.systemicFatigue *= 0.75;
  }

  return week.map(d => ({
      dayType: d.dayType,
      dayName: d.isRest ? 'Rest Day' : `${d.dayType} Day`,
      isRest: d.isRest,
      reason: d.reason
  }));
}

module.exports = {
  buildAdaptiveWeek
};
