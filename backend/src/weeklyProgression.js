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

const { weeklyBumpKg, roundHalf, normalizeEffort } = require('./coachLogic');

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

function aggregateWeekLogs(workoutLogs, weekKey) {
  /** @type {Map<string, { repSum: number; setCount: number; efforts: string[]; anyGrind: boolean }>} */
  const byId = new Map();
  for (const log of workoutLogs || []) {
    const dt = log.date instanceof Date ? log.date : new Date(log.date);
    if (isoWeekKeyUTC(dt) !== weekKey) continue;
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
      const prev = byId.get(id) || { repSum: 0, setCount: 0, efforts: [], anyGrind: false };
      prev.repSum += repSum;
      prev.setCount += setCount;
      const eff = ex.effort && String(ex.effort).trim();
      if (eff) prev.efforts.push(normalizeEffort(eff));
      if (ex.grind) prev.anyGrind = true;
      byId.set(id, prev);
    }
  }
  return byId;
}

function applyProgressionFromWeekLogs(user, weekKey) {
  const stats = aggregateWeekLogs(user.workoutLogs, weekKey);
  if (!stats.size) return;

  for (const day of user.routine || []) {
    for (const ex of day.exercises || []) {
      const row = stats.get(ex.id);
      if (!row || !row.setCount) continue;

      const tw = Number(ex.targetWeight) || 0;
      if (tw <= 0) continue;

      const repRange = Array.isArray(ex.repRange) ? ex.repRange : [8, 12];
      const minR = Number(repRange[0]) ?? 8;
      const maxR = Number(repRange[1]) ?? 12;
      const avgReps = row.repSum / row.setCount;
      const isCompound = !!ex.isCompound;

      let next = tw;
      if (avgReps >= maxR) {
        // FIX: pass isCompound so isolation exercises are capped at 1.25 kg
        const add = weeklyBumpKg(row.efforts, row.anyGrind, isCompound);
        if (add > 0) next = tw + add;
      } else if (avgReps < minR) {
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