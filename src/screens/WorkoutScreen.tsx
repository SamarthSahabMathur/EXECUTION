// @ts-nocheck
/**
 * WorkoutScreen.tsx — useReducer Architecture
 *
 * All mutable workout state is managed through a SINGLE reducer:
 *   [state, dispatch] = useReducer(workoutReducer, initialState)
 *
 * Benefits over scattered useState:
 *  ✅ One place to read all state
 *  ✅ One place where state transitions are defined
 *  ✅ No stale-closure bugs in effects
 *  ✅ Every action is explicit and named
 *  ✅ Easy to add future features without touching existing logic
 */

import React, { useReducer, useEffect, useRef, useCallback, useState } from 'react';
import {
  View, Text, ScrollView, StyleSheet, TextInput,
  TouchableOpacity, Modal, Platform, KeyboardAvoidingView,
  ActivityIndicator, Animated, Alert,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Swipeable } from 'react-native-gesture-handler';
import Haptic from 'react-native-haptic-feedback';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { API_URL } from '../api/config';

// Key for crash-safe pending workout (written BEFORE API call, removed on success)
const PENDING_KEY = 'execution_pending_workout_v1';

const GOLD  = '#F5C518';
const BG    = '#0A0A0A';
const CARD  = '#111';
const GREEN = '#4CAF50';
const AMBER = '#FFB74D';

// ─────────────────────────────────────────────────────────────────────────────
// MOTIVATIONAL QUOTES
// ─────────────────────────────────────────────────────────────────────────────

const QUOTES = [
  'Discipline beats motivation every time.',
  'One more rep changes everything.',
  'The iron never lies.',
  'Pain is temporary. Gains are forever.',
  'Your only competition is who you were yesterday.',
  'Every rep is a vote for the person you want to become.',
  'Get comfortable being uncomfortable.',
  'Strong is not a look. It is a decision.',
  'Champions train. Losers complain.',
  'Show up. Do the work. Repeat.',
];

const randomQuote = () => QUOTES[Math.floor(Math.random() * QUOTES.length)];

// ─────────────────────────────────────────────────────────────────────────────
// LOCAL EXERCISE LIBRARY
// ─────────────────────────────────────────────────────────────────────────────

type ExDef = {
  id: string; name: string; muscleGroup: string;
  isCompound: boolean; type: string[];
};

const LOCAL_LIBRARY: ExDef[] = [
  { id: 'bench',       name: 'Bench Press',           muscleGroup: 'Chest',     isCompound: true,  type: ['push','upper'] },
  { id: 'incline_db',  name: 'Incline DB Press',      muscleGroup: 'Chest',     isCompound: true,  type: ['push','upper'] },
  { id: 'pushup',      name: 'Push-Up',               muscleGroup: 'Chest',     isCompound: true,  type: ['push','upper'] },
  { id: 'cable_fly',   name: 'Cable Fly',             muscleGroup: 'Chest',     isCompound: false, type: ['push','upper'] },
  { id: 'ohp',         name: 'Overhead Press',        muscleGroup: 'Shoulders', isCompound: true,  type: ['push','upper'] },
  { id: 'lat_raise',   name: 'Lateral Raise',         muscleGroup: 'Shoulders', isCompound: false, type: ['push','upper'] },
  { id: 'pushdown',    name: 'Tricep Pushdown',       muscleGroup: 'Arms',      isCompound: false, type: ['push','upper'] },
  { id: 'skull',       name: 'Skull Crusher',         muscleGroup: 'Arms',      isCompound: false, type: ['push','upper'] },
  { id: 'row',         name: 'Barbell Row',           muscleGroup: 'Back',      isCompound: true,  type: ['pull','upper'] },
  { id: 'db_row',      name: 'One-Arm DB Row',        muscleGroup: 'Back',      isCompound: true,  type: ['pull','upper'] },
  { id: 'lat_pull',    name: 'Lat Pulldown',          muscleGroup: 'Back',      isCompound: true,  type: ['pull','upper'] },
  { id: 'pullup',      name: 'Pull-Up',               muscleGroup: 'Back',      isCompound: true,  type: ['pull','upper'] },
  { id: 'seated_row',  name: 'Seated Cable Row',      muscleGroup: 'Back',      isCompound: true,  type: ['pull','upper'] },
  { id: 'face_pull',   name: 'Face Pull',             muscleGroup: 'Shoulders', isCompound: false, type: ['pull','upper'] },
  { id: 'curl',        name: 'DB Bicep Curl',         muscleGroup: 'Arms',      isCompound: false, type: ['pull','upper'] },
  { id: 'hammer_curl', name: 'Hammer Curl',           muscleGroup: 'Arms',      isCompound: false, type: ['pull','upper'] },
  { id: 'sq',          name: 'Back Squat',            muscleGroup: 'Legs',      isCompound: true,  type: ['legs','lower'] },
  { id: 'deadlift',    name: 'Deadlift',              muscleGroup: 'Legs',      isCompound: true,  type: ['legs','lower'] },
  { id: 'rdl',         name: 'Romanian Deadlift',     muscleGroup: 'Legs',      isCompound: true,  type: ['legs','lower'] },
  { id: 'leg_press',   name: 'Leg Press',             muscleGroup: 'Legs',      isCompound: true,  type: ['legs','lower'] },
  { id: 'split_sq',    name: 'Bulgarian Split Squat', muscleGroup: 'Legs',      isCompound: true,  type: ['legs','lower'] },
  { id: 'leg_curl',    name: 'Leg Curl',              muscleGroup: 'Legs',      isCompound: false, type: ['legs','lower'] },
  { id: 'leg_ext',     name: 'Leg Extension',         muscleGroup: 'Legs',      isCompound: false, type: ['legs','lower'] },
  { id: 'calf_raise',  name: 'Calf Raise',            muscleGroup: 'Legs',      isCompound: false, type: ['legs','lower'] },
  { id: 'plank',       name: 'Plank',                 muscleGroup: 'Core',      isCompound: false, type: ['legs','lower','upper','push','pull'] },
  { id: 'ab_wheel',    name: 'Ab Wheel Rollout',      muscleGroup: 'Core',      isCompound: false, type: ['legs','lower','upper','push','pull'] },
];

function exercisesForDay(dayName: string): ExDef[] {
  const d = dayName.toLowerCase();
  if (d.includes('push'))  return LOCAL_LIBRARY.filter(e => e.type.includes('push'));
  if (d.includes('pull'))  return LOCAL_LIBRARY.filter(e => e.type.includes('pull'));
  if (d.includes('legs'))  return LOCAL_LIBRARY.filter(e => e.type.includes('legs'));
  if (d.includes('upper')) return LOCAL_LIBRARY.filter(e => e.type.includes('upper'));
  if (d.includes('lower')) return LOCAL_LIBRARY.filter(e => e.type.includes('lower'));
  return LOCAL_LIBRARY;
}

// ─────────────────────────────────────────────────────────────────────────────
// TYPES
// ─────────────────────────────────────────────────────────────────────────────

type SetType      = { weight: string; reps: string; completed: boolean };
type PrevSet      = { weight: number; reps: number };
type RestGuidance = { label: string; secondsMin: number; secondsMax: number };

type ExerciseType = {
  id: string; name: string; muscleGroup: string;
  isCompound: boolean; repRange: number[];
  targetWeight: number; targetSets: number;
  previous?: PrevSet[];
  sets: SetType[];
  restGuidance?: RestGuidance;
  plateauWarning?: boolean;
};

type RestTimerData = {
  exerciseId: string; exName: string;
  setNum: number; total: number; left: number; paused: boolean;
};

// ─────────────────────────────────────────────────────────────────────────────
// STATE & ACTION TYPES
// ─────────────────────────────────────────────────────────────────────────────

