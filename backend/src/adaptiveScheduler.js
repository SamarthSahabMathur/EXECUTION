const { DAY_MUSCLES, normalizeMuscle } = require('./constants/muscles');
const { INTERFERENCE_MATRIX } = require('./constants/interference');
const { simulateWorkout } = require('./fatigueEngine');
const { STRATEGIES } = require('./constants/strategies');
const { STRICTNESS_LIMITS } = require('./constants/pacing');
const { validateWeek } = require('./utils/weekValidator');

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

      // 2. Base Memory Penalty
      const basePenalty = Math.max(40, Math.min(80, 40 + mState.fatigue * 40));
      const memDecay = Math.exp(-mState.lastTrained / 2.0);
      const memoryPenalty = (mState.fatigue * 80 + basePenalty) * memDecay;

      // 3. Adaptive Penalty
      let adaptivePenalty = 0;
      if (mState.lastTrained <= 1) {
        const pFactor = targetDays >= 5 ? 12 : 40;
        adaptivePenalty = (mState.fatigue * 100 + pFactor) * Math.exp(-mState.lastTrained / 2);
      }
      
      // 4. Anti-Starvation
      let starvationBonus = 0;
      const starvationStart = targetDays >= 5 ? 2.5 : 3.5; // Phase 14: Rest Day Liberation
      if (mState.lastTrained > starvationStart) {
        starvationBonus = Math.min(75, (mState.lastTrained - starvationStart) * 25); 
      }
      
      const readinessBonus = primingBonus - (memoryPenalty * fatigueScaling) - adaptivePenalty + starvationBonus;
      
      // 5. Secondary Interference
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

function getExpectedTomorrowScore(state, allowedTypes) {
    const scores = allowedTypes.map(t => scoreDayType(t, state)).sort((a,b) => b - a);
    if (scores.length === 0) return 0;
    
    const topAvg = (scores[0] + (scores[1] || scores[0])) / 2;
    const allAvg = scores.reduce((a, b) => a + b, 0) / scores.length;
    
    return (0.6 * topAvg) + (0.4 * allAvg);
}

function calculateLambda(state, baseLevel = 'beginner') {
    const base = baseLevel === 'advanced' ? 0.7 : 0.4;
    let instability = 0;
    if (state.rollingErrors && state.rollingErrors.length >= 2) {
       const mean = state.rollingErrors.reduce((a,b) => a+b, 0) / state.rollingErrors.length;
       const variance = state.rollingErrors.reduce((a,b) => a + Math.pow(b - mean, 2), 0) / state.rollingErrors.length;
       instability = Math.sqrt(variance) / 5;
    }
    return base * clamp(1 + instability, 0.8, 1.25);
}

function getChainPenalty(dayType, currentState) {
    if (dayType === 'Rest') return 0;
    const history = currentState.usageHistory || {};
    let penalty = 0;

    const primaryMuscles = DAY_MUSCLES[dayType.toLowerCase()] || [];
    const interferenceMap = INTERFERENCE_MATRIX[dayType.toLowerCase()] || {};

    primaryMuscles.forEach(m => {
        const mHist = history[m] || [];
        if (mHist[0] === 1) penalty += 150;
        if (mHist.slice(0, 3).filter(h => h === 1).length >= 2) penalty += 200;
    });

    for (const sm in interferenceMap) {
        const smHist = history[sm] || [];
        const recentUsage = smHist.slice(0, 3).filter(h => h === 1).length;
        if (recentUsage >= 2) penalty += (interferenceMap[sm] * 60);
    }
    return penalty;
}

