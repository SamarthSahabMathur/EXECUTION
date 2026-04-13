const User = require('../models/User');
const WorkoutLog = require('../models/WorkoutLog');
const {
  generateRoutine,
  applyProgression,
  getNextWeight,
  resolveLoggedExerciseId,
  MIN_SETS_FOR_WEIGHT_SIGNAL,
} = require('../workoutEngine');
const { calculateNutrition } = require('../nutritionEngine');

const USER_ID = 'user_1';


// ─────────────────────────────────────────────
// Attach previous sets (last session UI) + smoothed target from last 2–3 sessions
// ─────────────────────────────────────────────
async function attachPreviousData(day, userId) {
  const logs = await WorkoutLog.find({ userId })
    .sort({ createdAt: -1 })
    .limit(20)
    .lean();

  day.exercises.forEach(ex => {
    if (!ex.id) {
      ex.previous = [];
      return;
    }

    ex.previous = [];
    const aggregatedSets = [];

    for (const log of logs) {
      if (log.dayName !== day.dayName) continue;

      const prevEx = log.exercises.find(
        e => resolveLoggedExerciseId(e) === ex.id
      );
      if (!prevEx) continue;

      if (ex.previous.length === 0) {
        ex.previous = prevEx.sets.map(s => ({
          weight: s.weight,
          reps: s.reps,
        }));
      }

      aggregatedSets.push(
        ...prevEx.sets.map(s => ({
          weight: s.weight,
          reps: s.reps,
        }))
      );

      if (aggregatedSets.length >= MIN_SETS_FOR_WEIGHT_SIGNAL) break;
    }

    ex.targetWeight = getNextWeight(
      aggregatedSets,
      ex,
      ex.repRange || [6, 10]
    );
  });

  return day;
}

function stripPreviousForPersistence(exercises) {
  return exercises.map(({ previous, ...rest }) => ({ ...rest }));
}


// ─────────────────────────────────────────────
// POST /api/user/setup
// ─────────────────────────────────────────────

exports.setupUser = async (req, res) => {
  try {
    const {
      weight,
      height,
      age,
      gender,
      activityLevel,
      goal,
      targetWeight,
      experienceLevel,
      daysPerWeek
    } = req.body;

    if (!weight || !height || !age || !goal || !targetWeight || !experienceLevel || !daysPerWeek) {
      return res.status(400).json({ success: false, error: 'All fields are required.' });
    }

    const { calories, protein } = calculateNutrition({
      weight,
      height,
      age,
      gender,
      activityLevel,
      goal
    });

    const routine = generateRoutine(experienceLevel, parseInt(daysPerWeek, 10));

    const user = await User.findOneAndUpdate(
      { userId: USER_ID },
      {
        userId: USER_ID,
        weight: parseFloat(weight),
        height: parseFloat(height),
        age: parseInt(age, 10),
        gender: gender || 'Male',
        activityLevel: activityLevel || 'light',
        targetWeight: parseFloat(targetWeight),
        goal,
        experienceLevel,
        daysPerWeek: parseInt(daysPerWeek, 10),
        routine,
        targetCalories: calories,
        targetProtein: protein,
        currentDayIndex: 0,
        weekStartDate: new Date(),
      },
      { upsert: true, new: true }
    );

    res.json({ success: true, data: user });

  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, error: err.message });
  }
};


// ─────────────────────────────────────────────
// GET /api/workout/today
// ✅ FIXED + INCLUDES PREVIOUS DATA
// ─────────────────────────────────────────────
exports.getTodayWorkout = async (req, res) => {
  try {
    const user = await User.findOne({ userId: USER_ID });

    if (!user || !user.routine || user.routine.length === 0) {
      return res.json({
        success: false,
        data: null,
        message: 'No routine. Please complete setup.'
      });
    }

    const dayIndex = user.currentDayIndex % user.routine.length;
    const rawDay = user.routine[dayIndex];
    // Plain object so attachPreviousData's `previous` survives res.json (Mongoose strict strips unknown paths)
    let day =
      typeof rawDay.toObject === 'function'
        ? rawDay.toObject()
        : JSON.parse(JSON.stringify(rawDay));

    day = await attachPreviousData(day, USER_ID);

    const persistedDay = {
      ...day,
      exercises: stripPreviousForPersistence(day.exercises),
    };

    await User.updateOne(
      { userId: USER_ID },
      { $set: { [`routine.${dayIndex}`]: persistedDay } }
    );

    res.json({
      success: true,
      data: day,
      dayIndex: user.currentDayIndex,
      nutrition: {
        calories: user.targetCalories,
        protein: user.targetProtein,
        targetWeight: user.targetWeight,
      }
    });

  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, error: err.message });
  }
};


