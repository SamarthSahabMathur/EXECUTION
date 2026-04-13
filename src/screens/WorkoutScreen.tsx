// @ts-nocheck
import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  Modal,
  Platform,
  KeyboardAvoidingView,
  ActivityIndicator,
} from 'react-native';

import { Swipeable } from 'react-native-gesture-handler';
import Haptic from 'react-native-haptic-feedback';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { API_URL } from '../api/config';

function triggerHaptic(kind: 'impactMedium' | 'impactLight') {
  if (Platform.OS === 'web') return;
  try {
    Haptic.trigger(kind);
  } catch {
    /* native module missing */
  }
}

// ✅ TYPES
type SetType = {
  weight: string;
  reps: string;
  completed: boolean;
};

type PreviousSet = {
  weight: number;
  reps: number;
};

type RestGuidance = { label: string; secondsMin: number; secondsMax: number };

type ExerciseType = {
  id: string;
  name: string;
  muscleGroup: string;
  repRange: number[];
  targetWeight: number;
  targetSets: number;
  previous?: PreviousSet[];
  sets: SetType[];
  restGuidance?: RestGuidance;
};

function exerciseHitTopRange(ex: ExerciseType) {
  const hi = Math.max(...(ex.repRange?.length ? ex.repRange : [10]));
  return ex.sets.some(s => s.completed && (parseInt(s.reps, 10) || 0) >= hi);
}

function defaultRestSec(ex: ExerciseType) {
  const g = ex.restGuidance;
  if (g && typeof g.secondsMin === 'number') {
    return Math.round((g.secondsMin + (g.secondsMax ?? g.secondsMin)) / 2);
  }
  return 90;
}

const REST_PRESETS = [60, 90, 120, 180, 240, 300];