function buildAdaptiveWeek(user, fatigueState, template) {
  // SAFETY FALLBACK (Phase 17 Emergency Fix)
  if (!template || !template.schedule) {
    const { findBestTemplate } = require('./constants/templates');
    template = findBestTemplate(user.daysPerWeek, user.goal, user.experienceLevel);
    console.warn(`[SCHEDULER] buildAdaptiveWeek called without valid template. Falling back to ID: ${template.id}`);
  }

  const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  const maxDays = Number(user.daysPerWeek) || 3;
  const skeleton = template.schedule; // The Skeletal Blueprint
  const strictness = template.strictness || 'medium';
  const devLimit = STRICTNESS_LIMITS[strictness];

  let week = [];
  let deviationsUsed = 0;
  let consecutiveWork = 0;
  let consecutiveRest = 0;
  let daysScheduled = 0;
  let currentState = JSON.parse(JSON.stringify(fatigueState));

  // Init context
  if (!currentState.usageHistory) currentState.usageHistory = {};
  Object.keys(DAY_MUSCLES).forEach(dt => DAY_MUSCLES[dt].forEach(m => {
    const mKey = normalizeMuscle(m);
    if (!currentState.muscles[mKey]) currentState.muscles[mKey] = { fitness:0.3, fatigue:0.0, lastTrained:2 };
    if (!currentState.usageHistory[mKey]) currentState.usageHistory[mKey] = [];
  }));

  const allTypes = maxDays >= 5 ? ['push', 'pull', 'legs', 'upper', 'lower'] : ['full', 'upper', 'lower'];

  for (let i = 0; i < 7; i++) {
    const preferredType = String(skeleton[i]).toLowerCase();
    
    // 1. IDENTITY PROTECTION LAYER (Constraint Filtering)
    let allowedTypes = [];
    if (deviationsUsed >= devLimit) {
        allowedTypes = (preferredType === 'rest') ? ['Rest'] : [preferredType, 'Rest'];
    } else {
        allowedTypes = [...allTypes, 'Rest'];
    }

    // 1.5. REST PRIORITY GUARD
    // If the template wants a REST, and we haven't hit the deviation cap,
    // we should only WORK if fatigue is extremely low (meaning we can 'thieve' a day).
    // Otherwise, defaulted to Rest.
    let bestDay = 'Rest';
    let bestScore = -Infinity;

    if (preferredType === 'rest' && deviationsUsed >= devLimit) {
        bestDay = 'Rest';
    } else {
        allowedTypes.forEach(type => {
            if (type === 'Rest') return;

            const scoreToday = scoreDayType(type, currentState);
            const chainPenalty = getChainPenalty(type, currentState);
            const stateAfterToday = simulateWorkout(currentState, type, 1.0);
            const scoreTomorrow = getExpectedTomorrowScore(stateAfterToday, allowedTypes);

            let combinedScore = (scoreToday - chainPenalty) + (calculateLambda(currentState, user.experienceLevel || 'beginner') * scoreTomorrow);
            
            if (type.toLowerCase() === preferredType) combinedScore += 1000.0;
            if (consecutiveRest > 0) combinedScore += 25.0;

            if (combinedScore > bestScore) {
                bestScore = combinedScore;
                bestDay = type;
            }
        });

        // 2. REST SYSTEMIC OVERRIDE
        const restScore = (currentState.systemicFatigue || 0) * 12;
        // If template wants work BUT we are exhausted
        if (bestDay !== 'Rest' && preferredType !== 'rest' && bestScore < (restScore + 800) && deviationsUsed < devLimit) {
            bestDay = 'Rest';
        }
    }

    // F. FINAL SELECTION & STATE UPDATE
    if (bestDay.toLowerCase() !== preferredType && bestDay !== 'Rest') {
        deviationsUsed++;
    }

    if (bestDay === 'Rest') {
      consecutiveWork = 0;
      consecutiveRest++;
      week.push({ dayType: 'Rest', isRest: true, reason: 'Template Recovery' });
    } else {
      consecutiveWork++;
      consecutiveRest = 0;
      daysScheduled++;
      week.push({ dayType: bestDay, isRest: false, reason: 'Structured Progress' });
      currentState = simulateWorkout(currentState, bestDay, 1.0);
      
      // Register Pattern Memory
      const targetMuscles = DAY_MUSCLES[bestDay.toLowerCase()] || [];
      targetMuscles.forEach(m => {
          currentState.usageHistory[m].unshift(0); 
      });
    }

    // Decay Logic
    Object.keys(currentState.muscles).forEach(mKey => {
      const tau = (['chest', 'shoulders', 'back', 'legs'].includes(mKey)) ? 0.85 : 0.75;
      currentState.muscles[mKey].fatigue *= tau;
      currentState.muscles[mKey].lastTrained += 1;
      if (currentState.usageHistory[mKey]) {
        currentState.usageHistory[mKey] = currentState.usageHistory[mKey].map(h => h + 1).filter(h => h < 7);
      }
    });
    currentState.systemicFatigue *= 0.75;
  }

  // VALIDATION OVERRIDE
  const validation = validateWeek(week, template, user);
  if (!validation.valid) {
      console.warn("[SCHEDULER] Validation failed. Identity preserved but rules breached:", validation.errors);
  }

  return week.map(d => ({
    dayType: d.dayType,
    dayName: d.isRest ? 'Rest Day' : `${d.dayType.charAt(0).toUpperCase() + d.dayType.slice(1)} Day`,
    isRest: d.isRest,
    reason: d.reason
  }));
}

module.exports = { buildAdaptiveWeek };