type WorkoutState = {
  // ── Core workout data ─────────────────────────────────────────────────────
  exercises:   ExerciseType[];
  sessionNote: string;
  restSecById: Record<string, number>;
  // ── Timer ─────────────────────────────────────────────────────────────────
  restTimer:   RestTimerData | null;
  restEditId:  string | null;
  // ── UI toggles ────────────────────────────────────────────────────────────
  showWarmup:       Record<string, boolean>;
  addExModal:       boolean;
  showFinishConfirm:boolean;
  // ── Coach effort modal ─────────────────────────────────────────────────────
  coachOpen:       boolean;
  coachEffortById: Record<string, string>;
  coachRpeById:    Record<string, number>;
  coachGrind:      boolean;
  // ── Success modal ──────────────────────────────────────────────────────────
  showModal:        boolean;
  postLogLines:     string[];
  newTrophies:      string[];
  successStreak:    number;
  userGoal:         string;
  savedImprovements:any[];
  sessionCoachNotes:{ deloads: string[]; recovery: string | null } | null;
  // ── Notice (error) modal ────────────────────────────────────────────────────
  notice: { title: string; message: string } | null;
  // ── Async ──────────────────────────────────────────────────────────────────
  saving: boolean;
};

type Action =
  // Workout data
  | { type: 'UPDATE_SET';      exIdx: number; setIdx: number; field: 'weight'|'reps'; value: string }
  | { type: 'TOGGLE_COMPLETE'; exIdx: number; setIdx: number; restSec: number }
  | { type: 'ADD_EXERCISE';    exercise: ExerciseType; restSec: number }
  | { type: 'REMOVE_EXERCISE'; exIdx: number }
  | { type: 'REPLACE_EXERCISE'; exIdx: number; newEx: ExerciseType }
  | { type: 'SET_NOTE';        value: string }
  // Timer
  | { type: 'TICK_TIMER' }
  | { type: 'TOGGLE_PAUSE' }
  | { type: 'STOP_TIMER' }
  | { type: 'SET_REST_SEC'; exerciseId: string; sec: number }
  // UI
  | { type: 'TOGGLE_WARMUP';      exerciseId: string }
  | { type: 'SET_ADD_EX_MODAL';   open: boolean }
  | { type: 'SET_FINISH_CONFIRM'; open: boolean }
  | { type: 'SET_REST_EDIT';      exerciseId: string | null }
  // Coach modal
  | { type: 'OPEN_COACH';       initEffort: Record<string, string> }
  | { type: 'CLOSE_COACH' }
  | { type: 'SET_COACH_EFFORT'; exerciseId: string; effort: string }
  | { type: 'SET_RPE';          exerciseId: string; rpe: number }
  | { type: 'TOGGLE_GRIND' }
  // Save lifecycle
  | { type: 'SET_SAVING'; saving: boolean }
  | { type: 'SHOW_SUCCESS';
      postLogLines: string[]; newTrophies: string[];
      streak: number; goal: string; improvements: any[]; coachNotes: any }
  | { type: 'CLOSE_MODAL' }
  | { type: 'SET_NOTICE'; notice: WorkoutState['notice'] }
  ;

// ─────────────────────────────────────────────────────────────────────────────
// REDUCER  — The single control room for all state transitions
// ─────────────────────────────────────────────────────────────────────────────

