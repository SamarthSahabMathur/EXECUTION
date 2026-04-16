import mongoose, { Schema, Document } from 'mongoose';

const pbSchema = new Schema({
  weight: Number,
  reps: Number,
  date: Number,
  estimated1RM: Number
}, { _id: false });

const workoutSetSchema = new Schema({
  id: String,
  weight: Number,
  reps: Number,
  completed: Boolean,
  type: { type: String, enum: ['N', 'W', 'D', 'F'], default: 'N' }
}, { _id: false });

const exerciseSchema = new Schema({
  id: String,
  name: String,
  sets: [workoutSetSchema],
  restTime: Number,
  notes: String
}, { _id: false });

const workoutDaySchema = new Schema({
  id: String,
  name: String,
  date: Number,
  startTime: Number,
  endTime: Number,
  fatigue: Number,
  notes: String,
  exercises: [exerciseSchema]
}, { _id: false });

const routineSchema = new Schema({
  id: String,
  name: String,
  plannedExercises: [String]
}, { _id: false });

export interface IAppState extends Document {
  deviceId: string;
  version: number;
  currentDay: any;
  history: any[];
  routines: any[];
  personalBests: any;
  lastSynced: Date;
}

const appStateSchema = new Schema({
  deviceId: { type: String, required: true, unique: true },
  version: Number,
  currentDay: workoutDaySchema,
  history: [workoutDaySchema],
  routines: [routineSchema],
  personalBests: { type: Schema.Types.Mixed, default: {} },
  lastSynced: { type: Date, default: Date.now }
});

export const AppStateModel = mongoose.model<IAppState>('AppState', appStateSchema);
