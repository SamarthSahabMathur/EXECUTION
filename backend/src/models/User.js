const mongoose = require('mongoose');

const SetSchema = new mongoose.Schema(
  {
    weight: { type: Number, default: 0 },
    reps:   { type: Number, default: 0 },
    completed: { type: Boolean, default: false },
  },
  { _id: false }
);

const ExerciseSchema = new mongoose.Schema(
  {
    id:           { type: String, required: true },
    name:         { type: String, required: true },
    muscleGroup:  { type: String, default: '' },
    repRange:     { type: [Number], default: [8, 12] },
    targetWeight: { type: Number, default: 20 },
    targetSets:   { type: Number, default: 3 },
    isCompound:   { type: Boolean, default: false },
    sets:         { type: [SetSchema], default: [] },
    effort:       { type: String, default: '' },
    grind:        { type: Boolean, default: false },
  },
  { _id: false }
);

const PoorStreakSchema = new mongoose.Schema(
  {
    exerciseId: { type: String, required: true },
    streak:     { type: Number, default: 0 },
  },
  { _id: false }
);

const DaySchema = new mongoose.Schema(
  {
    dayName:   { type: String, required: true },
    exercises: { type: [ExerciseSchema], default: [] },
    isRest:    { type: Boolean, default: false },
    reason:    { type: String, default: '' },
  },
  { _id: false }
);

const WorkoutLogSchema = new mongoose.Schema(
  {
    date:             { type: Date, default: Date.now },
    dayName:          { type: String, default: '' },
    exercises:        { type: [ExerciseSchema], default: [] },
    improvementLines: { type: [String], default: [] },
    deloadFeedback:   { type: [String], default: [] },
    recoveryHint:     { type: String, default: '' },
    notes:            { type: String, default: '' },
  },
  { _id: false }
);

// ── Body Weight ──────────────────────────────────
const BodyWeightEntrySchema = new mongoose.Schema(
  {
    date:   { type: String, required: true }, // ISO date key e.g. "2026-04-14"
    weight: { type: Number, required: true },
  },
  { _id: false }
);

// ── Trophies ─────────────────────────────────────
const TrophySchema = new mongoose.Schema(
  {
    id:       { type: String, required: true },
    name:     { type: String, required: true },
    desc:     { type: String, default: '' },
    earnedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

// ── Calorie Log ───────────────────────────────────
const CalorieEntrySchema = new mongoose.Schema(
  {
    date:    { type: String, required: true },
    amount:  { type: Number, required: true },
    label:   { type: String, default: '' },
  },
  { _id: false }
);

// ── User ──────────────────────────────────────────
const UserSchema = new mongoose.Schema(
  {
    // Profile
    name:             { type: String, default: '' },
    weight:           Number,
    targetWeight:     Number,
    height:           Number,
    age:              Number,
    gender:           String,
    activityLevel:    String,
    goal:             String,
    experienceLevel:  String,
    daysPerWeek:      Number,
    equipment:        { type: String, default: 'Gym' },
    sessionTime:      { type: Number, default: 45 },
    trainingFocus:    { type: String, default: 'Hypertrophy' },
    injuryFlags:      { type: [String], default: [] },
    profileComplete:  { type: Boolean, default: false },

    // Routine
    routine:          { type: [DaySchema], default: [] },
    currentDayIndex:  { type: Number, default: 0 },

    // Streak / History
    streak:           { type: Number, default: 0 },
    bestStreak:       { type: Number, default: 0 },
    lastWorkoutDate:  { type: String, default: '' },
    completedToday:   { type: Boolean, default: false },
    lastWorkout:      { type: [ExerciseSchema], default: [] },
    workoutLogs:      { type: [WorkoutLogSchema], default: [] },

    /** ISO week key pending roll-up into routine weights */
    progressionPendingWeekKey: { type: String, default: '' },

    exercisePoorStreaks: { type: [PoorStreakSchema], default: [] },

    // Nutrition — daily protein
    proteinGramsToday: { type: Number, default: 0 },
    nutritionDayKey:   { type: String, default: '' },
    dietOnTrackToday:  { type: Boolean, default: false },

    // Nutrition — daily calories
    targetCalories:      { type: Number, default: 0 },
    caloriesLoggedToday: { type: Number, default: 0 },
    calorieDayKey:       { type: String, default: '' },
    calorieHistory:      { type: [CalorieEntrySchema], default: [] },

    // Body weight tracking
    bodyWeightLog: { type: [BodyWeightEntrySchema], default: [] },

    // Rewards
    trophies:   { type: [TrophySchema], default: [] },
    totalStars: { type: Number, default: 0 },

    // Smart Coach Metadata
    routineMeta: {
      splitType:   String,
      finalDays:   Number,
      adjustments: [String],
      generatedAt: Date,
      routineId:   String,
    },

    /** Persistent physiological state (fatigue, weekly volume, etc.) */
    fatigueState: { type: Object, default: {} },

    // Precomputed stats — updated ON SAVE, read on /progress/summary (O(1) vs O(n))
    cachedStats: {
      totalWorkouts:        { type: Number, default: 0 },
      totalVolumeTons:      { type: Number, default: 0 }, // kg * reps / 1000
      bestWeightByExercise: { type: Map, of: Number, default: {} },
    },
  },
  { timestamps: true }
);


module.exports = mongoose.model('User', UserSchema);
