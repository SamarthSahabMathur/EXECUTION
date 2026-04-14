// @ts-nocheck
import React, { useState, useEffect, useRef } from 'react';
import {
  View, Text, ScrollView, StyleSheet, TextInput,
  TouchableOpacity, Modal, Platform, KeyboardAvoidingView,
  ActivityIndicator, Animated,
} from 'react-native';
import { Swipeable } from 'react-native-gesture-handler';
import Haptic from 'react-native-haptic-feedback';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { API_URL } from '../api/config';

const GOLD  = '#F5C518';
const BG    = '#0A0A0A';
const CARD  = '#111';
const GREEN = '#4CAF50';

// ── Helpers ────────────────────────────────────────────────────────────────────

function triggerHaptic(kind: 'impactMedium' | 'impactLight' | 'notificationSuccess') {
  if (Platform.OS === 'web') return;
  try { Haptic.trigger(kind); } catch { /* native module missing */ }
}

function formatTime(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m > 0 ? `${m}:${String(s).padStart(2, '0')}` : `${s}s`;
}

// ── Types ──────────────────────────────────────────────────────────────────────

type SetType = { weight: string; reps: string; completed: boolean };
type PrevSet = { weight: number; reps: number };
type RestGuidance = { label: string; secondsMin: number; secondsMax: number };

type ExerciseType = {
  id: string; name: string; muscleGroup: string;
  isCompound: boolean; repRange: number[];
  targetWeight: number; targetSets: number;
  previous?: PrevSet[]; sets: SetType[];
  restGuidance?: RestGuidance;
};

function defaultRestSec(ex: ExerciseType) {
  const g = ex.restGuidance;
  if (g && typeof g.secondsMin === 'number') {
    return Math.round((g.secondsMin + (g.secondsMax ?? g.secondsMin)) / 2);
  }
  // Fallback from isCompound flag
  return ex.isCompound ? 105 : 45;
}

function exerciseHitTopRange(ex: ExerciseType) {
  const hi = Math.max(...(ex.repRange?.length ? ex.repRange : [10]));
  return ex.sets.some((s) => s.completed && (parseInt(s.reps, 10) || 0) >= hi);
}

const REST_PRESETS = [30, 45, 60, 90, 120, 180];

// ── Component ──────────────────────────────────────────────────────────────────

