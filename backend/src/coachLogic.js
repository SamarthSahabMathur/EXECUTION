/**
 * coachLogic.js — Fixed
 *
 * BUG FIXED: weeklyBumpKg returned STEP_NORMAL * 2 (5 kg) when effort was 'easy'.
 *   A 5 kg jump per week is dangerous and unrealistic for most exercises —
 *   especially isolation work like curls or lateral raises. The safe ceiling
 *   for an easy session is one normal step (2.5 kg). Only genuinely elite
 *   compound movements can sustain more, and they would be flagged by the
 *   coach explicitly, not by a generic effort label.
 *   FIX: easy effort now returns STEP_NORMAL (2.5 kg) instead of STEP_NORMAL * 2.
 */

const STEP_NORMAL = 2.5;

function roundHalf(x) {
  return Math.round(x * 2) / 2;
}

/** @param {number[]} repRange */
function restGuidanceFromRepRange(repRange) {
  const hi = Array.isArray(repRange) ? Number(repRange[1] ?? repRange[0] ?? 10) : 10;
  if (hi <= 6) return { label: 'Rest 3–5 min', secondsMin: 180, secondsMax: 300 };
  if (hi <= 10) return { label: 'Rest 90–120 s', secondsMin: 90, secondsMax: 120 };
  return { label: 'Rest 60–90 s', secondsMin: 60, secondsMax: 90 };
}

function detailStats(ex) {
  const sets = ex.sets || [];
  let repSum = 0, maxR = 0, maxW = 0, n = 0;
  for (const s of sets) {
    if (!s.completed) continue;
    const r = Number(s.reps) || 0;
    const w = Number(s.weight) || 0;
    repSum += r;
    maxR = Math.max(maxR, r);
    maxW = Math.max(maxW, w);
    n += 1;
  }
  return { avgReps: n ? repSum / n : 0, maxReps: maxR, maxW, setCount: n };
}

function normalizeEffort(raw) {
  const e = String(raw || '').toLowerCase();
  if (e === 'easy') return 'easy';
  if (e === 'max' || e === 'max effort' || e === 'maxeffort') return 'max';
  return 'challenging';
}

function isSessionDrop(prevEx, curEx) {
  if (!prevEx) return false;
  const a = detailStats(prevEx);
  const b = detailStats(curEx);
  if (!b.setCount) return false;
  if (b.maxW < a.maxW - 0.25 && b.avgReps <= a.avgReps + 0.25) return true;
  if (b.avgReps < a.avgReps - 1.25 && b.maxW <= a.maxW + 0.25) return true;
  return false;
}

function findRoutineExerciseRefs(user, exerciseId) {
  const refs = [];
  for (const day of user.routine || []) {
    for (const ex of day.exercises || []) {
      if (ex.id === exerciseId) refs.push(ex);
    }
  }
  return refs;
}

function applyLocalDeload(user, exerciseId) {
  for (const ex of findRoutineExerciseRefs(user, exerciseId)) {
    const tw = Number(ex.targetWeight) || 0;
    if (tw > 0) ex.targetWeight = roundHalf(Math.max(2.5, tw * 0.9));
    ex.targetSets = Math.max(1, (ex.targetSets || 3) - 1);
  }
}

function getPoorEntry(user, id) {
  const arr = user.exercisePoorStreaks || [];
  let row = arr.find((x) => x.exerciseId === id);
  if (!row) {
    row = { exerciseId: id, streak: 0 };
    arr.push(row);
    user.exercisePoorStreaks = arr;
  }
  return row;
}

function updatePoorStreaksAndMaybeDeload(user, lastSnap, normalized) {
  const deloads = [];
  const prevById = new Map((lastSnap || []).map((e) => [e.id, e]));
  for (const cur of normalized || []) {
    const prev = prevById.get(cur.id);
    if (!prev) continue;
    const entry = getPoorEntry(user, cur.id);
    if (isSessionDrop(prev, cur)) {
      entry.streak = (entry.streak || 0) + 1;
      if (entry.streak >= 3) {
        applyLocalDeload(user, cur.id);
        deloads.push({ exerciseId: cur.id, exerciseName: cur.name || 'Exercise' });
        entry.streak = 0;
      }
    } else {
      entry.streak = 0;
    }
  }
  return { deloads };
}