function workoutReducer(state: WorkoutState, action: Action): WorkoutState {
  switch (action.type) {

    // ── UPDATE_SET — with safe clamping for numeric fields ───────────────────
    case 'UPDATE_SET': {
      let safeValue = action.value;
      // Clamp numeric inputs to sensible ranges (prevents progression engine corruption)
      if (action.field === 'weight') {
        const n = parseFloat(action.value);
        if (!isNaN(n)) safeValue = String(Math.min(300, Math.max(0, n)));
      } else if (action.field === 'reps') {
        const n = parseInt(action.value, 10);
        if (!isNaN(n)) safeValue = String(Math.min(100, Math.max(1, n)));
      }
      return {
        ...state,
        exercises: state.exercises.map((ex, i) =>
          i !== action.exIdx ? ex : {
            ...ex,
            sets: ex.sets.map((s, j) =>
              j !== action.setIdx ? s : { ...s, [action.field]: safeValue }
            ),
          }
        ),
      };
    }


    // ── COMPLETE_SET (toggle) — also starts the rest timer ───────────────────
    case 'TOGGLE_COMPLETE': {
      const exercises = state.exercises.map((ex, i) =>
        i !== action.exIdx ? ex : {
          ...ex,
          sets: ex.sets.map((s, j) =>
            j !== action.setIdx ? s : { ...s, completed: !s.completed }
          ),
        }
      );
      const targetEx  = exercises[action.exIdx];
      const nowDone   = targetEx.sets[action.setIdx].completed;
      return {
        ...state,
        exercises,
        restTimer: nowDone
          ? { exerciseId: targetEx.id, exName: targetEx.name,
              setNum: action.setIdx + 1,
              total: action.restSec, left: action.restSec, paused: false }
          : state.restTimer,
      };
    }

    // ── ADD_EXERCISE ──────────────────────────────────────────────────────────
    case 'ADD_EXERCISE':
      return {
        ...state,
        exercises:   [...state.exercises, action.exercise],
        restSecById: { ...state.restSecById, [action.exercise.id]: action.restSec },
        addExModal:  false,
      };

    // ── REMOVE_EXERCISE ───────────────────────────────────────────────────────
    case 'REMOVE_EXERCISE':
      return {
        ...state,
        exercises: state.exercises.filter((_, i) => i !== action.exIdx),
      };
    case 'REPLACE_EXERCISE':
      return {
        ...state,
        exercises: state.exercises.map((ex, i) => i === action.exIdx ? action.newEx : ex),
        restSecById: { ...state.restSecById, [action.newEx.id]: defaultRestSec(action.newEx) }
      };

    // ── SET_NOTES ─────────────────────────────────────────────────────────────
    case 'SET_NOTE':
      return { ...state, sessionNote: action.value };

    // ── TICK_TIMER — called every second by a useEffect ───────────────────────
    case 'TICK_TIMER':
      if (!state.restTimer || state.restTimer.paused || state.restTimer.left <= 0) return state;
      return {
        ...state,
        restTimer: { ...state.restTimer, left: state.restTimer.left - 1 },
      };

    // ── TOGGLE_PAUSE ──────────────────────────────────────────────────────────
    case 'TOGGLE_PAUSE':
      return !state.restTimer ? state : {
        ...state,
        restTimer: { ...state.restTimer, paused: !state.restTimer.paused },
      };

    // ── STOP_TIMER ────────────────────────────────────────────────────────────
    case 'STOP_TIMER':
      return { ...state, restTimer: null };

    // ── SET_REST_SEC — also closes the preset picker ──────────────────────────
    case 'SET_REST_SEC':
      return {
        ...state,
        restSecById: { ...state.restSecById, [action.exerciseId]: action.sec },
        restEditId:  null,
      };

    // ── UI TOGGLES ────────────────────────────────────────────────────────────
    case 'TOGGLE_WARMUP':
      return {
        ...state,
        showWarmup: { ...state.showWarmup, [action.exerciseId]: !state.showWarmup[action.exerciseId] },
      };
    case 'SET_ADD_EX_MODAL':   return { ...state, addExModal: action.open };
    case 'SET_FINISH_CONFIRM': return { ...state, showFinishConfirm: action.open };
    case 'SET_REST_EDIT':      return { ...state, restEditId: action.exerciseId };

    // ── COACH MODAL ───────────────────────────────────────────────────────────
    case 'OPEN_COACH':
      return { ...state, coachOpen: true, coachEffortById: action.initEffort, coachGrind: false };
    case 'CLOSE_COACH':
      return { ...state, coachOpen: false };
    case 'SET_COACH_EFFORT':
      return { ...state, coachEffortById: { ...state.coachEffortById, [action.exerciseId]: action.effort } };
    case 'SET_RPE':
      return {
        ...state,
        coachRpeById: { ...state.coachRpeById, [action.exerciseId]: action.rpe },
      };
    case 'TOGGLE_GRIND':
      return { ...state, coachGrind: !state.coachGrind };

    // ── SAVE LIFECYCLE ────────────────────────────────────────────────────────
    case 'SET_SAVING':
      return { ...state, saving: action.saving };

    case 'SHOW_SUCCESS':
      return {
        ...state,
        saving: false, restTimer: null,
        showModal: true,
        postLogLines:      action.postLogLines,
        newTrophies:       action.newTrophies,
        successStreak:     action.streak,
        userGoal:          action.goal,
        savedImprovements: action.improvements,
        sessionCoachNotes: action.coachNotes,
      };

    case 'CLOSE_MODAL':
      return {
        ...state,
        showModal: false, postLogLines: [],
        sessionCoachNotes: null, newTrophies: [],
      };

    case 'SET_NOTICE':
      return { ...state, notice: action.notice };

    default:
      return state;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// HELPERS (pure, no side effects)
// ─────────────────────────────────────────────────────────────────────────────

function triggerHaptic(k: 'impactMedium'|'impactLight'|'notificationSuccess') {
  if (Platform.OS === 'web') return;
  try { Haptic.trigger(k); } catch { /* native module missing in Expo Go */ }
}

function formatTime(sec: number) {
  const m = Math.floor(sec / 60);
  return m > 0 ? `${m}:${String(sec % 60).padStart(2, '0')}` : `${sec}s`;
}

function defaultRestSec(ex: ExerciseType): number {
  const g = ex.restGuidance;
  if (g && typeof g.secondsMin === 'number') {
    return Math.round((g.secondsMin + (g.secondsMax ?? g.secondsMin)) / 2);
  }
  return ex.isCompound ? 105 : 45;
}

function exerciseHitTopRange(ex: ExerciseType): boolean {
  const hi = Array.isArray(ex.repRange) ? Math.max(...ex.repRange) : 12;
  return ex.sets.some(s => s.completed && parseInt(s.reps, 10) >= hi);
}

function warmupSets(targetWeight: number) {
  const w = Number(targetWeight) || 0;
  if (w < 5) return [];
  return [
    { pct: '40%', weight: Math.round(w * 0.4 * 2) / 2, reps: 12 },
    { pct: '60%', weight: Math.round(w * 0.6 * 2) / 2, reps: 8 },
    { pct: '80%', weight: Math.round(w * 0.8 * 2) / 2, reps: 5 },
  ];
}

function coachTip(goal: string, improvements: any[]): string {
  const hasGains = (improvements || []).some((r: any) => r.type === 'peak' || r.type === 'weight');
  const g = String(goal || '').toLowerCase();
  if (hasGains) return '🔥 New strength peak — progressive overload is working. Stay consistent.';
  if (g.includes('fat') || g.includes('loss')) return '🥗 Prioritize protein and sleep tonight — recovery is part of fat loss.';
  if (g.includes('bulk') || g.includes('gain'))  return '🍗 Eat within 2 hrs post-session — muscle protein synthesis peaks now.';
  return '💪 Consistency over intensity. Show up again tomorrow.';
}

function formatImprovements(raw: any[]): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((r: any) => {
    const name = r?.exerciseName ?? 'Exercise';
    const d    = r?.delta ?? 0;
    if (r?.type === 'reps')   return `🔥 +${d} reps on ${name}`;
    if (r?.type === 'weight') return `💪 +${d} kg on ${name}`;
    if (r?.type === 'peak')   return `⭐ New PR · ${name} · ${d} kg`;
    return null;
  }).filter(Boolean) as string[];
}

const REST_PRESETS = [30, 45, 60, 90, 120, 180];

// ─────────────────────────────────────────────────────────────────────────────
// COMPONENT
// ─────────────────────────────────────────────────────────────────────────────

export default function WorkoutScreen({ route, navigation }: any) {
  const insets       = useSafeAreaInsets();
  const { workout }  = route.params;
  const [sessionQuote] = useState(randomQuote); // stable for entire session

  // ── Build initial state once from route params ───────────────────────────
  const buildInitialState = (): WorkoutState => {
    const exercises: ExerciseType[] = (workout.exercises || []).slice(0, 7).map((ex: any) => ({
      id:             ex.id || '',
      name:           ex.name,
      muscleGroup:    ex.muscleGroup || '',
      isCompound:     !!ex.isCompound,
      repRange:       ex.repRange  || [6, 10],
      targetWeight:   ex.targetWeight || 20,
      targetSets:     ex.targetSets   || 3,
      previous:       ex.previous     || [],
      restGuidance:   ex.restGuidance,
      plateauWarning: !!ex.plateauWarning,
      sets: Array.from({ length: ex.targetSets || 3 }, () => ({
        weight:    String(ex.targetWeight || 20),
        reps:      String(ex.repRange?.[0] || 8),
        completed: false,
      })),
    }));

    const restSecById: Record<string, number> = {};
    exercises.forEach(ex => { if (ex.id) restSecById[ex.id] = defaultRestSec(ex); });

    return {
      exercises,
      sessionNote: '',
      restSecById,
      restTimer:   null,
      restEditId:  null,
      showWarmup:  {},
      addExModal:  false,
      showFinishConfirm: false,
      coachOpen:       false,
      coachEffortById: {},
      coachRpeById:    {},
      coachGrind:      false,
      showModal:        false,
      postLogLines:     [],
      newTrophies:      [],
      successStreak:    0,
      userGoal:         '',
      savedImprovements:[],
      sessionCoachNotes:null,
      notice:    null,
      saving:    false,
    };
  };

  // THE SINGLE CONTROL ROOM
  const [state, dispatch] = useReducer(workoutReducer, undefined, buildInitialState);

  // ── Double-tap guard ─────────────────────────────────────────────────────────
  // useRef is synchronous — no re-render gap. Prevents duplicate API calls even
  // if the user taps FINISH while the coach modal is opening.
  const isSavingRef = useRef(false);

  // Animated refs — outside reducer because Animated.Value is mutable/non-serializable
  const timerPulse = useRef(new Animated.Value(1)).current;
  const doneAnims  = useRef<Record<string, Animated.Value>>();
  if (!doneAnims.current) doneAnims.current = {};

  const getDoneAnim = (key: string) => {
    if (!doneAnims.current![key]) doneAnims.current![key] = new Animated.Value(1);
    return doneAnims.current![key];
  };

  // ── Pending workout recovery — runs once on mount ─────────────────────────
  useEffect(() => {
    AsyncStorage.getItem(PENDING_KEY).then(raw => {
      if (!raw) return;
      Alert.alert(
        'Unsaved Workout Found',
        'It looks like your last session did not save properly. Retry sending it now?',
        [
          { text: 'Discard', style: 'destructive',
            onPress: () => AsyncStorage.removeItem(PENDING_KEY) },
          { text: 'Retry Send', onPress: async () => {
              try {
                const pending = JSON.parse(raw);
                const res = await fetch(`${API_URL}/workout/log`, {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: raw,
                });
                const json = await res.json().catch(() => ({}));
                if (res.ok && json.success !== false) {
                  await AsyncStorage.removeItem(PENDING_KEY);
                  Alert.alert('✅ Saved', 'Your previous session was recovered and saved!');
                } else {
                  Alert.alert('Still failed', json.error || 'Server error. Try again later.');
                }
              } catch {
                Alert.alert('Network error', 'Could not reach server. Try again when connected.');
              }
          }},
        ]
      );
    }).catch(() => {});
  }, []);


  // ── Navigation guard — warn before leaving an in-progress workout ───────────
  useEffect(() => {
    const hasStarted = state.exercises.some(ex => ex.sets.some(s => s.completed));
    if (!hasStarted) return;

    const unsubscribe = navigation.addListener('beforeRemove', (e: any) => {
      // Allow if we just finished the workout (success modal is open)
      if (state.showModal) return;
      e.preventDefault();
      Alert.alert(
        'Leave workout?',
        'You have completed sets. If you leave now, your progress will not be saved.',
        [
          { text: 'Stay',  style: 'cancel',      onPress: () => {} },
          { text: 'Leave', style: 'destructive',  onPress: () => navigation.dispatch(e.data.action) },
        ]
      );
    });
    return unsubscribe;
  }, [state.exercises, state.showModal, navigation]);

  // ── Timer countdown effect ───────────────────────────────────────────────

  useEffect(() => {
    if (!state.restTimer || state.restTimer.paused || state.restTimer.left <= 0) return;
    const t = setTimeout(() => dispatch({ type: 'TICK_TIMER' }), 1000);
    return () => clearTimeout(t);
  }, [state.restTimer]);

  // ── Timer-zero side effects (haptic + pulse + auto-dismiss) ──────────────
  useEffect(() => {
    if (state.restTimer?.left !== 0) return;
    triggerHaptic('notificationSuccess');
    Animated.sequence([
      Animated.timing(timerPulse, { toValue: 1.25, duration: 160, useNativeDriver: true }),
      Animated.timing(timerPulse, { toValue: 1,    duration: 160, useNativeDriver: true }),
      Animated.timing(timerPulse, { toValue: 1.15, duration: 120, useNativeDriver: true }),
      Animated.timing(timerPulse, { toValue: 1,    duration: 120, useNativeDriver: true }),
    ]).start();
    const t = setTimeout(() => dispatch({ type: 'STOP_TIMER' }), 5000);
    return () => clearTimeout(t);
  }, [state.restTimer?.left]);

  // ── Derived values ───────────────────────────────────────────────────────
  const completedSets = state.exercises.reduce((acc, ex) => acc + ex.sets.filter(s => s.completed).length, 0);
  const totalSets     = state.exercises.reduce((acc, ex) => acc + ex.sets.length, 0);
  const pct           = totalSets > 0 ? completedSets / totalSets : 0;
  const restPct       = state.restTimer ? state.restTimer.left / state.restTimer.total : 0;
  const restDone      = state.restTimer?.left === 0;
  const candidateLibrary = exercisesForDay(workout.dayName);
  const existingIds      = new Set(state.exercises.map(e => e.id));

  // ── Action creators (keep the component clean) ──────────────────────────

  const updateSet = useCallback((exIdx: number, setIdx: number, field: 'weight'|'reps', value: string) => {
    dispatch({ type: 'UPDATE_SET', exIdx, setIdx, field, value });
  }, []);

  const toggleComplete = useCallback((exIdx: number, setIdx: number) => {
    const ex      = state.exercises[exIdx];
    const restSec = state.restSecById[ex.id] ?? defaultRestSec(ex);
    const nowDone = !ex.sets[setIdx].completed; // what it will become
    triggerHaptic(nowDone ? 'impactMedium' : 'impactLight');
    const anim = getDoneAnim(`${exIdx}-${setIdx}`);
    Animated.sequence([
      Animated.timing(anim, { toValue: 0.82, duration: 80,  useNativeDriver: true }),
      Animated.timing(anim, { toValue: 1,    duration: 120, useNativeDriver: true }),
    ]).start();
    dispatch({ type: 'TOGGLE_COMPLETE', exIdx, setIdx, restSec });
  }, [state.exercises, state.restSecById]);

  const addExercise = useCallback((def: ExDef) => {
    if (existingIds.has(def.id)) {
      dispatch({ type: 'SET_NOTICE', notice: { title: 'Already added', message: `${def.name} is already in this session.` } });
      return;
    }
    const restSec = def.isCompound ? 105 : 45;
    const newEx: ExerciseType = {
      id: def.id, name: def.name, muscleGroup: def.muscleGroup,
      isCompound: def.isCompound,
      repRange: def.isCompound ? [6, 10] : [10, 15],
      targetWeight: 20, targetSets: 3, previous: [],
      plateauWarning: false,
      restGuidance: def.isCompound
        ? { label: 'Rest 90–120 s', secondsMin: 90, secondsMax: 120 }
        : { label: 'Rest 30–60 s',  secondsMin: 30, secondsMax: 60 },
      sets: [
        { weight: '20', reps: String(def.isCompound ? 6 : 10), completed: false },
        { weight: '20', reps: String(def.isCompound ? 6 : 10), completed: false },
        { weight: '20', reps: String(def.isCompound ? 6 : 10), completed: false },
      ],
    };
    dispatch({ type: 'ADD_EXERCISE', exercise: newEx, restSec });
  }, [existingIds]);

  const removeExercise = useCallback((exIdx: number) => {
    Alert.alert(
      'Remove Exercise?',
      `Remove "${state.exercises[exIdx].name}" from this session?`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Remove', style: 'destructive',
          onPress: () => dispatch({ type: 'REMOVE_EXERCISE', exIdx }) },
      ]
    );
  }, [state.exercises]);

  const swapExercise = useCallback(async (exIdx: number) => {
    const ex = state.exercises[exIdx];
    try {
      const res = await fetch(`${API_URL}/workout/substitute/${ex.id}`);
      const json = await res.json();
      if (json.success && json.substitute) {
        const sub = json.substitute;
        const newEx: ExerciseType = {
          id: sub.id, name: sub.name, muscleGroup: sub.muscleGroup,
          isCompound: sub.tier === 1,
          repRange: sub.repRange || [8, 12],
          targetWeight: 20, targetSets: sub.targetSets || 3,
          previous: [], plateauWarning: false,
          sets: Array.from({ length: sub.targetSets || 3 }, () => ({
            weight: '20', reps: String(sub.repRange?.[0] || 8), completed: false
          }))
        };
        dispatch({ type: 'REPLACE_EXERCISE', exIdx, newEx });
        triggerHaptic('impactMedium');
      } else {
        Alert.alert('No substitute', 'Could not find a suitable swap for this movement category.');
      }
    } catch {
      Alert.alert('Network error', 'Failed to fetch substitution.');
    }
  }, [state.exercises]);

  // ── Finish flow ──────────────────────────────────────────────────────────

  const handleFinish = useCallback(() => {
    if (state.exercises.some(ex => !ex.id)) {
      dispatch({ type: 'SET_NOTICE', notice: { title: 'Cannot save', message: 'Some exercises have missing IDs.' } });
      return;
    }
    dispatch({ type: 'SET_FINISH_CONFIRM', open: true });
  }, [state.exercises]);

  const handleFinishConfirmed = useCallback(() => {
    dispatch({ type: 'SET_FINISH_CONFIRM', open: false });
    const needCoach = state.exercises.filter(exerciseHitTopRange);
    if (needCoach.length) {
      const initEffort: Record<string, string> = {};
      needCoach.forEach(ex => { initEffort[ex.id] = 'challenging'; });
      dispatch({ type: 'OPEN_COACH', initEffort });
      return;
    }
    void postWorkoutLog(false, {}, {});
  }, [state.exercises, state.sessionNote]);

  const confirmCoachAndSave = useCallback(() => {
    dispatch({ type: 'CLOSE_COACH' });
    void postWorkoutLog(state.coachGrind, state.coachEffortById, state.coachRpeById);
  }, [state.coachGrind, state.coachEffortById, state.coachRpeById, state.exercises, state.sessionNote]);

  // ── POST workout/log ──────────────────────────────────────────────────────

  const buildPayload = (effortById: Record<string, string>) =>
    state.exercises.map(ex => ({
      id: ex.id, name: ex.name, muscleGroup: ex.muscleGroup,
      isCompound: ex.isCompound, repRange: ex.repRange,
      targetWeight: ex.targetWeight,
      sets: ex.sets.map(s => ({
        weight: parseFloat(s.weight) || 0,
        reps:   parseInt(s.reps, 10) || 0,
        completed: s.completed,
      })),
      ...(exerciseHitTopRange(ex) ? { effort: effortById[ex.id] || 'challenging' } : {}),
    }));

  const postWorkoutLog = async (grindThisSession: boolean, effortById: Record<string, string>, rpeMap: Record<string, number>) => {
    // ── Double-tap guard (synchronous ref — no re-render race) ────────────────
    if (isSavingRef.current) return;
    isSavingRef.current = true;
    dispatch({ type: 'SET_SAVING', saving: true });

    const body = JSON.stringify({
      dayName: workout.dayName,
      grindThisSession,
      exercises: buildPayload(effortById),
      rpeMap,
      notes: state.sessionNote.trim(),
    });

    // ── Step 1: Write pending BEFORE the network call ─────────────────────────
    // If the app crashes mid-flight, the data survives and can be recovered
    // on the next WorkoutScreen mount via the PENDING_KEY check in useEffect.
    try { await AsyncStorage.setItem(PENDING_KEY, body); } catch { /* storage full — continue anyway */ }

    try {
      const res  = await fetch(`${API_URL}/workout/log`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.success === false) {
        // Pending stays in AsyncStorage — user can recover on next open
        dispatch({ type: 'SET_SAVING', saving: false });
        dispatch({ type: 'SET_NOTICE', notice: { title: 'Save failed', message: json.error || 'Could not save. Your workout is stored locally — it will retry on next open.' } });
        return;
      }

      // ── Step 2: Only remove pending on confirmed server success ──────────────
      try { await AsyncStorage.removeItem(PENDING_KEY); } catch { /* ignore */ }

      const deloads  = (json.deloadFeedback || []).filter((x: any) => typeof x === 'string');
      const recovery = typeof json.recoveryHint === 'string' ? json.recoveryHint : null;
      dispatch({
        type: 'SHOW_SUCCESS',
        postLogLines:  formatImprovements(json.improvements || []),
        newTrophies:   Array.isArray(json.newTrophies) ? json.newTrophies : [],
        streak:        json.streak || 0,
        goal:          json.goal   || '',
        improvements:  Array.isArray(json.improvements) ? json.improvements : [],
        coachNotes:    { deloads, recovery: recovery ?? null },
      });
    } catch {
      // Network down — pending stays in AsyncStorage
      dispatch({ type: 'SET_SAVING', saving: false });
      dispatch({ type: 'SET_NOTICE', notice: {
        title: 'No connection',
        message: 'Your workout is saved locally. Open the app again when online — it will prompt to retry.',
      }});
    } finally {
      isSavingRef.current = false;
    }
  };


  const goHome = useCallback(() => {
    dispatch({ type: 'CLOSE_MODAL' });
    navigation.navigate('Home');
  }, [navigation]);

  // ── Padding helpers ──────────────────────────────────────────────────────
  const headerPad = { paddingTop: insets.top + 8, paddingLeft: 8 + insets.left, paddingRight: 8 + insets.right };
  const scrollPad = { paddingBottom: insets.bottom + (state.restTimer ? 90 : 20) + 40, paddingLeft: 8 + insets.left, paddingRight: 8 + insets.right };
  const mPad      = { paddingTop: Math.max(20, insets.top + 8), paddingBottom: insets.bottom + 16 };

  // ── Render ───────────────────────────────────────────────────────────────
  return (
    <KeyboardAvoidingView style={s.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>

      {/* ── HEADER ── */}
      <View style={[s.header, headerPad]}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={s.backHit}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
          <Text style={s.backTxt}>←</Text>
        </TouchableOpacity>
        <View style={s.headerCenter}>
          <Text style={s.titleTxt}>{workout.dayName}</Text>
          <Text style={s.subTxt}>{completedSets}/{totalSets} sets</Text>
          <View style={s.bar}>
            <View style={[s.barFill, { width: `${pct * 100}%`, backgroundColor: pct === 1 ? GREEN : GOLD }]} />
          </View>
        </View>
        <TouchableOpacity style={[s.finishBtn, state.saving && { opacity: 0.7 }]}
          onPress={handleFinish} disabled={state.saving}>
          {state.saving
            ? <ActivityIndicator color="#000" size="small" />
            : <Text style={s.finishTxt}>FINISH</Text>}
        </TouchableOpacity>
      </View>

      {/* ── QUOTE STRIP ── */}
      <View style={s.quoteStrip}>
        <Text style={s.quoteTxt}>"{sessionQuote}"</Text>
      </View>

      {/* ── EXERCISE CARDS ── */}
      <ScrollView
        contentContainerStyle={[s.scroll, scrollPad]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
      >
        <View style={s.content}>
          {state.exercises.map((ex, i) => {
            const wu = warmupSets(ex.targetWeight);
            return (
              <View key={`${ex.id}-${i}`} style={s.card}>

                {/* Card header */}
                <View style={s.cardHeader}>
                  <View style={[s.typeTag, ex.isCompound ? s.compound : s.isolation]}>
                    <Text style={[s.typeTagTxt, { color: ex.isCompound ? GOLD : '#888' }]}>
                      {ex.isCompound ? 'COMPOUND' : 'ISOLATION'}
                    </Text>
                  </View>
                  <Text style={s.exName} numberOfLines={1}>{ex.name}</Text>
                  <TouchableOpacity onPress={() => removeExercise(i)}
                    style={s.removeTouchable} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                    <Text style={s.removeX}>✕</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => swapExercise(i)}
                    style={[s.removeTouchable, { marginRight: 8 }]} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                    <Text style={[s.removeX, { color: GOLD }]}>🔄</Text>
                  </TouchableOpacity>
                </View>

                {/* Plateau warning */}
                {ex.plateauWarning && (
                  <View style={s.plateauBadge}>
                    <Text style={s.plateauTxt}>⚠️ Plateau detected — try increasing reps before adding weight</Text>
                  </View>
                )}

                {/* Rest hint + warmup toggle + rest edit */}
                <View style={s.restRow}>
                  <Text style={s.restHint}>{ex.restGuidance?.label ?? (ex.isCompound ? 'Rest 90–120 s' : 'Rest 30–60 s')}</Text>
                  <View style={s.restActions}>
                    {wu.length > 0 && (
                      <TouchableOpacity onPress={() => dispatch({ type: 'TOGGLE_WARMUP', exerciseId: ex.id })}>
                        <Text style={s.warmupToggle}>{state.showWarmup[ex.id] ? 'Hide Warm-Up' : '🔥 Warm-Up'}</Text>
                      </TouchableOpacity>
                    )}
                    <TouchableOpacity onPress={() => dispatch({ type: 'SET_REST_EDIT', exerciseId: ex.id })}>
                      <Text style={s.restEdit}>⏱ Edit</Text>
                    </TouchableOpacity>
                  </View>
                </View>

                {/* Warm-up section */}
                {state.showWarmup[ex.id] && wu.length > 0 && (
                  <View style={s.warmupBox}>
                    <Text style={s.warmupTitle}>WARM-UP SETS (guidance only)</Text>
                    {wu.map((w, wi) => (
                      <View key={wi} style={s.warmupRow}>
                        <Text style={s.warmupPct}>{w.pct}</Text>
                        <Text style={s.warmupWeight}>{w.weight} kg</Text>
                        <Text style={s.warmupReps}>× {w.reps} reps</Text>
                      </View>
                    ))}
                  </View>
                )}

                {/* Column headers */}
                <View style={s.colHeader}>
                  <Text style={[s.colTxt, { width: 28 }]}>#</Text>
                  <Text style={[s.colTxt, { width: 54 }]}>Prev</Text>
                  <Text style={[s.colTxt, { flex: 1 }]}>KG</Text>
                  <Text style={[s.colTxt, { flex: 1 }]}>Reps</Text>
                  <Text style={[s.colTxt, { width: 52 }]}>✓</Text>
                </View>

                {/* Set rows */}
                {ex.sets.map((set, j) => (
                  <Swipeable key={j}
                    renderRightActions={() => (
                      <View style={s.swipeRight}><Text style={s.swipeTxt}>DONE</Text></View>
                    )}
                    onSwipeableOpen={() => !set.completed && toggleComplete(i, j)}
                  >
                    <View style={[s.row, set.completed && s.rowDone]}>
                      <Text style={s.setNum}>{j + 1}</Text>
                      <Text style={s.prev}>
                        {ex.previous?.[j] ? `${ex.previous[j].weight}×${ex.previous[j].reps}` : '–'}
                      </Text>
                      <TextInput
                        style={s.input} value={set.weight} keyboardType="numeric"
                        onChangeText={v => updateSet(i, j, 'weight', v)} />
                      <TextInput
                        style={s.input} value={set.reps} keyboardType="numeric"
                        onChangeText={v => updateSet(i, j, 'reps', v)} />
                      <Animated.View style={{ transform: [{ scale: getDoneAnim(`${i}-${j}`) }] }}>
                        <TouchableOpacity
                          style={[s.checkBtn, set.completed && s.checkDone]}
                          onPress={() => toggleComplete(i, j)} activeOpacity={0.7}>
                          <Text style={{ color: set.completed ? '#000' : '#555', fontWeight: '800', fontSize: 16 }}>✓</Text>
                        </TouchableOpacity>
                      </Animated.View>
                    </View>
                  </Swipeable>
                ))}
              </View>
            );
          })}

          {/* Add Exercise */}
          <TouchableOpacity style={s.addExBtn}
            onPress={() => dispatch({ type: 'SET_ADD_EX_MODAL', open: true })} activeOpacity={0.8}>
            <Text style={s.addExTxt}>+ ADD EXERCISE</Text>
          </TouchableOpacity>

          {/* Quick Notes */}
          <View style={s.notesCard}>
            <Text style={s.notesLabel}>SESSION NOTES</Text>
            <TextInput
              style={s.notesInput}
              value={state.sessionNote}
              onChangeText={v => dispatch({ type: 'SET_NOTE', value: v })}
              placeholder="How did it feel? Any adjustments..."
              placeholderTextColor="#333"
              multiline maxLength={500}
            />
          </View>
        </View>
      </ScrollView>

      {/* ── REST TIMER BAR ── */}
      {state.restTimer && (
        <Animated.View style={[s.restBar, restDone && s.restBarDone, { transform: [{ scale: timerPulse }] }]}>
          <View style={s.restBarTop}>
            <View>
              <Text style={[s.restTimeText, restDone && { color: GREEN }]}>
                {restDone ? '✅ GO!' : formatTime(state.restTimer.left)}
              </Text>
              <Text style={s.restContextTxt}>
                {restDone ? 'Rest complete' : `${state.restTimer.exName} — Set ${state.restTimer.setNum}`}
              </Text>
            </View>
            <View style={s.restControls}>
              {!restDone && (
                <TouchableOpacity style={s.restCtrlBtn} onPress={() => dispatch({ type: 'TOGGLE_PAUSE' })}>
                  <Text style={s.restCtrlTxt}>{state.restTimer.paused ? '▶' : '⏸'}</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity style={s.restCtrlBtn} onPress={() => dispatch({ type: 'STOP_TIMER' })}>
                <Text style={s.restCtrlTxt}>✕</Text>
              </TouchableOpacity>
            </View>
          </View>
          <View style={s.restBarBg}>
            <View style={[s.restBarFill, { width: `${restPct * 100}%` }]} />
          </View>
          {state.restTimer.paused && <Text style={s.pausedLabel}>PAUSED</Text>}
        </Animated.View>
      )}

      {/* ── ADD EXERCISE MODAL ── */}
      <Modal visible={state.addExModal} transparent animationType="slide"
        onRequestClose={() => dispatch({ type: 'SET_ADD_EX_MODAL', open: false })}>
        <View style={s.modalBg}>
          <View style={[s.modal, mPad, { height: '80%' }]}>
            <Text style={s.modalTitle}>Add Exercise</Text>
            <Text style={s.modalSub}>{workout.dayName} · tap to add</Text>
            <ScrollView showsVerticalScrollIndicator={false} style={{ width: '100%' }}>
              {(() => {
                const grouped: Record<string, ExDef[]> = {};
                for (const def of candidateLibrary) {
                  if (!grouped[def.muscleGroup]) grouped[def.muscleGroup] = [];
                  grouped[def.muscleGroup].push(def);
                }
                return Object.entries(grouped).map(([group, defs]) => (
                  <View key={group}>
                    <Text style={s.addExGroupLabel}>{group.toUpperCase()}</Text>
                    {defs.map(def => {
                      const added = existingIds.has(def.id);
                      return (
                        <TouchableOpacity key={def.id}
                          style={[s.addExRow, added && s.addExRowAdded]}
                          onPress={() => !added && addExercise(def)} activeOpacity={added ? 1 : 0.7}>
                          <View style={[s.typeDot, { backgroundColor: def.isCompound ? GOLD : '#444' }]} />
                          <Text style={[s.addExName, added && { color: '#444' }]}>{def.name}</Text>
                          <Text style={[s.addExBadge, added && { color: '#333' }]}>
                            {added ? '✓ Added' : def.isCompound ? 'Compound' : 'Isolation'}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                ));
              })()}
            </ScrollView>
            <TouchableOpacity style={s.modalBtnOutline}
              onPress={() => dispatch({ type: 'SET_ADD_EX_MODAL', open: false })}>
              <Text style={{ color: '#888', fontWeight: '700' }}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ── FINISH CONFIRM MODAL ── */}
      <Modal visible={state.showFinishConfirm} transparent animationType="fade"
        onRequestClose={() => dispatch({ type: 'SET_FINISH_CONFIRM', open: false })}>
        <View style={s.modalBg}>
          <View style={[s.modal, mPad]}>
            <Text style={s.modalTitle}>Finish Workout?</Text>
            <Text style={s.modalSub}>
              {completedSets}/{totalSets} sets completed ({Math.round(pct * 100)}%)
            </Text>
            <TouchableOpacity style={s.modalBtn} onPress={handleFinishConfirmed}>
              <Text style={s.modalBtnTxt}>✅ SAVE & FINISH</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[s.modalBtn, s.modalBtnSecondary]}
              onPress={() => dispatch({ type: 'SET_FINISH_CONFIRM', open: false })}>
              <Text style={[s.modalBtnTxt, { color: '#888' }]}>Keep Going</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ── COACH EFFORT MODAL ── */}
      <Modal visible={state.coachOpen} transparent animationType="fade"
        onRequestClose={() => dispatch({ type: 'CLOSE_COACH' })}>
        <View style={s.modalBg}>
          <View style={[s.modal, mPad]}>
            <Text style={s.modalTitle}>How did it feel?</Text>
            <Text style={s.modalSub}>You hit the top of your range. Rate each exercise.</Text>
            <ScrollView style={{ width: '100%', maxHeight: 280 }} keyboardShouldPersistTaps="handled">
              {state.exercises.filter(exerciseHitTopRange).map(ex => (
                <View key={ex.id} style={s.coachBlock}>
                  <Text style={s.coachExName}>{ex.name}</Text>
                  <View style={s.chipRow}>
                    {(['easy','challenging','max'] as const).map(key => (
                      <TouchableOpacity key={key}
                        style={[s.chip, state.coachEffortById[ex.id] === key && s.chipOn]}
                        onPress={() => dispatch({ type: 'SET_COACH_EFFORT', exerciseId: ex.id, effort: key })}
                        activeOpacity={0.75}>
                        <Text style={[s.chipTxt, state.coachEffortById[ex.id] === key && s.chipTxtOn]}>
                          {key === 'max' ? 'Max effort' : key.charAt(0).toUpperCase() + key.slice(1)}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>

                  <Text style={[s.coachExName, { marginTop: 12, fontSize: 13, color: '#888' }]}>Intensity (RPE 1-10)</Text>
                  <View style={s.chipRow}>
                    {[7, 8, 9, 10].map(val => (
                      <TouchableOpacity key={val}
                        style={[s.chip, state.coachRpeById[ex.id] === val && s.chipOn, { paddingHorizontal: 12 }]}
                        onPress={() => dispatch({ type: 'SET_RPE', exerciseId: ex.id, rpe: val })}
                        activeOpacity={0.75}>
                        <Text style={[s.chipTxt, state.coachRpeById[ex.id] === val && s.chipTxtOn]}>{val}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              ))}
            </ScrollView>
            <TouchableOpacity style={s.grindRow} onPress={() => dispatch({ type: 'TOGGLE_GRIND' })}>
              <Text style={s.grindTxt}>{state.coachGrind ? '☑' : '☐'} Grind / ugly reps today</Text>
            </TouchableOpacity>
            <TouchableOpacity style={s.modalBtn} onPress={confirmCoachAndSave}>
              <Text style={s.modalBtnTxt}>SAVE WORKOUT</Text>
            </TouchableOpacity>
            <TouchableOpacity style={{ marginTop: 10 }}
              onPress={() => dispatch({ type: 'CLOSE_COACH' })}>
              <Text style={{ color: '#555', textAlign: 'center' }}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ── REST PRESET MODAL ── */}
      <Modal visible={!!state.restEditId} transparent animationType="fade"
        onRequestClose={() => dispatch({ type: 'SET_REST_EDIT', exerciseId: null })}>
        <View style={s.modalBg}>
          <View style={[s.modal, mPad]}>
            <Text style={s.modalTitle}>Rest Duration</Text>
            <View style={s.restPresetGrid}>
              {REST_PRESETS.map(sec => (
                <TouchableOpacity key={sec}
                  style={[s.restPresetBtn, state.restEditId && state.restSecById[state.restEditId] === sec && s.restPresetActive]}
                  onPress={() => state.restEditId && dispatch({ type: 'SET_REST_SEC', exerciseId: state.restEditId, sec })}>
                  <Text style={s.restPresetTxt}>{formatTime(sec)}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <TouchableOpacity style={{ marginTop: 8 }}
              onPress={() => dispatch({ type: 'SET_REST_EDIT', exerciseId: null })}>
              <Text style={{ color: '#555', textAlign: 'center' }}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ── SUCCESS MODAL ── */}
      <Modal visible={state.showModal} transparent animationType="fade" onRequestClose={goHome}>
        <View style={s.modalBg}>
          <View style={[s.modal, mPad]}>
            <Text style={s.modalTitle}>MISSION COMPLETE ⚡</Text>
            <Text style={s.modalSub}>🔥 Streak: {state.successStreak} days</Text>
            {state.newTrophies.length > 0 && (
              <View style={s.trophyBox}>
                <Text style={s.trophyTitle}>🏆 New Trophy!</Text>
                {state.newTrophies.map(id => (
                  <Text key={id} style={s.trophyLine}>{id.replace(/_/g, ' ').toUpperCase()}</Text>
                ))}
              </View>
            )}
            {(state.sessionCoachNotes?.deloads?.length ?? 0) > 0 && (
              <View style={s.deloadBox}>
                {state.sessionCoachNotes!.deloads.map((line, idx) => (
                  <Text key={idx} style={s.deloadLine}>{line}</Text>
                ))}
              </View>
            )}
            {state.postLogLines.length > 0
              ? <View style={s.improveBox}>{state.postLogLines.map((l, i) => <Text key={i} style={s.improveLine}>{l}</Text>)}</View>
              : <Text style={s.noImprove}>Stay consistent — gains compound over time.</Text>}
            <View style={s.coachTipBox}>
              <Text style={s.coachTipTxt}>{coachTip(state.userGoal, state.savedImprovements)}</Text>
            </View>
            <TouchableOpacity style={s.modalBtn} onPress={goHome}>
              <Text style={s.modalBtnTxt}>RETURN HOME</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ── NOTICE MODAL ── */}
      <Modal visible={!!state.notice} transparent animationType="fade"
        onRequestClose={() => dispatch({ type: 'SET_NOTICE', notice: null })}>
        <View style={s.modalBg}>
          <View style={[s.modal, mPad]}>
            <Text style={s.modalTitle}>{state.notice?.title}</Text>
            <Text style={s.modalSub}>{state.notice?.message}</Text>
            <TouchableOpacity style={s.modalBtn}
              onPress={() => dispatch({ type: 'SET_NOTICE', notice: null })}>
              <Text style={s.modalBtnTxt}>OK</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

    </KeyboardAvoidingView>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// STYLES
// ─────────────────────────────────────────────────────────────────────────────

const s = StyleSheet.create({
  container:  { flex: 1, backgroundColor: BG },
  header:     { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 10, gap: 8 },
  backHit:    { minWidth: 44, minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  backTxt:    { color: GOLD, fontSize: 24 },
  headerCenter:{ flex: 1, alignItems: 'center' },
  titleTxt:   { color: '#FFF', fontWeight: '800', fontSize: 16 },
  subTxt:     { color: '#555', fontSize: 12 },
  bar:        { width: '80%', height: 4, backgroundColor: '#1A1A1A', borderRadius: 10, marginTop: 5 },
  barFill:    { height: '100%', borderRadius: 10 },
  finishBtn:  { backgroundColor: GREEN, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10, minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  finishTxt:  { fontWeight: '900', color: '#000', fontSize: 12 },

  quoteStrip: { paddingHorizontal: 16, paddingBottom: 8 },
  quoteTxt:   { color: '#3A3A3A', fontSize: 11, fontStyle: 'italic', textAlign: 'center' },

  scroll:    { paddingTop: 4, flexGrow: 1 },
  content:   { width: '100%', maxWidth: 440, alignSelf: 'center' },

  card:       { backgroundColor: CARD, borderRadius: 14, padding: 14, marginBottom: 14, borderWidth: 1, borderColor: '#1C1C1C' },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  typeTag:    { paddingHorizontal: 6, paddingVertical: 3, borderRadius: 5 },
  compound:   { backgroundColor: '#1C1400' },
  isolation:  { backgroundColor: '#1A1A1A' },
  typeTagTxt: { fontSize: 8, fontWeight: '900', letterSpacing: 1 },
  exName:     { color: '#FFF', fontWeight: '700', fontSize: 14, flex: 1 },
  removeTouchable:{ minWidth: 32, minHeight: 32, justifyContent: 'center', alignItems: 'center' },
  removeX:    { color: '#2C2C2C', fontSize: 18, fontWeight: '700' },

  plateauBadge:{ backgroundColor: '#1A1000', borderRadius: 8, padding: 8, marginBottom: 8, borderWidth: 1, borderColor: '#3D2B00' },
  plateauTxt:  { color: AMBER, fontSize: 11, lineHeight: 16 },

  restRow:    { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  restHint:   { color: '#555', fontSize: 11 },
  restActions:{ flexDirection: 'row', gap: 12, alignItems: 'center' },
  warmupToggle:{ color: AMBER, fontSize: 11, fontWeight: '700' },
  restEdit:   { color: GOLD, fontSize: 11, fontWeight: '700' },

  warmupBox:  { backgroundColor: '#0F0F0F', borderRadius: 8, padding: 10, marginBottom: 10, borderWidth: 1, borderColor: '#1C1C1C' },
  warmupTitle:{ color: '#555', fontSize: 9, fontWeight: '700', letterSpacing: 1, marginBottom: 8 },
  warmupRow:  { flexDirection: 'row', alignItems: 'center', marginBottom: 4 },
  warmupPct:  { color: AMBER, fontWeight: '700', fontSize: 12, width: 36 },
  warmupWeight:{ color: '#FFF', fontSize: 13, fontWeight: '700', width: 60 },
  warmupReps: { color: '#666', fontSize: 12 },

  colHeader:  { flexDirection: 'row', alignItems: 'center', marginBottom: 6, paddingHorizontal: 2 },
  colTxt:     { color: '#333', fontSize: 10, fontWeight: '700', textAlign: 'center', textTransform: 'uppercase' },
  row:        { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8, minHeight: 48, paddingHorizontal: 2 },
  rowDone:    { opacity: 0.55 },
  setNum:     { width: 28, color: '#555', textAlign: 'center', fontSize: 13 },
  prev:       { width: 54, color: '#444', fontSize: 11, textAlign: 'center' },
  input:      { flex: 1, minWidth: 48, maxWidth: 90, minHeight: 48, backgroundColor: '#1A1A1A', color: '#FFF', marginHorizontal: 4, textAlign: 'center', borderRadius: 8, paddingVertical: 10, fontSize: 16, borderWidth: 1, borderColor: '#252525' },
  checkBtn:   { width: 52, minHeight: 48, backgroundColor: '#1A1A1A', justifyContent: 'center', alignItems: 'center', borderRadius: 8, borderWidth: 1, borderColor: '#252525' },
  checkDone:  { backgroundColor: GREEN, borderColor: GREEN },
  swipeRight: { backgroundColor: GREEN, justifyContent: 'center', alignItems: 'center', width: 80, borderRadius: 8, minHeight: 48 },
  swipeTxt:   { color: '#000', fontWeight: '800', fontSize: 12 },

  addExBtn:   { borderStyle: 'dashed', borderWidth: 1, borderColor: '#2C2C2C', borderRadius: 12, paddingVertical: 16, alignItems: 'center', marginBottom: 14 },
  addExTxt:   { color: GOLD, fontWeight: '800', fontSize: 14, letterSpacing: 1 },

  notesCard:  { backgroundColor: CARD, borderRadius: 14, padding: 14, marginBottom: 14, borderWidth: 1, borderColor: '#1C1C1C' },
  notesLabel: { color: '#444', fontSize: 10, fontWeight: '700', letterSpacing: 1.5, marginBottom: 10 },
  notesInput: { color: '#FFF', fontSize: 14, minHeight: 72, textAlignVertical: 'top' },

  restBar:    { position: 'absolute', bottom: 0, left: 0, right: 0, backgroundColor: '#1C1400', borderTopWidth: 1, borderTopColor: GOLD + '44', paddingTop: 12, paddingBottom: 18, paddingHorizontal: 16 },
  restBarDone:{ backgroundColor: '#0D200D', borderTopColor: GREEN + '44' },
  restBarTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  restTimeText:{ color: GOLD, fontWeight: '900', fontSize: 26 },
  restContextTxt:{ color: '#666', fontSize: 11, marginTop: 2 },
  restControls:{ flexDirection: 'row', gap: 12 },
  restCtrlBtn:{ backgroundColor: '#1C1C1C', borderRadius: 8, width: 40, height: 40, justifyContent: 'center', alignItems: 'center' },
  restCtrlTxt:{ color: '#FFF', fontSize: 16 },
  restBarBg:  { height: 4, backgroundColor: '#2A2A2A', borderRadius: 3 },
  restBarFill:{ height: '100%', backgroundColor: GOLD, borderRadius: 3 },
  pausedLabel:{ color: AMBER, fontSize: 10, fontWeight: '700', textAlign: 'center', marginTop: 6, letterSpacing: 2 },

  modalBg:    { flex: 1, backgroundColor: 'rgba(0,0,0,0.92)', justifyContent: 'center', alignItems: 'center', ...(Platform.OS === 'web' ? { position: 'fixed' as any, top: 0, left: 0, right: 0, bottom: 0 } : {}) },
  modal:      { width: '92%', maxWidth: 400, backgroundColor: '#0F0F0F', padding: 22, borderRadius: 18, alignItems: 'center', borderWidth: 1, borderColor: GOLD + '22' },
  modalTitle: { color: '#FFF', fontWeight: '900', fontSize: 20, marginBottom: 6, textAlign: 'center' },
  modalSub:   { color: '#666', fontSize: 13, textAlign: 'center', marginBottom: 16, lineHeight: 18 },
  modalBtn:   { backgroundColor: GOLD, paddingVertical: 14, paddingHorizontal: 32, borderRadius: 12, marginTop: 12, width: '100%', alignItems: 'center' },
  modalBtnTxt:{ color: '#000', fontWeight: '900', fontSize: 14 },
  modalBtnOutline:{ borderWidth: 1, borderColor: '#2C2C2C', paddingVertical: 12, width: '100%', alignItems: 'center', borderRadius: 10, marginTop: 10 },
  modalBtnSecondary:{ backgroundColor: '#1A1A1A' },

  addExGroupLabel:{ color: GOLD, fontSize: 11, fontWeight: '800', letterSpacing: 1.5, marginTop: 16, marginBottom: 6 },
  addExRow:       { flexDirection: 'row', alignItems: 'center', backgroundColor: '#161616', borderRadius: 10, padding: 12, marginBottom: 8, gap: 10 },
  addExRowAdded:  { opacity: 0.35 },
  typeDot:        { width: 8, height: 8, borderRadius: 4 },
  addExName:      { color: '#DDD', fontSize: 14, flex: 1 },
  addExBadge:     { color: '#666', fontSize: 11 },

  coachBlock: { marginBottom: 16, width: '100%' },
  coachExName:{ color: '#DDD', fontWeight: '700', marginBottom: 8, fontSize: 14 },
  chipRow:    { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  chip:       { borderWidth: 1, borderColor: '#2C2C2C', backgroundColor: '#161616', paddingVertical: 9, paddingHorizontal: 14, borderRadius: 10 },
  chipOn:     { backgroundColor: GOLD, borderColor: GOLD },
  chipTxt:    { color: '#888', fontWeight: '700', fontSize: 12 },
  chipTxtOn:  { color: '#000' },
  grindRow:   { width: '100%', paddingVertical: 10 },
  grindTxt:   { color: '#888', fontSize: 13 },

  restPresetGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 10, marginBottom: 8, width: '100%' },
  restPresetBtn:  { backgroundColor: '#1A1A1A', paddingVertical: 12, paddingHorizontal: 14, borderRadius: 10, borderWidth: 1, borderColor: '#333', minWidth: 68, alignItems: 'center' },
  restPresetActive:{ borderColor: GOLD, backgroundColor: '#2A1F00' },
  restPresetTxt:  { color: '#FFF', fontWeight: '700', fontSize: 14 },

  trophyBox:   { backgroundColor: '#1A1400', borderWidth: 1, borderColor: GOLD + '44', borderRadius: 12, padding: 12, marginBottom: 10, width: '100%' },
  trophyTitle: { color: GOLD, fontWeight: '800', fontSize: 13, marginBottom: 6 },
  trophyLine:  { color: '#FFD700', fontSize: 13 },
  deloadBox:   { backgroundColor: '#1A0E00', borderRadius: 10, padding: 12, marginBottom: 10, borderWidth: 1, borderColor: '#3D2200', width: '100%' },
  deloadLine:  { color: AMBER, fontSize: 13, lineHeight: 20 },
  improveBox:  { backgroundColor: '#0D1A0D', borderRadius: 10, padding: 12, marginBottom: 10, width: '100%', borderWidth: 1, borderColor: '#1A3C1A' },
  improveLine: { color: '#B9F6CA', fontSize: 13, lineHeight: 22 },
  noImprove:   { color: '#444', fontSize: 13, marginBottom: 14, textAlign: 'center' },
  coachTipBox: { backgroundColor: '#0A0A1A', borderRadius: 10, padding: 12, marginBottom: 4, width: '100%', borderWidth: 1, borderColor: '#1C1C3C' },
  coachTipTxt: { color: '#8888CC', fontSize: 12, lineHeight: 18, textAlign: 'center' },
});