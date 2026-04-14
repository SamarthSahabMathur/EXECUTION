// @ts-nocheck
/**
 * WorkoutScreen.tsx — Full Feature Set
 *
 * NEW vs previous version:
 *  ✅ Rest timer: pause/resume, shows exercise name + set number
 *  ✅ Add exercise modal (filtered by day type)
 *  ✅ Remove exercise (X button per card)
 *  ✅ Warm-up set generator (40/60/80% of working weight)
 *  ✅ Plateau warning badge (from backend data)
 *  ✅ Quick session notes
 *  ✅ Finish confirmation modal
 *  ✅ Removed 60% completion restriction
 *  ✅ Motivational quote shown at session start
 *  ✅ Light AI coach tip in success modal (rule-based)
 *  ✅ Animated DONE button
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View, Text, ScrollView, StyleSheet, TextInput,
  TouchableOpacity, Modal, Platform, KeyboardAvoidingView,
  ActivityIndicator, Animated, Alert,
} from 'react-native';
import { Swipeable } from 'react-native-gesture-handler';
import Haptic from 'react-native-haptic-feedback';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { API_URL } from '../api/config';

const GOLD  = '#F5C518';
const BG    = '#0A0A0A';
const CARD  = '#111';
const GREEN = '#4CAF50';
const AMBER = '#FFB74D';

// ── Motivational Quotes ───────────────────────────────────────────────────────

const QUOTES = [
  'Discipline beats motivation every time.',
  'One more rep changes everything.',
  'The iron never lies.',
  'Pain is temporary. Gains are forever.',
  'Your only competition is who you were yesterday.',
  'Every rep is a vote for the person you want to become.',
  'Get comfortable being uncomfortable.',
  'Strong is not a look. It is a decision.',
  'You do not find the will to win. You build it.',
  'Champions train. Losers complain.',
];

function randomQuote() {
  return QUOTES[Math.floor(Math.random() * QUOTES.length)];
}

// ── Local Exercise Library (for Add Exercise modal) ───────────────────────────

type ExDef = {
  id: string; name: string; muscleGroup: string;
  isCompound: boolean; type: string[]; // 'push'|'pull'|'legs'|'upper'|'lower'
};

const LOCAL_LIBRARY: ExDef[] = [
  // PUSH
  { id: 'bench',      name: 'Bench Press',          muscleGroup: 'Chest',     isCompound: true,  type: ['push', 'upper'] },
  { id: 'incline_db', name: 'Incline DB Press',     muscleGroup: 'Chest',     isCompound: true,  type: ['push', 'upper'] },
  { id: 'pushup',     name: 'Push-Up',              muscleGroup: 'Chest',     isCompound: true,  type: ['push', 'upper'] },
  { id: 'cable_fly',  name: 'Cable Fly',            muscleGroup: 'Chest',     isCompound: false, type: ['push', 'upper'] },
  { id: 'ohp',        name: 'Overhead Press',       muscleGroup: 'Shoulders', isCompound: true,  type: ['push', 'upper'] },
  { id: 'lat_raise',  name: 'Lateral Raise',        muscleGroup: 'Shoulders', isCompound: false, type: ['push', 'upper'] },
  { id: 'pushdown',   name: 'Tricep Pushdown',      muscleGroup: 'Arms',      isCompound: false, type: ['push', 'upper'] },
  { id: 'skull_crusher', name: 'Skull Crusher',     muscleGroup: 'Arms',      isCompound: false, type: ['push', 'upper'] },
  // PULL
  { id: 'row',        name: 'Barbell Row',          muscleGroup: 'Back',      isCompound: true,  type: ['pull', 'upper'] },
  { id: 'db_row',     name: 'One-Arm DB Row',       muscleGroup: 'Back',      isCompound: true,  type: ['pull', 'upper'] },
  { id: 'lat_pulldown', name: 'Lat Pulldown',       muscleGroup: 'Back',      isCompound: true,  type: ['pull', 'upper'] },
  { id: 'pullup',     name: 'Pull-Up',              muscleGroup: 'Back',      isCompound: true,  type: ['pull', 'upper'] },
  { id: 'seated_row', name: 'Seated Cable Row',     muscleGroup: 'Back',      isCompound: true,  type: ['pull', 'upper'] },
  { id: 'face_pull',  name: 'Face Pull',            muscleGroup: 'Shoulders', isCompound: false, type: ['pull', 'upper'] },
  { id: 'curl',       name: 'DB Bicep Curl',        muscleGroup: 'Arms',      isCompound: false, type: ['pull', 'upper'] },
  { id: 'hammer_curl',name: 'Hammer Curl',          muscleGroup: 'Arms',      isCompound: false, type: ['pull', 'upper'] },
  // LEGS
  { id: 'sq',         name: 'Back Squat',           muscleGroup: 'Legs',      isCompound: true,  type: ['legs', 'lower'] },
  { id: 'deadlift',   name: 'Deadlift',             muscleGroup: 'Legs',      isCompound: true,  type: ['legs', 'lower'] },
  { id: 'rdl',        name: 'Romanian Deadlift',    muscleGroup: 'Legs',      isCompound: true,  type: ['legs', 'lower'] },
  { id: 'leg_press',  name: 'Leg Press',            muscleGroup: 'Legs',      isCompound: true,  type: ['legs', 'lower'] },
  { id: 'split_sq',   name: 'Bulgarian Split Squat',muscleGroup: 'Legs',      isCompound: true,  type: ['legs', 'lower'] },
  { id: 'leg_curl',   name: 'Leg Curl',             muscleGroup: 'Legs',      isCompound: false, type: ['legs', 'lower'] },
  { id: 'leg_ext',    name: 'Leg Extension',        muscleGroup: 'Legs',      isCompound: false, type: ['legs', 'lower'] },
  { id: 'calf_raise', name: 'Calf Raise',           muscleGroup: 'Legs',      isCompound: false, type: ['legs', 'lower'] },
  // CORE
  { id: 'plank',      name: 'Plank',                muscleGroup: 'Core',      isCompound: false, type: ['legs', 'lower', 'upper', 'push', 'pull'] },
  { id: 'ab_wheel',   name: 'Ab Wheel Rollout',     muscleGroup: 'Core',      isCompound: false, type: ['legs', 'lower', 'upper', 'push', 'pull'] },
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

// ── Types ─────────────────────────────────────────────────────────────────────

type SetType        = { weight: string; reps: string; completed: boolean };
type PrevSet        = { weight: number; reps: number };
type RestGuidance   = { label: string; secondsMin: number; secondsMax: number };

type ExerciseType = {
  id: string; name: string; muscleGroup: string;
  isCompound: boolean; repRange: number[];
  targetWeight: number; targetSets: number;
  previous?: PrevSet[];
  sets: SetType[];
  restGuidance?: RestGuidance;
  plateauWarning?: boolean;
};

type RestTimerState = {
  exerciseId: string;
  exName: string;
  setNum: number;
  total: number;
  left: number;
  paused: boolean;
};

// ── Helpers ───────────────────────────────────────────────────────────────────

function triggerHaptic(kind: 'impactMedium' | 'impactLight' | 'notificationSuccess') {
  if (Platform.OS === 'web') return;
  try { Haptic.trigger(kind); } catch { /* native module missing */ }
}

