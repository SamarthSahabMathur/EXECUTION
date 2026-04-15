'use strict';

/**
 * mpcScheduler.js — MPC-Lite (2-step bounded lookahead)
 *
 * Architecture:
 *   - MAX_BRANCHES = 4 (Push, Pull, Legs, Rest)
 *   - MAX_DEPTH = 2
 *   - TOTAL_SIMULATIONS = 4^2 = 16  ← safe for free-tier Render
 *
 * Only activates when state.confidence >= 0.5
 * Falls back to adaptive scheduler when model confidence is too low to predict reliably.
 */

const { recover, simulateWorkout } = require('./fatigueEngine');

const MAX_DEPTH    = 2;
const MAX_BRANCHES = 4;

// Muscle groups each day type stresses (mirrors adaptiveScheduler DAY_MUSCLES)
const { DAY_MUSCLES, normalizeMuscle } = require('./constants/muscles');

function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}


/**
 * Scoring function — this is the MPC objective.
 * Higher = better next-state to be in.
 */
function scoreState(state, actionHistory) {
  const muscles = Object.values(state.muscles);
  
  // Avg per-muscle readiness
  const avgReadiness = muscles.reduce((sum, m) => sum + Math.max(0, m.fitness - m.fatigue), 0) / muscles.length;
  
  // Stimulus balance: penalize muscles that have been undertrained (low weeklyStimulus)
  const avgStimulus = muscles.reduce((sum, m) => sum + m.weeklyStimulus, 0) / muscles.length;
  const imbalancePenalty = muscles.reduce((sum, m) => sum + Math.pow(m.weeklyStimulus - avgStimulus, 2), 0) / muscles.length;
  
  // Overlap penalty: penalize if the last two actions target the same muscles
  let overlapPenalty = 0;
  if (actionHistory.length >= 2) {
    const last2_raw = actionHistory.slice(-2);
    const last2 = last2_raw.map(a => String(a).toLowerCase());
    
    const m1 = new Set((DAY_MUSCLES[last2[0]] || []).map(normalizeMuscle));
    const m2 = (DAY_MUSCLES[last2[1]] || []).map(normalizeMuscle);
    const overlaps = m2.filter(m => m1.has(m)).length;
    overlapPenalty = overlaps * 0.3;
  }

  // Projected fatigue penalty: punish trajectories that trend toward overtraining
  const projectedFatigue = state.systemicFatigue;

  const score = (
    + avgReadiness    * 2.0
    - projectedFatigue * 2.0    // Strong future fatigue penalty (avoids myopic push->push traps)
    - overlapPenalty  * 1.5
    - imbalancePenalty * 0.5
  );

  return score;
}

/**
 * Breadth-first MPC-lite tree search.
 * Evaluates all 4^2 = 16 trajectories and returns the best first action.
 *
 * @param {object} currentState  — fatigueEngine state
 * @param {string[]} candidates  — allowed day types for this user
 * @param {string[]} recentDays  — last N day types (for overlap penalty)
 * @returns {string} bestAction  — 'Push' | 'Pull' | 'Legs' | 'Rest' | 'Full Body' etc
 */
function mpcSelectAction(currentState, candidates, recentDays = []) {
  // MPC only decides the TYPE of a training day — never 'Rest'
  // But the depth-2 lookahead includes Rest as a possible continuation for realism
  const workoutCandidates = candidates.filter(c => String(c).toLowerCase() !== 'rest').slice(0, MAX_BRANCHES);
  const lookaheadCandidates = candidates.slice(0, MAX_BRANCHES);
  
  if (workoutCandidates.length === 0) return candidates[0] || 'full';
  
  let bestScore = -Infinity;
  let bestAction = workoutCandidates[0];

  for (const firstAction of workoutCandidates) {
    // Simulate day 1 (always a workout because MPC only overrides workout days)
    let stateAfterD1 = recover(simulateWorkout(deepClone(currentState), firstAction, 1.0));

    // Simulate all depth-2 continuations (can include Rest)
    let d2TotalScore = 0;
    let d2Count = 0;

    for (const secondAction of lookaheadCandidates) {
      const saKey = String(secondAction).toLowerCase();
      let stateAfterD2;
      if (saKey === 'rest') {
        stateAfterD2 = recover(deepClone(stateAfterD1));
      } else {
        stateAfterD2 = recover(simulateWorkout(deepClone(stateAfterD1), secondAction, 1.0));
      }
      const history = [...recentDays, firstAction, secondAction];
      d2TotalScore += scoreState(stateAfterD2, history);
      d2Count++;
    }

    // Score = d2 average (forward) + d1 immediate score (lighter weight)
    const d1Score = scoreState(stateAfterD1, [...recentDays, firstAction]);
    const combinedScore = (d2TotalScore / d2Count) * 0.7 + d1Score * 0.3;

    if (combinedScore > bestScore) {
      bestScore = combinedScore;
      bestAction = firstAction;
    }
  }

  return bestAction;
}

/**
 * Main export: choose today's workout type using MPC-lite.
 * Falls back to null (caller should use adaptive scheduler) when confidence is too low.
 *
 * @param {object} user           — user object with daysPerWeek, trainingFocus etc
 * @param {object} fatigueState   — current state from fatigueEngine
 * @param {string[]} recentDays   — last 2–3 day types to inform overlap penalty
 * @returns {string|null}         — selected dayType or null (fallback)
 */
function mpcChooseDay(user, fatigueState, recentDays = []) {
  // Safety gate: only enable MPC when the model is highly authoritative
  const confidence = fatigueState.confidence || 0.3;
  const sessions = fatigueState.sessionCount || 0;
  
  if (confidence < 0.6 || sessions < 30) return null; // Fall back to adaptive scheduler
  
  // High-Fatigue Veto: Prioritize recovery over placement if any muscle is redlining
  const anyRedline = Object.values(fatigueState.muscles).some(m => (m.fatigue || 0) > 0.85);
  if (anyRedline) return null;

  const daysPerWeek = Number(user.daysPerWeek) || 3;
  const focus = String(user.trainingFocus || 'Hypertrophy').toLowerCase();

  let candidates;
  if (daysPerWeek <= 2) {
    candidates = ['full', 'rest'];
  } else if (daysPerWeek <= 3) {
    candidates = focus.includes('strength')
      ? ['full', 'rest']
      : ['push', 'pull', 'legs', 'rest'];
  } else if (daysPerWeek <= 4) {
    candidates = ['upper', 'lower', 'push', 'rest'];
  } else {
    candidates = ['push', 'pull', 'legs', 'rest'];
  }

  const depth = (sessions > 30 && confidence > 0.6) ? 2 : 1;

  return mpcSelectAction(fatigueState, candidates, recentDays, depth);
}

module.exports = { mpcChooseDay };
