/**
 * ISO week (UTC) + weekly progression into routine.targetWeight (coach rules + RPE-lite).
 */

const { weeklyBumpKg, roundHalf, normalizeEffort } = require('./coachLogic');

/** Thursday 00:00 UTC of the ISO week that contains calendar day `d` (UTC). */
function thursdayOfWeekUTC(d) {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const day = t.getUTCDay() || 7;
  const thu = new Date(t);
  thu.setUTCDate(t.getUTCDate() + 4 - day);
  return thu;
}

/**
 * ISO week-year + week number (UTC), e.g. "2026-W01".
 */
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

function aggregateWeekLogs(workoutLogs, weekKey) {
  /** @type {Map<string, { repSum: number; setCount: number; efforts: string[]; anyGrind: boolean }>} */
  const byId = new Map();
  for (const log of workoutLogs || []) {
    const dt = log.date instanceof Date ? log.date : new Date(log.date);
    if (isoWeekKeyUTC(dt) !== weekKey) continue;
    for (const ex of log.exercises || []) {
      const id = ex.id;
      if (!id) continue;
      let repSum = 0;
      let setCount = 0;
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

/**
 * @param {import('mongoose').Document} user
 * @param {string} weekKey
 */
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

      let next = tw;
      if (avgReps >= maxR) {
        const add = weeklyBumpKg(row.efforts, row.anyGrind);
        if (add > 0) next = tw + add;
      } else if (avgReps < minR) {
        next = tw - 2.5;
        // Slight weekly volume trim when performance is below target range.
        ex.targetSets = Math.max(1, (Number(ex.targetSets) || 3) - 1);
      }

      next = roundHalf(next);
      if (next < 2.5) next = 2.5;
      ex.targetWeight = next;
    }
  }
}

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

module.exports = {
  isoWeekKeyUTC,
  nextIsoWeekKey,
  maybeAdvanceWeeklyProgression,
  applyWeeklyProgression,
};

/**
 * Lightweight rolling weekly progression using recent workout logs.
 * Called after each completed workout log.
 */
function applyWeeklyProgression(user) {
  const logs = user.workoutLogs || [];
  const routine = user.routine || [];
  if (logs.length < 2 || !routine.length) return user;

  const recent = logs.slice(-7);
  const exerciseStats = {};

  for (const log of recent) {
    for (const ex of log.exercises || []) {
      if (!exerciseStats[ex.id]) {
        exerciseStats[ex.id] = { reps: [], weight: [] };
      }
      const done = (ex.sets || []).filter((s) => s.completed);
      if (!done.length) continue;
      const avgReps = done.reduce((a, s) => a + (Number(s.reps) || 0), 0) / done.length;
      const maxWeight = done.reduce((m, s) => Math.max(m, Number(s.weight) || 0), 0);
      exerciseStats[ex.id].reps.push(avgReps);
      exerciseStats[ex.id].weight.push(maxWeight);
    }
  }

  for (const day of routine) {
    for (const ex of day.exercises || []) {
      const stats = exerciseStats[ex.id];
      if (!stats || !stats.reps.length) continue;

      const avgReps = stats.reps.reduce((a, b) => a + b, 0) / stats.reps.length;
      const minRep = Number(ex.repRange?.[0]) || 6;
      const maxRep = Number(ex.repRange?.[1]) || 12;

      if ((Number(ex.targetWeight) || 0) <= 0) continue;

      if (avgReps >= maxRep) {
        ex.targetWeight = roundHalf((Number(ex.targetWeight) || 0) + 2.5);
      } else if (avgReps < minRep) {
        ex.targetWeight = roundHalf((Number(ex.targetWeight) || 0) * 0.95);
        ex.targetSets = Math.max(1, (Number(ex.targetSets) || 3) - 1);
      }
    }
  }
  return user;
}
