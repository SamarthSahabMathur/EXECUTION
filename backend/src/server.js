/**
 * server.js — Extended & Fixed
 *
 * FIXES:
 *   F1: Single progression system (maybeAdvanceWeeklyProgression only)
 *   F2: 90-log rolling cap on workoutLogs
 *   F3: restGuidanceFromExercise used in mergePrevious for compound vs isolation
 *
 * NEW FEATURES:
 *   N1: targetCalories calculated at setup and stored on User
 *   N2: Calorie reset on new day (alongside protein reset)
 *   N3: POST /api/nutrition/calories — log daily calorie intake
 *   N4: POST /api/body-weight/log — weekly body weight entry
 *   N5: GET  /api/body-weight/trend — trend + calorie adaptation signal
 *   N6: GET  /api/user/profile — full profile payload
 *   N7: GET  /api/rewards — trophies + stars
 *   N8: Trophy awarding in POST /workout/log (First, Streak, PR, Perfect Week)
 */

require('dotenv').config();
const express   = require('express');
const cors      = require('cors');
const mongoose  = require('mongoose');

const User = require('./models/User');
const { generateRoutine } = require('./workoutEngine');
const { 
  initState, 
  getSafeState, 
  applyWorkout, 
  recover, 
  getReadiness,
  smoothRPE 
} = require('./fatigueEngine');

const { maybeAdvanceWeeklyProgression, isoWeekKeyUTC } = require('./weeklyProgression');
const {
  restGuidanceFromExercise,
  restGuidanceFromRepRange,
  normalizeEffort,
  updatePoorStreaksAndMaybeDeload,
  sessionHasAnyDrop,
  computeStrengthPeaks,
  resetNutritionIfNewDay,
  buildNutritionPayload,
  proteinTargetGrams,
  adjustWeight,
  shouldDeload,
  getEquilibriumState,
} = require('./coachLogic');

// --- Intelligence Engines (MPC-Lite) ---
const { repairAthleteState, handleQuarantineRecovery } = require('./utils/fatigueRepair');
const { resolveAction } = require('./utils/controllerEngine');
const { generateAthleteAnalytics } = require('./utils/analyticsEngine');


const PORT        = process.env.PORT        || 5000;
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/execution';

const MAX_WORKOUT_LOGS = 90;
const MAX_BODY_WEIGHT_ENTRIES = 52; // 1 year weekly

const { simulateCoach } = require('./controllers/debugController');

const helmet      = require('helmet');
const compression = require('compression');
const rateLimit   = require('express-rate-limit');
const morgan      = require('morgan');
const { randomUUID } = require('node:crypto');
const crypto      = require('node:crypto');

const app = express();

const APP_VERSION = '1.0.0';

// ── 0. GLOBAL MIDDLEWARE (Security & Preflight) ───────────────────────────
app.set('trust proxy', 1); // Mandatory for Render/Cloudflare
app.use(cors({ origin: '*', methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'], allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'] }));
app.use(express.json());

const api = express.Router();
app.use('/api', api);

// ── 1. TRACEABILITY & METRICS ───────────────────────────────────────────────
let totalRequests = 0;
let debugEnabled = process.env.DEBUG_ENABLED === 'true';

app.use((req, res, next) => {
  req.id = randomUUID();
  totalRequests++;
  res.setHeader('X-Request-Id', req.id);
  res.setHeader('X-App-Version', APP_VERSION);
  next();
});

// ── 2. OBSERVABILITY (MORGAN) ───────────────────────────────────────────────
morgan.token('id', (req) => req.id);
morgan.token('res-size', (req, res) => res.getHeader('Content-Length'));

app.use(morgan(':id :method :url :status :res-size :response-time ms', {
  skip: (req) => req.path === '/health' || req.path === '/metrics'
}));

// Slow Request Detector
app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    const duration = Date.now() - start;
    if (duration > 3000) {
      console.warn({ type: 'SLOW_REQUEST', path: req.path, duration, id: req.id });
    }
  });
  next();
});

// ── 3. PERFORMANCE & LOGS ───────────────────────────────────────────────
app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginEmbedderPolicy: false
}));

app.use(compression({ threshold: 1024 }));

// ── 4. DEFENSIVE RATE LIMITING ──────────────────────────────────────────────
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false
  // Removed custom keyGenerator to let ERL handle IPv6 correctly via trust proxy
});

const debugLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: { message: "Too many debug requests. Try later." },
  standardHeaders: true,
  legacyHeaders: false
});

// Target dynamic API routes only for no-store
app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

// Apply limiters
app.use('/api/', apiLimiter);
app.use('/api/debug/', debugLimiter);

// ── 5. DEBUG GUARD (TIMING SAFE) ───────────────────────────────────────────
app.use('/api/debug', (req, res, next) => {
  if (!debugEnabled) return res.status(503).json({ message: "Debug temporarily disabled" });
  
  const provided = req.headers['x-debug-key'] || "";
  const expected = process.env.DEBUG_KEY || "";
  
  // High reliability guard for Simulation logic
  if (process.memoryUsage().heapUsed > 450 * 1024 * 1024) {
     console.error("Memory threshold exceeded - Blocking Simulation");
     return res.status(503).json({ error: "Server pressure: Simulation blocked" });
  }

  if (provided.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(provided), Buffer.from(expected))) {
    return res.status(403).end();
  }
  next();
});

// Standard endpoints fixed below in api router

// Serving Coach Dashboard Static Files
app.use('/debug/static', express.static(__dirname + '/static'));

// Phase 6 Diagnostic Routes
api.get('/debug/simulate/:mode', simulateCoach);

const { analyzePlateau } = require('./coachEngine');

