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

type ExerciseType = {
  id: string;
  name: string;
  muscleGroup: string;
  repRange: number[];
  targetWeight: number;
  targetSets: number;
  previous?: PreviousSet[]; // 🔥 NEW
  sets: SetType[];
};

export default function WorkoutScreen({ route, navigation }: any) {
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
      previous: ex.previous || [], // 🔥 IMPORTANT
      sets: Array.from({ length: ex.targetSets || 3 }, () => ({
        weight: String(ex.targetWeight || 20),
        reps: String(ex.repRange?.[0] || 6),
        completed: false,
      })),
    }));

  const [exercises, setExercises] = useState<ExerciseType[]>(initExercises);
  const [saving, setSaving] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [notice, setNotice] = useState<{ title: string; message: string } | null>(null);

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
    navigation.navigate('Home');
  };

  const handleFinish = async () => {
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

    setSaving(true);

    try {
      const payload = {
        dayName: workout.dayName,
        exercises: exercises.map(ex => ({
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
        })),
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

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >

      {/* HEADER */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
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
        >
          {saving ? (
            <ActivityIndicator color="#000" />
          ) : (
            <Text style={styles.finish}>FINISH</Text>
          )}
        </TouchableOpacity>
      </View>

      {/* CONTENT */}
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.content}>

          {exercises.map((ex, i) => (
            <View key={i} style={styles.card}>
              <Text style={styles.exName}>{ex.name}</Text>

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
        visible={showModal}
        transparent
        animationType="fade"
        onRequestClose={goHomeAfterSave}
        statusBarTranslucent
      >
        <View style={styles.modalBg}>
          <View style={styles.modal}>
            <Text style={styles.modalText}>MISSION ACCOMPLISHED</Text>
            <Text style={styles.modalSub}>Workout logged. You&apos;re synced.</Text>

            <TouchableOpacity style={styles.modalBtn} onPress={goHomeAfterSave}>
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
          <View style={styles.modal}>
            <Text style={styles.modalText}>{notice?.title}</Text>
            <Text style={styles.modalSub}>{notice?.message}</Text>

            <TouchableOpacity style={styles.modalBtn} onPress={() => setNotice(null)}>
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
    padding: 12,
    paddingTop: Platform.OS === 'ios' ? 50 : 30,
  },

  center: { flex: 1, alignItems: 'center' },

  back: { color: '#00E5FF', fontSize: 22 },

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
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },

  finishDisabled: {
    opacity: 0.7,
  },

  finish: { fontWeight: 'bold', color: '#000' },

  scroll: { padding: 12 },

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
    marginBottom: 8,
  },

  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between', // 🔥 IMPORTANT
    marginBottom: 6,
  },

  setNum: {
    width: 30,
    color: '#FFF',
    textAlign: 'center',
  },

  prev: {
    width: 60,
    color: '#888',
    fontSize: 12,
    textAlign: 'center',
  },

  input: {
    flex: 1,
    maxWidth: 70,
    backgroundColor: '#1A1A1A',
    color: '#FFF',
    marginHorizontal: 4,
    textAlign: 'center',
    borderRadius: 8,
    paddingVertical: 6,
  },

  check: {
    width: 50,
    height: 40,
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
    width: 80,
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
    marginBottom: 24,
  },

  modalBtn: {
    backgroundColor: '#00E5FF',
    paddingVertical: 14,
    borderRadius: 10,
    width: '100%',
    alignItems: 'center',
  },

  modalBtnText: {
    fontWeight: '800',
    color: '#000',
    letterSpacing: 0.5,
  },
});