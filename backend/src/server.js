/**
 * server.js — Fixed
 *
 * BUG 1 FIXED: applyWeeklyProgression was being called in POST /workout/log
 *   while maybeAdvanceWeeklyProgression was already being called in
 *   GET /workout/today. Two separate progression algorithms ran on every
 *   workout, producing unrealistic weight jumps and conflicting deload signals.
 *   applyWeeklyProgression call is now removed entirely.
 *
 * BUG 2 FIXED: workoutLogs had no cap and would grow indefinitely,
 *   bloating the DB document on every save. A rolling 90-log cap is now
 *   applied before saving (keeps ~3 months of daily training history).
 */

require('dotenv').config();
const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');

const User = require('./models/User');
const { generateRoutine } = require('./workoutEngine');
const {
  maybeAdvanceWeeklyProgression,
  isoWeekKeyUTC,
  // applyWeeklyProgression is intentionally NOT imported — removed in weeklyProgression.js fix
} = require('./weeklyProgression');
const {
  restGuidanceFromRepRange,
  normalizeEffort,
  updatePoorStreaksAndMaybeDeload,
  sessionHasAnyDrop,
  computeStrengthPeaks,
  resetNutritionIfNewDay,
  buildNutritionPayload,
} = require('./coachLogic');

const PORT = process.env.PORT || 5000;
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/execution';

/** Max workout log entries to keep per user (rolling window). */
const MAX_WORKOUT_LOGS = 90;

function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

function parseDay(s) {
  return new Date(`${s}T12:00:00.000Z`).getTime();
}

function daysBetween(prev, next) {
  if (!prev || !next) return null;
  return Math.round((parseDay(next) - parseDay(prev)) / 86400000);
}

function totalsFromExercise(ex) {
  const sets = ex.sets || [];
  let repSum = 0;
  let maxW = 0;
  for (const s of sets) {
    if (!s.completed) continue;
    repSum += Number(s.reps) || 0;
    const w = Number(s.weight) || 0;
    if (w > maxW) maxW = w;
  }
  return { repSum, maxW };
}

function computeImprovements(lastWorkout, currentExercises) {
  const improvements = [];
  const lastById = new Map((lastWorkout || []).map((e) => [e.id, e]));
  for (const cur of currentExercises || []) {
    const prev = lastById.get(cur.id);
    if (!prev) continue;
    const a = totalsFromExercise(prev);
    const b = totalsFromExercise(cur);
    if (b.repSum > a.repSum) {
      improvements.push({ type: 'reps', exerciseName: cur.name, delta: b.repSum - a.repSum });
    }
    if (b.maxW > a.maxW + 0.001) {
      improvements.push({ type: 'weight', exerciseName: cur.name, delta: Math.round((b.maxW - a.maxW) * 10) / 10 });
    }
  }
  return improvements;
}

function toDateKey(dateLike) {
  const d = dateLike instanceof Date ? dateLike : new Date(dateLike);
  return d.toISOString().slice(0, 10);
}

function uniqueWorkoutDays(logs) {
  return new Set((logs || []).map((l) => toDateKey(l.date)));
}

function buildLast7Days(logs) {
  const done = uniqueWorkoutDays(logs);
  const out = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() - i);
    const key = d.toISOString().slice(0, 10);
    out.push({ date: key, completed: done.has(key) });
  }
  return out;
}

function calcWeeklyCompletionRate(logs, daysPerWeek) {
  const last7 = buildLast7Days(logs);
  const done = last7.filter((d) => d.completed).length;
  const target = Math.max(1, Math.min(7, Number(daysPerWeek) || 3));
  return Math.round((Math.min(done, target) / target) * 100);
}

function buildStrengthProgress(logs) {
  const perExercise = {};
  for (const log of logs || []) {
    for (const ex of log.exercises || []) {
      const done = (ex.sets || []).filter((s) => s.completed);
      if (!done.length) continue;
      const avgWeight = done.reduce((acc, s) => acc + (Number(s.weight) || 0), 0) / done.length;
      if (!perExercise[ex.name]) perExercise[ex.name] = [];
      perExercise[ex.name].push(avgWeight);
    }
  }
  const out = [];
  for (const [exercise, arr] of Object.entries(perExercise)) {
    if (arr.length < 2) continue;
    const delta = Math.round((arr[arr.length - 1] - arr[0]) * 10) / 10;
    if (delta > 0) out.push({ exercise, change: `+${delta}kg` });
  }
  return out.slice(0, 6);
}

