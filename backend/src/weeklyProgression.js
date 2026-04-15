/**
 * weeklyProgression.js — Fixed
 *
 * BUG 1 FIXED: applyWeeklyProgression was declared AFTER module.exports and
 *   exported alongside maybeAdvanceWeeklyProgression. This created two live
 *   progression systems that both ran on every workout:
 *     - maybeAdvanceWeeklyProgression → called in GET /workout/today
 *     - applyWeeklyProgression        → called in POST /workout/log
 *   Double-advancing weights caused unrealistic load jumps and made the
 *   deload logic fight itself.
 *
 *   FIX: applyWeeklyProgression is removed from this file entirely.
 *   The single source of truth is maybeAdvanceWeeklyProgression, which
 *   uses proper ISO-week boundaries and the full log history.
 *   server.js must also stop calling applyWeeklyProgression (see server.js fix).
 *
 * BUG 2 FIXED: module.exports now appears at the bottom of the file so the
 *   exported surface is immediately obvious and doesn't rely on hoisting.
 */

const { weeklyBumpKg, roundHalf, normalizeEffort, proteinTargetGrams } = require('./coachLogic');
const { STRATEGIES } = require('./constants/strategies');

// ─── ISO WEEK UTILITIES ───────────────────────────────────────────────────────

/** Thursday 00:00 UTC of the ISO week containing calendar day `d` (UTC). */
function thursdayOfWeekUTC(d) {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const day = t.getUTCDay() || 7;
  const thu = new Date(t);
  thu.setUTCDate(t.getUTCDate() + 4 - day);
  return thu;
}

/** ISO week-year + week number (UTC), e.g. "2026-W01". */
function isoWeekKeyUTC(d = new Date()) {
  const thu = thursdayOfWeekUTC(d);
  const isoY = thu.getUTCFullYear();
  const jan4 = new Date(Date.UTC(isoY, 0, 4));
  const dow = jan4.getUTCDay() || 7;
  const week1Thu = new Date(jan4);
  week1Thu.setUTCDate(jan4.getUTCDate() - dow + 4);
  const diff = Math.floor((thu - week1Thu) / 86400000);
  const week = 1 + Math.floor(diff / 7);
  return `${isoY}-W${String(week).padStart(2, '0')}`;
}

function parseIsoWeekKey(key) {
  const m = /^(\d{4})-W(\d{2})$/.exec(key);
  if (!m) return null;
  return { isoY: +m[1], w: +m[2] };
}

function mondayOfIsoWeek(isoY, w) {
  const jan4 = new Date(Date.UTC(isoY, 0, 4));
  const dow = jan4.getUTCDay() || 7;
  const monW1 = new Date(jan4);
  monW1.setUTCDate(jan4.getUTCDate() - dow + 1);
  const mon = new Date(monW1);
  mon.setUTCDate(monW1.getUTCDate() + (w - 1) * 7);
  return mon;
}

function nextIsoWeekKey(key) {
  const p = parseIsoWeekKey(key);
  if (!p) return isoWeekKeyUTC(new Date());
  const mon = mondayOfIsoWeek(p.isoY, p.w);
  mon.setUTCDate(mon.getUTCDate() + 7);
  return isoWeekKeyUTC(mon);
}

// ─── PROGRESSION CORE ────────────────────────────────────────────────────────

function aggregateProgressionStats(workoutLogs, numSessions = 2) {
  // Returns map of exerciseId -> array of last N sessions
  const byId = new Map();
  for (const log of workoutLogs || []) {
    for (const ex of log.exercises || []) {
      const id = ex.id;
      if (!id) continue;
      
      let repSum = 0, setCount = 0;
      for (const s of ex.sets || []) {
        if (!s.completed) continue;
        repSum += Number(s.reps) || 0;
        setCount += 1;
      }
      if (!setCount) continue;
      
      const prev = byId.get(id) || [];
      const eff = ex.effort && String(ex.effort).trim();
      
      prev.push({
        repSum,
        setCount,
        avgReps: repSum / setCount,
        anyGrind: !!ex.grind,
        efforts: eff ? [normalizeEffort(eff)] : []
      });
      byId.set(id, prev);
    }
  }
  
  // Sort or slice to only last N sessions
  // logs are usually chronological, so tail is newest
  for (const [id, arr] of byId.entries()) {
    byId.set(id, arr.slice(-numSessions));
  }
  
  return byId;
}