// Phase 7 Strategy Routes (User-Facing)
api.get('/coach/status', async (req, res) => {
  try {
    const user = await User.findOne({}); // Singleton pattern for now
    if (!user) return res.status(404).json({ success: false, error: 'User not found' });

    const state = getSafeState(user);
    const logs = user.workoutLogs || [];
    
    // Map workout logs into the history format expected by coachEngine
    const history = logs.map((l, i) => ({
      day: i,
      performance: l.exercises?.[0]?.sets?.[0]?.reps || 0, // Fallback to first exercise reps for trend
      sysFatigue: l.systemicFatigue || 0,
      fitness: l.recoveryHint || 0, // Mock usage
      isWorkout: true
    }));

    // Trigger analysis
    const analysis = analyzePlateau(state, history);
    
    // Curate trend data for mobile (Last 14 workout sessions)
    const trendData = history.slice(-14).map(h => ({
      day: h.day,
      perf: h.performance,
      fatigue: h.sysFatigue
    }));

    res.json({
      success: true,
      status: analysis.recommendation || 'maintain',
      plateau: analysis.plateau,
      reason: analysis.reason,
      trendData,
      activeStrategy: state.pushPhase?.active ? 'push' : (state.isDeloading ? 'deload' : 'standard')
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ success: false, error: e.message });
  }
});

api.post('/coach/commit', async (req, res) => {
  try {
    const { strategy } = req.body; // 'push' | 'deload'
    const user = await User.findOne({});
    if (!user) return res.status(404).json({ success: false, error: 'User not found' });

    const state = getSafeState(user);
    
    if (strategy === 'push') {
       state.pushPhase = { active: true, day: 0, calendarStart: Date.now(), type: 'manual' };
    } else if (strategy === 'deload') {
       state.isDeloading = true;
       state.deloadDaysRemaining = 7;
    }

    user.fatigueState = state;
    user.markModified('fatigueState');
    await user.save();

    res.json({ success: true, strategy });
  } catch (e) {
     res.status(500).json({ success: false, error: e.message });
  }
});

// ── 8. BIO-LOGISTICS & READINESS (Elite Phase 18) ───────────────────────────