function lastSetsForExerciseFromLogs(logs, exerciseId) {
  for (let i = (logs || []).length - 1; i >= 0; i--) {
    const hit = (logs[i].exercises || []).find((e) => e.id === exerciseId);
    if (hit && Array.isArray(hit.sets)) {
      return hit.sets.map((s) => ({ weight: Number(s.weight) || 0, reps: Number(s.reps) || 0 }));
    }
  }
  return [];
}

function mergePrevious(dayExercises, workoutLogs) {
  return dayExercises.map((e) => ({
    id: e.id,
    name: e.name,
    muscleGroup: e.muscleGroup,
    repRange: e.repRange,
    targetWeight: e.targetWeight,
    targetSets: e.targetSets,
    previous: lastSetsForExerciseFromLogs(workoutLogs, e.id),
    restGuidance: restGuidanceFromRepRange(e.repRange || [8, 12]),
  }));
}

function hitsTopRepRangeFromPayload(ex) {
  const rr = Array.isArray(ex.repRange) ? ex.repRange : [8, 12];
  const maxR = Math.max(Number(rr[0]) || 0, Number(rr[1]) || 0);
  return (ex.sets || []).some((s) => s.completed && (Number(s.reps) || 0) >= maxR);
}

function buildLastSessionHighlightStrings(user) {
  const logs = user.workoutLogs || [];
  if (logs.length < 2) return [];
  const prior = logs[logs.length - 2].exercises || [];
  const last = logs[logs.length - 1].exercises || [];
  const imp = computeImprovements(prior, last);
  const peaks = computeStrengthPeaks({ workoutLogs: logs.slice(0, -1) }, last);
  const out = [];
  for (const r of imp) {
    if (r.type === 'reps') out.push(`🔥 +${r.delta} reps on ${r.exerciseName}`);
    if (r.type === 'weight') out.push(`💪 +${r.delta} kg on ${r.exerciseName}`);
  }
  for (const r of peaks) {
    if (r.type === 'peak') out.push(`⭐ New strength peak on ${r.exerciseName}`);
  }
  return out.slice(0, 8);
}

function formatSummaryLine(r) {
  if (r.type === 'reps') return `🔥 +${r.delta} reps on ${r.exerciseName}`;
  if (r.type === 'weight') return `💪 +${r.delta} kg on ${r.exerciseName}`;
  if (r.type === 'peak') return `⭐ New strength peak on ${r.exerciseName}`;
  return null;
}

function buildProgressSummary(logs) {
  const byName = {};
  for (const log of logs || []) {
    const date = log.date instanceof Date ? log.date : new Date(log.date);
    for (const ex of log.exercises || []) {
      const done = (ex.sets || []).filter((s) => s.completed);
      if (!done.length) continue;
      const avgWeight = done.reduce((s, x) => s + (Number(x.weight) || 0), 0) / done.length;
      const avgReps = done.reduce((s, x) => s + (Number(x.reps) || 0), 0) / done.length;
      if (!byName[ex.name]) byName[ex.name] = [];
      byName[ex.name].push({
        date: date.toISOString(),
        avgWeight: Math.round(avgWeight * 10) / 10,
        avgReps: Math.round(avgReps * 10) / 10,
      });
    }
  }
  return byName;
}

async function getSingletonUser() {
  return User.findOne().sort({ createdAt: 1 });
}

const app = express();
app.use(cors());
app.use(express.json());

const api = express.Router();

// ─── POST /user/setup ─────────────────────────────────────────────────────────

api.post('/user/setup', async (req, res) => {
  try {
    const body = req.body || {};
    const routine = generateRoutine(body);
    const weekKey = isoWeekKeyUTC(new Date());

    let user = await getSingletonUser();
    if (!user) {
      user = new User({
        ...body,
        profileComplete: true,
        routine,
        currentDayIndex: 0,
        streak: 0,
        bestStreak: 0,
        lastWorkoutDate: '',
        completedToday: false,
        lastWorkout: [],
        workoutLogs: [],
        progressionPendingWeekKey: weekKey,
        exercisePoorStreaks: [],
        proteinGramsToday: 0,
        nutritionDayKey: '',
        dietOnTrackToday: false,
      });
    } else {
      Object.assign(user, body);
      user.profileComplete = true;
      user.routine = routine;
      user.currentDayIndex = 0;
      user.streak = 0;
      user.bestStreak = 0;
      user.lastWorkoutDate = '';
      user.completedToday = false;
      user.lastWorkout = [];
      user.workoutLogs = [];
      user.progressionPendingWeekKey = weekKey;
      user.exercisePoorStreaks = [];
      user.proteinGramsToday = 0;
      user.nutritionDayKey = '';
      user.dietOnTrackToday = false;
    }
    await user.save();
    res.json({ success: true });
  } catch (e) {
    console.error(e);
    res.status(500).json({ success: false, error: 'Setup failed' });
  }
});