export default function WorkoutScreen({ route, navigation }: any) {
  const insets  = useSafeAreaInsets();
  const { workout } = route.params;

  const initExercises: ExerciseType[] = (workout.exercises || []).slice(0, 6).map((ex: any) => ({
    id:           ex.id || '',
    name:         ex.name,
    muscleGroup:  ex.muscleGroup || '',
    isCompound:   !!ex.isCompound,
    repRange:     ex.repRange || [6, 10],
    targetWeight: ex.targetWeight || 20,
    targetSets:   ex.targetSets  || 3,
    previous:     ex.previous    || [],
    restGuidance: ex.restGuidance,
    sets: Array.from({ length: ex.targetSets || 3 }, () => ({
      weight:    String(ex.targetWeight || 20),
      reps:      String(ex.repRange?.[0] || 8),
      completed: false,
    })),
  }));

  const [exercises,          setExercises]          = useState<ExerciseType[]>(initExercises);
  const [saving,             setSaving]             = useState(false);
  const [showModal,          setShowModal]          = useState(false);
  const [postLogLines,       setPostLogLines]       = useState<string[]>([]);
  const [notice,             setNotice]             = useState<{ title: string; message: string } | null>(null);
  const [coachOpen,          setCoachOpen]          = useState(false);
  const [coachEffortById,    setCoachEffortById]    = useState<Record<string, string>>({});
  const [coachGrind,         setCoachGrind]         = useState(false);
  const [sessionCoachNotes,  setSessionCoachNotes]  = useState<{ deloads: string[]; recovery: string | null } | null>(null);
  const [newTrophies,        setNewTrophies]        = useState<string[]>([]);

  // ── Rest timer per exercise ────────────────────────────────────────────────
  const [restSecById, setRestSecById] = useState<Record<string, number>>(() => {
    const m: Record<string, number> = {};
    initExercises.forEach((ex) => { if (ex.id) m[ex.id] = defaultRestSec(ex); });
    return m;
  });
  const [restEditId, setRestEditId] = useState<string | null>(null);

  // ── ACTIVE REST TIMER ─────────────────────────────────────────────────────
  const [restTimer, setRestTimer] = useState<{ exerciseId: string; total: number; left: number } | null>(null);
  const timerPulse = useRef(new Animated.Value(1)).current;

  // Countdown tick
  useEffect(() => {
    if (!restTimer || restTimer.left <= 0) return;
    const t = setTimeout(() => {
      setRestTimer((prev) => prev ? { ...prev, left: prev.left - 1 } : null);
    }, 1000);
    return () => clearTimeout(t);
  }, [restTimer]);

  // At zero — haptic + pulse flash + auto-dismiss after 6s
  useEffect(() => {
    if (restTimer?.left !== 0) return;
    triggerHaptic('notificationSuccess');
    Animated.sequence([
      Animated.timing(timerPulse, { toValue: 1.3, duration: 180, useNativeDriver: true }),
      Animated.timing(timerPulse, { toValue: 1,   duration: 180, useNativeDriver: true }),
      Animated.timing(timerPulse, { toValue: 1.2, duration: 140, useNativeDriver: true }),
      Animated.timing(timerPulse, { toValue: 1,   duration: 140, useNativeDriver: true }),
    ]).start();
    const t = setTimeout(() => setRestTimer(null), 6000);
    return () => clearTimeout(t);
  }, [restTimer?.left]);

  // ── Set handlers ──────────────────────────────────────────────────────────
  const updateSet = (exIdx: number, setIdx: number, field: 'weight' | 'reps', value: string) => {
    const updated = [...exercises];
    updated[exIdx].sets[setIdx][field] = value;
    setExercises(updated);
  };

  const toggleComplete = (exIdx: number, setIdx: number) => {
    const updated = [...exercises];
    const set     = updated[exIdx].sets[setIdx];
    set.completed = !set.completed;
    triggerHaptic(set.completed ? 'impactMedium' : 'impactLight');
    setExercises(updated);

    // Start rest timer when completing a set
    if (set.completed) {
      const ex      = updated[exIdx];
      const restSec = restSecById[ex.id] ?? defaultRestSec(ex);
      setRestTimer({ exerciseId: ex.id, total: restSec, left: restSec });
    }
  };

  // ── Progress ──────────────────────────────────────────────────────────────
  const completed = exercises.reduce((acc, ex) => acc + ex.sets.filter((s) => s.completed).length, 0);
  const total     = exercises.reduce((acc, ex) => acc + ex.sets.length, 0);

  // ── Post-log helpers ──────────────────────────────────────────────────────
  const goHomeAfterSave = () => {
    setShowModal(false);
    setPostLogLines([]);
    setSessionCoachNotes(null);
    setNewTrophies([]);
    navigation.navigate('Home');
  };

  function formatImprovements(raw: unknown): string[] {
    if (!Array.isArray(raw)) return [];
    const lines: string[] = [];
    for (const row of raw) {
      if (!row || typeof row !== 'object') continue;
      const r = row as { type?: string; exerciseName?: string; delta?: number };
      const name = typeof r.exerciseName === 'string' ? r.exerciseName : 'Exercise';
      const d    = typeof r.delta === 'number' ? r.delta : 0;
      if (r.type === 'reps')   lines.push(`🔥 +${d} reps on ${name}`);
      else if (r.type === 'weight') lines.push(`💪 +${d} kg on ${name}`);
      else if (r.type === 'peak')   lines.push(`⭐ New PR · ${name} · ${d} kg`);
    }
    return lines;
  }

  const buildExercisePayload = (effortById: Record<string, string>) =>
    exercises.map((ex) => ({
      id: ex.id, name: ex.name, muscleGroup: ex.muscleGroup,
      isCompound: ex.isCompound, repRange: ex.repRange,
      targetWeight: ex.targetWeight,
      sets: ex.sets.map((s) => ({
        weight: parseFloat(s.weight) || 0,
        reps:   parseInt(s.reps, 10) || 0,
        completed: s.completed,
      })),
      ...(exerciseHitTopRange(ex) ? { effort: effortById[ex.id] || 'challenging' } : {}),
    }));

  const postWorkoutLog = async (grindThisSession: boolean, effortById: Record<string, string>) => {
    setSaving(true);
    try {
      const res = await fetch(`${API_URL}/workout/log`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dayName: workout.dayName,
          grindThisSession,
          exercises: buildExercisePayload(effortById),
        }),
      });
      let json: Record<string, unknown> = {};
      try { json = await res.json(); } catch { /* non-JSON */ }
      if (!res.ok || json.success === false) {
        setNotice({ title: 'Save failed', message: typeof json.error === 'string' ? json.error : 'Could not save.' });
        return;
      }
      const deloads  = Array.isArray(json.deloadFeedback) ? json.deloadFeedback.filter((x): x is string => typeof x === 'string') : [];
      const recovery = typeof json.recoveryHint === 'string' ? json.recoveryHint : null;
      setSessionCoachNotes({ deloads, recovery });
      setPostLogLines(formatImprovements(json.improvements));
      setNewTrophies(Array.isArray(json.newTrophies) ? json.newTrophies : []);
      setRestTimer(null);
      setShowModal(true);
    } catch {
      setNotice({ title: 'Save failed', message: 'Network error. Is backend running?' });
    } finally { setSaving(false); }
  };

  const handleFinish = () => {
    if (completed < total * 0.6) {
      setNotice({ title: 'Incomplete', message: 'Complete at least 60% of sets before finishing.' });
      return;
    }
    if (exercises.some((ex) => !ex.id)) {
      setNotice({ title: 'Cannot save', message: 'Exercise IDs missing. Please reset the app.' });
      return;
    }
    const needCoach = exercises.filter(exerciseHitTopRange);
    if (needCoach.length) {
      const init: Record<string, string> = {};
      needCoach.forEach((ex) => { init[ex.id] = 'challenging'; });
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

  const headerPad = { paddingTop: insets.top + 8, paddingLeft: 8 + insets.left, paddingRight: 8 + insets.right };
  const scrollPad = { paddingBottom: insets.bottom + 100, paddingLeft: 8 + insets.left, paddingRight: 8 + insets.right };
  const modalPad  = { paddingTop: Math.max(20, insets.top + 8), paddingBottom: insets.bottom + 16 };

  const restPct = restTimer ? (restTimer.left / restTimer.total) : 0;
  const restDone = restTimer?.left === 0;

  return (
    <KeyboardAvoidingView
      style={s.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? insets.top + 8 : 0}
    >
      {/* ── HEADER ── */}
      <View style={[s.header, headerPad]}>
        <TouchableOpacity onPress={() => navigation.goBack()} activeOpacity={0.65}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }} style={s.backHit}>
          <Text style={s.back}>←</Text>
        </TouchableOpacity>
        <View style={s.center}>
          <Text style={s.title}>{workout.dayName}</Text>
          <Text style={s.progress}>{completed}/{total} sets</Text>
          <View style={s.bar}>
            <View style={[s.fill, { width: `${total > 0 ? (completed / total) * 100 : 0}%` }]} />
          </View>
        </View>
        <TouchableOpacity style={[s.finishBtn, saving && s.finishDisabled]}
          onPress={handleFinish} disabled={saving} activeOpacity={0.75}>
          {saving ? <ActivityIndicator color="#000" /> : <Text style={s.finish}>FINISH</Text>}
        </TouchableOpacity>
      </View>

      {/* ── CONTENT ── */}
      <ScrollView contentContainerStyle={[s.scroll, scrollPad]}
        keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}>
        <View style={s.content}>
          {exercises.map((ex, i) => (
            <View key={ex.id || i} style={s.card}>
              <View style={s.cardHeader}>
                <View style={[s.typeTag, ex.isCompound ? s.compound : s.isolation]}>
                  <Text style={s.typeTagTxt}>{ex.isCompound ? 'COMPOUND' : 'ISOLATION'}</Text>
                </View>
                <Text style={s.exName}>{ex.name}</Text>
              </View>
              <View style={s.restRow}>
                <Text style={s.restHint}>{ex.restGuidance?.label ?? (ex.isCompound ? 'Rest 90–120 s' : 'Rest 30–60 s')}</Text>
                <TouchableOpacity onPress={() => setRestEditId(ex.id)}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                  <Text style={s.restEdit}>Edit</Text>
                </TouchableOpacity>
              </View>

              {/* SET ROWS */}
              {/* Col header */}
              <View style={s.colHeader}>
                <Text style={[s.colTxt, { width: 28 }]}>#</Text>
                <Text style={[s.colTxt, { width: 54 }]}>Prev</Text>
                <Text style={[s.colTxt, { flex: 1 }]}>KG</Text>
                <Text style={[s.colTxt, { flex: 1 }]}>Reps</Text>
                <Text style={[s.colTxt, { width: 52 }]}>Done</Text>
              </View>

              {ex.sets.map((set, j) => (
                <Swipeable key={j}
                  renderRightActions={() => (
                    <View style={s.swipe}><Text style={{ color: '#000', fontWeight: '800' }}>DONE</Text></View>
                  )}
                  onSwipeableOpen={() => toggleComplete(i, j)}
                >
                  <View style={[s.row, set.completed && s.rowDone]}>
                    <Text style={s.setNum}>{j + 1}</Text>
                    <Text style={s.prev}>
                      {ex.previous?.[j] ? `${ex.previous[j].weight}×${ex.previous[j].reps}` : '–'}
                    </Text>
                    <TextInput style={s.input} value={set.weight}
                      onChangeText={(v) => updateSet(i, j, 'weight', v)} keyboardType="numeric" />
                    <TextInput style={s.input} value={set.reps}
                      onChangeText={(v) => updateSet(i, j, 'reps', v)} keyboardType="numeric" />
                    <TouchableOpacity style={[s.check, set.completed && s.done]}
                      onPress={() => toggleComplete(i, j)} activeOpacity={0.7}>
                      <Text style={{ color: set.completed ? '#000' : '#555', fontWeight: '800' }}>✓</Text>
                    </TouchableOpacity>
                  </View>
                </Swipeable>
              ))}
            </View>
          ))}
        </View>
      </ScrollView>

      {/* ── ACTIVE REST TIMER (Sticky Footer) ── */}
      {restTimer && (
        <Animated.View style={[
          s.restTimerBar,
          { transform: [{ scale: timerPulse }] },
          restDone && s.restTimerDone,
        ]}>
          <View style={s.restTimerInner}>
            <Text style={[s.restTimerTxt, restDone && s.restTimerDoneTxt]}>
              {restDone ? '✅ REST COMPLETE — GO!' : `⏱ REST ${formatTime(restTimer.left)}`}
            </Text>
            <TouchableOpacity onPress={() => setRestTimer(null)} hitSlop={{ top: 8, bottom: 8, left: 16, right: 16 }}>
              <Text style={s.restTimerSkip}>Skip</Text>
            </TouchableOpacity>
          </View>
          {/* Progress bar */}
          <View style={s.restBarBg}>
            <View style={[s.restBarFill, { width: `${restPct * 100}%` }]} />
          </View>
        </Animated.View>
      )}

      {/* ── COACH EFFORT MODAL ── */}
      <Modal visible={coachOpen} transparent animationType="fade"
        onRequestClose={() => setCoachOpen(false)} statusBarTranslucent>
        <View style={s.modalBg}>
          <View style={[s.modal, modalPad]}>
            <Text style={s.modalTitle}>Effort Check-In</Text>
            <Text style={s.modalSub}>You hit the top of your rep range. How did these feel?</Text>
            <ScrollView style={s.coachScroll} keyboardShouldPersistTaps="handled">
              {exercises.filter(exerciseHitTopRange).map((ex) => (
                <View key={ex.id} style={s.coachBlock}>
                  <Text style={s.coachExName}>{ex.name}</Text>
                  <View style={s.chipRow}>
                    {(['easy', 'challenging', 'max'] as const).map((key) => (
                      <TouchableOpacity key={key}
                        style={[s.chip, coachEffortById[ex.id] === key && s.chipOn]}
                        onPress={() => setCoachEffortById((prev) => ({ ...prev, [ex.id]: key }))}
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
            <TouchableOpacity style={s.grindRow} onPress={() => setCoachGrind((g) => !g)}>
              <Text style={s.grindTxt}>{coachGrind ? '☑' : '☐'} Grind / ugly reps today</Text>
            </TouchableOpacity>
            <TouchableOpacity style={s.modalBtn} onPress={confirmCoachAndSave}>
              <Text style={s.modalBtnTxt}>SAVE WORKOUT</Text>
            </TouchableOpacity>
            <TouchableOpacity style={{ marginTop: 12 }} onPress={() => setCoachOpen(false)}>
              <Text style={{ color: '#555', textAlign: 'center' }}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ── REST PRESET MODAL ── */}
      <Modal visible={!!restEditId} transparent animationType="fade"
        onRequestClose={() => setRestEditId(null)} statusBarTranslucent>
        <View style={s.modalBg}>
          <View style={[s.modal, modalPad]}>
            <Text style={s.modalTitle}>Rest Duration</Text>
            <Text style={s.modalSub}>Set rest timer length for this exercise.</Text>
            <View style={s.restPresetGrid}>
              {REST_PRESETS.map((sec) => (
                <TouchableOpacity key={sec} style={[
                  s.restPresetBtn,
                  restEditId && restSecById[restEditId] === sec && s.restPresetActive,
                ]}
                  onPress={() => {
                    if (restEditId) setRestSecById((prev) => ({ ...prev, [restEditId]: sec }));
                    setRestEditId(null);
                  }}>
                  <Text style={s.restPresetTxt}>{sec}s</Text>
                </TouchableOpacity>
              ))}
            </View>
            <TouchableOpacity style={{ marginTop: 8 }} onPress={() => setRestEditId(null)}>
              <Text style={{ color: '#555', textAlign: 'center' }}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ── SUCCESS MODAL ── */}
      <Modal visible={showModal} transparent animationType="fade"
        onRequestClose={goHomeAfterSave} statusBarTranslucent>
        <View style={s.modalBg}>
          <View style={[s.modal, modalPad]}>
            <Text style={s.modalTitle}>MISSION COMPLETE ⚡</Text>
            <Text style={s.modalSub}>Workout logged. Progress recorded.</Text>

            {newTrophies.length > 0 && (
              <View style={s.trophyBox}>
                <Text style={s.trophyTitle}>🏆 New Trophy!</Text>
                {newTrophies.map((id) => <Text key={id} style={s.trophyLine}>{id.replace(/_/g, ' ').toUpperCase()}</Text>)}
              </View>
            )}

            {sessionCoachNotes?.deloads?.length ? (
              <View style={s.deloadBox}>
                {sessionCoachNotes.deloads.map((line, idx) => (
                  <Text key={idx} style={s.deloadLine}>{line}</Text>
                ))}
              </View>
            ) : null}

            {sessionCoachNotes?.recovery ? (
              <Text style={s.recoveryHint}>{sessionCoachNotes.recovery}</Text>
            ) : null}

            {postLogLines.length > 0 ? (
              <View style={s.improveBox}>
                {postLogLines.map((line, idx) => <Text key={idx} style={s.improveLine}>{line}</Text>)}
              </View>
            ) : (
              <Text style={s.noImprove}>Keep pushing — gains are coming.</Text>
            )}

            <TouchableOpacity style={s.modalBtn} onPress={goHomeAfterSave}>
              <Text style={s.modalBtnTxt}>RETURN HOME</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ── NOTICE MODAL ── */}
      <Modal visible={!!notice} transparent animationType="fade"
        onRequestClose={() => setNotice(null)} statusBarTranslucent>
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

const s = StyleSheet.create({
  container:  { flex: 1, backgroundColor: BG },
  header:     { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 10 },
  backHit:    { minWidth: 48, minHeight: 48, justifyContent: 'center', alignItems: 'center' },
  back:       { color: GOLD, fontSize: 24 },
  center:     { flex: 1, alignItems: 'center' },
  title:      { color: '#FFF', fontWeight: '800', fontSize: 16 },
  progress:   { color: '#555', fontSize: 12 },
  bar:        { width: '80%', height: 5, backgroundColor: '#1A1A1A', borderRadius: 10, marginTop: 6 },
  fill:       { height: '100%', backgroundColor: GOLD, borderRadius: 10 },
  finishBtn:  { backgroundColor: GREEN, paddingHorizontal: 16, minHeight: 48, minWidth: 88,
                 paddingVertical: 12, borderRadius: 10, justifyContent: 'center', alignItems: 'center' },
  finishDisabled: { opacity: 0.7 },
  finish:     { fontWeight: '900', color: '#000', fontSize: 13 },

  scroll:     { paddingTop: 8, flexGrow: 1 },
  content:    { width: '100%', maxWidth: 440, alignSelf: 'center' },

  card:       { backgroundColor: CARD, borderRadius: 16, padding: 14, marginBottom: 16,
                 borderWidth: 1, borderColor: '#1C1C1C' },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 6 },
  typeTag:    { paddingHorizontal: 7, paddingVertical: 3, borderRadius: 6 },
  compound:   { backgroundColor: '#2A1F00' },
  isolation:  { backgroundColor: '#1A1A1A' },
  typeTagTxt: { fontSize: 9, fontWeight: '800', letterSpacing: 0.8 },
  exName:     { color: '#FFF', fontWeight: '700', fontSize: 15, flex: 1 },
  restRow:    { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  restHint:   { color: '#555', fontSize: 12 },
  restEdit:   { color: GOLD, fontSize: 12, fontWeight: '700', paddingVertical: 6, paddingHorizontal: 4 },

  colHeader:  { flexDirection: 'row', alignItems: 'center', marginBottom: 8, paddingHorizontal: 2 },
  colTxt:     { color: '#444', fontSize: 11, fontWeight: '700', textAlign: 'center', textTransform: 'uppercase' },

  row:        { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
                 marginBottom: 8, minHeight: 48, paddingHorizontal: 2 },
  rowDone:    { opacity: 0.6 },
  setNum:     { width: 28, color: '#666', textAlign: 'center', fontSize: 13 },
  prev:       { width: 54, color: '#555', fontSize: 11, textAlign: 'center' },
  input:      { flex: 1, minWidth: 48, maxWidth: 90, minHeight: 48, backgroundColor: '#1A1A1A',
                 color: '#FFF', marginHorizontal: 4, textAlign: 'center',
                 borderRadius: 8, paddingVertical: 10, fontSize: 16, borderWidth: 1, borderColor: '#252525' },
  check:      { width: 52, minHeight: 48, backgroundColor: '#1A1A1A', justifyContent: 'center',
                 alignItems: 'center', borderRadius: 8, borderWidth: 1, borderColor: '#252525' },
  done:       { backgroundColor: GREEN, borderColor: GREEN },
  swipe:      { backgroundColor: GREEN, justifyContent: 'center', alignItems: 'center',
                 width: 88, minHeight: 48 },

  // Active Rest Timer bar
  restTimerBar: {
    position: 'absolute', bottom: 0, left: 0, right: 0,
    backgroundColor: '#1C1400', borderTopWidth: 1, borderTopColor: GOLD + '55',
    paddingTop: 10, paddingBottom: 16, paddingHorizontal: 16,
  },
  restTimerDone:    { backgroundColor: '#0D200D' },
  restTimerInner:   { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  restTimerTxt:     { color: GOLD, fontWeight: '900', fontSize: 18 },
  restTimerDoneTxt: { color: '#4CAF50' },
  restTimerSkip:    { color: '#555', fontSize: 13, fontWeight: '700' },
  restBarBg:        { height: 4, backgroundColor: '#2A2A2A', borderRadius: 3 },
  restBarFill:      { height: '100%', backgroundColor: GOLD, borderRadius: 3 },

  // Modals
  modalBg:    { flex: 1, backgroundColor: 'rgba(0,0,0,0.92)', justifyContent: 'center', alignItems: 'center',
                 ...(Platform.OS === 'web' ? { position: 'fixed' as any, top: 0, left: 0, right: 0, bottom: 0, zIndex: 99999 } : {}) },
  modal:      { width: '90%', maxWidth: 400, backgroundColor: '#0F0F0F', padding: 24,
                 borderRadius: 18, alignItems: 'center', borderWidth: 1, borderColor: GOLD + '33' },
  modalTitle: { color: '#FFF', fontWeight: '900', fontSize: 20, marginBottom: 6, textAlign: 'center' },
  modalSub:   { color: '#555', fontSize: 13, textAlign: 'center', marginBottom: 16, lineHeight: 18 },
  modalBtn:   { backgroundColor: GOLD, paddingVertical: 14, paddingHorizontal: 32,
                 borderRadius: 12, marginTop: 12, width: '100%', alignItems: 'center' },
  modalBtnTxt:{ color: '#000', fontWeight: '900', fontSize: 15 },

  coachScroll:  { width: '100%', maxHeight: 260 },
  coachBlock:   { marginBottom: 16, width: '100%' },
  coachExName:  { color: '#DDD', fontWeight: '700', marginBottom: 10, fontSize: 14 },
  chipRow:      { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  chip:         { borderWidth: 1, borderColor: '#2C2C2C', backgroundColor: '#161616',
                   paddingVertical: 9, paddingHorizontal: 14, borderRadius: 10 },
  chipOn:       { backgroundColor: GOLD, borderColor: GOLD },
  chipTxt:      { color: '#888', fontWeight: '700', fontSize: 12 },
  chipTxtOn:    { color: '#000' },
  grindRow:     { width: '100%', paddingVertical: 10 },
  grindTxt:     { color: '#888', fontSize: 13 },

  restPresetGrid:   { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 10, marginBottom: 8, width: '100%' },
  restPresetBtn:    { backgroundColor: '#1A1A1A', paddingVertical: 12, paddingHorizontal: 16,
                       borderRadius: 10, borderWidth: 1, borderColor: '#333', minWidth: 72, alignItems: 'center' },
  restPresetActive: { borderColor: GOLD, backgroundColor: '#2A1F00' },
  restPresetTxt:    { color: '#FFF', fontWeight: '700', fontSize: 14 },

  trophyBox:    { backgroundColor: '#1A1400', borderWidth: 1, borderColor: GOLD + '55',
                   borderRadius: 12, padding: 14, marginBottom: 12, width: '100%' },
  trophyTitle:  { color: GOLD, fontWeight: '800', fontSize: 14, marginBottom: 8 },
  trophyLine:   { color: '#FFD700', fontSize: 13 },
  deloadBox:    { backgroundColor: '#1A0E00', borderRadius: 10, padding: 12, marginBottom: 12,
                   borderWidth: 1, borderColor: '#3D2200', width: '100%' },
  deloadLine:   { color: '#FFB74D', fontSize: 13, lineHeight: 20, marginBottom: 4 },
  recoveryHint: { color: '#888', fontSize: 13, lineHeight: 20, textAlign: 'center', marginBottom: 14 },
  improveBox:   { backgroundColor: '#0D1A0D', borderRadius: 10, padding: 12, marginBottom: 12,
                   width: '100%', borderWidth: 1, borderColor: '#1A3C1A' },
  improveLine:  { color: '#B9F6CA', fontSize: 13, lineHeight: 22 },
  noImprove:    { color: '#444', fontSize: 13, marginBottom: 16, textAlign: 'center' },
});