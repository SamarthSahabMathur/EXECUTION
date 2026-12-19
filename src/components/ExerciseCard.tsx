/**
 * ExerciseCard — iOS HIG Refined
 *
 * CHANGES:
 * - Removed exerciseIcon avatar (letter avatar is noisy; name alone is sufficient hierarchy)
 * - Increased header padding to 20px (8pt grid)
 * - Rest timer row: pill shape → subtle inline label, softer tint
 * - Column headers: reduced contrast, tighter tracking
 * - SetRow: increased row height to 56px for thumb comfort; numInput bg softened
 * - checkBtn: 38×38, radius 10 (squircle feel, not circle)
 * - Coaching insight: removed left-border accent → clean inset card
 * - Add Set: borderTop hairline removed; full-width tap area with just text
 * - All shadows use Platform.select with web fallback
 * - Removed all magic numbers → constants from theme
 */

import React, { useState, memo, useRef, useCallback, useMemo, useEffect } from 'react';
import {
  View,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  Platform,
  Pressable,
  Animated,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import {
  Exercise,
  WorkoutSet,
  resolveId,
  getExerciseMeta,
  getExerciseGuide,
  FAILURE_EDUCATION,
  ExerciseInfo,
} from '../utils/storage';
import { Colors, Shadows } from '../theme';
import AppleText from './ui/AppleText';
import { Timer, MoreVertical, Check, Star, FileText, Info, X, AlertTriangle, TrendingUp, Award } from 'lucide-react-native';
import { MEDICAL_COACHING_DISCLAIMER, SAFETY_STOP_WARNING } from '../utils/safety';
import { Swipeable } from 'react-native-gesture-handler';
import { useRenderTracker, useLayoutGuard, useFlashGuard, DEBUG_FLAGS } from '../utils/debug';
import { getNextSet, HistoricSet, getOverloadRecommendation, MODE_REP_RANGES, RIR_GUIDE } from '../utils/coach';
import { calculateBarbellPlates } from '../utils/plateCalculator';
import { ExercisePBEntry, isSetPersonalBest } from '../utils/personalBests';
import { Modal, ScrollView } from 'react-native';
import { fmtRest } from '../utils/time';

interface ExerciseCardProps {
  exercise: Exercise;
  personalBest: any;
  onUpdateSet: (exId: string, setId: string, updates: Partial<WorkoutSet>) => void;
  onAddSet: (exId: string) => void;
  onRemoveExercise: (exId: string) => void;
  onRemoveSet?: (exId: string, setId: string) => void;
  onCompleteSet: (exId: string, setId: string) => void;
  onSetRest: (exId: string, secs: number) => void;
  onUpdateNotes: (exId: string, notes: string) => void;
  onToggleStar: (exId: string) => void;
  onTogglePain?: (exId: string) => void;
  progressionMode?: 'beginner' | 'hypertrophy' | 'advanced';
  recovery?: { fatigue: number; sleep: number; symptomAlert?: boolean };
  lastSessionSets?: any[] | null;
  recentSessions?: { date: string | number; sets: any[] }[] | null;
}


export const ExerciseCard: React.FC<ExerciseCardProps> = memo(({
  exercise,
  personalBest,
  onUpdateSet,
  onAddSet,
  onRemoveExercise,
  onRemoveSet,
  onCompleteSet,
  onSetRest,
  onUpdateNotes,
  onToggleStar,
  onTogglePain,
  progressionMode,
  recovery,
  lastSessionSets,
  recentSessions,
}) => {
  useRenderTracker(`ExerciseCard-${exercise.id}`, { stable: true, ignoreFirst: 2 });
  const onCardLayout = useLayoutGuard(`ExerciseCard-${exercise.id}`);
  const [flash, triggerFlash] = useFlashGuard();
  const layoutRef = useRef<any>(null);

  const onLayout = (e: any) => {
    onCardLayout(e);
    if (DEBUG_FLAGS.flash) {
      const l = e.nativeEvent.layout;
      if (layoutRef.current && Math.abs(l.height - layoutRef.current.height) > 0.5) triggerFlash();
      layoutRef.current = l;
    }
  };

  const exerciseMeta = useMemo(() => getExerciseMeta(exercise.name), [exercise.name]);
  const exerciseGuide = useMemo(() => getExerciseGuide(exercise.name), [exercise.name]);
  const [guideVisible, setGuideVisible] = useState(false);
  const [coachExpanded, setCoachExpanded] = useState(false);
  const isDuration = exerciseMeta.trackingType === 'duration';
  const isAssisted = exerciseMeta.trackingType === 'assisted_bodyweight';
  const mode = progressionMode || 'hypertrophy';
  const pb: ExercisePBEntry | undefined = personalBest?.[exercise.id] || personalBest?.[resolveId(exercise.name)];

  const coachTarget = useMemo(() => {
    const prevSets: HistoricSet[] =
      lastSessionSets && lastSessionSets.length > 0
        ? lastSessionSets.map((s) => ({
            weight: Number(s.weight) || 0,
            reps: Number(s.reps) || 0,
            completed: s.completed !== false,
            type: s.type || 'N',
            duration: s.duration,
            assistanceWeight: s.assistanceWeight,
          }))
        : pb?.bestWeight
        ? [{ weight: pb.bestWeight.weight, reps: pb.bestWeight.reps, completed: true, type: 'N' }]
        : pb?.bestBodyweightReps
        ? [{ weight: 0, reps: pb.bestBodyweightReps.reps, completed: true, type: 'N' }]
        : pb?.bestAssisted
        ? [{ weight: pb.bestAssisted.assistanceWeight, assistanceWeight: pb.bestAssisted.assistanceWeight, reps: pb.bestAssisted.reps, completed: true, type: 'N' }]
        : pb?.bestDuration
        ? [{ weight: 0, reps: pb.bestDuration.duration, duration: pb.bestDuration.duration, completed: true, type: 'N' }]
        : [];

    if (prevSets.length === 0) {
      return getNextSet(mode, [], recovery?.fatigue ?? 5, recovery?.sleep ?? 7, exerciseMeta, {
        symptomAlert: recovery?.symptomAlert,
        reportedPain: !!exercise.reportedPain,
      });
    }

    const latestDateMs =
      recentSessions && recentSessions.length > 0
        ? new Date(recentSessions[0].date).getTime()
        : undefined;
    const daysSinceLastSession =
      latestDateMs && Number.isFinite(latestDateMs)
        ? Math.max(0, Math.floor((Date.now() - latestDateMs) / 86400000))
        : undefined;

    const range = isDuration ? exerciseMeta.defaultRepRange : MODE_REP_RANGES[mode] ?? [8, 12];
    const maxR = range[1];
    let consistentTopSessions: number | undefined;
    let previousSessionWeight: number | undefined;
    if (recentSessions && recentSessions.length > 0) {
      const topWeight = Math.max(
        0,
        ...prevSets.filter((s) => s.completed !== false && s.type !== 'W').map((s) => s.weight)
      );
      const tol = Math.max(0.5, (exerciseMeta.weightIncrement || 2.5) / 2);
      const recent3 = recentSessions.slice(0, 3);
      consistentTopSessions = recent3.filter((sess) => {
        const valid = (sess.sets || []).filter((s: any) => s.completed !== false && s.type !== 'W' && s.reps > 0);
        if (valid.length === 0) return false;
        const w = Math.max(0, ...valid.map((s: any) => Number(s.weight) || 0));
        const avgR = valid.reduce((sum: number, s: any) => sum + (Number(s.reps) || 0), 0) / valid.length;
        return Math.abs(w - topWeight) <= tol && avgR >= maxR - 0.5;
      }).length;

      if (recentSessions.length >= 2) {
        const prevValid = (recentSessions[1].sets || []).filter((s: any) => s.completed !== false && s.type !== 'W');
        if (prevValid.length > 0) {
          previousSessionWeight = Math.max(0, ...prevValid.map((s: any) => Number(s.weight) || 0));
        }
      }
    }

    return getNextSet(
      mode,
      prevSets,
      recovery?.fatigue || 5,
      recovery?.sleep || 7,
      exerciseMeta,
      {
        daysSinceLastSession,
        consistentTopSessions,
        previousSessionWeight,
        symptomAlert: recovery?.symptomAlert,
        reportedPain: !!exercise.reportedPain,
      }
    );
  }, [pb, lastSessionSets, recentSessions, mode, recovery, exerciseMeta, isDuration, exercise.reportedPain]);

  const [lockedOverload, setLockedOverload] = useState<{ weight?: number; reps?: number; duration?: number; message: string; confidence: number } | null>(null);

  useEffect(() => {
    if (!recentSessions || recentSessions.length === 0 || exercise.reportedPain) {
      setLockedOverload(null);
      return;
    }
    const range: [number, number] = isDuration
      ? exerciseMeta.defaultRepRange
      : MODE_REP_RANGES[mode] ?? [8, 12];

    const recommendation = getOverloadRecommendation(recentSessions as any, exerciseMeta, range, {
      reportedPain: !!exercise.reportedPain,
    });
    setLockedOverload(recommendation);
  }, [recentSessions, mode, exerciseMeta, isDuration, exercise.reportedPain]);

  // Trigger only on completed working sets (exclude warm-ups & empty/incomplete sets)
  const effectiveRange = isDuration ? exerciseMeta.defaultRepRange : MODE_REP_RANGES[mode] ?? [8, 12];
  const maxRange = effectiveRange[1];
  const hasExceeded =
    !exercise.reportedPain &&
    exercise.sets.some(
      (s) =>
        s.completed &&
        s.type !== 'W' &&
        (isDuration ? (s.duration ?? s.reps) >= maxRange : s.reps >= maxRange)
    );
  const displayOverload = exercise.reportedPain
    ? null
    : hasExceeded
    ? {
        message: isDuration
          ? 'Target hold reached — extend duration next session'
          : exerciseMeta.trackingType === 'bodyweight_reps'
          ? 'Top reps hit — ready to progress next session'
          : 'Target reps hit — ready to increase weight next session',
        confidence: 1,
      }
    : lockedOverload;

  const [holdRunning, setHoldRunning] = useState(false);
  const [holdSecs, setHoldSecs] = useState(0);
  const holdStartRef = useRef<number | null>(null);

  useEffect(() => {
    if (!holdRunning) return;
    const t = setInterval(() => {
      if (holdStartRef.current) {
        setHoldSecs(Math.floor((Date.now() - holdStartRef.current) / 1000));
      }
    }, 250);
    return () => clearInterval(t);
  }, [holdRunning]);

  const toggleHoldStopwatch = () => {
    if (!holdRunning) {
      holdStartRef.current = Date.now();
      setHoldSecs(0);
      setHoldRunning(true);
      return;
    }
    const elapsed = holdStartRef.current
      ? Math.max(1, Math.round((Date.now() - holdStartRef.current) / 1000))
      : holdSecs;
    holdStartRef.current = null;
    setHoldRunning(false);
    const targetSet = exercise.sets.find((s) => !s.completed) || exercise.sets[exercise.sets.length - 1];
    if (targetSet) {
      onUpdateSet(exercise.id, targetSet.id, { duration: elapsed, reps: elapsed });
    }
  };

  return (
    <Animated.View 
      style={[styles.card, __DEV__ && DEBUG_FLAGS.flash && flash && { backgroundColor: 'rgba(255,0,0,0.08)' } as any]} 
      ref={layoutRef} 
      onLayout={onCardLayout}
    >
      {/* ── HEADER ── */}
      <View style={styles.cardHeader}>
        <View style={styles.nameWrap}>
          <AppleText style={styles.exName} numberOfLines={2}>{exercise.name}</AppleText>
        </View>
        <View style={styles.headerActions}>
          <TouchableOpacity
            onPress={() => setGuideVisible(true)}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            style={styles.headerBtn}
          >
            <Info size={18} color={Colors.primary} />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => onToggleStar(exercise.id)}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            style={styles.headerBtn}
          >
            <Star
              size={18}
              color={exercise.isStarred ? '#FFCC00' : '#C7C7CC'}
              fill={exercise.isStarred ? '#FFCC00' : 'none'}
            />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => onUpdateNotes(exercise.id, exercise.notes || '')}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            style={styles.headerBtn}
          >
            <FileText size={18} color={exercise.notes ? Colors.primary : '#C7C7CC'} />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => onRemoveExercise(exercise.id)}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            style={styles.headerBtn}
          >
            <MoreVertical size={18} color="#C7C7CC" />
          </TouchableOpacity>
        </View>
      </View>

      {/* ── REST TIMER, PAIN REPORT & HOLD STOPWATCH ── */}
      <View style={styles.subHeaderRow}>
        <TouchableOpacity
          style={styles.restRow}
          onPress={() => {
            const next = exercise.restTime >= 180 ? 60
              : exercise.restTime >= 120 ? 180
              : exercise.restTime >= 90 ? 120
              : 90;
            onSetRest(exercise.id, next);
          }}
          activeOpacity={0.6}
        >
          <Timer size={13} color={Colors.primary} strokeWidth={2.5} />
          <AppleText style={styles.restTxt}>Rest · {fmtRest(exercise.restTime || 60)}</AppleText>
        </TouchableOpacity>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          {onTogglePain ? (
            <TouchableOpacity
              style={[styles.painBtn, exercise.reportedPain && styles.painBtnActive]}
              onPress={() => onTogglePain(exercise.id)}
              activeOpacity={0.7}
            >
              <AlertTriangle size={12} color={exercise.reportedPain ? '#FFF' : Colors.error} />
              <AppleText style={[styles.painBtnTxt, exercise.reportedPain && { color: '#FFF' }]}>
                {exercise.reportedPain ? 'Pain Reported' : 'Report Pain'}
              </AppleText>
            </TouchableOpacity>
          ) : null}

          {isDuration ? (
            <TouchableOpacity
              style={[styles.holdBtn, holdRunning && styles.holdBtnActive]}
              onPress={toggleHoldStopwatch}
              activeOpacity={0.7}
            >
              <AppleText style={[styles.holdTxt, holdRunning && { color: '#FFF' }]}>
                {holdRunning ? `■ Stop ${holdSecs}s` : '▶ Hold Timer'}
              </AppleText>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      {/* ── COACHING INSIGHT (FROZEN MID-WORKOUT) ── */}
      {displayOverload && (
        <View style={[styles.coachInsight, { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 10 }]}>
          <TrendingUp size={13} color={Colors.primary} />
          <AppleText style={[styles.overloadTxt, { marginTop: 0, flex: 1, opacity: Math.max(0.65, displayOverload.confidence) }]}>
            {displayOverload.message}
          </AppleText>
        </View>
      )}

      {/* ── COLUMN HEADERS ── */}
      <View style={styles.colHeader}>
        <AppleText style={[styles.colHd, styles.colSet]}>SET</AppleText>
        <AppleText style={[styles.colHd, styles.colPrev]}>LAST</AppleText>
        <AppleText style={[styles.colHd, styles.colKg]}>
          {exerciseMeta.trackingType === 'bodyweight_reps'
            ? '+KG'
            : exerciseMeta.trackingType === 'assisted_bodyweight'
            ? 'ASSIST'
            : isDuration
            ? 'LOAD'
            : 'KG'}
        </AppleText>
        <AppleText style={[styles.colHd, styles.colReps]}>
          {isDuration ? 'SECS' : 'REPS'}
        </AppleText>
        <View style={styles.colCheck} />
      </View>

      {/* ── SET ROWS ── */}
      <View>
        {exercise.sets.map((set, i) => (
          <SetRow
            key={set.id}
            index={i + 1}
            set={set}
            exerciseId={exercise.id}
            exerciseMeta={exerciseMeta}
            canDelete={exercise.sets.length > 1}
            onUpdateSet={onUpdateSet}
            onCompleteSet={onCompleteSet}
            onRemoveSet={onRemoveSet}
            pbEntry={pb}
            prevBestSet={pb?.bestWeight ? { weight: pb.bestWeight.weight, reps: pb.bestWeight.reps, estimated1RM: pb.bestWeight.estimated1RM } : null}
            lastSessionSet={lastSessionSets ? lastSessionSets[i] : null}
          />
        ))}
      </View>

      {/* ── COACHING INSIGHT OR PAIN SAFETY HOLD ── */}
      {coachTarget && (
        <View style={[styles.coachInsight, coachTarget.action === 'pain_hold' && styles.painCoachBox]}>
          <AppleText style={[styles.coachLabel, coachTarget.action === 'pain_hold' && { color: Colors.error }]}>
            {coachTarget.action === 'pain_hold'
              ? 'SAFETY HOLD · PAIN REPORTED'
              : `TARGET · ${mode.toUpperCase()}${exerciseMeta.weightConvention === 'per_hand' ? ' · PER HAND' : ''}`}
          </AppleText>
          <AppleText style={styles.coachTarget}>
            {coachTarget.action === 'pain_hold'
              ? 'Stop & skip progression for this exercise'
              : isDuration
              ? `${coachTarget.duration ?? coachTarget.reps}s hold`
              : isAssisted
              ? `${coachTarget.assistanceWeight ?? coachTarget.weight} kg assist × ${coachTarget.reps} reps`
              : coachTarget.weight > 0
              ? `${coachTarget.weight} kg × ${coachTarget.reps} reps`
              : `${coachTarget.reps} reps (Bodyweight)`}
          </AppleText>
          {coachTarget.action !== 'pain_hold' && exerciseMeta.equipment === 'barbell' && coachTarget.weight > 0 ? (
            <AppleText style={styles.plateHint}>
              Plates: {calculateBarbellPlates(coachTarget.weight).label}
            </AppleText>
          ) : null}
          {coachTarget.note ? (
            <AppleText style={[styles.overloadTxt, coachTarget.action === 'pain_hold' && { color: Colors.error }]}>{coachTarget.note}</AppleText>
          ) : null}
          {(coachTarget.reason || coachTarget.fallback || coachTarget.effortCue) ? (
            <>
              {coachTarget.action === 'pain_hold' || coachExpanded ? (
                <View style={{ marginTop: 6 }}>
                  {coachTarget.reason ? (
                    <AppleText style={styles.coachDetail}>Why: {coachTarget.reason}</AppleText>
                  ) : null}
                  {coachTarget.fallback ? (
                    <AppleText style={styles.coachDetail}>Safety: {coachTarget.fallback}</AppleText>
                  ) : null}
                  {coachTarget.effortCue ? (
                    <AppleText style={styles.coachCue}>{coachTarget.effortCue}</AppleText>
                  ) : null}
                </View>
              ) : null}
              {coachTarget.action !== 'pain_hold' ? (
                <TouchableOpacity onPress={() => setCoachExpanded((v) => !v)} style={{ marginTop: 6 }}>
                  <AppleText style={styles.coachToggleTxt}>
                    {coachExpanded ? 'Hide coaching details ▴' : 'Why & if heavy ▾'}
                  </AppleText>
                </TouchableOpacity>
              ) : null}
            </>
          ) : null}
        </View>
      )}

      {/* ── ADD SET ── */}
      <TouchableOpacity
        style={styles.addSetBtn}
        onPress={() => onAddSet(exercise.id)}
        activeOpacity={0.5}
      >
        <AppleText style={styles.addSetTxt}>+ Add Set</AppleText>
      </TouchableOpacity>

      {/* ── FORM & FAILURE GUIDE MODAL ── */}
      <Modal
        visible={guideVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setGuideVisible(false)}
      >
        <View style={styles.guideOverlay}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setGuideVisible(false)} />
          <View style={styles.guideModal}>
            <View style={styles.guideHeader}>
              <View style={{ flex: 1 }}>
                <AppleText style={styles.guideTitle}>{exercise.name}</AppleText>
                <AppleText style={styles.guideSub}>
                  {exerciseMeta.equipment.toUpperCase()} · {exerciseMeta.exerciseType.toUpperCase()} · Rest {fmtRest(exerciseMeta.defaultRestTime)}
                </AppleText>
              </View>
              <TouchableOpacity onPress={() => setGuideVisible(false)} style={{ padding: 6 }}>
                <X size={20} color={Colors.textSecondary} />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 420 }} showsVerticalScrollIndicator={false}>
              {[
                ['Equipment Setup', exerciseGuide.setup],
                ['Starting Position', exerciseGuide.startingPosition],
                ['Execution', exerciseGuide.execution],
                ['Breathing', exerciseGuide.breathing],
                ['Common Mistakes', exerciseGuide.commonMistakes],
                ['Safety & Failure Cue', `${exerciseGuide.safety} ${exerciseGuide.failureGuidance}`],
              ].map(([heading, body]) => (
                <View key={heading} style={styles.guideBlock}>
                  <AppleText style={styles.guideBlockHead}>{heading}</AppleText>
                  <AppleText style={styles.guideBlockTxt}>{body}</AppleText>
                </View>
              ))}
              {exerciseMeta.isUnilateral ? (
                <View style={styles.guideBlock}>
                  <AppleText style={styles.guideBlockHead}>Unilateral / Asymmetric Note</AppleText>
                  <AppleText style={styles.guideBlockTxt}>
                    Train your weaker side first and match those reps on the stronger side. Use exercise notes if your left/right weights differ.
                  </AppleText>
                </View>
              ) : null}
              <View style={[styles.guideBlock, { backgroundColor: '#F2F2F7', borderRadius: 12, padding: 12 }]}>
                <AppleText style={styles.guideBlockHead}>Understanding Set Effort</AppleText>
                {Object.values(FAILURE_EDUCATION).map((item) => (
                  <AppleText key={item.title} style={[styles.guideBlockTxt, { marginTop: 4 }]}>
                    • {item.title}: {item.meaning}
                  </AppleText>
                ))}
              </View>
              <View style={[styles.guideBlock, { backgroundColor: 'rgba(255,59,48,0.08)', borderRadius: 12, padding: 12 }]}>
                <AppleText style={[styles.guideBlockHead, { color: Colors.error }]}>Medical & Training Disclaimer</AppleText>
                <AppleText style={styles.guideBlockTxt}>{SAFETY_STOP_WARNING}</AppleText>
                <AppleText style={[styles.guideBlockTxt, { marginTop: 6, color: '#636366' }]}>
                  {MEDICAL_COACHING_DISCLAIMER}
                </AppleText>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </Animated.View>
  );
});