// ─── GET /workout/today ───────────────────────────────────────────────────────

api.get('/workout/today', async (req, res) => {
  try {
    const user = await getSingletonUser();
    if (!user || !user.profileComplete || !user.routine || !user.routine.length) {
      return res.json({ success: false, needsSetup: true });
    }

    // Single progression system — advances weights for any completed weeks
    const nowWeek = isoWeekKeyUTC(new Date());
    maybeAdvanceWeeklyProgression(user, nowWeek);
    user.markModified('routine');

    resetNutritionIfNewDay(user);
    const t = todayKey();
    user.completedToday = user.lastWorkoutDate === t;
    await user.save();

    const idx = user.currentDayIndex % user.routine.length;
    const dayPlan = user.routine[idx];
    const exercises = mergePrevious(dayPlan.exercises || [], user.workoutLogs || []);
    const weeklyCompletionRate = calcWeeklyCompletionRate(user.workoutLogs, user.daysPerWeek);
    const last7Days = buildLast7Days(user.workoutLogs);
    const lastLog = (user.workoutLogs || []).slice(-1)[0] || null;

    res.json({
      success: true,
      data: { dayName: dayPlan.dayName, exercises },
      nutrition: buildNutritionPayload(user),
      streak: user.streak || 0,
      bestStreak: user.bestStreak || 0,
      completedToday: user.completedToday,
      lastWorkoutDate: user.lastWorkoutDate || '',
      weeklyCompletionRate,
      last7Days,
      lastSessionHighlights: buildLastSessionHighlightStrings(user),
      lastSessionCoachNotes: lastLog
        ? { deloadFeedback: lastLog.deloadFeedback || [], recoveryHint: lastLog.recoveryHint || '' }
        : null,
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ success: false, error: 'Server error' });
  }
});

// ─── POST /workout/log ────────────────────────────────────────────────────────

api.post('/workout/log', async (req, res) => {
  try {
    const user = await getSingletonUser();
    if (!user || !user.routine || !user.routine.length) {
      return res.status(400).json({ success: false, error: 'No plan found. Run setup first.' });
    }

    const { dayName, exercises, grindThisSession } = req.body || {};
    if (!dayName || !Array.isArray(exercises) || !exercises.length) {
      return res.status(400).json({ success: false, error: 'Invalid workout payload' });
    }

    const grindSession = !!grindThisSession;
    const t = todayKey();
    const prevDate = user.lastWorkoutDate || '';
    const lastSnap = Array.isArray(user.lastWorkout)
      ? user.lastWorkout.map((e) => ({
        id: e.id,
        name: e.name,
        muscleGroup: e.muscleGroup,
        repRange: e.repRange,
        targetWeight: e.targetWeight,
        targetSets: e.targetSets,
        sets: (e.sets || []).map((s) => ({
          weight: Number(s.weight) || 0,
          reps: Number(s.reps) || 0,
          completed: !!s.completed,
        })),
      }))
      : [];

    const normalized = exercises.map((ex) => {
      const top = hitsTopRepRangeFromPayload(ex);
      return {
        id: ex.id,
        name: ex.name,
        muscleGroup: ex.muscleGroup || '',
        repRange: ex.repRange || [8, 12],
        targetWeight: ex.targetWeight || 0,
        targetSets: ex.targetSets || 3,
        sets: (ex.sets || []).map((s) => ({
          weight: Number(s.weight) || 0,
          reps: Number(s.reps) || 0,
          completed: !!s.completed,
        })),
        effort: top && ex.effort ? normalizeEffort(ex.effort) : '',
        grind: !!(top && grindSession),
      };
    });

    const improvements = [...computeImprovements(lastSnap, exercises), ...computeStrengthPeaks(user, normalized)];
    const improvementLines = improvements.map(formatSummaryLine).filter(Boolean);

    const deloadResult = updatePoorStreaksAndMaybeDeload(user, lastSnap, normalized);
    const hadDeload = (deloadResult.deloads || []).length > 0;
    const dropAny = sessionHasAnyDrop(lastSnap, normalized);
    const recoveryHint = dropAny && !hadDeload ? '⚠️ Performance slightly down today — focus on recovery.' : null;
    const deloadFeedback = (deloadResult.deloads || []).map(
      (d) => `⚠️ Recovery applied for ${d.exerciseName}. We've reduced load to help you bounce back stronger.`
    );

    user.markModified('routine');
    user.markModified('exercisePoorStreaks');

    // Streak logic
    let newStreak = user.streak || 0;
    if (!prevDate) {
      newStreak = 1;
    } else if (prevDate === t) {
      newStreak = Math.max(1, user.streak || 1);
    } else {
      const diff = daysBetween(prevDate, t);
      if (diff === 1) newStreak = (user.streak || 0) + 1;
      else if (diff > 1) newStreak = 1;
      else newStreak = Math.max(1, user.streak || 1);
    }

    user.lastWorkout = normalized;
    user.lastWorkoutDate = t;
    user.completedToday = true;
    user.streak = newStreak;
    user.bestStreak = Math.max(Number(user.bestStreak) || 0, newStreak);
    user.currentDayIndex = (user.currentDayIndex + 1) % user.routine.length;

    user.workoutLogs.push({
      date: new Date(),
      dayName,
      exercises: normalized,
      improvementLines,
      deloadFeedback,
      recoveryHint: recoveryHint || '',
    });

    // FIX 2: cap log array to prevent unbounded document growth
    if (user.workoutLogs.length > MAX_WORKOUT_LOGS) {
      user.workoutLogs = user.workoutLogs.slice(-MAX_WORKOUT_LOGS);
    }
    user.markModified('workoutLogs');

    // FIX 1: applyWeeklyProgression removed — maybeAdvanceWeeklyProgression
    // in GET /workout/today is the single progression system.

    console.log('[EVENT] workout_completed');
    await user.save();

    res.json({
      success: true,
      improvements,
      streak: newStreak,
      bestStreak: user.bestStreak || newStreak,
      deloadFeedback,
      recoveryHint,
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ success: false, error: 'Could not save workout' });
  }
});

