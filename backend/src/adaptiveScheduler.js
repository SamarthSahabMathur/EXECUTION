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
      return (state.systemicFatigue || 0) * 8; // Lower sensitivity
  }

  const dtKey = String(dayType).toLowerCase();
  const muscles = DAY_MUSCLES[dtKey] || [];
  if (muscles.length === 0) return 0;

  const userGoal = String(state.userGoal || 'hypertrophy').toLowerCase();
  const strategy = STRATEGIES[userGoal] || STRATEGIES.hypertrophy;
  const targetDays = Number(state.targetDaysPerWeek) || 3;
  
  // BIAS NORMALIZATION
  let intensityBias = clamp(strategy.intensityBias || 1.0, 0.85, 1.25);
  let volumeBias = clamp(strategy.volumeBias || 1.0, 0.85, 1.25);

  let score = 0;
  let maxFatigue = 0;
  
  // Push Phase Modifiers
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
        // Reduced from 40 to 12 if targetDays >= 5
        const pFactor = targetDays >= 5 ? 12 : 40;
        adaptivePenalty = (mState.fatigue * 100 + pFactor) * Math.exp(-mState.lastTrained / 2);
      }
      
      // 4. ANTI-STARVATION: Accelerated for high frequency
      let starvationBonus = 0;
      const starvationStart = targetDays >= 5 ? 2 : 4; 
      if (mState.lastTrained > starvationStart) {
        starvationBonus = Math.min(50, (mState.lastTrained - starvationStart) * 15); 
      }
      
      const readinessBonus = primingBonus - (memoryPenalty * fatigueScaling) - adaptivePenalty + starvationBonus;
      score += (readiness * 3) + readinessBonus;
  });

  score = score / muscles.length;
  if (maxFatigue > 1.2) score -= 50; 

  return score;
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

  // Default muscles
  Object.keys(DAY_MUSCLES).forEach(dt => DAY_MUSCLES[dt].forEach(m => {
    if (!currentState.muscles[m]) currentState.muscles[m] = { fitness:0.3, fatigue:0, lastTrained:2 };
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
          if (i === 4 && daysScheduled < 3) forceWork = true;
      }

      if (consecutiveWork >= 3 && !forceWork) mustRest = true;
      if (currentState.systemicFatigue > 1.4 && !forceWork) mustRest = true;

      let bestDay = 'Rest';
      let bestScore = -Infinity;

      if (!mustRest) {
          allowedTypes.forEach(type => {
              let score = scoreDayType(type, currentState);
              
              const baseScore = score;
              // Proactive High Frequency Bias
              if (maxDays >= 5) score += 20.0;
              if (consecutiveRest > 0) score += 15.0; // Anti-clumping

              if (score > bestScore) {
                  bestScore = score;
                  bestDay = type;
              }
          });
      }

      const restScore = (currentState.systemicFatigue || 0) * 8;
      if (bestDay !== 'Rest' && bestScore < restScore && !forceWork && workoutsNeeded < daysLeft) {
          bestDay = 'Rest';
      }
      
      if (forceWork && bestDay === 'Rest') {
         bestDay = allowedTypes[0] || 'push';
      }

      if (bestDay === 'Rest') {
          consecutiveWork = 0;
          consecutiveRest++;
          week.push({ dayType: 'Rest', isRest: true, reason: 'Active Recovery' });
      } else {
          consecutiveWork++;
          consecutiveRest = 0;
          daysScheduled++;
          week.push({ dayType: bestDay, isRest: false, reason: 'Adaptive Placement' });
          currentState = simulateWorkout(currentState, bestDay, 1.0);
      }
      
      // Daily Recovery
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
