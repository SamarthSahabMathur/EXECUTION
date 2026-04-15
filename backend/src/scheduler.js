'use strict';

/**
 * scheduler.js — Constraint-Based Greedy Scheduler
 * Scores workout day-types against the user's current physiological state.
 */

const DAY_MUSCLES = {
  Push:      ['chest', 'shoulders', 'triceps'],
  Pull:      ['back', 'biceps'],
  Legs:      ['quads', 'hamstrings', 'glutes', 'calves'],
  Upper:     ['chest', 'back', 'shoulders', 'biceps', 'triceps'],
  Lower:     ['quads', 'hamstrings', 'glutes', 'calves'],
  'Full Body': ['chest', 'back', 'quads', 'hamstrings', 'glutes'],
};

/**
 * SCORING ENGINE
 * Returns a numerical score for a workout type based on readiness.
 */
function scoreWorkout(dayType, state) {
  const muscles = DAY_MUSCLES[dayType] || [];
  let score = 0;

  muscles.forEach(m => {
    const ms = state.muscles[m];
    if (!ms) return;

    // 1. Stimulus Boost: If muscle is undertrained (<10 sets weekly stimulus), we WANT to train it.
    if (ms.weeklyStimulus < 10) score += 2;

    // 2. Neglect Prevention: Heavy boost if muscle hasn't been touched in 5+ days.
    if (ms.lastTrained >= 5) score += 5;

    // 3. Fatigue Penalty: High fatigue reduces the score aggressively.
    score -= ms.fatigue * 2.5;
  });

  // 4. Systemic Penalty: CNS exhaustion lowers the score for ALL workouts.
  const sys = Math.min(1, state.systemicFatigue);
  score -= sys * 1.5;

  return score;
}

/**
 * Picks the best workout from a list of candidates.
 */
function pickWorkout(options, state) {
  let best = null;
  let bestScore = -Infinity;

  for (const opt of options) {
    const s = scoreWorkout(opt, state);
    if (s > bestScore) {
      best = opt;
      bestScore = s;
    }
  }

  return { best, score: bestScore };
}

/** 
 * Master check for rest day insertion. 
 * If score threshold is missed or systemic fatigue is critical.
 */
function shouldRest(state, bestWorkoutScore) {
  // If systemic fatigue is dangerously high (>80%), force rest
  if (state.systemicFatigue > 0.8) return true;

  // SOFT THRESHOLD: If the best workout still has a poor score, rest is better.
  if (bestWorkoutScore < -1) return true;

  // Physiological cluster check
  const allFatigued = Object.values(state.muscles).every(m => m.fatigue > 0.8);
  if (allFatigued) return true;

  return false;
}

/** Generate diagnostic coach reasons based on state scores */
function getWorkoutReason(dayType, score, readiness) {
  if (score > 1.5) return "Optimal recovery + stimulus gap: Primed for performance.";
  if (score > 0)   return "Moderate readiness: Steady progress maintained.";
  if (score > -2)  return "Training through fatigue: Intensity volume capped.";
  return "Recovery suggested: Systemic fatigue detected.";
}

module.exports = {
  pickWorkout,
  shouldRest,
  getWorkoutReason
};