// ─── POST /nutrition/quick ────────────────────────────────────────────────────

api.post('/nutrition/quick', async (req, res) => {
  try {
    const user = await getSingletonUser();
    if (!user) return res.status(400).json({ success: false, error: 'No profile' });
    resetNutritionIfNewDay(user);
    const add = Number(req.body?.addProteinGrams);
    if (Number.isFinite(add) && add !== 0) {
      user.proteinGramsToday = Math.max(0, (user.proteinGramsToday || 0) + Math.round(add));
    }
    if (typeof req.body?.dietOnTrack === 'boolean') {
      user.dietOnTrackToday = req.body.dietOnTrack;
    }
    await user.save();
    res.json({ success: true, nutrition: buildNutritionPayload(user) });
  } catch (e) {
    console.error(e);
    res.status(500).json({ success: false, error: 'Server error' });
  }
});

// ─── GET /progress/summary ────────────────────────────────────────────────────

api.get('/progress/summary', async (req, res) => {
  try {
    const user = await getSingletonUser();
    if (!user) return res.status(404).json({ success: false, needsSetup: true, error: 'No user profile' });
    const logs = user.workoutLogs || [];
    const weeklyCompletionRate = calcWeeklyCompletionRate(logs, user.daysPerWeek);
    const last7Days = buildLast7Days(logs);
    const totalWorkouts = uniqueWorkoutDays(logs).size;
    res.json({
      success: true,
      streak: user.streak || 0,
      bestStreak: user.bestStreak || 0,
      totalWorkouts,
      weeklyCompletionRate,
      last7Days,
      strengthProgress: buildStrengthProgress(logs),
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ success: false, error: 'Server error' });
  }
});

// ─── GET /progress ────────────────────────────────────────────────────────────

api.get('/progress', async (req, res) => {
  try {
    const user = await getSingletonUser();
    if (!user) return res.json({ success: true, data: {}, totalSessions: 0 });
    const data = buildProgressSummary(user.workoutLogs);
    const totalSessions = (user.workoutLogs || []).length;
    res.json({ success: true, data, totalSessions });
  } catch (e) {
    console.error(e);
    res.status(500).json({ success: false, error: 'Server error' });
  }
});

// ─── DELETE /user/reset ───────────────────────────────────────────────────────

api.delete('/user/reset', async (_req, res) => {
  try {
    await User.deleteMany({});
    res.json({ success: true });
  } catch (e) {
    console.error(e);
    res.status(500).json({ success: false, error: 'Reset failed' });
  }
});

app.use('/api', api);

mongoose.connect(MONGODB_URI)
  .then(() => {
    app.listen(PORT, () => {
      console.log('MongoDB connected');
      console.log(`Backend on http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error('MongoDB connection error:', err);
    process.exit(1);
  });
app.delete('/api/user/reset', async (req, res) => {
  try {
    await User.deleteMany({}); // or deleteOne if single user
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false });
  }
});