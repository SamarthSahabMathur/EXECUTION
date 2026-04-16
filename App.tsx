import React, { useState, useEffect, useReducer, useRef } from 'react';
import { 
  StyleSheet, 
  View, 
  Text, 
  ScrollView, 
  TouchableOpacity, 
  SafeAreaView, 
  StatusBar,
  Alert,
  KeyboardAvoidingView,
  Platform,
  AppState as RNAppState
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { 
  AppState, 
  WorkoutDay, 
  Exercise, 
  Set as WorkoutSet, 
  loadAppState, 
  saveAppState, 
  normalizeName,
  volume,
  resolveId
} from './src/utils/storage';
import { ExerciseCard } from './src/components/ExerciseCard';
import { RestTimer } from './src/components/RestTimer';
import { generateWorkoutReport } from './src/utils/pdfExport';

/**
 * ── 1. TIMER REDUER (DEADLINE-BASED) ──
 * Prevents drift and handles frame drops.
 */
interface TimerState {
  active: boolean;
  deadline: number;
}

type TimerAction = 
  | { type: 'START'; ms: number }
  | { type: 'TICK' }
  | { type: 'RESET' };

const TIMER_INITIAL: TimerState = { active: false, deadline: 0 };

function timerReducer(state: TimerState, action: TimerAction): TimerState {
  switch (action.type) {
    case 'START':
      return { active: true, deadline: Date.now() + action.ms };
    case 'TICK':
      if (!state.active) return state;
      const remains = Math.max(0, state.deadline - Date.now());
      return remains === 0 ? { active: false, deadline: 0 } : state;
    case 'RESET':
      return { active: false, deadline: 0 };
    default:
      return state;
  }
}

/**
 * ── 2. IDEMPOTENCY REGISTRY ──
 * TTL-based cleanup to prevent memory leaks.
 */
const firedTokens = new Set<string>();
const fireOnce = (key: string, fn: () => void) => {
  if (firedTokens.has(key)) return;
  firedTokens.add(key);
  fn();
  setTimeout(() => firedTokens.delete(key), 60000);
};

const INITIAL_STATE: AppState = {
  version: 2,
  exerciseDbVersion: 1,
  currentDay: { id: Math.random().toString(36).substr(2, 9), date: Date.now(), exercises: [] },
  history: [],
  personalBests: {}
};

export default function App() {
  const [state, setState] = useState<AppState>(INITIAL_STATE);
  const [timer, dispatchTimer] = useReducer(timerReducer, TIMER_INITIAL);
  const [loading, setLoading] = useState(true);
  const [isFinishing, setIsFinishing] = useState(false);

  // ── 3. LIFECYCLE ──
  useEffect(() => {
    (async () => {
      const saved = await loadAppState();
      if (saved) setState(saved);
      setLoading(false);
    })();
  }, []);

  useEffect(() => {
    if (!loading) saveAppState(state);
  }, [state, loading]);

  // ── TIMER TICK ──
  useEffect(() => {
    if (!timer.active) return;
    const interval = setInterval(() => dispatchTimer({ type: 'TICK' }), 200);
    return () => clearInterval(interval);
  }, [timer.active]);

  // ── BACKGROUND SAFETY ──
  useEffect(() => {
    const sub = RNAppState.addEventListener('change', (next) => {
      if (next !== 'active') dispatchTimer({ type: 'RESET' });
    });
    return () => sub.remove();
  }, []);

  /**
   * ── 4. ATOMIC PROGRESSION TRANSACTION ──
   * Central source of truth for Stars and PBs.
   */
  const completeSet = (exerciseId: string, setId: string) => {
    setState(prev => {
      const exIndex = prev.currentDay.exercises.findIndex(e => e.id === exerciseId);
      if (exIndex === -1) return prev;

      const setIndex = prev.currentDay.exercises[exIndex].sets.findIndex(s => s.id === setId);
      if (setIndex === -1) return prev;

      const set = prev.currentDay.exercises[exIndex].sets[setIndex];
      
      // IDEMPOTENCY GUARD
      if (set.completed) return prev;

      // NUMERIC HYGIENE
      const w = Number(set.weight);
      const r = Number(set.reps);
      if (!Number.isFinite(w) || !Number.isFinite(r) || w <= 0 || r <= 0) return prev;

      const currentEx = prev.currentDay.exercises[exIndex];
      const curVol = volume(w, r);

      // LOOKUP PREV BEST (Immutable Snapshot)
      const prevSession = getPrevSessionWithExercise(prev.history, exerciseId);
      let prevBestSet: WorkoutSet | null = null;
      if (prevSession) {
        const prevEx = prevSession.exercises.find(e => e.id === exerciseId);
        if (prevEx && prevEx.sets.length > 0) {
          prevBestSet = prevEx.sets.reduce((best, s) => 
            volume(s.weight, s.reps) > volume(best.weight, best.reps) ? s : best
          , prevEx.sets[0]);
        }
      }

      // ── COMPUTE PBs ──
      const norm = resolveId(currentEx.name);
      const nextPBs = { ...prev.personalBests };
      const currentPB = nextPBs[norm] || {};
      let pbUpdated = false;

      // WEIGHT PB
      if (!currentPB.bestWeight || w > currentPB.bestWeight.weight) {
        currentPB.bestWeight = { weight: w, reps: r, date: Date.now() };
        pbUpdated = true;
      }
      // VOLUME PB
      const prevBestVol = currentPB.bestVolume ? volume(currentPB.bestVolume.weight, currentPB.bestVolume.reps) : 0;
      if (!currentPB.bestVolume || curVol > prevBestVol + 1e-6) {
        currentPB.bestVolume = { weight: w, reps: r, date: Date.now() };
        pbUpdated = true;
      }

      if (pbUpdated) {
        nextPBs[norm] = { ...currentPB };
      }

      // ── BUILD NEXT STATE ──
      const nextExercises = [...prev.currentDay.exercises];
      nextExercises[exIndex] = {
        ...currentEx,
        sets: currentEx.sets.map((s, idx) => idx === setIndex ? { ...s, completed: true } : s)
      };

      const nextState = {
        ...prev,
        currentDay: { ...prev.currentDay, exercises: nextExercises },
        personalBests: nextPBs
      };

      // ── QUEUE SIDE-EFFECTS ──
      const effectKey = `${prev.currentDay.id}:${exerciseId}:${setId}`;
      queueMicrotask(() => {
        fireOnce(effectKey, () => {
          dispatchTimer({ type: 'START', ms: 60000 });
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          // Check for ⭐ improvement for haptic feedback variant
          if (prevBestSet) {
            const hasImproved = w > prevBestSet.weight || (w === prevBestSet.weight && r > prevBestSet.reps) || curVol > volume(prevBestSet.weight, prevBestSet.reps) + 1e-6;
            if (hasImproved) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          }
        });
      });

      return nextState;
    });
  };

  /**
   * ── 5. ACTIONS ──
   */
  const addExercise = () => {
    const newEx: Exercise = {
      id: Math.random().toString(36).substr(2, 9),
      name: 'New Exercise',
      sets: [{ id: Math.random().toString(36).substr(2, 9), weight: 0, reps: 0, completed: false }]
    };
    setState(prev => ({
      ...prev,
      currentDay: { ...prev.currentDay, exercises: [...prev.currentDay.exercises, newEx] }
    }));
  };

  const updateSet = (exerciseId: string, setId: string, updates: Partial<WorkoutSet>) => {
    setState(prev => {
      const exIndex = prev.currentDay.exercises.findIndex(e => e.id === exerciseId);
      if (exIndex === -1) return prev;

      const nextEx = {
        ...prev.currentDay.exercises[exIndex],
        sets: prev.currentDay.exercises[exIndex].sets.map(s => s.id === setId ? { ...s, ...updates } : s)
      };

      const nextExs = [...prev.currentDay.exercises];
      nextExs[exIndex] = nextEx;

      return { ...prev, currentDay: { ...prev.currentDay, exercises: nextExs } };
    });
  };

  const addSet = (exerciseId: string) => {
    setState(prev => {
      const exIndex = prev.currentDay.exercises.findIndex(e => e.id === exerciseId);
      if (exIndex === -1) return prev;
      
      const lastSet = prev.currentDay.exercises[exIndex].sets[prev.currentDay.exercises[exIndex].sets.length - 1];
      const newSet: WorkoutSet = {
        id: Math.random().toString(36).substr(2, 9),
        weight: lastSet ? lastSet.weight : 0,
        reps: lastSet ? lastSet.reps : 0,
        completed: false
      };

      const nextExs = [...prev.currentDay.exercises];
      nextExs[exIndex] = { ...nextExs[exIndex], sets: [...nextExs[exIndex].sets, newSet] };

      return { ...prev, currentDay: { ...prev.currentDay, exercises: nextExs } };
    });
  };

  const finishWorkout = async () => {
    if (isFinishing) return;
    if (state.currentDay.exercises.length === 0) {
       Alert.alert('Empty', 'Add exercises first.');
       return;
    }

    Alert.alert('Finish?', 'Save this session?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Finish',
        onPress: () => {
          setIsFinishing(true);
          setState(prev => {
            const nextHistory = [...prev.history, prev.currentDay].slice(-7);
            return {
              ...prev,
              history: nextHistory,
              currentDay: { id: Math.random().toString(36).substr(2, 9), date: Date.now(), exercises: [] }
            };
          });
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          setIsFinishing(false);
        }
      }
    ]);
  };

  /**
   * ── 6. ID-BASED HISTORY SEARCH ──
   */
  const getPrevSessionWithExercise = (history: WorkoutDay[], exerciseId: string): WorkoutDay | null => {
    // BACKWARD ITERATION, EXCLUDING JUST COMPLETED IF EVER PUSHED EARLY
    for (let i = history.length - 1; i >= 0; i--) {
      const session = history[i];
      if (session.exercises.some(e => e.id === exerciseId)) return session;
    }
    return null;
  };

  if (loading) return <View style={styles.bg}><Text style={{ color: '#666' }}>Resuming...</Text></View>;

  const timeLeft = Math.max(0, timer.deadline - Date.now());

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="light-content" />
      <KeyboardAvoidingView 
        behavior={Platform.OS === 'ios' ? 'padding' : undefined} 
        style={{ flex: 1 }}
      >
        <View style={styles.container}>
          
          <View style={styles.header}>
            <View>
              <Text style={styles.brand}>GYM NOTEBOOK</Text>
              <Text style={styles.historyLabel}>{state.history.length}/7 History</Text>
            </View>
            <View style={styles.headerRight}>
              <TouchableOpacity style={styles.exportBtn} onPress={() => generateWorkoutReport(state)}>
                <Text style={styles.exportTxt}>PDF</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.finishBtn} onPress={finishWorkout}>
                <Text style={styles.finishTxt}>FINISH</Text>
              </TouchableOpacity>
            </View>
          </View>

          <ScrollView contentContainerStyle={styles.scroll}>
            {state.currentDay.exercises.map(ex => {
              const prevSession = getPrevSessionWithExercise(state.history, ex.id);
              let prevBestSet: WorkoutSet | null = null;
              if (prevSession) {
                const prevEx = prevSession.exercises.find(e => e.id === ex.id);
                if (prevEx && prevEx.sets.length > 0) {
                  prevBestSet = prevEx.sets.reduce((best, s) => 
                    volume(s.weight, s.reps) > volume(best.weight, best.reps) ? s : best
                  , prevEx.sets[0]);
                }
              }

              return (
                <ExerciseCard
                  key={ex.id}
                  exercise={ex}
                  lastBestSet={prevBestSet}
                  lastDate={prevSession?.date || null}
                  personalBest={state.personalBests[resolveId(ex.name)] || null}
                  onUpdateSet={updateSet}
                  onAddSet={addSet}
                  onRemoveExercise={(id) => setState(p => ({ ...p, currentDay: { ...p.currentDay, exercises: p.currentDay.exercises.filter(e => e.id !== id) } }))}
                  onCompleteSet={completeSet}
                />
              );
            })}

            <TouchableOpacity style={styles.addExBtn} onPress={addExercise}>
              <Text style={styles.addExTxt}>+ ADD EXERCISE</Text>
            </TouchableOpacity>
          </ScrollView>

          <RestTimer 
            timeLeft={Math.ceil(timeLeft / 1000)}
            isActive={timer.active}
            onSkip={() => dispatchTimer({ type: 'RESET' })}
          />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#000' },
  bg: { flex: 1, backgroundColor: '#000', justifyContent: 'center', alignItems: 'center' },
  container: { flex: 1, paddingHorizontal: 16 },
  header: { paddingVertical: 20, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: '#222', marginBottom: 16 },
  brand: { color: '#FFF', fontSize: 24, fontWeight: '900', letterSpacing: -1 },
  historyLabel: { color: '#F39C12', fontSize: 10, fontWeight: '800', marginTop: 2 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  exportBtn: { backgroundColor: '#1A1A1A', paddingVertical: 10, paddingHorizontal: 16, borderRadius: 8, borderWidth: 1, borderColor: '#333' },
  exportTxt: { color: '#888', fontWeight: '800', fontSize: 12 },
  finishBtn: { backgroundColor: '#F39C12', paddingVertical: 10, paddingHorizontal: 20, borderRadius: 8 },
  finishTxt: { color: '#000', fontWeight: '800', fontSize: 14 },
  scroll: { paddingBottom: 40 },
  addExBtn: { backgroundColor: '#1A1A1A', padding: 16, borderRadius: 12, alignItems: 'center', borderWidth: 1, borderColor: '#333' },
  addExTxt: { color: '#FFF', fontWeight: '700' },
});
