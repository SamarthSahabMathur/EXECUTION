'use strict';

/**
 * coachEngine.js — The "Slow Brain" for the Execution Platform.
 * Operates on a 21-day window to identify stagnation, overtraining, or stimulus-starvation.
 */

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

/**
 * Least-Squares Linear Regression for stable trend analysis.
 * Formula: Slope (b) = Σ((x - x̄)(y - ȳ)) / Σ((x - x̄)²)
 */
function calculateSlope(xs, ys) {
  const n = xs.length;
  if (n < 2) return 0;
  
  const xBar = xs.reduce((a, b) => a + b, 0) / n;
  const yBar = ys.reduce((a, b) => a + b, 0) / n;

  let num = 0, den = 0;
  for (let i = 0; i < n; i++) {
    num += (xs[i] - xBar) * (ys[i] - yBar);
    den += Math.pow(xs[i] - xBar, 2);
  }
  return den === 0 ? 0 : num / den;
}

function calculateStdDev(data) {
    const n = data.length;
    if (n < 2) return 0;
    const mean = data.reduce((a, b) => a + b, 0) / n;
    const variance = data.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / n;
    return Math.sqrt(variance);
}

/**
 * analyzePlateau — Evaluates the last 21 training days.
 * 
 * @param {object} state — current fatigueState
 * @param {object[]} history — array of previous session logs
 * @returns {object} recommendation
 */
function analyzePlateau(state, history) {
  const minPoints = 7;
  if (!history || history.length < minPoints) {
    return { plateau: false, recommendation: null, confidence: 0, reason: "Insufficient data points (min 7 required)." };
  }

  // extract ys - PERFORMANCE trends only use Workout days to prevent rest-day drift
  const activeHistory = history.filter(h => h.didWorkout || h.type === 'Workout');
  if (activeHistory.length < 3) {
      return { plateau: false, recommendation: null, confidence: 0, reason: "Insufficient workout data (min 3 workouts required)." };
  }

  const perfData = activeHistory.map(h => h.performance || h.fatigueMultiplier || 1.0);
  const perfXs = activeHistory.map((_, i) => i);
  
  // FATIGUE trends use the full window (Fatigue persists/decays daily)
  const fatigueData = history.map(h => h.sysFatigue || 0);
  const fatigueXs = history.map((_, i) => i);
  const fitnessData = history.map(h => h.fitness || 0);

  const avgPerf = perfData.reduce((a, b) => a + b, 0) / perfData.length;
  const pSlope = calculateSlope(perfXs, perfData);
  const normalizedSlope = pSlope / Math.max(avgPerf, 1);
  const pStd = calculateStdDev(perfData);
  
  const fSlope = calculateSlope(fatigueXs, fatigueData);
  const avgFatigue = fatigueData.reduce((a, b) => a + b, 0) / fatigueData.length;
  
  const fitSlope = calculateSlope(fatigueXs, fitnessData);
  
  const workouts = history.filter(h => h.type === 'Workout' || h.didWorkout).length;
  const compliance = workouts / history.length;

  // 🧠 1. Plateau Condition (Noise-Robust)
  // Tolerance: 0.005 (0.5% normalized growth). 
  // Tightened to distinguish faint growth from true stagnation.
  const stdCap = Math.max(0.6, avgPerf * 0.10); 
  const isFlat = (normalizedSlope < 0.005 && pStd < stdCap) || (normalizedSlope < -0.05);
  const isPlateau = isFlat && compliance >= 0.7;

  // 🧠 2. Trend Logic & Magnitude Guards
  const activeFatigueData = activeHistory.map(h => h.sysFatigue || 0);
  const fSlopeActive = calculateSlope(perfXs, activeFatigueData);
  const fatigueRising = (fSlopeActive > 0.012 || avgFatigue > 0.75); // Scaled for active buildup
  const fatigueLow = avgFatigue < 0.4;
  const volumeLow = (state.avgSets || 4) < 3 || (state.weeklyStimulus || 1) < 0.5;
  
  let finalPlateau = isPlateau;
  let type = null;
  let reason = "";

  if (isPlateau) {
      if (fatigueRising) {
          type = "deload";
          reason = "Stalled performance + rising fatigue (potential overreaching).";
      } else if (!fatigueRising && fatigueLow) {
          type = "push";
          reason = "Stalled performance + low fatigue (stimulus starvation).";
      } else if (!fatigueRising && avgFatigue >= 0.5) {
          type = "maintain";
          reason = "Stabilized plateau. No immediate change required.";
      }
  }

  // 🧠 3. High-Tier: Goal Switch
  // Logic: Plateau persists for 3+ weeks + high confidence + low fatigue
  if (state.plateauStreak >= 3 && avgFatigue < 0.7 && state.confidence > 0.5) {
      type = "switch_goal";
      finalPlateau = true; // Chronic stagnation is a plateau by definition
      reason = "Chronic plateau (3+ weeks) at high confidence. Suggesting goal swap.";
  }

  // 🧠 4. Oscillation Prevention
  // Block Push if one was recommended recently
  if (type === "push" && state.lastRecommendationType === "push" && (state.sessionCount - (state.lastCoachAnalysisDay || 0) < 14)) {
      type = "maintain";
      reason = "Push recently recommended. Maintaining to allow adaptation.";
  }

  // 🧠 5. Confidence Heuristic
  const conf = clamp(
      (compliance * 0.5) +
      ((1 - pStd / stdCap) * 0.3) +
      (Math.min(history.length / 14, 1) * 0.2),
      0, 1
  );

  return {
    plateau: finalPlateau,
    recommendation: type,
    confidence: conf,
    reason: reason,
    trends: {
      perfSlope: normalizedSlope,
      fatigueSlope: fSlope,
      fitnessSlope: fitSlope,
      compliance
    }
  };
}

module.exports = { analyzePlateau, calculateSlope, calculateStdDev };