export default function WorkoutScreen({ route, navigation }: any) {
  const insets = useSafeAreaInsets();
  const { workout } = route.params;

  // 🔥 UPDATED INIT (WITH PREVIOUS DATA)
  const initExercises: ExerciseType[] = (workout.exercises || [])
    .slice(0, 6)
    .map((ex: any) => ({
      id: ex.id || '',
      name: ex.name,
      muscleGroup: ex.muscleGroup || '',
      repRange: ex.repRange || [6, 10],
      targetWeight: ex.targetWeight || 20,
      targetSets: ex.targetSets || 3,
      previous: ex.previous || [],
      restGuidance: ex.restGuidance,
      sets: Array.from({ length: ex.targetSets || 3 }, () => ({
        weight: String(ex.targetWeight || 20),
        reps: String(ex.repRange?.[0] || 6),
        completed: false,
      })),
    }));

  const [exercises, setExercises] = useState<ExerciseType[]>(initExercises);
  const [saving, setSaving] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [postLogLines, setPostLogLines] = useState<string[]>([]);
  const [notice, setNotice] = useState<{ title: string; message: string } | null>(null);
  const [coachOpen, setCoachOpen] = useState(false);
  const [coachEffortById, setCoachEffortById] = useState<Record<string, string>>({});
  const [coachGrind, setCoachGrind] = useState(false);
  const [restSecById, setRestSecById] = useState<Record<string, number>>(() => {
    const m: Record<string, number> = {};
    initExercises.forEach(ex => {
      if (ex.id) m[ex.id] = defaultRestSec(ex);
    });
    return m;
  });
  const [restEditId, setRestEditId] = useState<string | null>(null);
  const [sessionCoachNotes, setSessionCoachNotes] = useState<{
    deloads: string[];
    recovery: string | null;
  } | null>(null);

  const updateSet = (exIdx: number, setIdx: number, field: 'weight' | 'reps', value: string) => {
    const updated = [...exercises];
    updated[exIdx].sets[setIdx][field] = value;
    setExercises(updated);
  };

  const toggleComplete = (exIdx: number, setIdx: number) => {
    const updated = [...exercises];
    const set = updated[exIdx].sets[setIdx];

    set.completed = !set.completed;

    triggerHaptic(set.completed ? 'impactMedium' : 'impactLight');

    setExercises(updated);
  };

  const completed = exercises.reduce(
    (acc, ex) => acc + ex.sets.filter(s => s.completed).length,
    0
  );

  const total = exercises.reduce(
    (acc, ex) => acc + ex.sets.length,
    0
  );

  const goHomeAfterSave = () => {
    setShowModal(false);
    setPostLogLines([]);
    setSessionCoachNotes(null);
    navigation.navigate('Home');
  };

  function formatImprovements(raw: unknown): string[] {
    if (!Array.isArray(raw)) return [];
    const lines: string[] = [];
    for (const row of raw) {
      if (!row || typeof row !== 'object') continue;
      const r = row as { type?: string; exerciseName?: string; delta?: number };
      const name = typeof r.exerciseName === 'string' ? r.exerciseName : 'Exercise';
      const d = typeof r.delta === 'number' ? r.delta : 0;
      if (r.type === 'reps') lines.push(`🔥 +${d} reps on ${name}`);
      else if (r.type === 'weight') lines.push(`💪 +${d} kg on ${name}`);
      else if (r.type === 'peak') lines.push(`⭐ New strength peak · ${name} · ${d} kg`);
    }
    return lines;
  }

  const buildExercisePayload = (effortById: Record<string, string>) =>
    exercises.map(ex => ({
      id: ex.id,
      name: ex.name,
      muscleGroup: ex.muscleGroup,
      repRange: ex.repRange,
      targetWeight: ex.targetWeight,
      sets: ex.sets.map(s => ({
        weight: parseFloat(s.weight) || 0,
        reps: parseInt(s.reps, 10) || 0,
        completed: s.completed,
      })),
      ...(exerciseHitTopRange(ex) ? { effort: effortById[ex.id] || 'challenging' } : {}),
    }));

  const postWorkoutLog = async (grindThisSession: boolean, effortById: Record<string, string>) => {
    setSaving(true);
    try {
      const payload = {
        dayName: workout.dayName,
        grindThisSession,
        exercises: buildExercisePayload(effortById),
      };

      const res = await fetch(`${API_URL}/workout/log`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      let json: Record<string, unknown> = {};
      try {
        json = await res.json();
      } catch {
        /* non-JSON body */
      }

      if (!res.ok || json.success === false) {
        const msg =
          typeof json.error === 'string' ? json.error : 'Could not save your workout.';
        setNotice({ title: 'Save failed', message: msg });
        return;
      }

      const rawDel = json.deloadFeedback;
      const deloads = Array.isArray(rawDel)
        ? rawDel.filter((x): x is string => typeof x === 'string')
        : [];
      const recovery = typeof json.recoveryHint === 'string' ? json.recoveryHint : null;
      setSessionCoachNotes({ deloads, recovery });
      setPostLogLines(formatImprovements(json.improvements));
      setShowModal(true);
    } catch (err) {
      console.log('Network error', err);
      setNotice({
        title: 'Save failed',
        message:
          'Network error. Is the backend running and reachable? On web it should be http://localhost:5000',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleFinish = () => {
    if (completed < total * 0.6) {
      setNotice({
        title: 'Incomplete workout',
        message: 'Complete at least 60% of sets before finishing.',
      });
      return;
    }

    const missingId = exercises.some(ex => !ex.id);
    if (missingId) {
      setNotice({
        title: 'Cannot save',
        message:
          'This workout is missing exercise ids. Complete setup again (or reset) so your routine is up to date.',
      });
      return;
    }

    const needCoach = exercises.filter(exerciseHitTopRange);
    if (needCoach.length) {
      const init: Record<string, string> = {};
      needCoach.forEach(ex => {
        init[ex.id] = 'challenging';
      });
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

  const cancelCoach = () => setCoachOpen(false);

  const headerPad = {
    paddingTop: insets.top + 8,
    paddingLeft: 8 + insets.left,
    paddingRight: 8 + insets.right,
  };
  const scrollPad = {
    paddingBottom: insets.bottom + 28,
    paddingLeft: 8 + insets.left,
    paddingRight: 8 + insets.right,
  };
  const modalPad = { paddingTop: Math.max(20, insets.top + 8), paddingBottom: insets.bottom + 16 };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? insets.top + 8 : 0}
    >

      {/* HEADER */}
      <View style={[styles.header, headerPad]}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          activeOpacity={0.65}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          style={styles.backHit}
        >
          <Text style={styles.back}>←</Text>
        </TouchableOpacity>

        <View style={styles.center}>
          <Text style={styles.title}>{workout.dayName}</Text>
          <Text style={styles.progress}>{completed}/{total} sets</Text>

          <View style={styles.bar}>
            <View style={[styles.fill, { width: `${(completed / total) * 100}%` }]} />
          </View>
        </View>

        <TouchableOpacity
          style={[styles.finishBtn, saving && styles.finishDisabled]}
          onPress={handleFinish}
          disabled={saving}
          activeOpacity={0.75}
        >
          {saving ? (
            <ActivityIndicator color="#000" />
          ) : (
            <Text style={styles.finish}>FINISH</Text>
          )}
        </TouchableOpacity>
      </View>

      {/* CONTENT */}
      <ScrollView
        contentContainerStyle={[styles.scroll, scrollPad]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.content}>

          {exercises.map((ex, i) => (
            <View key={i} style={styles.card}>
              <Text style={styles.exName}>{ex.name}</Text>
              {ex.restGuidance?.label ? (
                <Text style={styles.restHint}>{ex.restGuidance.label}</Text>
              ) : null}
              <View style={styles.restRow}>
                <Text style={styles.restValue}>
                  Rest: ~{restSecById[ex.id] ?? defaultRestSec(ex)} sec
                </Text>
                <TouchableOpacity
                  onPress={() => setRestEditId(ex.id)}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  activeOpacity={0.7}
                >
                  <Text style={styles.restEdit}>Edit</Text>
                </TouchableOpacity>
              </View>

              {ex.sets.map((set, j) => (
                <Swipeable
                  key={j}
                  renderRightActions={() => (
                    <View style={styles.swipe}>
                      <Text style={{ color: '#000', fontWeight: 'bold' }}>DONE</Text>
                    </View>
                  )}
                  onSwipeableOpen={() => toggleComplete(i, j)}
                >
                  <View style={styles.row}>

                    {/* SET NUMBER */}
                    <Text style={styles.setNum}>{j + 1}</Text>

                    {/* 🔥 PREVIOUS VALUE */}
                    <Text style={styles.prev}>
                      {ex.previous?.[j]
                        ? `${ex.previous[j].weight}×${ex.previous[j].reps}`
                        : '--'}
                    </Text>

                    {/* WEIGHT */}
                    <TextInput
                      style={styles.input}
                      value={set.weight}
                      onChangeText={v => updateSet(i, j, 'weight', v)}
                      keyboardType="numeric"
                    />

                    {/* REPS */}
                    <TextInput
                      style={styles.input}
                      value={set.reps}
                      onChangeText={v => updateSet(i, j, 'reps', v)}
                      keyboardType="numeric"
                    />

                    {/* DONE */}
                    <TouchableOpacity
                      style={[styles.check, set.completed && styles.done]}
                      onPress={() => toggleComplete(i, j)}
                      activeOpacity={0.7}
                    >
                      <Text style={{ color: set.completed ? '#000' : '#555' }}>✓</Text>
                    </TouchableOpacity>

                  </View>
                </Swipeable>
              ))}
            </View>
          ))}

        </View>
      </ScrollView>

      <Modal
        visible={coachOpen}
        transparent
        animationType="fade"
        onRequestClose={cancelCoach}
        statusBarTranslucent
      >
        <View style={styles.modalBg}>
          <View style={[styles.modal, styles.coachModal, modalPad]}>
            <Text style={styles.modalText}>Quick check-in</Text>
            <Text style={styles.modalSub}>
              You hit the top of your rep range on some lifts. How did those sets feel? (Used to tune next week.)
            </Text>
            <ScrollView style={styles.coachScroll} keyboardShouldPersistTaps="handled">
              {exercises.filter(exerciseHitTopRange).map(ex => (
                <View key={ex.id} style={styles.coachBlock}>
                  <Text style={styles.coachExName}>{ex.name}</Text>
                  <View style={styles.chipRow}>
                    {(['easy', 'challenging', 'max'] as const).map(key => (
                      <TouchableOpacity
                        key={key}
                        style={[
                          styles.chip,
                          coachEffortById[ex.id] === key && styles.chipOn,
                        ]}
                        onPress={() =>
                          setCoachEffortById(prev => ({ ...prev, [ex.id]: key }))
                        }
                        activeOpacity={0.75}
                      >
                        <Text
                          style={[
                            styles.chipTxt,
                            coachEffortById[ex.id] === key && styles.chipTxtOn,
                          ]}
                        >
                          {key === 'max' ? 'Max effort' : key.charAt(0).toUpperCase() + key.slice(1)}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              ))}
            </ScrollView>
            <TouchableOpacity
              style={styles.grindRow}
              onPress={() => setCoachGrind(g => !g)}
              activeOpacity={0.75}
            >
              <Text style={styles.grindTxt}>{coachGrind ? '☑' : '☐'} Grind / ugly reps today</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.modalBtn} onPress={confirmCoachAndSave} activeOpacity={0.75}>
              <Text style={styles.modalBtnText}>SAVE WORKOUT</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.coachCancel} onPress={cancelCoach} activeOpacity={0.75}>
              <Text style={styles.coachCancelTxt}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal
        visible={!!restEditId}
        transparent
        animationType="fade"
        onRequestClose={() => setRestEditId(null)}
        statusBarTranslucent
      >
        <View style={styles.modalBg}>
          <View style={[styles.modal, modalPad]}>
            <Text style={styles.modalText}>Rest timer</Text>
            <Text style={styles.modalSub}>Pick a target between sets (display only).</Text>
            <View style={styles.restPresetGrid}>
              {REST_PRESETS.map(sec => (
                <TouchableOpacity
                  key={sec}
                  style={styles.restPresetBtn}
                  onPress={() => {
                    if (restEditId) {
                      setRestSecById(prev => ({ ...prev, [restEditId]: sec }));
                    }
                    setRestEditId(null);
                  }}
                  activeOpacity={0.75}
                >
                  <Text style={styles.restPresetTxt}>{sec}s</Text>
                </TouchableOpacity>
              ))}
            </View>
            <TouchableOpacity style={styles.coachCancel} onPress={() => setRestEditId(null)} activeOpacity={0.75}>
              <Text style={styles.coachCancelTxt}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal
        visible={showModal}
        transparent
        animationType="fade"
        onRequestClose={goHomeAfterSave}
        statusBarTranslucent
      >
        <View style={styles.modalBg}>
          <View style={[styles.modal, modalPad]}>
            <Text style={styles.modalText}>MISSION ACCOMPLISHED</Text>
            <Text style={styles.modalSub}>Workout logged. You&apos;re synced.</Text>

            <Text style={styles.completedToday}>✅ Completed Today</Text>
            <Text style={styles.summaryTitle}>Session Summary</Text>

            {sessionCoachNotes?.deloads?.length ? (
              <View style={styles.deloadBox}>
                {sessionCoachNotes.deloads.map((line, idx) => (
                  <Text key={idx} style={styles.deloadLine}>
                    {line}
                  </Text>
                ))}
              </View>
            ) : null}

            {sessionCoachNotes?.recovery ? (
              <Text style={styles.recoveryHint}>{sessionCoachNotes.recovery}</Text>
            ) : null}

            {postLogLines.length > 0 ? (
              <View style={styles.improveBox}>
                {postLogLines.map((line, idx) => (
                  <Text key={idx} style={styles.improveLine}>
                    {line}
                  </Text>
                ))}
              </View>
            ) : (
              <Text style={styles.noImprove}>No improvements yet - keep pushing.</Text>
            )}

            <TouchableOpacity style={styles.modalBtn} onPress={goHomeAfterSave} activeOpacity={0.75}>
              <Text style={styles.modalBtnText}>RETURN TO HOME</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal
        visible={!!notice}
        transparent
        animationType="fade"
        onRequestClose={() => setNotice(null)}
        statusBarTranslucent
      >
        <View style={styles.modalBg}>
          <View style={[styles.modal, modalPad]}>
            <Text style={styles.modalText}>{notice?.title}</Text>
            <Text style={styles.modalSub}>{notice?.message}</Text>

            <TouchableOpacity style={styles.modalBtn} onPress={() => setNotice(null)} activeOpacity={0.75}>
              <Text style={styles.modalBtnText}>OK</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0A0A0A' },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 10,
  },

  backHit: {
    minWidth: 48,
    minHeight: 48,
    justifyContent: 'center',
    alignItems: 'center',
  },

  center: { flex: 1, alignItems: 'center' },

  back: { color: '#00E5FF', fontSize: 24 },

  title: { color: '#FFF', fontWeight: 'bold', fontSize: 16 },

  progress: { color: '#555', fontSize: 12 },

  bar: {
    width: '80%',
    height: 6,
    backgroundColor: '#1A1A1A',
    borderRadius: 10,
    marginTop: 6,
  },

  fill: {
    height: '100%',
    backgroundColor: '#00E5FF',
  },

  finishBtn: {
    backgroundColor: '#00C853',
    paddingHorizontal: 16,
    minHeight: 48,
    minWidth: 88,
    paddingVertical: 12,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },

  finishDisabled: {
    opacity: 0.7,
  },

  finish: { fontWeight: 'bold', color: '#000' },

  scroll: { paddingTop: 8, flexGrow: 1 },

  content: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
  },

  card: {
    backgroundColor: '#111',
    borderRadius: 16,
    padding: 12,
    marginBottom: 16,
  },

  exName: {
    color: '#00E5FF',
    fontWeight: 'bold',
    marginBottom: 4,
  },

  restHint: {
    color: '#666',
    fontSize: 12,
    marginBottom: 4,
  },

  restRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  restValue: {
    color: '#888',
    fontSize: 13,
  },
  restEdit: {
    color: '#00E5FF',
    fontSize: 13,
    fontWeight: '700',
    paddingVertical: 6,
    paddingHorizontal: 4,
  },

  restPresetGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 10,
    width: '100%',
    marginBottom: 8,
  },
  restPresetBtn: {
    backgroundColor: '#1A1A1A',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#333',
    minWidth: 72,
    alignItems: 'center',
  },
  restPresetTxt: {
    color: '#FFF',
    fontWeight: '700',
    fontSize: 14,
  },

  deloadBox: {
    width: '100%',
    backgroundColor: '#2A1A00',
    borderRadius: 10,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#553300',
  },
  deloadLine: {
    color: '#FFB74D',
    fontSize: 13,
    lineHeight: 20,
    marginBottom: 4,
  },
  recoveryHint: {
    color: '#999',
    fontSize: 13,
    lineHeight: 20,
    textAlign: 'center',
    marginBottom: 14,
    paddingHorizontal: 4,
  },

  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
    minHeight: 48,
  },

  setNum: {
    width: 28,
    color: '#FFF',
    textAlign: 'center',
    fontSize: 13,
  },

  prev: {
    width: 54,
    flexShrink: 0,
    color: '#888',
    fontSize: 11,
    textAlign: 'center',
  },

  input: {
    flex: 1,
    minWidth: 48,
    maxWidth: 96,
    minHeight: 48,
    backgroundColor: '#1A1A1A',
    color: '#FFF',
    marginHorizontal: 4,
    textAlign: 'center',
    borderRadius: 8,
    paddingVertical: 10,
    fontSize: 16,
  },

  check: {
    minWidth: 48,
    minHeight: 48,
    backgroundColor: '#1A1A1A',
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 8,
  },

  done: {
    backgroundColor: '#00C853',
  },

  swipe: {
    backgroundColor: '#00C853',
    justifyContent: 'center',
    alignItems: 'center',
    width: 88,
    minHeight: 48,
  },

  modalBg: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.9)',
    justifyContent: 'center',
    alignItems: 'center',
    ...(Platform.OS === 'web'
      ? { position: 'fixed' as const, top: 0, left: 0, right: 0, bottom: 0, zIndex: 99999 }
      : {}),
  },

  modal: {
    width: '90%',
    maxWidth: 400,
    backgroundColor: '#0A0A0A',
    padding: 24,
    borderRadius: 16,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#00E5FF33',
  },

  modalText: {
    color: '#FFF',
    fontWeight: '800',
    marginBottom: 12,
    fontSize: 18,
    textAlign: 'center',
    letterSpacing: 0.5,
  },

  modalSub: {
    color: '#888',
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 12,
  },

  completedToday: {
    color: '#7BED9F',
    fontWeight: '700',
    fontSize: 15,
    marginBottom: 8,
  },
  summaryTitle: {
    color: '#BBB',
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 10,
  },

  improveBox: {
    width: '100%',
    marginBottom: 20,
    paddingVertical: 10,
    paddingHorizontal: 12,
    backgroundColor: '#141414',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#252525',
  },

  improveLine: {
    color: '#EEE',
    fontSize: 14,
    lineHeight: 22,
    marginBottom: 4,
  },
  noImprove: {
    color: '#888',
    marginBottom: 16,
    fontSize: 13,
  },

  modalBtn: {
    backgroundColor: '#00E5FF',
    paddingVertical: 16,
    minHeight: 52,
    borderRadius: 10,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },

  modalBtnText: {
    fontWeight: '800',
    color: '#000',
    letterSpacing: 0.5,
  },

  coachModal: {
    maxHeight: 520,
    alignItems: 'stretch',
  },

  coachScroll: {
    maxHeight: 280,
    width: '100%',
    marginBottom: 12,
  },

  coachBlock: {
    marginBottom: 14,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderColor: '#222',
  },

  coachExName: {
    color: '#FFF',
    fontWeight: '700',
    fontSize: 14,
    marginBottom: 8,
  },

  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },

  chip: {
    paddingVertical: 12,
    paddingHorizontal: 12,
    minHeight: 44,
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: '#1A1A1A',
    borderWidth: 1,
    borderColor: '#333',
  },

  chipOn: {
    borderColor: '#00E5FF',
    backgroundColor: '#0D2226',
  },

  chipTxt: {
    color: '#888',
    fontSize: 12,
    fontWeight: '600',
  },

  chipTxtOn: {
    color: '#00E5FF',
  },

  grindRow: {
    alignSelf: 'stretch',
    marginBottom: 14,
    minHeight: 48,
    justifyContent: 'center',
    paddingVertical: 8,
  },

  grindTxt: {
    color: '#AAA',
    fontSize: 13,
  },

  coachCancel: {
    marginTop: 10,
    alignItems: 'center',
    padding: 8,
  },

  coachCancelTxt: {
    color: '#666',
    fontSize: 14,
  },
});