// ─────────────────────────────────────────────
// POST /api/user/reset
// ─────────────────────────────────────────────
exports.resetUser = async (req, res) => {
  try {
    await User.deleteMany({ userId: USER_ID });
    await WorkoutLog.deleteMany({ userId: USER_ID });

    console.log('[SYS] RESET COMPLETE');

    res.json({ success: true, message: 'Data cleared.' });

  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, error: err.message });
  }
};


// ─────────────────────────────────────────────
// POST /api/workout/log
// ─────────────────────────────────────────────
exports.logWorkout = async (req, res) => {
  try {
    const { dayName, exercises } = req.body;

    if (!dayName || !exercises) {
      return res.status(400).json({
        success: false,
        error: 'dayName and exercises are required.'
      });
    }

    const missingId = exercises.some(ex => !ex.id);
    if (missingId) {
      return res.status(400).json({
        success: false,
        error: 'Each exercise must include id (exerciseId).'
      });
    }

    const user = await User.findOne({ userId: USER_ID });

    if (!user) {
      return res.status(404).json({
        success: false,
        error: 'User not found.'
      });
    }

    const log = new WorkoutLog({
      userId: USER_ID,
      dayName,
      exercises
    });

    await log.save();

    if (user.routine && user.routine.length > 0) {
      user.currentDayIndex =
        (user.currentDayIndex + 1) % user.routine.length;
    }

    await user.save();

    res.json({
      success: true,
      data: log,
      nextDayIndex: user.currentDayIndex
    });

  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, error: err.message });
  }
};


// ─────────────────────────────────────────────
// GET /api/workout/next-week
// ─────────────────────────────────────────────
exports.getNextWeekProgression = async (req, res) => {
  try {
    const user = await User.findOne({ userId: USER_ID });

    if (!user) {
      return res.status(404).json({
        success: false,
        error: 'User not found.'
      });
    }

    const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

    const logs = await WorkoutLog.find({
      userId: USER_ID,
      completedAt: { $gte: weekAgo }
    });

    user.routine = applyProgression(
      user.routine.toObject(),
      logs,
      user.experienceLevel
    );

    user.weekStartDate = new Date();

    await user.save();

    res.json({
      success: true,
      data: user.routine
    });

  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, error: err.message });
  }
};


// ─────────────────────────────────────────────
// GET /api/progress
// ─────────────────────────────────────────────
exports.getProgress = async (req, res) => {
  try {
    const logs = await WorkoutLog.find({ userId: USER_ID })
      .sort({ completedAt: -1 })
      .limit(20)
      .lean();

    const summaryMap = {};

    logs.forEach(log => {
      log.exercises.forEach(ex => {
        const completedSets = (ex.sets || []).filter(s => s.completed);

        if (completedSets.length === 0) return;

        const avgW = completedSets.reduce((s, x) => s + x.weight, 0) / completedSets.length;
        const avgR = completedSets.reduce((s, x) => s + x.reps, 0) / completedSets.length;

        if (!summaryMap[ex.name]) summaryMap[ex.name] = [];

        summaryMap[ex.name].push({
          date: log.completedAt,
          avgWeight: Math.round(avgW * 10) / 10,
          avgReps: Math.round(avgR * 10) / 10,
        });
      });
    });

    res.json({
      success: true,
      data: summaryMap,
      totalSessions: logs.length
    });

  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, error: err.message });
  }
};