function formatTime(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m > 0 ? `${m}:${String(s).padStart(2, '0')}` : `${s}s`;
}

function defaultRestSec(ex: ExerciseType) {
  const g = ex.restGuidance;
  if (g && typeof g.secondsMin === 'number') {
    return Math.round((g.secondsMin + (g.secondsMax ?? g.secondsMin)) / 2);
  }
  return ex.isCompound ? 105 : 45;
}

function exerciseHitTopRange(ex: ExerciseType) {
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

// Rule-based coach tip for session summary
function coachTip(goal: string, improvements: unknown[]): string {
  const hasGains = (improvements || []).some((r: any) => r.type === 'peak' || r.type === 'weight');
  const g = String(goal || '').toLowerCase();
  if (hasGains) return '🔥 New strength peak — progressive overload is working. Stay consistent.';
  if (g.includes('fat') || g.includes('loss')) return '🥗 Recovery is part of fat loss. Prioritize protein and sleep tonight.';
  if (g.includes('bulk') || g.includes('muscle') || g.includes('gain')) return '🍗 Eat your calories within 2hrs post-session — muscle protein synthesis is highest now.';
  return '💪 Consistency over intensity. Show up again tomorrow.';
}

const REST_PRESETS = [30, 45, 60, 90, 120, 180];

// ── Component ─────────────────────────────────────────────────────────────────

export default function WorkoutScreen({ route, navigation }: any) {
  const insets   = useSafeAreaInsets();
  const { workout } = route.params;

  // Session quote (stable for this session)
  const [sessionQuote] = useState(randomQuote());

  const initExercises: ExerciseType[] = (workout.exercises || []).slice(0, 7).map((ex: any) => ({
    id:             ex.id || '',
    name:           ex.name,
    muscleGroup:    ex.muscleGroup || '',
    isCompound:     !!ex.isCompound,
    repRange:       ex.repRange || [6, 10],
    targetWeight:   ex.targetWeight || 20,
    targetSets:     ex.targetSets  || 3,
    previous:       ex.previous    || [],
    restGuidance:   ex.restGuidance,
    plateauWarning: !!ex.plateauWarning,
    sets: Array.from({ length: ex.targetSets || 3 }, () => ({
      weight:    String(ex.targetWeight || 20),
      reps:      String(ex.repRange?.[0] || 8),
      completed: false,
    })),
  }));

  // ── State ─────────────────────────────────────────────────────────────────
  const [exercises,      setExercises]      = useState<ExerciseType[]>(initExercises);
  const [saving,         setSaving]         = useState(false);
  const [showModal,      setShowModal]      = useState(false);
  const [postLogLines,   setPostLogLines]   = useState<string[]>([]);
  const [notice,         setNotice]         = useState<{ title: string; message: string } | null>(null);
  const [coachOpen,      setCoachOpen]      = useState(false);
  const [coachEffortById,setCoachEffortById]= useState<Record<string, string>>({});
  const [coachGrind,     setCoachGrind]     = useState(false);
  const [sessionCoachNotes, setSessionCoachNotes] = useState<{ deloads: string[]; recovery: string | null } | null>(null);
  const [newTrophies,    setNewTrophies]    = useState<string[]>([]);
  const [sessionNote,    setSessionNote]    = useState('');
  const [showFinishConfirm, setShowFinishConfirm] = useState(false);
  const [savedImprovements, setSavedImprovements] = useState<any[]>([]);
  const [successStreak, setSuccessStreak]   = useState(0);
  const [userGoal,      setUserGoal]        = useState('');

  // Add exercise modal
  const [addExModal,    setAddExModal]      = useState(false);

  // Warmup toggles per exercise id
  const [showWarmup,    setShowWarmup]      = useState<Record<string, boolean>>({});

  // Rest timer state
  const [restTimer, setRestTimer]   = useState<RestTimerState | null>(null);
  const [restSecById, setRestSecById] = useState<Record<string, number>>(() => {
    const m: Record<string, number> = {};
    initExercises.forEach(ex => { if (ex.id) m[ex.id] = defaultRestSec(ex); });
    return m;
  });
  const [restEditId, setRestEditId] = useState<string | null>(null);

  const timerPulse = useRef(new Animated.Value(1)).current;
  const doneAnims  = useRef<Record<string, Animated.Value>>({}).current;

  // Animated value for a DONE button
  const getDoneAnim = (key: string) => {
    if (!doneAnims[key]) doneAnims[key] = new Animated.Value(1);
    return doneAnims[key];
  };

  // ── Timer countdown ────────────────────────────────────────────────────────
  useEffect(() => {
    if (!restTimer || restTimer.paused || restTimer.left <= 0) return;
    const t = setTimeout(() => {
      setRestTimer(prev => prev ? { ...prev, left: prev.left - 1 } : null);
    }, 1000);
    return () => clearTimeout(t);
  }, [restTimer]);

  // At zero — haptic + pulse + auto-dismiss
  useEffect(() => {
    if (restTimer?.left !== 0) return;
    triggerHaptic('notificationSuccess');
    Animated.sequence([
      Animated.timing(timerPulse, { toValue: 1.25, duration: 160, useNativeDriver: true }),
      Animated.timing(timerPulse, { toValue: 1,    duration: 160, useNativeDriver: true }),
      Animated.timing(timerPulse, { toValue: 1.15, duration: 120, useNativeDriver: true }),
      Animated.timing(timerPulse, { toValue: 1,    duration: 120, useNativeDriver: true }),
    ]).start();
    const t = setTimeout(() => setRestTimer(null), 5000);
    return () => clearTimeout(t);
  }, [restTimer?.left]);

  // ── Set handlers ──────────────────────────────────────────────────────────

  const updateSet = useCallback((exIdx: number, setIdx: number, field: 'weight' | 'reps', value: string) => {
    setExercises(prev => {
      const updated = [...prev];
      updated[exIdx] = {
        ...updated[exIdx],
        sets: updated[exIdx].sets.map((s, i) =>
          i === setIdx ? { ...s, [field]: value } : s
        ),
      };
      return updated;
    });
  }, []);

  const toggleComplete = useCallback((exIdx: number, setIdx: number) => {
    setExercises(prev => {
      const updated = [...prev];
      const ex      = { ...updated[exIdx] };
      const sets    = [...ex.sets];
      sets[setIdx]  = { ...sets[setIdx], completed: !sets[setIdx].completed };
      ex.sets       = sets;
      updated[exIdx] = ex;

      const nowDone = sets[setIdx].completed;
      triggerHaptic(nowDone ? 'impactMedium' : 'impactLight');

      // Animate the DONE button
      const anim = getDoneAnim(`${exIdx}-${setIdx}`);
      Animated.sequence([
        Animated.timing(anim, { toValue: 0.82, duration: 80, useNativeDriver: true }),
        Animated.timing(anim, { toValue: 1,    duration: 120, useNativeDriver: true }),
      ]).start();

      if (nowDone) {
        const restSec = restSecById[ex.id] ?? defaultRestSec(ex);
        setRestTimer({
          exerciseId: ex.id,
          exName:     ex.name,
          setNum:     setIdx + 1,
          total:      restSec,
          left:       restSec,
          paused:     false,
        });
      }
      return updated;
    });
  }, [restSecById]);

  // ── Exercise management ───────────────────────────────────────────────────

  const addExercise = useCallback((def: ExDef) => {
    const existingIds = new Set(exercises.map(e => e.id));
    if (existingIds.has(def.id)) {
      setNotice({ title: 'Already added', message: `${def.name} is already in this session.` });
      return;
    }
    const restSec = def.isCompound ? 105 : 45;
    const newEx: ExerciseType = {
      id:           def.id,
      name:         def.name,
      muscleGroup:  def.muscleGroup,
      isCompound:   def.isCompound,
      repRange:     def.isCompound ? [6, 10] : [10, 15],
      targetWeight: 20,
      targetSets:   3,
      previous:     [],
      restGuidance: def.isCompound
        ? { label: 'Rest 90–120 s', secondsMin: 90, secondsMax: 120 }
        : { label: 'Rest 30–60 s',  secondsMin: 30, secondsMax: 60 },
      plateauWarning: false,
      sets: [
        { weight: '20', reps: String(def.isCompound ? 6 : 10), completed: false },
        { weight: '20', reps: String(def.isCompound ? 6 : 10), completed: false },
        { weight: '20', reps: String(def.isCompound ? 6 : 10), completed: false },
      ],
    };
    setExercises(prev => [...prev, newEx]);
    setRestSecById(prev => ({ ...prev, [def.id]: restSec }));
    setAddExModal(false);
  }, [exercises]);

  const removeExercise = useCallback((exIdx: number) => {
    Alert.alert(
      'Remove Exercise?',
      `Remove ${exercises[exIdx].name} from this session?`,
      [
        { text: 'Cancel',  style: 'cancel' },
        { text: 'Remove',  style: 'destructive', onPress: () => {
            setExercises(prev => prev.filter((_, i) => i !== exIdx));
        }},
      ]
    );
  }, [exercises]);

  // ── Progress ──────────────────────────────────────────────────────────────

  const completed = exercises.reduce((acc, ex) => acc + ex.sets.filter(s => s.completed).length, 0);
  const total     = exercises.reduce((acc, ex) => acc + ex.sets.length, 0);
  const pct       = total > 0 ? (completed / total) : 0;

  // ── Finish flow ───────────────────────────────────────────────────────────

  const handleFinish = () => {
    if (exercises.some(ex => !ex.id)) {
      setNotice({ title: 'Cannot save', message: 'Some exercises have missing IDs. Please re-open this workout.' });
      return;
    }
    // No 60% restriction — show confirmation
    setShowFinishConfirm(true);
  };

  const buildExercisePayload = (effortById: Record<string, string>) =>
    exercises.map(ex => ({
      id: ex.id, name: ex.name, muscleGroup: ex.muscleGroup,
      isCompound: ex.isCompound, repRange: ex.repRange,
      targetWeight: ex.targetWeight,
      sets: ex.sets.map(s => ({
        weight:    parseFloat(s.weight)  || 0,
        reps:      parseInt(s.reps, 10)  || 0,
        completed: s.completed,
      })),
      ...(exerciseHitTopRange(ex) ? { effort: effortById[ex.id] || 'challenging' } : {}),
    }));

  function formatImprovements(raw: unknown): string[] {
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

  const postWorkoutLog = async (grindThisSession: boolean, effortById: Record<string, string>) => {
    setSaving(true);
    try {
      const res  = await fetch(`${API_URL}/workout/log`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dayName: workout.dayName,
          grindThisSession,
          exercises: buildExercisePayload(effortById),
          notes: sessionNote.trim(),
        }),
      });
      let json: any = {};
      try { json = await res.json(); } catch { /* non-JSON */ }
      if (!res.ok || json.success === false) {
        setNotice({ title: 'Save failed', message: json.error || 'Could not save.' });
        return;
      }
      const deloads  = (json.deloadFeedback || []).filter((x: any) => typeof x === 'string');
      const recovery = typeof json.recoveryHint === 'string' ? json.recoveryHint : null;
      setSessionCoachNotes({ deloads, recovery });
      setSavedImprovements(Array.isArray(json.improvements) ? json.improvements : []);
      setPostLogLines(formatImprovements(json.improvements));
      setNewTrophies(Array.isArray(json.newTrophies) ? json.newTrophies : []);
      setSuccessStreak(json.streak || 0);
      setUserGoal(json.goal || '');
      setRestTimer(null);
      setShowModal(true);
    } catch {
      setNotice({ title: 'Save failed', message: 'Network error. Is backend running?' });
    } finally { setSaving(false); }
  };

  const handleFinishConfirmed = () => {
    setShowFinishConfirm(false);
    const needCoach = exercises.filter(exerciseHitTopRange);
    if (needCoach.length) {
      const init: Record<string, string> = {};
      needCoach.forEach(ex => { init[ex.id] = 'challenging'; });
      setCoachEffortById(init);
      setCoachGrind(false);
      setCoachOpen(true);
      return;
    }
    void postWorkoutLog(false, {});
  };

  const confirmCoachAndSave = () => {
    setCoachOpen(false);
    void postWorkoutLog(coachGrind, coachEffortById);
  };

  const goHome = () => {
    setShowModal(false);
    setPostLogLines([]);
    setSessionCoachNotes(null);
    setNewTrophies([]);
    navigation.navigate('Home');
  };

  // ── Layout helpers ────────────────────────────────────────────────────────
  const headerPad = { paddingTop: insets.top + 8, paddingLeft: 8 + insets.left, paddingRight: 8 + insets.right };
  const scrollPad = { paddingBottom: insets.bottom + (restTimer ? 90 : 20) + 40, paddingLeft: 8 + insets.left, paddingRight: 8 + insets.right };
  const modalPad  = { paddingTop: Math.max(20, insets.top + 8), paddingBottom: insets.bottom + 16 };

  const restPct  = restTimer ? (restTimer.left / restTimer.total) : 0;
  const restDone = restTimer?.left === 0;

  const candidateLibrary = exercisesForDay(workout.dayName);
  const existingIds      = new Set(exercises.map(e => e.id));

  return (
    <KeyboardAvoidingView
      style={s.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      {/* ── HEADER ────────────────────────────────────────────────────────── */}
      <View style={[s.header, headerPad]}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={s.backHit} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
          <Text style={s.backTxt}>←</Text>
        </TouchableOpacity>
        <View style={s.headerCenter}>
          <Text style={s.titleTxt}>{workout.dayName}</Text>
          <Text style={s.subTxt}>{completed}/{total} sets</Text>
          <View style={s.bar}>
            <View style={[s.barFill, { width: `${pct * 100}%`, backgroundColor: pct === 1 ? GREEN : GOLD }]} />
          </View>
        </View>
        <TouchableOpacity style={[s.finishBtn, saving && { opacity: 0.7 }]}
          onPress={handleFinish} disabled={saving}>
          {saving
            ? <ActivityIndicator color="#000" size="small" />
            : <Text style={s.finishTxt}>FINISH</Text>}
        </TouchableOpacity>
      </View>

      {/* ── QUOTE STRIP ───────────────────────────────────────────────────── */}
      <View style={s.quoteStrip}>
        <Text style={s.quoteTxt}>"{sessionQuote}"</Text>
      </View>

      {/* ── EXERCISE CARDS ────────────────────────────────────────────────── */}
      <ScrollView
        contentContainerStyle={[s.scroll, scrollPad]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
      >
        <View style={s.content}>
          {exercises.map((ex, i) => {
            const wu = warmupSets(ex.targetWeight);
            return (
              <View key={`${ex.id}-${i}`} style={s.card}>
                {/* Card header */}
                <View style={s.cardHeader}>
                  <View style={[s.typeTag, ex.isCompound ? s.compound : s.isolation]}>
                    <Text style={[s.typeTagTxt, ex.isCompound ? { color: GOLD } : { color: '#888' }]}>
                      {ex.isCompound ? 'COMPOUND' : 'ISOLATION'}
                    </Text>
                  </View>
                  <Text style={s.exName} numberOfLines={1}>{ex.name}</Text>
                  <TouchableOpacity onPress={() => removeExercise(i)}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                    style={s.removeTouchable}>
                    <Text style={s.removeX}>✕</Text>
                  </TouchableOpacity>
                </View>

                {/* Plateau warning */}
                {ex.plateauWarning && (
                  <View style={s.plateauBadge}>
                    <Text style={s.plateauTxt}>⚠️ Plateau detected — try increasing reps before adding weight</Text>
                  </View>
                )}

                {/* Rest & warmup row */}
                <View style={s.restRow}>
                  <Text style={s.restHint}>{ex.restGuidance?.label ?? (ex.isCompound ? 'Rest 90–120 s' : 'Rest 30–60 s')}</Text>
                  <View style={s.restActions}>
                    {wu.length > 0 && (
                      <TouchableOpacity onPress={() => setShowWarmup(prev => ({ ...prev, [ex.id]: !prev[ex.id] }))}>
                        <Text style={s.warmupToggle}>{showWarmup[ex.id] ? 'Hide Warm-Up' : '🔥 Warm-Up'}</Text>
                      </TouchableOpacity>
                    )}
                    <TouchableOpacity onPress={() => setRestEditId(ex.id)}>
                      <Text style={s.restEdit}>⏱ Edit</Text>
                    </TouchableOpacity>
                  </View>
                </View>

                {/* Warm-up section */}
                {showWarmup[ex.id] && wu.length > 0 && (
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
                      <TextInput style={s.input} value={set.weight}
                        onChangeText={v => updateSet(i, j, 'weight', v)} keyboardType="numeric" />
                      <TextInput style={s.input} value={set.reps}
                        onChangeText={v => updateSet(i, j, 'reps', v)} keyboardType="numeric" />
                      <Animated.View style={{ transform: [{ scale: getDoneAnim(`${i}-${j}`) }] }}>
                        <TouchableOpacity style={[s.checkBtn, set.completed && s.checkDone]}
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

          {/* ── ADD EXERCISE BUTTON ── */}
          <TouchableOpacity style={s.addExBtn} onPress={() => setAddExModal(true)} activeOpacity={0.8}>
            <Text style={s.addExTxt}>+ ADD EXERCISE</Text>
          </TouchableOpacity>

          {/* ── QUICK NOTES ── */}
          <View style={s.notesCard}>
            <Text style={s.notesLabel}>SESSION NOTES</Text>
            <TextInput
              style={s.notesInput}
              value={sessionNote}
              onChangeText={setSessionNote}
              placeholder="How did it feel? Any adjustments..."
              placeholderTextColor="#333"
              multiline
              maxLength={500}
            />
          </View>
        </View>
      </ScrollView>

      {/* ── ACTIVE REST TIMER BAR ─────────────────────────────────────────── */}
      {restTimer && (
        <Animated.View style={[s.restBar, restDone && s.restBarDone, { transform: [{ scale: timerPulse }] }]}>
          <View style={s.restBarTop}>
            <View>
              <Text style={[s.restTimeText, restDone && { color: GREEN }]}>
                {restDone ? '✅ GO!' : formatTime(restTimer.left)}
              </Text>
              <Text style={s.restContextTxt}>
                {restDone ? 'Rest complete' : `${restTimer.exName} — Set ${restTimer.setNum}`}
              </Text>
            </View>
            <View style={s.restControls}>
              {!restDone && (
                <TouchableOpacity
                  style={s.restCtrlBtn}
                  onPress={() => setRestTimer(prev => prev ? { ...prev, paused: !prev.paused } : null)}
                >
                  <Text style={s.restCtrlTxt}>{restTimer.paused ? '▶' : '⏸'}</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity style={s.restCtrlBtn} onPress={() => setRestTimer(null)}>
                <Text style={s.restCtrlTxt}>✕</Text>
              </TouchableOpacity>
            </View>
          </View>
          <View style={s.restBarBg}>
            <View style={[s.restBarFill, { width: `${restPct * 100}%` }]} />
          </View>
          {restTimer.paused && <Text style={s.pausedLabel}>PAUSED</Text>}
        </Animated.View>
      )}

      {/* ── ADD EXERCISE MODAL ───────────────────────────────────────────── */}
      <Modal visible={addExModal} transparent animationType="slide" onRequestClose={() => setAddExModal(false)}>
        <View style={s.modalBg}>
          <View style={[s.modal, modalPad, { height: '80%' }]}>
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
                        <TouchableOpacity
                          key={def.id}
                          style={[s.addExRow, added && s.addExRowAdded]}
                          onPress={() => !added && addExercise(def)}
                          activeOpacity={added ? 1 : 0.7}
                        >
                          <View style={[s.typeDot, def.isCompound ? { backgroundColor: GOLD } : { backgroundColor: '#444' }]} />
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
            <TouchableOpacity style={s.modalBtnOutline} onPress={() => setAddExModal(false)}>
              <Text style={{ color: '#888', fontWeight: '700' }}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ── FINISH CONFIRMATION MODAL ────────────────────────────────────── */}
      <Modal visible={showFinishConfirm} transparent animationType="fade" onRequestClose={() => setShowFinishConfirm(false)}>
        <View style={s.modalBg}>
          <View style={[s.modal, modalPad]}>
            <Text style={s.modalTitle}>Finish Workout?</Text>
            <Text style={s.modalSub}>
              {completed}/{total} sets completed ({Math.round(pct * 100)}%)
            </Text>
            <TouchableOpacity style={s.modalBtn} onPress={handleFinishConfirmed}>
              <Text style={s.modalBtnTxt}>✅ SAVE & FINISH</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[s.modalBtn, s.modalBtnSecondary]} onPress={() => setShowFinishConfirm(false)}>
              <Text style={[s.modalBtnTxt, { color: '#888' }]}>Keep Going</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ── COACH EFFORT MODAL ───────────────────────────────────────────── */}
      <Modal visible={coachOpen} transparent animationType="fade" onRequestClose={() => setCoachOpen(false)}>
        <View style={s.modalBg}>
          <View style={[s.modal, modalPad]}>
            <Text style={s.modalTitle}>How did it feel?</Text>
            <Text style={s.modalSub}>You hit the top of your range. Rate each exercise.</Text>
            <ScrollView style={{ width: '100%', maxHeight: 280 }} keyboardShouldPersistTaps="handled">
              {exercises.filter(exerciseHitTopRange).map(ex => (
                <View key={ex.id} style={s.coachBlock}>
                  <Text style={s.coachExName}>{ex.name}</Text>
                  <View style={s.chipRow}>
                    {(['easy', 'challenging', 'max'] as const).map(key => (
                      <TouchableOpacity key={key}
                        style={[s.chip, coachEffortById[ex.id] === key && s.chipOn]}
                        onPress={() => setCoachEffortById(prev => ({ ...prev, [ex.id]: key }))}
                        activeOpacity={0.75}>
                        <Text style={[s.chipTxt, coachEffortById[ex.id] === key && s.chipTxtOn]}>
                          {key === 'max' ? 'Max effort' : key.charAt(0).toUpperCase() + key.slice(1)}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              ))}
            </ScrollView>
            <TouchableOpacity style={s.grindRow} onPress={() => setCoachGrind(g => !g)}>
              <Text style={s.grindTxt}>{coachGrind ? '☑' : '☐'} Grind / ugly reps today</Text>
            </TouchableOpacity>
            <TouchableOpacity style={s.modalBtn} onPress={confirmCoachAndSave}>
              <Text style={s.modalBtnTxt}>SAVE WORKOUT</Text>
            </TouchableOpacity>
            <TouchableOpacity style={{ marginTop: 10 }} onPress={() => setCoachOpen(false)}>
              <Text style={{ color: '#555', textAlign: 'center' }}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ── REST PRESET MODAL ────────────────────────────────────────────── */}
      <Modal visible={!!restEditId} transparent animationType="fade" onRequestClose={() => setRestEditId(null)}>
        <View style={s.modalBg}>
          <View style={[s.modal, modalPad]}>
            <Text style={s.modalTitle}>Rest Duration</Text>
            <View style={s.restPresetGrid}>
              {REST_PRESETS.map(sec => (
                <TouchableOpacity key={sec}
                  style={[s.restPresetBtn, restEditId && restSecById[restEditId] === sec && s.restPresetActive]}
                  onPress={() => {
                    if (restEditId) setRestSecById(prev => ({ ...prev, [restEditId]: sec }));
                    setRestEditId(null);
                  }}>
                  <Text style={s.restPresetTxt}>{formatTime(sec)}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <TouchableOpacity style={{ marginTop: 8 }} onPress={() => setRestEditId(null)}>
              <Text style={{ color: '#555', textAlign: 'center' }}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ── SUCCESS MODAL ────────────────────────────────────────────────── */}
      <Modal visible={showModal} transparent animationType="fade" onRequestClose={goHome}>
        <View style={s.modalBg}>
          <View style={[s.modal, modalPad]}>
            <Text style={s.modalTitle}>MISSION COMPLETE ⚡</Text>
            <Text style={s.modalSub}>🔥 Streak: {successStreak} days</Text>

            {newTrophies.length > 0 && (
              <View style={s.trophyBox}>
                <Text style={s.trophyTitle}>🏆 New Trophy!</Text>
                {newTrophies.map(id => (
                  <Text key={id} style={s.trophyLine}>{id.replace(/_/g, ' ').toUpperCase()}</Text>
                ))}
              </View>
            )}

            {sessionCoachNotes?.deloads?.length ? (
              <View style={s.deloadBox}>
                {sessionCoachNotes.deloads.map((line, idx) => (
                  <Text key={idx} style={s.deloadLine}>{line}</Text>
                ))}
              </View>
            ) : null}

            {postLogLines.length > 0 ? (
              <View style={s.improveBox}>
                {postLogLines.map((line, idx) => <Text key={idx} style={s.improveLine}>{line}</Text>)}
              </View>
            ) : (
              <Text style={s.noImprove}>Stay consistent — gains compound over time.</Text>
            )}

            {/* Rule-based coach tip */}
            <View style={s.coachTipBox}>
              <Text style={s.coachTipTxt}>{coachTip(userGoal, savedImprovements)}</Text>
            </View>

            <TouchableOpacity style={s.modalBtn} onPress={goHome}>
              <Text style={s.modalBtnTxt}>RETURN HOME</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ── NOTICE MODAL ─────────────────────────────────────────────────── */}
      <Modal visible={!!notice} transparent animationType="fade" onRequestClose={() => setNotice(null)}>
        <View style={s.modalBg}>
          <View style={[s.modal, modalPad]}>
            <Text style={s.modalTitle}>{notice?.title}</Text>
            <Text style={s.modalSub}>{notice?.message}</Text>
            <TouchableOpacity style={s.modalBtn} onPress={() => setNotice(null)}>
              <Text style={s.modalBtnTxt}>OK</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────

const s = StyleSheet.create({
  container:  { flex: 1, backgroundColor: BG },

  // Header
  header:     { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 10, gap: 8 },
  backHit:    { minWidth: 44, minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  backTxt:    { color: GOLD, fontSize: 24 },
  headerCenter:{ flex: 1, alignItems: 'center' },
  titleTxt:   { color: '#FFF', fontWeight: '800', fontSize: 16 },
  subTxt:     { color: '#555', fontSize: 12 },
  bar:        { width: '80%', height: 4, backgroundColor: '#1A1A1A', borderRadius: 10, marginTop: 5 },
  barFill:    { height: '100%', borderRadius: 10, backgroundColor: GOLD },
  finishBtn:  { backgroundColor: GREEN, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10, minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  finishTxt:  { fontWeight: '900', color: '#000', fontSize: 12 },

  // Quote
  quoteStrip: { paddingHorizontal: 16, paddingBottom: 8 },
  quoteTxt:   { color: '#444', fontSize: 11, fontStyle: 'italic', textAlign: 'center' },

  scroll:     { paddingTop: 4, flexGrow: 1 },
  content:    { width: '100%', maxWidth: 440, alignSelf: 'center' },

  // Exercise card
  card:       { backgroundColor: CARD, borderRadius: 14, padding: 14, marginBottom: 14, borderWidth: 1, borderColor: '#1C1C1C' },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  typeTag:    { paddingHorizontal: 6, paddingVertical: 3, borderRadius: 5 },
  compound:   { backgroundColor: '#1C1400' },
  isolation:  { backgroundColor: '#1A1A1A' },
  typeTagTxt: { fontSize: 8, fontWeight: '900', letterSpacing: 1 },
  exName:     { color: '#FFF', fontWeight: '700', fontSize: 14, flex: 1 },
  removeTouchable: { minWidth: 32, minHeight: 32, justifyContent: 'center', alignItems: 'center' },
  removeX:    { color: '#2C2C2C', fontSize: 18, fontWeight: '700' },

  // Plateau badge
  plateauBadge: { backgroundColor: '#1A1000', borderRadius: 8, padding: 8, marginBottom: 8, borderWidth: 1, borderColor: '#3D2B00' },
  plateauTxt:   { color: AMBER, fontSize: 11, lineHeight: 16 },

  // Rest + warmup row
  restRow:    { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  restHint:   { color: '#555', fontSize: 11 },
  restActions:{ flexDirection: 'row', gap: 12, alignItems: 'center' },
  warmupToggle:{ color: AMBER, fontSize: 11, fontWeight: '700' },
  restEdit:   { color: GOLD, fontSize: 11, fontWeight: '700' },

  // Warmup box
  warmupBox:  { backgroundColor: '#0F0F0F', borderRadius: 8, padding: 10, marginBottom: 10, borderWidth: 1, borderColor: '#1C1C1C' },
  warmupTitle:{ color: '#555', fontSize: 9, fontWeight: '700', letterSpacing: 1, marginBottom: 8 },
  warmupRow:  { flexDirection: 'row', alignItems: 'center', marginBottom: 4 },
  warmupPct:  { color: AMBER, fontWeight: '700', fontSize: 12, width: 36 },
  warmupWeight:{ color: '#FFF', fontSize: 13, fontWeight: '700', width: 60 },
  warmupReps: { color: '#666', fontSize: 12 },

  // Set row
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

  // Add exercise
  addExBtn:   { borderStyle: 'dashed', borderWidth: 1, borderColor: '#2C2C2C', borderRadius: 12, paddingVertical: 16, alignItems: 'center', marginBottom: 14 },
  addExTxt:   { color: GOLD, fontWeight: '800', fontSize: 14, letterSpacing: 1 },

  // Notes
  notesCard:  { backgroundColor: CARD, borderRadius: 14, padding: 14, marginBottom: 14, borderWidth: 1, borderColor: '#1C1C1C' },
  notesLabel: { color: '#444', fontSize: 10, fontWeight: '700', letterSpacing: 1.5, marginBottom: 10 },
  notesInput: { color: '#FFF', fontSize: 14, minHeight: 72, textAlignVertical: 'top' },

  // Rest timer bar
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

  // Modals
  modalBg:    { flex: 1, backgroundColor: 'rgba(0,0,0,0.92)', justifyContent: 'center', alignItems: 'center', ...(Platform.OS === 'web' ? { position: 'fixed' as any, top: 0, left: 0, right: 0, bottom: 0 } : {}) },
  modal:      { width: '92%', maxWidth: 400, backgroundColor: '#0F0F0F', padding: 22, borderRadius: 18, alignItems: 'center', borderWidth: 1, borderColor: GOLD + '22' },
  modalTitle: { color: '#FFF', fontWeight: '900', fontSize: 20, marginBottom: 6, textAlign: 'center' },
  modalSub:   { color: '#666', fontSize: 13, textAlign: 'center', marginBottom: 16, lineHeight: 18 },
  modalBtn:   { backgroundColor: GOLD, paddingVertical: 14, paddingHorizontal: 32, borderRadius: 12, marginTop: 12, width: '100%', alignItems: 'center' },
  modalBtnTxt:{ color: '#000', fontWeight: '900', fontSize: 14 },
  modalBtnOutline:{ borderWidth: 1, borderColor: '#2C2C2C', paddingVertical: 12, width: '100%', alignItems: 'center', borderRadius: 10, marginTop: 10 },
  modalBtnSecondary:{ backgroundColor: '#1A1A1A' },

  // Add exercise modal list
  addExGroupLabel:{ color: GOLD, fontSize: 11, fontWeight: '800', letterSpacing: 1.5, marginTop: 16, marginBottom: 6 },
  addExRow:       { flexDirection: 'row', alignItems: 'center', backgroundColor: '#161616', borderRadius: 10, padding: 12, marginBottom: 8, gap: 10 },
  addExRowAdded:  { opacity: 0.35 },
  typeDot:        { width: 8, height: 8, borderRadius: 4 },
  addExName:      { color: '#DDD', fontSize: 14, flex: 1 },
  addExBadge:     { color: '#666', fontSize: 11 },

  // Coach effort
  coachBlock: { marginBottom: 16, width: '100%' },
  coachExName:{ color: '#DDD', fontWeight: '700', marginBottom: 8, fontSize: 14 },
  chipRow:    { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  chip:       { borderWidth: 1, borderColor: '#2C2C2C', backgroundColor: '#161616', paddingVertical: 9, paddingHorizontal: 14, borderRadius: 10 },
  chipOn:     { backgroundColor: GOLD, borderColor: GOLD },
  chipTxt:    { color: '#888', fontWeight: '700', fontSize: 12 },
  chipTxtOn:  { color: '#000' },
  grindRow:   { width: '100%', paddingVertical: 10 },
  grindTxt:   { color: '#888', fontSize: 13 },

  // Rest preset
  restPresetGrid:  { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 10, marginBottom: 8, width: '100%' },
  restPresetBtn:   { backgroundColor: '#1A1A1A', paddingVertical: 12, paddingHorizontal: 14, borderRadius: 10, borderWidth: 1, borderColor: '#333', minWidth: 68, alignItems: 'center' },
  restPresetActive:{ borderColor: GOLD, backgroundColor: '#2A1F00' },
  restPresetTxt:   { color: '#FFF', fontWeight: '700', fontSize: 14 },

  // Success modal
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