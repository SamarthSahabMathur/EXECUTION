const mongoose = require('mongoose');

const setSchema = new mongoose.Schema({
  weight: { type: Number, default: 0 },  // kg logged by user
  reps: { type: Number, default: 0 },    // reps logged by user
  completed: { type: Boolean, default: false },
});

const loggedExerciseSchema = new mongoose.Schema({
  id: { type: String, required: true },
  name: { type: String, required: true },
  muscleGroup: { type: String },
  type: { type: String },
  repRange: { type: [Number] },
  targetWeight: { type: Number },
  sets: [setSchema],
});

const WorkoutLogSchema = new mongoose.Schema(
  {
    userId: { type: String, default: 'user_1', index: true },
    dayName: { type: String, required: true },  // e.g. "Full Body 1"
    exercises: [loggedExerciseSchema],
    completedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

module.exports = mongoose.model('WorkoutLog', WorkoutLogSchema);