function sessionHasAnyDrop(lastSnap, normalized) {
  const prevById = new Map((lastSnap || []).map((e) => [e.id, e]));
  for (const cur of normalized || []) {
    const prev = prevById.get(cur.id);
    if (prev && isSessionDrop(prev, cur)) return true;
  }
  return false;
}

function maxHistoricalWeightForId(user, exerciseId, excludeLastLog) {
  let m = 0;
  const logs = user.workoutLogs || [];
  const n = logs.length - (excludeLastLog ? 1 : 0);
  for (let i = 0; i < n; i++) {
    const ex = (logs[i].exercises || []).find((e) => e.id === exerciseId);
    if (!ex) continue;
    for (const s of ex.sets || []) {
      if (!s.completed) continue;
      m = Math.max(m, Number(s.weight) || 0);
    }
  }
  return m;
}

function computeStrengthPeaks(user, normalized) {
  const out = [];
  if (!user.workoutLogs || user.workoutLogs.length === 0) return out;
  for (const ex of normalized || []) {
    const tw = Number(ex.targetWeight) || 0;
    if (tw <= 0) continue;
    let m = 0;
    for (const s of ex.sets || []) {
      if (!s.completed) continue;
      m = Math.max(m, Number(s.weight) || 0);
    }
    const prev = maxHistoricalWeightForId(user, ex.id, false);
    if (m > prev + 0.001) {
      out.push({ type: 'peak', exerciseName: ex.name, delta: roundHalf(m) });
    }
  }
  return out;
}

function todayKeyUtc() {
  return new Date().toISOString().slice(0, 10);
}

function resetNutritionIfNewDay(user) {
  const t = todayKeyUtc();
  if (user.nutritionDayKey !== t) {
    user.nutritionDayKey = t;
    user.proteinGramsToday = 0;
    user.dietOnTrackToday = false;
  }
}

function proteinTargetGrams(user) {
  const bw = Number(user.weight) || 75;
  const goal = String(user.goal || '').toLowerCase();
  const mult = goal.includes('fat') ? 1.7 : goal.includes('strength') ? 2.0 : 1.85;
  return Math.round(bw * mult);
}

function buildNutritionPayload(user) {
  resetNutritionIfNewDay(user);
  const target = proteinTargetGrams(user);
  const logged = Number(user.proteinGramsToday) || 0;
  return {
    proteinTargetGrams: target,
    proteinLoggedGrams: logged,
    dietOnTrack: !!user.dietOnTrackToday,
    proteinRemainingGrams: Math.max(0, target - logged),
  };
}

/**
 * FIX: 'easy' now returns STEP_NORMAL (2.5 kg), not STEP_NORMAL * 2 (5 kg).
 * A 5 kg weekly jump is dangerous for isolation exercises and unrealistic
 * even for most compound lifts. The correct trainer response to an easy
 * session is one normal progression step, not two.
 */
function weeklyBumpKg(efforts, anyGrind) {
  if (anyGrind) return 0;
  const list = (efforts || []).map((e) => normalizeEffort(e)).filter(Boolean);
  if (!list.length) return STEP_NORMAL;
  if (list.includes('max')) return 1.25;
  if (list.includes('easy')) return STEP_NORMAL; // was STEP_NORMAL * 2 — too aggressive
  return STEP_NORMAL;
}

module.exports = {
  restGuidanceFromRepRange,
  detailStats,
  normalizeEffort,
  isSessionDrop,
  updatePoorStreaksAndMaybeDeload,
  sessionHasAnyDrop,
  computeStrengthPeaks,
  resetNutritionIfNewDay,
  buildNutritionPayload,
  proteinTargetGrams,
  weeklyBumpKg,
  roundHalf,
};