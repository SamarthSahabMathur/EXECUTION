const mongoose = require('mongoose');

const SetSchema = new mongoose.Schema(
  {
    weight: { type: Number, default: 0 },
    reps: { type: Number, default: 0 },
    completed: { type: Boolean, default: false },
  },
  { _id: false }
);

const ExerciseSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    name: { type: String, required: true },
    muscleGroup: { type: String, default: '' },
    repRange: { type: [Number], default: [8, 12] },
    targetWeight: { type: Number, default: 20 },
    targetSets: { type: Number, default: 3 },
    sets: { type: [SetSchema], default: [] },
    effort: { type: String, default: '' },
    grind: { type: Boolean, default: false },
  },
  { _id: false }
);

const PoorStreakSchema = new mongoose.Schema(
  {
    exerciseId: { type: String, required: true },
    streak: { type: Number, default: 0 },
  },
  { _id: false }
);

const DaySchema = new mongoose.Schema(
  {
    dayName: { type: String, required: true },
    exercises: { type: [ExerciseSchema], default: [] },
  },
  { _id: false }
);

const WorkoutLogSchema = new mongoose.Schema(
  {
    date: { type: Date, default: Date.now },
    dayName: { type: String, default: '' },
    exercises: { type: [ExerciseSchema], default: [] },
    improvementLines: { type: [String], default: [] },
    deloadFeedback: { type: [String], default: [] },
    recoveryHint: { type: String, default: '' },
  },
  { _id: false }
);

const UserSchema = new mongoose.Schema(
  {
    weight: Number,
    targetWeight: Number,
    height: Number,
    age: Number,
    gender: String,
    activityLevel: String,
    goal: String,
    experienceLevel: String,
    daysPerWeek: Number,
    equipment: { type: String, default: 'Gym' },
    sessionTime: { type: Number, default: 45 },
    trainingFocus: { type: String, default: 'Hypertrophy' },
    injuryFlags: { type: [String], default: [] },
    profileComplete: { type: Boolean, default: false },

    routine: { type: [DaySchema], default: [] },
    currentDayIndex: { type: Number, default: 0 },

    streak: { type: Number, default: 0 },
    bestStreak: { type: Number, default: 0 },
    lastWorkoutDate: { type: String, default: '' },
    completedToday: { type: Boolean, default: false },
    lastWorkout: { type: [ExerciseSchema], default: [] },

    workoutLogs: { type: [WorkoutLogSchema], default: [] },

    /** ISO week key (UTC) for which logs are not yet rolled into `routine`; advances in GET /workout/today. */
    progressionPendingWeekKey: { type: String, default: '' },

    exercisePoorStreaks: { type: [PoorStreakSchema], default: [] },

    proteinGramsToday: { type: Number, default: 0 },
    nutritionDayKey: { type: String, default: '' },
    dietOnTrackToday: { type: Boolean, default: false },
  },
  { timestamps: true }
);

module.exports = mongoose.model('User', UserSchema);