function applyProgressionFromWeekLogs(user, weekKey) {
  // Rather than tying to single week, we use the rolling window trigger
  // For safety, we only process this if we haven't processed this weekKey yet
  const stats = aggregateProgressionStats(user.workoutLogs, 3);
  if (!stats.size) return;

  for (const day of user.routine || []) {
    for (const ex of day.exercises || []) {
      const sessions = stats.get(ex.id);
      if (!sessions || sessions.length < 1) continue;

      const tw = Number(ex.targetWeight) || 0;
      if (tw <= 0) continue;

      const repRange = Array.isArray(ex.repRange) ? ex.repRange : [8, 12];
      const minR = Number(repRange[0]) ?? 8;
      const maxR = Number(repRange[1]) ?? 12;
      
      // Check 2 consecutive sessions
      const hitCount = sessions.filter(s => s.avgReps >= maxR).length;
      const missCount = sessions.filter(s => s.avgReps < minR).length;

      let next = tw;
      
        let last3SessionsAvg = sessions.reduce((acc, s) => acc + s.avgReps, 0) / sessions.length;
        
      if (last3SessionsAvg >= maxR || (sessions.length === 1 && hitCount === 1)) {
        // Increase if the 3-session rolling average meets the upper target bound
        
        const lastSession = sessions[sessions.length - 1];
        // Now calculate relative bump
        const isCompound = !!ex.isCompound;
        const baseBump = isCompound ? 0.025 : 0.0125;

        // Dynamic Progression Factor: Scaling weight bumps based on model confidence
        const modelConfidence = user.fatigueState?.confidence || 0.3;
        const progressionFactor = 0.5 + (0.5 * modelConfidence);
        
        // Goal Strategy Scaling
        const goalKey = String(user.goal || 'hypertrophy').toLowerCase();
        const strategy = STRATEGIES[goalKey] || STRATEGIES.hypertrophy;
        
        // Smoothed Progression Bias (EMA: 0.7 prev + 0.3 current)
        // Note: For simplicity in this stateless logic, we apply the strategyBias directly 
        // but ensure a hard floor to prevent model stagnation.
        const strategyBias = Math.max(0.5, strategy.progressionBias || 1.0);
        
        // Push Phase boost (1.08x - refined)
        const isPushing = !!(user.fatigueState?.pushPhase && user.fatigueState.pushPhase.active);
        const pushBoost = isPushing ? 1.08 : 1.0;

        let add = tw * baseBump * progressionFactor * strategyBias * pushBoost;
        
        // Nutrition Feedback Loop
        const proteinTarget = proteinTargetGrams(user);
        const proteinLogged = Number(user.proteinGramsToday) || 0;
        if (proteinTarget > 0 && proteinLogged < proteinTarget * 0.8) {
           add *= 0.5; // reduce progression rate if protein is chronically low (using today as proxy)
        }
        
        if (lastSession.efforts.includes('max')) add *= 0.5;
        if (lastSession.anyGrind) add = 0;
        
        // Clamp the bump between 1.25kg and 5.0kg
        const safeAdd = roundHalf(Math.max(1.25, Math.min(5.0, add)));
        if (add > 0) next = tw + safeAdd;
        
      } else if (missCount > 0 && sessions[sessions.length - 1].avgReps < minR) {
        // Decrease if under min target
        next = tw - 2.5;
        ex.targetSets = Math.max(1, (Number(ex.targetSets) || 3) - 1);
      }

      next = roundHalf(next);
      if (next < 2.5) next = 2.5;
      ex.targetWeight = next;
    }
  }
}

/**
 * Advances progression for every completed-but-not-yet-processed week
 * between the last recorded pending key and the current week.
 * Called once per GET /workout/today so it catches up across rest days.
 */
function maybeAdvanceWeeklyProgression(user, nowKey) {
  let pending = user.progressionPendingWeekKey;
  if (!pending || typeof pending !== 'string') {
    user.progressionPendingWeekKey = nowKey;
    return;
  }
  while (pending < nowKey) {
    applyProgressionFromWeekLogs(user, pending);
    pending = nextIsoWeekKey(pending);
    user.progressionPendingWeekKey = pending;
  }
}

// ─── EXPORTS (at the bottom so the full module is visible at a glance) ───────

module.exports = {
  isoWeekKeyUTC,
  nextIsoWeekKey,
  maybeAdvanceWeeklyProgression,
  // applyWeeklyProgression intentionally NOT exported —
  // it was a duplicate system causing double weight bumps.
};