api.post('/fatigue/bio-feedback', async (req, res) => {
  try {
    const { soreness, sleep, stress } = req.body;
    const user = await getSingletonUser();
    if (!user) return res.status(404).json({ error: 'User not found' });

    const { applyBioFeedback } = require('./fatigueEngine');
    const newState = applyBioFeedback(user.fatigueState, { soreness, sleep, stress });
    
    // Track date of update to prevent multiple popups
    newState.lastBioUpdateDate = new Date().toISOString().slice(0,10);
    
    user.fatigueState = newState;
    user.markModified('fatigueState');
    await user.save();

    res.json({ 
      success: true, 
      readiness: getReadiness(user.fatigueState),
      label: require('./fatigueEngine').getReadinessLabel(user.fatigueState)
    });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

api.get('/workout/substitute/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const user = await getSingletonUser();
    if (!user) return res.status(404).json({ error: 'User not found' });

    const { getSubstitute } = require('./workoutEngine');
    const sub = getSubstitute(id, user.equipment, user.fatigueState, user.experienceLevel);
    
    res.json({ success: true, substitute: sub });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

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
  let repSum = 0, maxW = 0;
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
  const done   = last7.filter((d) => d.completed).length;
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

function mergePrevious(dayExercises, workoutLogs, plateauWarnings = new Set()) {
  return dayExercises.map((e) => ({
    id:             e.id,
    name:           e.name,
    muscleGroup:    e.muscleGroup,
    isCompound:     !!e.isCompound,
    repRange:       e.repRange,
    targetWeight:   e.targetWeight,
    targetSets:     e.targetSets,
    previous:       lastSetsForExerciseFromLogs(workoutLogs, e.id),
    restGuidance:   restGuidanceFromExercise(e) || restGuidanceFromRepRange(e.repRange || [8, 12]),
    plateauWarning: plateauWarnings.has(e.id),
  }));
}

function hitsTopRepRangeFromPayload(ex) {
  const rr   = Array.isArray(ex.repRange) ? ex.repRange : [8, 12];
  const maxR = Math.max(Number(rr[0]) || 0, Number(rr[1]) || 0);
  return (ex.sets || []).some((s) => s.completed && (Number(s.reps) || 0) >= maxR);
}

function buildLastSessionHighlightStrings(user) {
  const logs = user.workoutLogs || [];
  if (logs.length < 2) return [];
  const prior = logs[logs.length - 2].exercises || [];
  const last  = logs[logs.length - 1].exercises || [];
  const imp   = computeImprovements(prior, last);
  const peaks = computeStrengthPeaks({ workoutLogs: logs.slice(0, -1) }, last);
  const out   = [];
  for (const r of imp) {
    if (r.type === 'reps')   out.push(`🔥 +${r.delta} reps on ${r.exerciseName}`);
    if (r.type === 'weight') out.push(`💪 +${r.delta} kg on ${r.exerciseName}`);
  }
  for (const r of peaks) {
    if (r.type === 'peak') out.push(`⭐ New strength peak on ${r.exerciseName}`);
  }
  return out.slice(0, 8);
}

function formatSummaryLine(r) {
  if (r.type === 'reps')   return `🔥 +${r.delta} reps on ${r.exerciseName}`;
  if (r.type === 'weight') return `💪 +${r.delta} kg on ${r.exerciseName}`;
  if (r.type === 'peak')   return `⭐ New strength peak · ${r.exerciseName}`;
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
      const avgReps   = done.reduce((s, x) => s + (Number(x.reps)   || 0), 0) / done.length;
      if (!byName[ex.name]) byName[ex.name] = [];
      byName[ex.name].push({
        date:      date.toISOString(),
        avgWeight: Math.round(avgWeight * 10) / 10,
        avgReps:   Math.round(avgReps   * 10) / 10,
      });
    }
  }
  return byName;
}

// ── Plateau Detection ───────────────────────────────────────────────────────────

/**
 * Returns a Set of exercise IDs that have plateaued.
 * Plateau = same max weight for the last 3 logged sessions of that exercise.
 */
function computePlateauWarnings(workoutLogs, exercises) {
  const warnings = new Set();
  for (const ex of exercises) {
    const weights = [];
    for (let i = (workoutLogs || []).length - 1; i >= 0 && weights.length < 3; i--) {
      const found = (workoutLogs[i].exercises || []).find((e) => e.id === ex.id);
      if (!found) continue;
      const done = (found.sets || []).filter((s) => s.completed && Number(s.weight) > 0);
      if (!done.length) continue;
      const maxW = Math.max(...done.map((s) => Number(s.weight)));
      weights.push(maxW);
    }
    if (weights.length >= 3 && weights[0] === weights[1] && weights[1] === weights[2] && weights[0] > 0) {
      warnings.add(ex.id);
    }
  }
  return warnings;
}

// ── Calorie Engine ─────────────────────────────────────────────────────────────

/**
 * Computes target daily calories using Mifflin-St Jeor BMR + TDEE adjustment.
 * Matches spec: Fat Loss → TDEE -300 to -500 (we use -400 midpoint),
 *               Maintain → TDEE, Bulk → TDEE +300.
 */
function calculateTargetCalories(user) {
  const { weight, height, age, gender, activityLevel, goal } = user;
  const w = Number(weight) || 70;
  const h = Number(height) || 170;
  const a = Number(age) || 25;

  let bmr;
  if (String(gender || '').toLowerCase() !== 'female') {
    bmr = 10 * w + 6.25 * h - 5 * a + 5;
  } else {
    bmr = 10 * w + 6.25 * h - 5 * a - 161;
  }

  const actMap = {
    sedentary:  1.2,
    light:      1.375,
    moderate:   1.55,
    active:     1.725,
    veryactive: 1.9,
  };
  const tdee = bmr * (actMap[String(activityLevel || 'light').toLowerCase()] || 1.375);

  const g = String(goal || '').toLowerCase();
  if (g.includes('fat') || g.includes('loss')) return Math.round(tdee - 400);
  if (g.includes('bulk') || g.includes('muscle') || g.includes('gain')) return Math.round(tdee + 300);
  return Math.round(tdee);
}

// ── Trophy Engine ──────────────────────────────────────────────────────────────

const TROPHY_DEFS = [
  { id: 'first_blood',   name: '🩸 First Blood',    desc: 'Completed your very first workout'    },
  { id: 'iron_willed',   name: '🔥 Iron Willed',    desc: 'Maintained a 7-day training streak'  },
  { id: 'pr_crusher',    name: '💪 PR Crusher',     desc: 'Hit a new personal record'            },
  { id: 'flawless_week', name: '🏆 Flawless Week',  desc: 'Completed every planned workout this week' },
  { id: 'the_grind',     name: '⚙️ The Grind',      desc: 'Pushed through a tough, ugly session'},
];

function hasTrophy(user, id) {
  return (user.trophies || []).some((t) => t.id === id);
}

function awardTrophy(user, id) {
  if (hasTrophy(user, id)) return false;
  const def = TROPHY_DEFS.find((t) => t.id === id);
  if (!def) return false;
  user.trophies = user.trophies || [];
  user.trophies.push({ id: def.id, name: def.name, desc: def.desc, earnedAt: new Date() });
  user.totalStars = (user.totalStars || 0) + 5;
  return true;
}

function evaluateAndAwardTrophies(user, normalized, improvements, newStreak, weeklyRate, grindSession) {
  const awarded = [];

  // First workout ever
  if ((user.workoutLogs || []).length === 0 && !hasTrophy(user, 'first_blood')) {
    if (awardTrophy(user, 'first_blood')) awarded.push('first_blood');
  }
  // 7-day streak
  if (newStreak >= 7 && !hasTrophy(user, 'iron_willed')) {
    if (awardTrophy(user, 'iron_willed')) awarded.push('iron_willed');
  }
  // PR
  const hasPeak = improvements.some((r) => r.type === 'peak');
  if (hasPeak) {
    // PR trophy can be earned multiple times — track by not having it only on first
    // For simplicity: award once — if you want repeatable, change hasTrophy check
    if (awardTrophy(user, 'pr_crusher')) awarded.push('pr_crusher');
  }
  // Flawless week
  if (weeklyRate >= 100 && !hasTrophy(user, 'flawless_week')) {
    if (awardTrophy(user, 'flawless_week')) awarded.push('flawless_week');
  }
  // Grind session
  if (grindSession && !hasTrophy(user, 'the_grind')) {
    if (awardTrophy(user, 'the_grind')) awarded.push('the_grind');
  }

  return awarded;
}

// ── Body Weight Adaptation ─────────────────────────────────────────────────────

/**
 * Analyzes the last 2 body weight entries and adapts targetCalories.
 * Called in GET /api/body-weight/trend.
 *
 * Rules (per spec):
 *   Fat Loss goal:
 *     loss < 0.2 kg / week → reduce -150 kcal (too slow)
 *     loss > 0.8 kg / week → increase +150 kcal (too fast, risks muscle loss)
 *   Bulk goal:
 *     gain < 0.1 kg / week → increase +150 kcal (too slow)
 *     gain > 0.5 kg / week → reduce -100 kcal (too fast, excess fat)
 */
function analyzeWeightTrend(user) {
  const log  = (user.bodyWeightLog || []).slice(-2);
  const goal = String(user.goal || '').toLowerCase();

  if (log.length < 2) {
    return { status: 'insufficient_data', calAdjustment: 0, message: 'Log at least 2 weeks of body weight for adaptation.' };
  }

  const prev = Number(log[0].weight);
  const curr = Number(log[1].weight);
  const delta = curr - prev; // negative = weight loss, positive = gain
  // Assume weekly entries
  let calAdjustment = 0;
  let status = 'on_track';
  let message = 'Progress is on track. Keep it up! 🎯';

  if (goal.includes('fat') || goal.includes('loss')) {
    const weeklyLoss = -delta; // make positive
    if (weeklyLoss < 0.2) {
      calAdjustment = -150;
      status = 'too_slow';
      message = '📉 Fat loss is slower than expected. Reducing calories by 150 kcal.';
    } else if (weeklyLoss > 0.8) {
      calAdjustment = +150;
      status = 'too_fast';
      message = '⚠️ Losing weight too fast — muscle risk. Adding 150 kcal back.';
    }
  } else if (goal.includes('bulk') || goal.includes('muscle') || goal.includes('gain')) {
    if (delta < 0.1) {
      calAdjustment = +150;
      status = 'too_slow';
      message = '📈 Bulk is stalling. Adding 150 kcal to drive growth.';
    } else if (delta > 0.5) {
      calAdjustment = -100;
      status = 'too_fast';
      message = '⚠️ Gaining too fast — excess fat risk. Trimming 100 kcal.';
    }
  }

  return { status, calAdjustment, message, weeklyDelta: delta };
}

// ── Week Plan Builder ──────────────────────────────────────────────────────────
// Returns the full routine array with lightweight exercise previews.
// Piggybacked onto /workout/today response — zero extra API call.

function buildWeekPlan(user) {
  const routine  = user.routine || [];
  const todayIdx = user.currentDayIndex % Math.max(routine.length, 1);

  return routine.map((day, i) => {
    const dayName = day.dayName || `Day ${i + 1}`;
    // Prefer engine's isRest flag; fallback to inference for old routines
    const isRest  = !!day.isRest || !day.exercises || day.exercises.length === 0 ||
                    dayName.toLowerCase().includes('rest');

    const exercises = isRest ? [] : (day.exercises || []).map(ex => ({
      name:        String(ex.name        || '').slice(0, 60),
      isCompound:  !!ex.isCompound,
      targetSets:  Number(ex.targetSets) || 3,
      repRange:    Array.isArray(ex.repRange) ? ex.repRange.slice(0, 2) : [8, 12],
      muscleGroup: String(ex.muscleGroup || ''),
    }));

    const muscleGroups = [...new Set(exercises.map(e => e.muscleGroup).filter(Boolean))];

    return {
      dayIndex:      i,
      dayName,
      muscleGroups,
      exerciseCount: exercises.length,
      exercises,
      isToday:       i === todayIdx,
      isRest,
      reason:        day.reason || '',  // one-line coach explanation for this day
    };
  });
}

// ──────────────────────────────────────────────────────────────────────────────
// SINGLETON USER
// ──────────────────────────────────────────────────────────────────────────────

// Returns a full Mongoose document (supports .save() and .markModified())
async function getSingletonUser() {
  return User.findOne().sort({ createdAt: 1 });
}

// Read-only lean version — ~75% faster, ONLY for routes that never call .save()
async function getSingletonUserLean() {
  return User.findOne().sort({ createdAt: 1 }).lean();
}


// ── 6. PRODUCTION HEARTBEAT ───────────────────────────────────────────────
app.get('/health', (req, res) => {
  const dbStatus = mongoose.connection.readyState === 1 ? 'up' : 'down';
  res.status(200).json({ status: 'ok', db: dbStatus, timestamp: new Date().toISOString() });
});

app.get('/metrics', (req, res) => {
  res.json({ totalRequests, memory: process.memoryUsage().heapUsed });
});

// Existing API Routes below

// ─── POST /user/setup ─────────────────────────────────────────────────────────

api.post('/user/setup', async (req, res) => {
  try {
    const body         = req.body || {};
    // Engine now returns { days, splitType, finalDays, adjustments, generatedAt }
    const engineResult = generateRoutine(body);
    const routine      = engineResult.days; // flat DaySchema[] compatible with Mongoose
    const weekKey      = isoWeekKeyUTC(new Date());
    const targetCalories = calculateTargetCalories(body);

    let user = await getSingletonUser();
    const defaults = {
      ...body,
      profileComplete:           true,
      routine,
      routineMeta: {
        splitType:   engineResult.splitType,
        finalDays:   engineResult.finalDays,
        adjustments: engineResult.adjustments || [],
        generatedAt: engineResult.generatedAt,
        routineId:   engineResult.routineId,
      },
      fatigueState:              initState(),
      targetCalories,
      currentDayIndex:           0,
      streak:                    0,
      bestStreak:                0,
      lastWorkoutDate:           '',
      completedToday:            false,
      lastWorkout:               [],
      workoutLogs:               [],
      progressionPendingWeekKey: weekKey,
      exercisePoorStreaks:       [],
      proteinGramsToday:         0,
      nutritionDayKey:           '',
      dietOnTrackToday:          false,
      caloriesLoggedToday:       0,
      calorieDayKey:             '',
      bodyWeightLog:             [],
      trophies:                  [],
      totalStars:                0,
    };

    if (!user) {
      user = new User(defaults);
    } else {
      Object.assign(user, defaults);
    }

    await user.save();
    res.json({
      success:     true,
      splitType:   engineResult.splitType,
      finalDays:   engineResult.finalDays,
      adjustments: engineResult.adjustments || [],
    });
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

    // Single progression system
    const nowWeek = isoWeekKeyUTC(new Date());
    maybeAdvanceWeeklyProgression(user, nowWeek);
    user.markModified('routine');

    resetNutritionIfNewDay(user);
    const t = todayKey();
    user.completedToday = user.lastWorkoutDate === t;
    await user.save();

    const total   = user.routine.length;
    const idx     = user.currentDayIndex % total;
    const dayPlan = user.routine[idx];

    // Build exercises — rest days have none
    let exercises = [];
    if (!dayPlan.isRest && (dayPlan.exercises || []).length > 0) {
      const plateauWarnings = computePlateauWarnings(user.workoutLogs, dayPlan.exercises);
      exercises = mergePrevious(dayPlan.exercises, user.workoutLogs || [], plateauWarnings);
    }

    const weeklyRate = calcWeeklyCompletionRate(user.workoutLogs, user.daysPerWeek);
    const last7Days  = buildLast7Days(user.workoutLogs);
    const lastLog    = (user.workoutLogs || []).slice(-1)[0] || null;

    res.json({
      success:              true,
      data: {
        dayName:   dayPlan.dayName,
        exercises,
        isRest:    !!dayPlan.isRest,
        reason:    dayPlan.reason || '',
      },
      nutrition:            buildNutritionPayload(user),
      streak:               user.streak || 0,
      bestStreak:           user.bestStreak || 0,
      completedToday:       user.completedToday,
      lastWorkoutDate:      user.lastWorkoutDate || '',
      weeklyCompletionRate: weeklyRate,
      last7Days,
      lastSessionHighlights:  buildLastSessionHighlightStrings(user),
      lastSessionCoachNotes:  lastLog
        ? { deloadFeedback: lastLog.deloadFeedback || [], recoveryHint: lastLog.recoveryHint || '' }
        : null,
      totalStars:  user.totalStars || 0,
      trophyCount: (user.trophies || []).length,
      readiness:   getReadiness(getSafeState(user)),
      readinessDetails: {
          label: require('./fatigueEngine').getReadinessLabel(getSafeState(user)),
          blockWeek: user.fatigueState?.blockWeek || 1,
          needsBioIntake: (user.fatigueState?.lastBioUpdateDate !== todayKey()) && !user.completedToday
      },
      coachNarrative: require('./utils/narrativeEngine').generateDailyBriefing(
        user, 
        getSafeState(user), 
        getReadiness(getSafeState(user))
      ),
      // Pass routineId for cache validation
      routineId:   user.routineMeta?.routineId || '',
      weekPlan:    buildWeekPlan(user),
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

    const { dayName, exercises, grindThisSession, notes, rpeMap = {} } = req.body || {};
    if (!dayName || !Array.isArray(exercises) || !exercises.length) {
      return res.status(400).json({ success: false, error: 'Invalid workout payload' });
    }

    const grindSession = !!grindThisSession;
    const t       = todayKey();
    const prevDate = user.lastWorkoutDate || '';

    // 1. Data Sanitization & Normalization
    const lastSnap = Array.isArray(user.lastWorkout)
      ? user.lastWorkout.map((e) => ({
          id: e.id, name: e.name, muscleGroup: e.muscleGroup,
          isCompound: !!e.isCompound,
          repRange: e.repRange, targetWeight: e.targetWeight, targetSets: e.targetSets,
          sets: (e.sets || []).map((s) => ({
            weight: Number(s.weight) || 0,
            reps:   Number(s.reps)   || 0,
            completed: !!s.completed,
          })),
        }))
      : [];

    const normalized = exercises.map((ex) => {
      return {
        id:           String(ex.id   || '').slice(0, 60),
        name:         String(ex.name || 'Unknown').slice(0, 80),
        muscleGroup:  String(ex.muscleGroup || '').slice(0, 40),
        isCompound:   !!ex.isCompound,
        repRange:     Array.isArray(ex.repRange) ? ex.repRange.slice(0, 2).map(Number) : [8, 12],
        targetWeight: Math.min(500, Math.max(0, Number(ex.targetWeight) || 0)),
        targetSets:   Math.min(10,  Math.max(1, Number(ex.targetSets)   || 3)),
        sets: (ex.sets || []).slice(0, 10).map((s) => ({
          weight:    Math.min(300, Math.max(0, Number(s.weight) || 0)),
          reps:      Math.min(100, Math.max(1, Number(s.reps)  || 1)),
          completed: !!s.completed,
        })),
        effort: ex.effort ? normalizeEffort(ex.effort) : '',
        grind:  !!grindSession,
      };
    });

    // 2. Adaptive Fatigue Update
    let state = getSafeState(user);
    state = applyWorkout(state, normalized, rpeMap);
    
    // 3. RPE Weight Adjustment (Smoothed & Capped)
    const currentRpeValues = Object.values(rpeMap).map(Number).filter((v) => !isNaN(v));
    const currentAvgRPE    = currentRpeValues.length ? currentRpeValues.reduce((a, b) => a + b, 0) / currentRpeValues.length : 7;
    
    // Smooth against previous log's average if available
    const lastLog = (user.workoutLogs || []).slice(-1)[0];
    const prevAvgRPE = lastLog?.avgRPE || 7;
    const smoothedRPE = smoothRPE(prevAvgRPE, currentAvgRPE);

    for (const day of user.routine || []) {
      for (const ex of day.exercises || []) {
        if (exercises.some(e => e.id === ex.id)) {
          // Calculate recent increases for this specific exercise
          let recentIncreases = 0;
          const relevantLogs = (user.workoutLogs || []).filter(l => (l.exercises || []).some(le => le.id === ex.id)).slice(-3);
          
          let lastW = ex.targetWeight;
          for (let i = relevantLogs.length - 1; i >= 0; i--) {
            const logEx = relevantLogs[i].exercises.find(le => le.id === ex.id);
            if (logEx && logEx.targetWeight < lastW) {
              recentIncreases++;
              lastW = logEx.targetWeight;
            } else {
              break;
            }
          }

          ex.targetWeight = adjustWeight(ex.targetWeight, smoothedRPE, recentIncreases);
        }
      }
    }

    state = recover(state);
    const deloadTriggered = shouldDeload(state);
    
    // 4. Improvements & Feedback
    const improvements    = [...computeImprovements(lastSnap, exercises), ...computeStrengthPeaks(user, normalized)];
    const improvementLines = improvements.map(formatSummaryLine).filter(Boolean);

    const deloadResult   = updatePoorStreaksAndMaybeDeload(user, lastSnap, normalized);
    const hadDeload      = (deloadResult.deloads || []).length > 0 || deloadTriggered;
    const dropAny        = sessionHasAnyDrop(lastSnap, normalized);
    const recoveryHint   = deloadTriggered ? '🔴 CNS Exhaustion detected. Shifting future workouts to rest.' : (dropAny && !hadDeload ? '⚠️ Performance slightly down — focus on recovery.' : null);
    
    const deloadFeedback = (deloadResult.deloads || []).map(
      (d) => `⚠️ Recovery applied for ${d.exerciseName}. Load reduced.`
    );
    if (deloadTriggered) deloadFeedback.push('⚠️ Automatic Deload Triggered: Volume reduced to protect CNS.');

    // 5. User History & Streaks
    let newStreak = user.streak || 0;
    if (!prevDate) newStreak = 1;
    else if (prevDate === t) newStreak = Math.max(1, user.streak || 1);
    else {
      const diff = daysBetween(prevDate, t);
      if (diff === 1) newStreak = (user.streak || 0) + 1;
      else if (diff > 1) newStreak = 1;
      else newStreak = Math.max(1, user.streak || 1);
    }

    user.lastWorkout    = normalized;
    user.lastWorkoutDate = t;
    user.completedToday  = true;
    user.streak          = newStreak;
    user.bestStreak      = Math.max(Number(user.bestStreak) || 0, newStreak);
    user.currentDayIndex = (user.currentDayIndex + 1) % user.routine.length;

    // 6. Adaptive Re-Generation
    const engineResult = generateRoutine(user); 
    user.routine = engineResult.days;
    user.fatigueState = state;
    user.routineMeta = {
      ...user.routineMeta,
      splitType: engineResult.splitType,
      generatedAt: new Date(),
      routineId: engineResult.routineId,
    };

    // 7. Rewards & Stats
    user.totalStars = (user.totalStars || 0) + 1;
    if (improvements.some((r) => r.type === 'peak')) user.totalStars += 2;

    user.workoutLogs.push({
      date: new Date(), dayName, exercises: normalized,
      improvementLines, deloadFeedback, recoveryHint: recoveryHint || '',
      notes: typeof notes === 'string' ? notes.slice(0, 500) : '',
    });

    if (user.workoutLogs.length > MAX_WORKOUT_LOGS) user.workoutLogs = user.workoutLogs.slice(-MAX_WORKOUT_LOGS);

    const weeklyRate = calcWeeklyCompletionRate(user.workoutLogs, user.daysPerWeek);
    const newTrophies = evaluateAndAwardTrophies(user, normalized, improvements, newStreak, weeklyRate, grindSession);

    user.markModified('routine');
    user.markModified('fatigueState');
    user.markModified('workoutLogs');
    user.markModified('trophies');

    await user.save();

    res.json({
      success:       true,
      improvements,
      improvementLines,
      streak:        newStreak,
      bestStreak:    user.bestStreak || newStreak,
      deloadFeedback,
      recoveryHint,
      newTrophies,
      totalStars:    user.totalStars,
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

// ─── POST /nutrition/calories — N3 ───────────────────────────────────────────

api.post('/nutrition/calories', async (req, res) => {
  try {
    const user = await getSingletonUser();
    if (!user) return res.status(400).json({ success: false, error: 'No profile' });
    resetNutritionIfNewDay(user);
    const add   = Number(req.body?.addCalories);
    const label = String(req.body?.label || '');
    if (Number.isFinite(add) && add !== 0) {
      user.caloriesLoggedToday = Math.max(0, (user.caloriesLoggedToday || 0) + Math.round(add));
      if (add > 0 && label) {
        user.calorieHistory = user.calorieHistory || [];
        user.calorieHistory.push({ date: todayKey(), amount: Math.round(add), label });
        if (user.calorieHistory.length > 200) {
          user.calorieHistory = user.calorieHistory.slice(-200);
        }
        user.markModified('calorieHistory');
      }
    }
    await user.save();
    res.json({ success: true, nutrition: buildNutritionPayload(user) });
  } catch (e) {
    console.error(e);
    res.status(500).json({ success: false, error: 'Server error' });
  }
});

// ─── POST /body-weight/log — N4 ──────────────────────────────────────────────

api.post('/body-weight/log', async (req, res) => {
  try {
    const user = await getSingletonUser();
    if (!user) return res.status(400).json({ success: false, error: 'No profile' });

    const weight = Number(req.body?.weight);
    if (!Number.isFinite(weight) || weight <= 0) {
      return res.status(400).json({ success: false, error: 'Valid weight required' });
    }

    const date = todayKey();
    user.bodyWeightLog = user.bodyWeightLog || [];

    // Upsert today's entry
    const existing = user.bodyWeightLog.findIndex((e) => e.date === date);
    if (existing >= 0) {
      user.bodyWeightLog[existing].weight = weight;
    } else {
      user.bodyWeightLog.push({ date, weight });
    }

    // Rolling cap
    if (user.bodyWeightLog.length > MAX_BODY_WEIGHT_ENTRIES) {
      user.bodyWeightLog = user.bodyWeightLog.slice(-MAX_BODY_WEIGHT_ENTRIES);
    }
    user.markModified('bodyWeightLog');

    // Also update user's current weight
    user.weight = weight;

    await user.save();
    res.json({ success: true, bodyWeightLog: user.bodyWeightLog.slice(-8) });
  } catch (e) {
    console.error(e);
    res.status(500).json({ success: false, error: 'Server error' });
  }
});

// ─── GET /body-weight/trend — N5 (with calorie adaptation) ───────────────────

api.get('/body-weight/trend', async (req, res) => {
  try {
    const user = await getSingletonUser();
    if (!user) return res.status(404).json({ success: false, error: 'No profile' });

    const trend = analyzeWeightTrend(user);

    // Apply calorie adjustment if needed
    if (trend.calAdjustment !== 0) {
      user.targetCalories = Math.max(1000, (user.targetCalories || 0) + trend.calAdjustment);
      await user.save();
    }

    res.json({
      success:        true,
      bodyWeightLog:  (user.bodyWeightLog || []).slice(-12),
      trend,
      targetCalories: user.targetCalories || 0,
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ success: false, error: 'Server error' });
  }
});

// ─── GET /user/profile — N6 ───────────────────────────────────────────────────

api.get('/user/profile', async (req, res) => {
  try {
    const user = await getSingletonUser();
    if (!user) return res.status(404).json({ success: false, needsSetup: true });

    resetNutritionIfNewDay(user);
    await user.save();

    res.json({
      success: true,
      profile: {
        name:            user.name || '',
        age:             user.age,
        weight:          user.weight,
        targetWeight:    user.targetWeight,
        height:          user.height,
        gender:          user.gender,
        goal:            user.goal,
        experienceLevel: user.experienceLevel,
        daysPerWeek:     user.daysPerWeek,
        equipment:       user.equipment,
        trainingFocus:   user.trainingFocus,
        activityLevel:   user.activityLevel,
      },
      nutrition:    buildNutritionPayload(user),
      streak:       user.streak || 0,
      bestStreak:   user.bestStreak || 0,
      totalStars:   user.totalStars || 0,
      trophies:     user.trophies || [],
      bodyWeightLog: (user.bodyWeightLog || []).slice(-12),
      totalWorkouts: uniqueWorkoutDays(user.workoutLogs).size,
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ success: false, error: 'Server error' });
  }
});

// ─── PATCH /user/profile — edit profile fields ────────────────────────────────

api.patch('/user/profile', async (req, res) => {
  try {
    const user = await getSingletonUser();
    if (!user) return res.status(404).json({ success: false, error: 'No profile' });

    const allowed = ['name','weight','targetWeight','height','age','gender',
                     'goal','experienceLevel','daysPerWeek','equipment',
                     'trainingFocus','activityLevel'];
    
    // Track if we need to re-generate the routine
    const coreFields = ['goal', 'experienceLevel', 'daysPerWeek', 'trainingFocus'];
    let needsNewRoutine = false;
    
    for (const key of allowed) {
      if (req.body[key] !== undefined) {
        if (coreFields.includes(key) && String(user[key]) !== String(req.body[key])) {
          needsNewRoutine = true;
        }
        user[key] = req.body[key];
      }
    }

    // Recalculate calories + protein target whenever nutrition-relevant fields change
    user.targetCalories = calculateTargetCalories(user);
    resetNutritionIfNewDay(user);

    // 🏆 INTELLIGENCE: Auto-regenerate plan if core parameters changed
    if (needsNewRoutine) {
      const engineResult = generateRoutine(user);
      user.routine     = engineResult.days;
      user.routineMeta = {
        splitType:   engineResult.splitType,
        finalDays:   engineResult.finalDays,
        adjustments: engineResult.adjustments || [],
        generatedAt: engineResult.generatedAt,
        routineId:   engineResult.routineId,
      };
      user.currentDayIndex = 0; // Start the new plan from Day 1
    }

    await user.save();

    res.json({
      success: true,
      nutrition: buildNutritionPayload(user),
      targetCalories: user.targetCalories,
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ success: false, error: 'Update failed' });
  }
});


// ─── GET /rewards — N7 ────────────────────────────────────────────────────────

api.get('/rewards', async (req, res) => {
  try {
    const user = await getSingletonUser();
    if (!user) return res.status(404).json({ success: false, error: 'No profile' });
    res.json({
      success:    true,
      trophies:   user.trophies || [],
      totalStars: user.totalStars || 0,
      allTrophies: TROPHY_DEFS,
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ success: false, error: 'Server error' });
  }
});

// ─── GET /progress/summary ────────────────────────────────────────────────────

api.get('/progress/summary', async (req, res) => {
  try {
    const u = await getSingletonUser();
    if (!u) return res.status(404).json({ success: false, needsSetup: true, error: 'No user profile' });
    const logs           = u.workoutLogs || [];
    const weeklyCompletionRate = calcWeeklyCompletionRate(logs, u.daysPerWeek);
    const last7 = buildLast7Days(logs);
    const totalVolumeTons = u.cachedStats?.totalVolumeTons || 0;
    res.json({
      success:              true,
      streak:               u.streak || 0,
      bestStreak:           u.bestStreak || 0,
      totalWorkouts:        u.workoutLogs?.length || 0,
      weeklyCompletionRate,
      last7Days:            last7,
      strengthProgress:     buildStrengthProgress(u),
      totalStars:           u.totalStars || 0,
      trophyCount:          u.trophyCount || 0,
      totalVolumeTons,
      analytics:            require('./utils/analyticsEngine').generateAthleteAnalytics(u)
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
    const data          = buildProgressSummary(user.workoutLogs);
    const totalSessions = (user.workoutLogs || []).length;
    res.json({ success: true, data, totalSessions });
  } catch (e) {
    console.error(e);
    res.status(500).json({ success: false, error: 'Server error' });
  }
});

// ─── GET /health — keepalive ping (prevents Render 60s cold start surprise) ──

// Health check at bottom

// ─── GET /progress/summary — ProgressScreen data ─────────────────────────────

api.get('/progress/summary', async (req, res) => {
  console.log(`[SYS] HIT /progress/summary - CID: ${req.id}`);
  try {
    const user = await getSingletonUser();
    if (!user) {
       console.warn(`[API] Summary Error: User not found`);
       return res.status(404).json({ success: false, needsSetup: true });
    }

    const logs = user.workoutLogs || [];
    console.log(`[API] Processing summary for user: ${user._id} | Logs: ${logs.length}`);

    // Strength progress: compare last 2 sessions for each exercise
    const strengthMap = {};
    for (const log of logs.slice(-10)) {
      for (const ex of (log.exercises || [])) {
        const done = (ex.sets || []).filter((s) => s.completed && Number(s.weight) > 0);
        if (!done.length) continue;
        const maxW = Math.max(...done.map((s) => Number(s.weight)));
        if (!strengthMap[ex.name]) strengthMap[ex.name] = [];
        strengthMap[ex.name].push(maxW);
      }
    }

    const strengthProgress = Object.entries(strengthMap)
      .filter(([, vals]) => vals.length >= 2)
      .map(([exercise, vals]) => {
        const delta = vals[vals.length - 1] - vals[0];
        const arrow = delta > 0 ? `+${delta} kg ↑` : delta < 0 ? `${delta} kg ↓` : '→ Steady';
        return { exercise, change: arrow };
      })
      .slice(0, 8);

    // Last 7 days completion dots
    const last7Days = buildLast7Days(logs);

    // Weekly completion
    const weeklyCompletionRate = calcWeeklyCompletionRate(logs, user.daysPerWeek);

    // Prefer precomputed (O(1)). Fallback: count from logs for existing users.
    const totalWorkouts = user.cachedStats?.totalWorkouts
      || uniqueWorkoutDays(logs).size;
    const totalVolumeTons = user.cachedStats?.totalVolumeTons || 0;

    // --- Intelligence Guard (Failsafe) ---
    let analytics = { ok: false, degraded: true, score: 90 };
    let controlResult = { action: 'HOLD', reason: 'Intelligence engine recalibrating.' };

    try {
        // Layer 1: Repair corrupted metrics before estimation
        const corruptionRepaired = repairAthleteState(user);
        
        // Layer 2: Estimate State (Estimator)
        analytics = generateAthleteAnalytics(user.toObject());
        
        // Layer 1.5: Handle Quarantine Recovery
        handleQuarantineRecovery(user, analytics);

        // Layer 3: Resolve Control Action (Controller)
        controlResult = resolveAction(analytics, user.fatigueState || {}, logs);

        // PERSISTENCE: Save if state shifted
        if (corruptionRepaired || user.isModified('fatigueState')) {
            await user.save();
        }
    } catch (intelErr) {
        console.error(`[CRITICAL] Intelligence Guard Triggered:`, intelErr);
        // Fallback to basic state to prevent 500 crash
        analytics = { 
            ok: false, 
            degraded: true, 
            score: 75,
            stability: { category: 'RECALIBRATING', duration: 0 },
            data: { readinessHistory: [], effectiveness: { direction: 'CORRECT', magnitude: 'WEAK' } }
        };
        controlResult = { action: 'RECALIBRATE', reason: 'Failsafe: System recalibrating after recovery event.' };
    }

    res.json({
      success:             true,
      streak:              user.streak || 0,
      bestStreak:          user.bestStreak || 0,
      totalWorkouts,
      totalVolumeTons,
      weeklyCompletionRate,
      last7Days,
      strengthProgress,
      totalStars:          user.totalStars || 0,
      trophyCount:         (user.trophies || []).length,
      analytics: {
          ...analytics,
          recommendation: controlResult
      }
    });




  } catch (e) {
    console.error(`[ERR] /progress/summary Failed:`, e);
    // TEMPORARY: Expose message for emergency debugging on Render
    res.status(500).json({ 
      success: false, 
      error: 'Final Synthesis Error', 
      debug: e.message,
      stack: e.stack ? 'present' : 'absent'
    });
  }
});

// ─── GET /workout/history — last 10 sessions for history screen ───────────────

api.get('/workout/history', async (_req, res) => {
  try {
    const user = await getSingletonUserLean();
    if (!user) return res.status(404).json({ success: false, needsSetup: true });

    const sessions = (user.workoutLogs || [])
      .slice(-15)
      .reverse()
      .map((log) => ({
        date:       log.date,
        dayName:    log.dayName,
        notes:      log.notes || '',
        totalSets:  (log.exercises || []).reduce((a, ex) => a + (ex.sets || []).length, 0),
        doneSets:   (log.exercises || []).reduce((a, ex) =>
          a + (ex.sets || []).filter((s) => s.completed).length, 0),
        improvements: (log.improvementLines || []).slice(0, 3),
      }));

    res.json({ success: true, sessions });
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



// ──────────────────────────────────────────────────────────────────────────────
// HEALTH CHECK — used by the app to pre-warm Render on mount
// ──────────────────────────────────────────────────────────────────────────────

api.get('/health', (_req, res) => {
  res.json({
    ok: true,
    ts: Date.now(),
    db: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
    version: APP_VERSION,
  });
});

// Server start logic below

// ── MongoDB Atlas + Render free-tier hardened connection ──────────────────────
// - serverSelectionTimeoutMS: don't hang forever waiting for Atlas
// - connectTimeoutMS: fail fast on cold start if Atlas unreachable
// - socketTimeoutMS: kill idle sockets (Render shuts down idle connections)
// - maxPoolSize: stay within Atlas M0 free tier connection limit (500 max, keep low)
// - minPoolSize: keep 1 connection warm after cold start
// - retryWrites already in URI, so writes survive primary failover
mongoose.connect(MONGODB_URI, {
  serverSelectionTimeoutMS: 10000,  // fail after 10s if Atlas unreachable
  connectTimeoutMS:         10000,  // initial connect timeout
  socketTimeoutMS:          45000,  // idle socket timeout
  maxPoolSize:              10,     // M0 free tier: max 500 connections
  minPoolSize:              1,      // keep 1 warm after cold start
})
  .then(() => {
    app.listen(PORT, () => {
      console.log('✅ MongoDB Atlas connected');
      console.log(`🚀 Backend on http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error('❌ MongoDB connection error:', err.message);
    process.exit(1);
  });

// Reconnect automatically if connection drops (Render restarts, Atlas failover)
mongoose.connection.on('disconnected', () => {
  console.warn('⚠️  MongoDB disconnected — will auto-reconnect');
});
mongoose.connection.on('reconnected', () => {
  console.log('✅ MongoDB reconnected');
});