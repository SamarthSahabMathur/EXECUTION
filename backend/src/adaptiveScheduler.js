'use strict';

/**
 * adaptiveScheduler.js — Decision Engine
 * Maps user state (fatigue, lastTrained) and goals to an optimal 7-day layout.
 */

const { DAY_MUSCLES, normalizeMuscle } = require('./constants/muscles');
const { simulateWorkout } = require('./fatigueEngine');
const { STRATEGIES } = require('./constants/strategies');

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function scoreDayType(dayType, state) {
  if (dayType === 'Rest') {
      return (state.systemicFatigue || 0) * 15;
  }

  const dtKey = String(dayType).toLowerCase();
  const muscles = DAY_MUSCLES[dtKey] || [];
  if (muscles.length === 0) return 0;

  const userGoal = String(state.userGoal || 'hypertrophy').toLowerCase();
  const strategy = STRATEGIES[userGoal] || STRATEGIES.hypertrophy;
  
  // BIAS NORMALIZATION: Prevent silent intent-stacking if biases are too aggressive
  let intensityBias = clamp(strategy.intensityBias || 1.0, 0.85, 1.25);
  let volumeBias = clamp(strategy.volumeBias || 1.0, 0.85, 1.25);
  const totalBias = intensityBias + volumeBias;
  
  if (totalBias > 2.3) {
      intensityBias *= 0.95;
      volumeBias *= 0.95;
  }

  let score = 0;
  let maxFatigue = 0;
  
  // Push Phase Modifiers (Smoothed)
  const isPushing = !!(state.pushPhase && state.pushPhase.active);
  const fatigueScaling = isPushing ? 0.85 : 1.0;
  const readinessScaling = isPushing ? 1.1 : 1.0;

  muscles.forEach(mName => {
      const m = normalizeMuscle(mName);
      const mState = state.muscles[m] || { fitness: 0, fatigue: 0, lastTrained: 0 };
      if (mState.fatigue > maxFatigue) maxFatigue = mState.fatigue;

      const readiness = mState.fitness - mState.fatigue;

      // 1. Priming Bonus (Sigmoid)
      const sigmoidRead = 1 / (1 + Math.exp(-readiness * 5));
      const primingBonus = sigmoidRead * (1 - mState.fatigue) * 20;

      // 2. Base Memory Penalty
      const basePenalty = Math.max(60, Math.min(100, 60 + mState.fatigue * 40));
      const memDecay = Math.exp(-mState.lastTrained / 1.5);
      const memoryPenalty = (mState.fatigue * 100 + basePenalty) * memDecay;

      // 3. ELITE ADAPTIVE PENALTY (Physics-based soft penalty)
      let adaptivePenalty = 0;
      if (mState.lastTrained <= 1) {
        adaptivePenalty = (mState.fatigue * 100 + 40) * Math.exp(-mState.lastTrained / 2);
      }
      
      // 4. ANTI-STARVATION (Stimulus Floor)
      let starvationBonus = 0;
      if (mState.lastTrained > 5) {
        const days = mState.lastTrained;
        starvationBonus = Math.min(40, (days - 5) * 10); 
        if ((mState.lastForced || 0) < 2) starvationBonus *= 0.5;
      }
      
      // APPLY GOAL BIASES
      const iBias = intensityBias * readinessScaling;
      const vBias = volumeBias;
      
      const readinessBonus = (primingBonus * iBias) - (memoryPenalty * fatigueScaling) - (adaptivePenalty * (2 - vBias)) + starvationBonus;
      const stimulusPotential = Math.max(0, readiness);
      score += (stimulusPotential * 3 * iBias) + readinessBonus;
  });

  score = score / muscles.length;

  if (maxFatigue > 1.2) {
      score -= 50; 
  }

  return score;
}

function buildAdaptiveWeek(user, fatigueState) {
  const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  const routine = [];
  
  // Constrain days per week if deloading
  let maxDays = Number(user.daysPerWeek) || 3;
  if (user.isDeloading) {
      maxDays = Math.min(maxDays, 3);
  }

  const focus = String(user.trainingFocus || 'Hypertrophy').toLowerCase();
  
  let allowedTypes = [];
  if (maxDays === 2) {
      allowedTypes = ['full'];
  } else if (maxDays === 3) {
      if (focus.includes('strength')) allowedTypes = ['full'];
      else allowedTypes = ['full', 'upper', 'lower', 'push', 'pull', 'legs'];
  } else if (maxDays === 4) {
      allowedTypes = ['upper', 'lower'];
  } else {
      allowedTypes = ['push', 'pull', 'legs', 'upper', 'lower'];
  }

  const week = [];
  let consecutiveWork = 0;
  let daysScheduled = 0;

  let currentState = JSON.parse(JSON.stringify(fatigueState));
  // Default muscles if undefined
  Object.keys(DAY_MUSCLES).forEach(dt => DAY_MUSCLES[dt].forEach(m => {
    if (!currentState.muscles[m]) currentState.muscles[m] = { fitness:0.3, fatigue:0, lastTrained:2 };
  }));

  for (let i = 0; i < 7; i++) {
      let mustRest = false;
      if (daysScheduled >= maxDays) mustRest = true;
      
      const daysLeft = 7 - i;
      const workoutsNeeded = maxDays - daysScheduled;
      
      let forceWork = false;
      if (workoutsNeeded >= daysLeft) forceWork = true;

      if (consecutiveWork >= 3 && !forceWork) mustRest = true;
      if (currentState.systemicFatigue > 1.5 && !forceWork) mustRest = true;

      let bestDay = 'Rest';
      let bestScore = -Infinity;

      if (!mustRest) {
          allowedTypes.forEach(type => {
              const score = scoreDayType(type, currentState);
              if (type === 'upper' || type === 'lower') {
                  // console.log(`[DEBUG] Day ${i} - ${type} Score: ${score.toFixed(2)}`);
              }
              if (score > bestScore) {
                  bestScore = score;
                  bestDay = type;
              }
          });
      }

      if (bestScore < -5 && !forceWork && workoutsNeeded < daysLeft) {
          bestDay = 'Rest';
      }
      
      if (forceWork && bestDay === 'Rest') {
         // Emergency pick
         bestDay = allowedTypes[0] || 'full';
      }

      const logDecision = false; // Set to true to see the trace
      if (logDecision) {
         console.log(`[DEBUG] Week Sim Day ${i}: Decision=${bestDay} (Score: ${bestScore.toFixed(1)}) Force=${forceWork}`);
      }

      if (bestDay === 'Rest') {
          consecutiveWork = 0;
          week.push({ dayType: 'Rest', isRest: true, reason: currentState.systemicFatigue > 1.2 ? 'Systemic Fatigue Recovery' : 'Active Recovery' });
      } else {
          consecutiveWork++;
          daysScheduled++;
          week.push({ dayType: bestDay, isRest: false, reason: 'Adaptive Placement' });
          
          // Unified simulateWorkout call hits all targets + sysFatigue
          currentState = simulateWorkout(currentState, bestDay, 1.0);
      }
      
      // Daily internal recovery simulation (End of simulated day)
      Object.keys(currentState.muscles).forEach(m => {
          const mKey = normalizeMuscle(m);
          const tau = (['chest', 'shoulders', 'back', 'legs'].includes(mKey)) ? 0.85 : 0.75;
          currentState.muscles[mKey].fatigue *= tau;
          currentState.muscles[mKey].lastTrained += 1;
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