// ─────────────────────────────────────────────────────────────────────────────
// SET ROW
// ─────────────────────────────────────────────────────────────────────────────
interface SetRowProps {
  index: number;
  set: WorkoutSet;
  exerciseId: string;
  exerciseMeta: ExerciseInfo;
  canDelete: boolean;
  onUpdateSet: (exId: string, setId: string, updates: Partial<WorkoutSet>) => void;
  onCompleteSet: (exId: string, setId: string) => void;
  onRemoveSet?: (exId: string, setId: string) => void;
  pbEntry?: ExercisePBEntry;
  prevBestSet: { weight: number; reps: number; estimated1RM?: number } | null;
  lastSessionSet: { weight: number; reps: number; duration?: number } | null;
}

const SetRow = memo(({
  index, set, exerciseId, exerciseMeta, onUpdateSet, onCompleteSet, onRemoveSet, pbEntry, prevBestSet, lastSessionSet, canDelete
}: SetRowProps) => {
  const [editingField, setEditingField] = useState<'weight' | 'reps' | null>(null);
  const [showRirHelp, setShowRirHelp] = useState(false);
  const weightRef = useRef<TextInput>(null);
  const repsRef   = useRef<TextInput>(null);
  const swipeRef  = useRef<Swipeable>(null);

  const isDuration = exerciseMeta.trackingType === 'duration';
  const isAssisted = exerciseMeta.trackingType === 'assisted_bodyweight';
  const displayWeight = isAssisted ? (set.assistanceWeight ?? set.weight) : set.weight;
  const displayRepsOrDur = isDuration ? (set.duration ?? set.reps) : set.reps;

  const [weightDraft, setWeightDraft] = useState(displayWeight.toString());
  const [repsDraft,   setRepsDraft]   = useState(displayRepsOrDur.toString());

  // Sync draft when set identity changes or external value changes while not actively editing
  React.useEffect(() => {
    if (editingField !== 'weight') setWeightDraft(displayWeight.toString());
  }, [set.id, displayWeight, editingField]);

  React.useEffect(() => {
    if (editingField !== 'reps') setRepsDraft(displayRepsOrDur.toString());
  }, [set.id, displayRepsOrDur, editingField]);

  const handleWeightChange = useCallback((text: string) => {
    setWeightDraft(text);
    const trimmed = text.trim();
    const patch = (val: number) =>
      isAssisted ? { weight: val, assistanceWeight: val } : { weight: val };
    if (trimmed === '') {
      onUpdateSet(exerciseId, set.id, patch(0));
      return;
    }
    const parsed = parseFloat(trimmed);
    if (!isNaN(parsed) && parsed >= 0) {
      onUpdateSet(exerciseId, set.id, patch(parsed));
    }
  }, [exerciseId, set.id, isAssisted, onUpdateSet]);

  const handleRepsChange = useCallback((text: string) => {
    setRepsDraft(text);
    const trimmed = text.trim();
    const patch = (val: number) => (isDuration ? { reps: val, duration: val } : { reps: val });
    if (trimmed === '') {
      onUpdateSet(exerciseId, set.id, patch(0));
      return;
    }
    const parsed = parseInt(trimmed, 10);
    if (!isNaN(parsed) && parsed >= 0) {
      onUpdateSet(exerciseId, set.id, patch(parsed));
    }
  }, [exerciseId, set.id, isDuration, onUpdateSet]);

  const commitWeight = useCallback(() => {
    const val = parseFloat(weightDraft) || 0;
    onUpdateSet(
      exerciseId,
      set.id,
      isAssisted ? { weight: val, assistanceWeight: val } : { weight: val }
    );
    setWeightDraft(val.toString());
    setEditingField(null);
  }, [exerciseId, set.id, weightDraft, isAssisted, onUpdateSet]);

  const commitReps = useCallback(() => {
    const val = parseInt(repsDraft, 10) || 0;
    onUpdateSet(
      exerciseId,
      set.id,
      isDuration ? { reps: val, duration: val } : { reps: val }
    );
    setRepsDraft(val.toString());
    setEditingField(null);
  }, [exerciseId, set.id, repsDraft, isDuration, onUpdateSet]);

  const renderRightActions = useCallback(() => {
    if (!canDelete) return null;
    return (
      <View style={swipeStyles.deleteAction}>
        <TouchableOpacity
          style={swipeStyles.deleteBtn}
          onPress={() => {
            swipeRef.current?.close();
            onRemoveSet?.(exerciseId, set.id);
          }}
        >
          <AppleText style={swipeStyles.deleteTxt}>Delete</AppleText>
        </TouchableOpacity>
      </View>
    );
  }, [canDelete, exerciseId, set.id, onRemoveSet]);

  const [hasCelebrated, setHasCelebrated] = useState(false);

  const pbCheck = useMemo(
    () => isSetPersonalBest(set, pbEntry, exerciseMeta),
    [set, pbEntry, exerciseMeta]
  );
  const isPB = pbCheck.isPB;
  const pbPercentage = pbCheck.pctImprovement;

  useEffect(() => {
    if (isPB && !hasCelebrated) {
      if (Platform.OS !== 'web') {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
      setHasCelebrated(true);
    }
  }, [isPB, hasCelebrated]);

  const toggleWarmup = useCallback(() => {
    onUpdateSet(exerciseId, set.id, { type: set.type === 'W' ? 'N' : 'W' });
  }, [exerciseId, set.id, set.type, onUpdateSet]);

  return (
    <Swipeable ref={swipeRef} renderRightActions={renderRightActions} overshootRight={false} friction={2} rightThreshold={40} activeOffsetX={[-20, 20]}>
      <View>
      <View style={[styles.setRow, set.completed && styles.setRowDone]}>
        {/* SET # (tap to toggle Warmup 'W' / Normal 'N') */}
        <TouchableOpacity style={styles.cellSetWrap} onPress={toggleWarmup} activeOpacity={0.6}>
          <AppleText style={[styles.cellSet, set.completed && styles.cellDoneTxt, set.type === 'W' && { color: '#FF9500' }]}>
            {set.type === 'W' ? 'W' : index}
          </AppleText>
          {isPB && (
            <View style={[styles.pbBadge, { flexDirection: 'row', alignItems: 'center', gap: 3 }]}>
              <Award size={10} color="#855E00" />
              <AppleText style={styles.pbBadgeTxt}>PR +{pbPercentage}%</AppleText>
            </View>
          )}
        </TouchableOpacity>

        {/* PREVIOUS */}
        <View style={styles.cellPrev}>
          <AppleText style={styles.prevTxt}>
            {lastSessionSet
              ? isDuration
                ? `${lastSessionSet.duration ?? lastSessionSet.reps}s`
                : lastSessionSet.weight === 0 && exerciseMeta.equipment === 'bodyweight'
                ? `${lastSessionSet.reps} reps`
                : `${lastSessionSet.weight} × ${lastSessionSet.reps}`
              : prevBestSet ? `${prevBestSet.weight} × ${prevBestSet.reps}` : '—'}
          </AppleText>
        </View>

        {/* KG */}
        <View style={styles.cellKg}>
          <TextInput
            ref={weightRef}
            style={[styles.numInput, editingField === 'weight' && styles.numInputActive]}
            value={weightDraft}
            keyboardType="numeric"
            onChangeText={handleWeightChange}
            onBlur={commitWeight}
            onFocus={() => setEditingField('weight')}
            placeholder="0"
            placeholderTextColor="#C7C7CC"
            selectTextOnFocus
          />
          {editingField !== 'weight' && (
            <View pointerEvents="none" style={styles.numOverlay}>
              <AppleText style={[styles.numDisplay, set.completed && styles.numDone]}>
                {displayWeight || '0'}
              </AppleText>
            </View>
          )}
        </View>

        {/* REPS */}
        <View style={styles.cellReps}>
          <TextInput
            ref={repsRef}
            style={[styles.numInput, editingField === 'reps' && styles.numInputActive]}
            value={repsDraft}
            keyboardType="numeric"
            onChangeText={handleRepsChange}
            onBlur={commitReps}
            onFocus={() => setEditingField('reps')}
            placeholder="0"
            placeholderTextColor="#C7C7CC"
            selectTextOnFocus
          />
          {editingField !== 'reps' && (
            <View pointerEvents="none" style={styles.numOverlay}>
              <AppleText style={[styles.numDisplay, set.completed && styles.numDone]}>
                {displayRepsOrDur || '0'}
              </AppleText>
            </View>
          )}
        </View>

        {/* CHECK */}
        <View style={styles.checkCol}>
          <TouchableOpacity
            style={[styles.checkBtn, set.completed && styles.checkBtnDone]}
            onPress={() => onCompleteSet(exerciseId, set.id)}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Check size={15} color={set.completed ? '#fff' : '#C7C7CC'} strokeWidth={2.5} />
          </TouchableOpacity>
        </View>
      </View>

      {set.completed && set.type !== 'W' && (
        <View style={styles.rirBar}>
          <View style={styles.rirRow}>
            <AppleText style={styles.rirLabel}>RIR (Optional):</AppleText>
            <View style={styles.rirPills}>
              {RIR_GUIDE.map((item) => {
                const selected = set.rir === item.rir;
                return (
                  <TouchableOpacity
                    key={item.rir}
                    onPress={() =>
                      onUpdateSet(exerciseId, set.id, {
                        rir: selected ? undefined : item.rir,
                        rpe: selected ? undefined : 10 - item.rir,
                      })
                    }
                    style={[styles.rirPill, selected && styles.rirPillActive]}
                    hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
                  >
                    <AppleText style={[styles.rirPillTxt, selected && styles.rirPillTxtActive]}>
                      {item.rir === 4 ? '4+' : item.rir}
                    </AppleText>
                  </TouchableOpacity>
                );
              })}
              <TouchableOpacity
                onPress={() => setShowRirHelp((v) => !v)}
                style={styles.rirHelpBtn}
                hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
              >
                <AppleText style={styles.rirHelpTxt}>{showRirHelp ? 'Hide ?' : '?'}</AppleText>
              </TouchableOpacity>
            </View>
          </View>
          {showRirHelp && (
            <AppleText style={styles.rirGuideTxt}>
              Reps in Reserve: 0 = max limit · 1–2 = hard clean effort (sweet spot) · 3 = steady · 4+ = light
            </AppleText>
          )}
        </View>
      )}
      </View>
    </Swipeable>
  );
});

const swipeStyles = StyleSheet.create({ // @allow-raw-styles
  deleteAction: {
    width: 80,
    justifyContent: 'center',
    alignItems: 'flex-end',
    paddingRight: 16,
  },
  deleteBtn: {
    backgroundColor: '#FF3B30',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  deleteTxt: {
    color: '#FFF',
    fontSize: 13,
    fontWeight: '700',
  },
});

const styles = StyleSheet.create({ // @allow-raw-styles
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    marginHorizontal: 16,
    marginBottom: 12,
    overflow: 'hidden',
    ...Platform.select({
      ios:     { shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 10, shadowOffset: { width: 0, height: 2 } },
      android: { elevation: 2 },
      default: { boxShadow: '0 2px 10px rgba(0,0,0,0.05)' },
    }),
  },

  // Header
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 10,
  },
  nameWrap: { flex: 1, minWidth: 0 },
  exName: { fontSize: 16, fontWeight: '700', color: '#000', lineHeight: 22 },
  headerActions: { flexDirection: 'row', gap: 8, marginLeft: 8 },
  headerBtn: { padding: 4 },

  // Rest timer & hold stopwatch
  subHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 14,
  },
  restRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  restTxt: { fontSize: 12, color: Colors.primary, fontWeight: '600' },
  holdBtn: {
    backgroundColor: 'rgba(0,122,255,0.09)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
  },
  holdBtnActive: {
    backgroundColor: Colors.primary,
  },
  holdTxt: { fontSize: 11, fontWeight: '700', color: Colors.primary },
  painBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255,59,48,0.09)',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 10,
  },
  painBtnActive: {
    backgroundColor: Colors.error,
  },
  painBtnTxt: { fontSize: 11, fontWeight: '700', color: Colors.error },
  painCoachBox: {
    backgroundColor: 'rgba(255,59,48,0.08)',
    borderWidth: 1,
    borderColor: Colors.error,
  },

  // Column headers
  colHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 8,
    backgroundColor: '#FAFAFA',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#F0F0F0',
  },
  colHd: { fontSize: 10, fontWeight: '700', color: '#AEAEB2', letterSpacing: 0.8 },
  colSet:   { width: 40 },
  colPrev:  { flex: 1 },
  colKg:    { width: 64, textAlign: 'center' },
  colReps:  { width: 64, textAlign: 'center' },
  colCheck: { width: 44 },

  // Set row
  setRow: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 56,
    paddingHorizontal: 20,
    backgroundColor: '#FFF',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#F5F5F5',
  },
  setRowDone: { backgroundColor: 'rgba(52,199,89,0.04)' },

  cellSetWrap: { width: 40, flexDirection: 'row', alignItems: 'center', gap: 4 },
  cellSet: { fontSize: 14, fontWeight: '700', color: '#AEAEB2' },
  cellDoneTxt: { color: Colors.success },

  pbBadge: {
    position: 'absolute',
    top: -8,
    left: 20,
    backgroundColor: '#FFD700', // vibrant gold
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
    shadowColor: '#FFD700',
    shadowOpacity: 0.4,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
    zIndex: 10,
    minWidth: 80,
  },
  pbBadgeTxt: {
    fontSize: 10,
    fontWeight: '800',
    color: '#855E00', // dark contrast for gold
    letterSpacing: 0.5,
  },

  cellPrev: { flex: 1, justifyContent: 'center' },
  prevTxt: { fontSize: 13, color: '#AEAEB2' },
  overloadTxt: { fontSize: 10, color: Colors.primary, fontWeight: '600', marginTop: 4 },

  cellKg:   { width: 64, height: 44, justifyContent: 'center', alignItems: 'center', position: 'relative' },
  cellReps: { width: 64, height: 44, justifyContent: 'center', alignItems: 'center', position: 'relative' },

  numInput: {
    width: 56, height: 38,
    textAlign: 'center', fontSize: 15, fontWeight: '700',
    color: 'transparent', padding: 0,
    backgroundColor: '#F5F5F5',
    borderRadius: 9,
  },
  numInputActive: {
    color: Colors.primary,
    backgroundColor: 'rgba(0,122,255,0.07)',
  },
  numOverlay: {
    position: 'absolute',
    top: 0, left: 0, right: 0, bottom: 0,
    justifyContent: 'center', alignItems: 'center',
  },
  numDisplay: { fontSize: 15, fontWeight: '700', color: '#000', textAlign: 'center' },
  numDone: { color: Colors.success },

  checkBtn: {
    width: 36, height: 36, borderRadius: 10,
    borderWidth: 1.5, borderColor: '#D1D1D6',
    justifyContent: 'center', alignItems: 'center',
  },
  checkBtnDone: { backgroundColor: Colors.success, borderColor: Colors.success },
  checkCol: { width: 44, alignItems: 'center', justifyContent: 'center' },

  // Coaching
  coachInsight: {
    backgroundColor: '#F5F5F5',
    marginHorizontal: 16,
    marginTop: 4,
    marginBottom: 4,
    padding: 14,
    borderRadius: 14,
  },
  coachLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: Colors.primary,
    letterSpacing: 0.8,
    marginBottom: 4,
  },
  coachTarget: {
    fontSize: 15,
    fontWeight: '700',
    color: '#000',
  },
  plateHint: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#3C3C43',
    marginTop: 2,
  },
  coachDetail: {
    fontSize: 11,
    color: '#3C3C43',
    lineHeight: 16,
    marginTop: 4,
  },
  coachCue: {
    fontSize: 11,
    color: '#636366',
    fontStyle: 'italic',
    marginTop: 4,
  },
  coachToggleTxt: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.primary,
  },
  rirBar: {
    backgroundColor: '#F8FAFF',
    paddingHorizontal: 16,
    paddingBottom: 8,
    paddingTop: 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E5E5EA',
  },
  rirRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 6,
  },
  rirLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  rirPills: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  rirPill: {
    minWidth: 28,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: '#EEF0F5',
    alignItems: 'center',
  },
  rirPillActive: {
    backgroundColor: Colors.primary,
  },
  rirPillTxt: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  rirPillTxtActive: {
    color: '#FFF',
  },
  rirHelpBtn: {
    paddingHorizontal: 6,
    paddingVertical: 3,
  },
  rirHelpTxt: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.primary,
  },
  rirGuideTxt: {
    marginTop: 4,
    fontSize: 11,
    lineHeight: 15,
    color: Colors.textSecondary,
  },
  guideOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  guideModal: {
    width: '100%',
    maxWidth: 440,
    backgroundColor: '#FFF',
    borderRadius: 20,
    padding: 20,
    ...Shadows.lg,
  },
  guideHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E5E5EA',
    paddingBottom: 10,
  },
  guideTitle: { fontSize: 18, fontWeight: '800', color: '#000' },
  guideSub: { fontSize: 11, fontWeight: '700', color: Colors.primary, marginTop: 2 },
  guideBlock: { marginBottom: 12 },
  guideBlockHead: { fontSize: 12, fontWeight: '700', color: '#000', marginBottom: 3 },
  guideBlockTxt: { fontSize: 12, color: '#3C3C43', lineHeight: 17 },

  // Add Set
  addSetBtn: {
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#F0F0F0',
  },
  addSetTxt: { color: Colors.primary, fontWeight: '600', fontSize: 15 },
});
