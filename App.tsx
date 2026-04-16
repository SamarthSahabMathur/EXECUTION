import React, { useState, useEffect, useReducer, useRef, useMemo } from 'react';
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
  AppState as RNAppState,
  TextInput,
  Dimensions,
  PixelRatio
} from 'react-native';
import * as Haptics from 'expo-haptics';
import {
  AppState,
  WorkoutDay,
  Exercise,
  WorkoutSet,
  PB,
  loadAppState,
  saveAppState,
  normalizeName,
  volume,
  oneRepMax,
  resolveId,
  syncToCloud,
  EXERCISES,
  Routine,
  API_URL
} from './src/utils/storage';
import { ExerciseCard } from './src/components/ExerciseCard';
import { RestTimer } from './src/components/RestTimer';
import { generateWorkoutReport } from './src/utils/pdfExport';

/**
 * ── 1. TIMER REDUER (DEADLINE-BASED) ──
 * Prevents drift and handles frame drops.
 */
interface TimerState {
  active: boolean; // should it be shown?
  paused: boolean;
  deadline: number;
  remainingMs: number;
}

type TimerAction =
  | { type: 'START'; ms: number }
  | { type: 'PAUSE' }
  | { type: 'RESUME' }
  | { type: 'ADJUST'; ms: number }
  | { type: 'TICK' }
  | { type: 'RESET' };

const TIMER_INITIAL: TimerState = { active: false, paused: false, deadline: 0, remainingMs: 0 };

function timerReducer(state: TimerState, action: TimerAction): TimerState {
  switch (action.type) {
    case 'START':
      return { active: true, paused: false, deadline: Date.now() + action.ms, remainingMs: action.ms };
    case 'PAUSE':
      return { ...state, paused: true, remainingMs: Math.max(0, state.deadline - Date.now()) };
    case 'RESUME':
      return { ...state, paused: false, deadline: Date.now() + state.remainingMs };
    case 'ADJUST':
      const nextRemaining = Math.max(0, state.remainingMs + action.ms);
      return {
        ...state,
        remainingMs: nextRemaining,
        deadline: state.active ? Date.now() + nextRemaining : state.deadline
      };
    case 'TICK':
      if (!state.active || state.paused) return state;
      const remains = Math.max(0, state.deadline - Date.now());
      return remains === 0 ? { ...state, active: false, paused: false, deadline: 0, remainingMs: 0 } : { ...state, remainingMs: remains };
    case 'RESET':
      return { active: false, paused: false, deadline: 0, remainingMs: 0 };
    default:
      return state;
  }
}

/**
 * ── 2. IDEMPOTENCY REGISTRY ──
 */
const firedTokens = new Set<string>();
const fireOnce = (key: string, fn: () => void) => {
  if (firedTokens.has(key)) return;
  firedTokens.add(key);
  fn();
  setTimeout(() => firedTokens.delete(key), 60000);
};

const INITIAL_STATE: AppState = {
  version: 3,
  exerciseDbVersion: 1,
  currentDay: { id: Math.random().toString(36).substr(2, 9), name: '', date: Date.now(), exercises: [], startTime: null },
  history: [],
  routines: [],
  customExercises: [],
  personalBests: {}
};
const { width: WIN_WIDTH } = Dimensions.get('window');
const SCREEN_WIDTH = WIN_WIDTH || 375;
const isSmall = SCREEN_WIDTH < 380;
const res = (size: number) => Math.round(PixelRatio.roundToNearestPixel(size * (SCREEN_WIDTH / 375)));

const confirmAction = (title: string, msg: string, onConfirm: () => void) => {
  if (Platform.OS === 'web') {
    if (window.confirm(`${title}\n\n${msg}`)) onConfirm();
  } else {
    Alert.alert(title, msg, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Proceed', style: 'destructive', onPress: onConfirm }
    ]);
  }
};

type ViewMode = 'HOME' | 'SETUP' | 'ACTIVE' | 'ADD_EXERCISE' | 'ROUTINE_BUILDER' | 'FINISH_SESSION' | 'HISTORY_DETAIL';

const SessionStats = ({ startTime, exercises }: { startTime: number | null, exercises: Exercise[] }) => {
  const totalVolume = exercises.reduce((v: number, e: Exercise) =>
    v + e.sets.reduce((sv, s) => s.completed ? sv + volume(s.weight, s.reps) : sv, 0), 0
  );
  const completedSets = exercises.reduce((v, e) =>
    v + e.sets.filter(s => s.completed).length, 0
  );

  const [elasped, setElapsed] = useState('0:00');
  useEffect(() => {
    if (!startTime) return;
    const t = setInterval(() => {
      const diff = Date.now() - startTime;
      const hours = Math.floor(diff / 3600000);
      const mins = Math.floor((diff % 3600000) / 60000);
      const secs = Math.floor((diff % 60000) / 1000);
      
      if (hours > 0) {
        setElapsed(`${hours}:${mins < 10 ? '0' : ''}${mins}:${secs < 10 ? '0' : ''}${secs}`);
      } else {
        setElapsed(`${mins}:${secs < 10 ? '0' : ''}${secs}`);
      }
    }, 1000);
    return () => clearInterval(t);
  }, [startTime]);

  return (
    <View style={styles.statsRow}>
      <View style={styles.statItem}>
        <Text style={styles.statVal}>{elasped}</Text>
        <Text style={styles.statLab}>TIME</Text>
      </View>
      <View style={styles.statItem}>
        <Text style={styles.statVal}>{Math.round(totalVolume)}kg</Text>
        <Text style={styles.statLab}>VOLUME</Text>
      </View>
      <View style={styles.statItem}>
        <Text style={styles.statVal}>{completedSets}</Text>
        <Text style={styles.statLab}>SETS</Text>
      </View>
    </View>
  );
};

export default function App() {
  const [state, setState] = useState<AppState>(INITIAL_STATE);
  const [timer, dispatchTimer] = useReducer(timerReducer, TIMER_INITIAL);
  const [view, setView] = useState<ViewMode>('HOME');
  const [selectedHistoryId, setSelectedHistoryId] = useState<string | null>(null);
  const [editingRoutineId, setEditingRoutineId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  
  // ── SETTINGS ──
  const [autoRest, setAutoRest] = useState(true);
  const [restIncludeWarmup, setRestIncludeWarmup] = useState(false);

  // ── UI STATE ──
  const [setupName, setSetupName] = useState('');
  const [customExName, setCustomExName] = useState('');
  const [routineName, setRoutineName] = useState('');
  const [routineExercises, setRoutineExercises] = useState<string[]>([]);
  const [fatigueScore, setFatigueScore] = useState(5);
  const [sessionNotes, setSessionNotes] = useState('');

  // ── CORE ENGINE: Deterministic Database ──
  const finalDB = useMemo(() => [...EXERCISES, ...(state.customExercises || [])], [state.customExercises]);
  const EXERCISE_MAP = useMemo(() => {
    return finalDB.reduce((acc, ex) => {
      acc[ex.id] = ex;
      return acc;
    }, {} as Record<string, typeof EXERCISES[0]>);
  }, [finalDB]);

  // ── 3. LIFECYCLE ──
  useEffect(() => {
    loadAppState().then(saved => {
      if (saved) {
        setState(saved);
      }
      setLoading(false);
    });
  }, []);

  useEffect(() => {
    if (!loading) saveAppState(state);
  }, [state, loading]);

  // ── CLOUD SYNC ENGINE (DEBOUNCED) ──
  useEffect(() => {
    if (loading) return;
    const t = setTimeout(() => {
      syncToCloud(state);
    }, 2000); // Debounce sync by 2s to prevent spam
    return () => clearTimeout(t);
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
      if (set.completed) return prev;

      const w = Number(set.weight);
      const r = Number(set.reps);
      if (!Number.isFinite(w) || !Number.isFinite(r) || w <= 0 || r <= 0) return prev;

      const currentEx = prev.currentDay.exercises[exIndex];
      const curVol = volume(w, r);
      const cur1RM = oneRepMax(w, r);

      // ── ADVANCED PB ENGINE ──
      const nextPBs = { ...prev.personalBests };
      const currentPB = nextPBs[exerciseId] || { bestWeightPerRepRange: {} };
      let pbUpdated = false;

      // Logic: Only track PBs for non-warmup sets
      if (set.type !== 'W') {
        const pbEntry: PB = { weight: w, reps: r, date: Date.now(), estimated1RM: cur1RM };

        // 1. Rep-Range Record
        const prevRepPB = currentPB.bestWeightPerRepRange[r];
        if (!prevRepPB || w > prevRepPB.weight) {
          currentPB.bestWeightPerRepRange[r] = pbEntry;
          pbUpdated = true;
        }

        // 2. Heavy Weight Record (Absolute)
        if (!currentPB.bestWeight || w > currentPB.bestWeight.weight) {
          currentPB.bestWeight = pbEntry;
          pbUpdated = true;
        }

        // 3. Volume Record
        const prevBestVol = currentPB.bestVolume ? volume(currentPB.bestVolume.weight, currentPB.bestVolume.reps) : 0;
        if (!currentPB.bestVolume || curVol > prevBestVol + 1e-6) {
          currentPB.bestVolume = pbEntry;
          pbUpdated = true;
        }
      }

      if (pbUpdated) {
        nextPBs[exerciseId] = { ...currentPB };
      }

      const nextExercises = [...prev.currentDay.exercises];
      nextExercises[exIndex] = {
        ...currentEx,
        sets: currentEx.sets.map((s, idx) => idx === setIndex ? { ...s, completed: true } : s)
      };

      const effectKey = `${prev.currentDay.id}:${exerciseId}:${setId}`;
      queueMicrotask(() => {
        fireOnce(effectKey, () => {
          const restMs = (currentEx.restTime || 60) * 1000;
          dispatchTimer({ type: 'START', ms: restMs });
          if (Platform.OS !== 'web') {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
            if (pbUpdated) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
          }
        });
      });

      return {
        ...prev,
        currentDay: { ...prev.currentDay, exercises: nextExercises },
        personalBests: nextPBs
      };
    });
  };

  /**
   * ── 5. ACTIONS ──
   */
  const startEmptyWorkout = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setState(p => ({
      ...p,
      currentDay: {
        id: Math.random().toString(36).substr(2, 9),
        name: 'Empty Workout',
        date: Date.now(),
        startTime: Date.now(),
        exercises: []
      }
    }));
    setView('ACTIVE');
  };

  const startRoutine = (rtn: Routine) => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const exercises: Exercise[] = rtn.plannedExercises.map(name => ({
      id: resolveId(name),
      name,
      sets: [{ id: Math.random().toString(36).substr(2, 9), weight: 0, reps: 0, completed: false, type: 'N' }],
      restTime: 60
    }));

    setState(p => ({
      ...p,
      currentDay: {
        id: Math.random().toString(36).substr(2, 9),
        name: rtn.name,
        date: Date.now(),
        startTime: Date.now(),
        exercises
      }
    }));
    setView('ACTIVE');
  };

  const addExercise = () => {
    const newEx: Exercise = {
      id: Math.random().toString(36).substr(2, 9),
      name: 'New Exercise',
      sets: [{ id: Math.random().toString(36).substr(2, 9), weight: 0, reps: 0, completed: false, type: 'N' }],
      restTime: 60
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

  const updateExerciseNotes = (exerciseId: string, notes: string) => {
    setState(prev => ({
      ...prev,
      currentDay: {
        ...prev.currentDay,
        exercises: prev.currentDay.exercises.map(ex => ex.id === exerciseId ? { ...ex, notes } : ex)
      }
    }));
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
        completed: false,
        type: lastSet ? lastSet.type : 'N'
      };

      const nextExs = [...prev.currentDay.exercises];
      nextExs[exIndex] = { ...nextExs[exIndex], sets: [...nextExs[exIndex].sets, newSet] };

      return { ...prev, currentDay: { ...prev.currentDay, exercises: nextExs } };
    });
  };

  const finishWorkout = async () => {
    if (state.currentDay.exercises.length === 0) {
      Alert.alert('Empty', 'Add exercises first.');
      return;
    }
    setView('FINISH_SESSION');
  };

  const finalizeSession = async () => {
    setState(prev => {
      const completedSession: WorkoutDay = {
        ...prev.currentDay,
        endTime: Date.now(),
        fatigue: fatigueScore,
        notes: sessionNotes
      };
      
      const nextHistory = [...prev.history, completedSession].slice(-10);
      return {
        ...prev,
        history: nextHistory,
        currentDay: { id: Math.random().toString(36).substr(2, 9), name: '', date: Date.now(), exercises: [], startTime: null }
      };
    });
    
    if (Platform.OS !== 'web') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    }
    
    setFatigueScore(5);
    setSessionNotes('');
    setView('HOME');
  };

  /**
   * ── 6. ID-BASED HISTORY SEARCH ──
   */
  const getPrevSessionWithExercise = (history: WorkoutDay[], exerciseId: string): WorkoutDay | null => {
    for (let i = history.length - 1; i >= 0; i--) {
      const session = history[i];
      if (session.exercises.some(e => e.id === exerciseId)) return session;
    }
    return null;
  };

  // ── 8. VIEW RENDERING ──
  const renderHome = () => {
    const activeWorkoutExists = state.currentDay && state.currentDay.exercises.length > 0;
    
    // Group history by date
    const groupedHistory: { [date: string]: WorkoutDay[] } = {};
    [...state.history].reverse().forEach(day => {
      const dateStr = new Date(day.date).toDateString();
      if (!groupedHistory[dateStr]) groupedHistory[dateStr] = [];
      groupedHistory[dateStr].push(day);
    });

    return (
      <View style={styles.viewContainer}>
        <View style={styles.homeHeader}>
          <Text style={styles.brand}>GYM NOTEBOOK</Text>
          <TouchableOpacity onPress={() => generateWorkoutReport(state)}>
            <Text style={{ color: '#F39C12', fontWeight: '800' }}>EXPORT PDF</Text>
          </TouchableOpacity>
        </View>

        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 40 }}>
          {activeWorkoutExists && (
            <TouchableOpacity 
              style={styles.resumeBanner}
              onPress={() => setView('ACTIVE')}
            >
              <Text style={styles.resumeLabel}>ACTIVE SESSION</Text>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
                <View>
                  <Text style={styles.resumeTitle}>{state.currentDay.name || 'Workout'}</Text>
                  <Text style={{ color: '#888', fontSize: 13, marginTop: 4 }}>
                    Current: {state.currentDay.exercises[state.currentDay.exercises.length - 1]?.name || 'Starting...'}
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                   <SessionStats startTime={state.currentDay.startTime || null} exercises={state.currentDay.exercises} />
                </View>
              </View>
              <TouchableOpacity 
                style={{ marginTop: 16, borderTopWidth: 1, borderTopColor: '#333', paddingTop: 12, alignItems: 'center' }}
                onPress={() => setView('ACTIVE')}
              >
                <Text style={styles.resumeCta}>RESUME WORKOUT →</Text>
              </TouchableOpacity>
            </TouchableOpacity>
          )}

          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <Text style={styles.sectionTitle}>My Routines</Text>
            <TouchableOpacity onPress={() => setView('ROUTINE_BUILDER')}>
               <Text style={{ color: '#F39C12', fontSize: 13, fontWeight: '800' }}>+ NEW</Text>
            </TouchableOpacity>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 32 }}>
            {state.routines.map(rtn => (
              <View key={rtn.id} style={[styles.routineCard, { position: 'relative' }]}>
                <Text style={styles.routineName}>{rtn.name.toUpperCase()}</Text>
                <Text style={styles.routineCount}>{rtn.plannedExercises.length} Exercises</Text>
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
                  <TouchableOpacity 
                    style={{ backgroundColor: '#F39C12', paddingVertical: 6, paddingHorizontal: 12, borderRadius: 6 }}
                    onPress={() => startRoutine(rtn)}
                  >
                    <Text style={{ color: '#000', fontWeight: '900', fontSize: 12 }}>START</Text>
                  </TouchableOpacity>
                  <TouchableOpacity 
                    style={{ backgroundColor: '#111', borderWidth: 1, borderColor: '#333', paddingVertical: 6, paddingHorizontal: 12, borderRadius: 6 }}
                    onPress={() => {
                       setEditingRoutineId(rtn.id);
                       setRoutineName(rtn.name);
                       setRoutineExercises(rtn.plannedExercises);
                       setView('ROUTINE_BUILDER'); // Using builder as the detail/edit floor
                    }}
                  >
                    <Text style={{ color: '#AAA', fontWeight: '700', fontSize: 12 }}>EDIT</Text>
                  </TouchableOpacity>
                </View>
                <TouchableOpacity 
                  style={{ position: 'absolute', top: 10, right: 10, padding: 4 }}
                  onPress={() => confirmAction('Delete', `Remove ${rtn.name}?`, () => {
                    setState(p => ({ ...p, routines: p.routines.filter(r => r.id !== rtn.id) }));
                  })}
                >
                  <Text style={{ color: '#444' }}>✕</Text>
                </TouchableOpacity>
              </View>
            ))}
          </ScrollView>

          <TouchableOpacity 
            style={{ backgroundColor: '#111', padding: 18, borderRadius: 12, borderWidth: 1, borderColor: '#222', marginBottom: 32, alignItems: 'center' }}
            onPress={startEmptyWorkout}
          >
            <Text style={{ color: '#FFF', fontWeight: '800' }}>Start Empty Workout</Text>
          </TouchableOpacity>

          <Text style={styles.sectionTitle}>History (Last 7 Days)</Text>
          {Object.entries(groupedHistory).map(([date, items]) => (
            <View key={date} style={{ marginBottom: 20 }}>
              <Text style={{ color: '#444', fontSize: 11, fontWeight: '900', marginBottom: 8, marginLeft: 4 }}>{date.toUpperCase()}</Text>
              {items.map(day => (
                <View key={day.id} style={styles.historyCard}>
                  <TouchableOpacity 
                    style={{ flex: 1 }}
                    onPress={() => {
                      setSelectedHistoryId(day.id);
                      setView('HISTORY_DETAIL');
                    }}
                  >
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Text style={[styles.routineName, { fontSize: 16, marginBottom: 2 }]}>{day.name.toUpperCase()}</Text>
                      <Text style={{ color: '#444', fontSize: 10, fontWeight: 'bold' }}>
                        {new Date(day.date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </Text>
                    </View>
                    <Text style={styles.historyExCount}>
                      {day.exercises.length} Exercises &bull; {Math.round(day.exercises.reduce((v, e) => v + e.sets.reduce((sv, s) => s.completed ? sv + volume(s.weight, s.reps) : sv, 0), 0))}kg
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity 
                    onPress={() => confirmAction('Delete', 'Remove session?', () => {
                      setState(p => ({ ...p, history: p.history.filter(h => h.id !== day.id) }));
                    })}
                    style={{ marginLeft: 16 }}
                  >
                    <Text style={{ color: '#E74C3C', fontSize: 10, fontWeight: '900' }}>REMOVE</Text>
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          ))}
        </ScrollView>
      </View>
    );
  };

  const renderSetup = () => {
    return (
      <View style={styles.centerView}>
        <Text style={styles.setupTitle}>Session Name</Text>
        <Text style={styles.setupSub}>e.g. Push Day, Upper Body, PR Attempt</Text>
        <View style={styles.inputWrap}>
          <ScrollView keyboardShouldPersistTaps="handled" scrollEnabled={false} contentContainerStyle={{ flex: 1 }}>
            <View style={styles.textInputBox}>
              <TextInput
                style={[styles.setupInput, { color: '#FFF' }]}
                placeholder="Tap to enter name..."
                placeholderTextColor="#444"
                value={setupName}
                onChangeText={setSetupName}
                autoFocus={true}
              />
            </View>
          </ScrollView>
        </View>
        <TouchableOpacity
          style={[styles.primaryBtn, !setupName && { opacity: 0.5 }]}
          disabled={!setupName}
          onPress={() => {
            setState(p => ({ ...p, currentDay: { ...p.currentDay, name: setupName, startTime: Date.now() } }));
            setView('ACTIVE');
          }}
        >
          <Text style={styles.primaryBtnTxt}>START SESSION</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => setView('HOME')} style={{ marginTop: 20 }}>
          <Text style={{ color: '#666', fontWeight: 'bold' }}>CANCEL</Text>
        </TouchableOpacity>
      </View>
    );
  };

  const renderRoutineBuilder = () => {
    const isEditing = !!editingRoutineId;
    const query = customExName.toLowerCase();
    const filtered = finalDB.filter(ex => ex.name.toLowerCase().includes(query));
    const grouped = filtered.reduce((acc, ex) => {
      if (!acc[ex.category]) acc[ex.category] = [];
      acc[ex.category].push(ex);
      return acc;
    }, {} as Record<string, typeof EXERCISES>);

    const toggleEx = (name: string) => {
      setRoutineExercises(p => 
        p.includes(name) ? p.filter(e => e !== name) : [...p, name]
      );
    };

    const saveChanges = () => {
      if (!routineName || routineExercises.length === 0) {
        if (Platform.OS === 'web') {
          window.alert('Routine name and exercises (at least one) are required.');
        } else {
          Alert.alert('Incomplete', 'Routine name and exercises are required.');
        }
        return;
      }
      setState(p => {
        let routines = [...p.routines];
        if (isEditing) {
          routines = routines.map(r => r.id === editingRoutineId ? { ...r, name: routineName, plannedExercises: routineExercises } : r);
        } else {
          routines.push({ id: Math.random().toString(36).substr(2, 9), name: routineName, plannedExercises: routineExercises });
        }
        return { ...p, routines };
      });
      setView('HOME');
      setEditingRoutineId(null);
    };

    return (
      <View style={styles.viewContainer}>
        <View style={styles.header}>
          <Text style={styles.brand}>BUILD ROUTINE</Text>
          <TouchableOpacity onPress={() => setView('HOME')}>
            <Text style={{ color: '#F39C12', fontWeight: 'bold' }}>CANCEL</Text>
          </TouchableOpacity>
        </View>

        <TextInput
          style={[styles.setupInput, { color: '#FFF', marginBottom: 12, borderWidth: 1, borderColor: '#333', borderRadius: 8, padding: 12, fontSize: 16 }]}
          placeholder="Routine Name (e.g. Push Day)"
          placeholderTextColor="#444"
          value={routineName}
          onChangeText={setRoutineName}
        />

        <TextInput
          style={[styles.setupInput, { color: '#FFF', marginBottom: 16, backgroundColor: '#111', borderRadius: 8, padding: 12, fontSize: 14 }]}
          placeholder="Search exercises..."
          placeholderTextColor="#444"
          value={customExName}
          onChangeText={setCustomExName}
        />

        {routineExercises.length > 0 && (
          <View>
            <Text style={styles.inputLabel}>SELECTED EXERCISES ({routineExercises.length})</Text>
            <View style={[styles.chipGrid, { marginBottom: 20 }]}>
               {routineExercises.map(exId => {
                  const dbEx = EXERCISE_MAP[exId];
                  return (
                    <TouchableOpacity key={`sel-${exId}`} style={[styles.chip, { backgroundColor: '#F39C12', borderColor: '#F39C12' }]} onPress={() => toggleEx(exId)}>
                       <Text style={[styles.chipTxt, { color: '#000' }]}>{dbEx ? dbEx.name : exId} ✕</Text>
                    </TouchableOpacity>
                  );
               })}
            </View>
          </View>
        )}

        <ScrollView style={{ flex: 1 }}>
          {Object.entries(grouped).map(([category, exercises]) => (
            <View key={category} style={{ marginBottom: 24 }}>
              <Text style={styles.inputLabel}>{category.toUpperCase()}</Text>
              <View style={styles.chipGrid}>
                {exercises.map(ex => {
                  const isSelected = routineExercises.includes(ex.id);
                  return (
                    <TouchableOpacity
                      key={ex.id}
                      style={[styles.chip, isSelected && { backgroundColor: '#333' }]}
                      onPress={() => toggleEx(ex.id)}
                    >
                      <Text style={[styles.chipTxt, isSelected && { color: '#F39C12' }]}>{ex.name}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          ))}
          <View style={{ height: 60 }} />
        </ScrollView>
        <TouchableOpacity style={styles.finishBtn} onPress={saveChanges}>
          <Text style={[styles.finishTxt, { textAlign: 'center' }]}>SAVE TEMPLATE</Text>
        </TouchableOpacity>
      </View>
    );
  };

  const renderActive = () => {
    const activeExs = state.currentDay.exercises;
    const currentEx = activeExs.find(e => e.sets.some(s => !s.completed));
    const nextEx = currentEx ? activeExs[activeExs.indexOf(currentEx) + 1] : null;

    return (
      <View style={styles.viewContainer}>
        <View style={{ 
          flexDirection: 'row', 
          alignItems: 'center', 
          justifyContent: 'space-between',
          paddingVertical: res(15),
          borderBottomWidth: 1,
          borderBottomColor: '#222',
          marginBottom: 16
        }}>
          <TouchableOpacity 
            hitSlop={{ top: 20, bottom: 20, left: 20, right: 20 }}
            style={{ padding: 8 }} 
            onPress={() => setView('HOME')}
          >
            <Text style={{ color: '#F39C12', fontSize: res(18), fontWeight: 'bold' }}>✕</Text>
          </TouchableOpacity>

          <View style={{ flex: 1, paddingHorizontal: 12 }}>
            <Text style={{ color: '#FFF', fontSize: res(18), fontWeight: '900' }} numberOfLines={1}>
              {state.currentDay.name || 'Workout'}
            </Text>
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
             <TouchableOpacity 
               hitSlop={{ top: 25, bottom: 25, left: 15, right: 15 }}
               style={{ marginRight: res(15), padding: 8 }} 
               onPress={() => {
                 if (Platform.OS === 'web') {
                   if (!window.confirm('Discard Workout? This will permanently delete this session.')) return;
                 } else {
                   // Native Alert
                   Alert.alert('Discard Workout?', 'This will permanently delete this session.', [
                     { text: 'Cancel', style: 'cancel' },
                     { text: 'Discard', style: 'destructive', onPress: () => {
                        setState(p => ({ ...p, currentDay: { id: Math.random().toString(36).substr(2, 9), name: '', date: Date.now(), exercises: [], startTime: null } }));
                        setView('HOME');
                     }}
                   ]);
                   return;
                 }
                 // Web Continue
                 setState(p => ({
                   ...p,
                   currentDay: {
                     id: Math.random().toString(36).substr(2, 9),
                     name: '',
                     date: Date.now(),
                     exercises: [],
                     startTime: null
                   }
                 }));
                 setView('HOME');
               }}
             >
              <Text style={{ color: '#E74C3C', fontSize: res(11), fontWeight: '900' }}>DISCARD</Text>
            </TouchableOpacity>

            <TouchableOpacity 
              hitSlop={{ top: 20, bottom: 20, left: 10, right: 10 }}
              style={styles.finishBtn} 
              onPress={finishWorkout}
            >
              <Text style={styles.finishTxt}>FINISH</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={{ marginBottom: 16 }}>
           <SessionStats startTime={state.currentDay.startTime ?? null} exercises={state.currentDay.exercises} />
        </View>

        <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#111', marginBottom: 10 }}>
          <Text style={{ color: '#666', fontSize: 11, fontWeight: '900' }}>SETTINGS</Text>
          <View style={{ flexDirection: 'row', gap: 15 }}>
            <TouchableOpacity onPress={() => setAutoRest(!autoRest)}>
              <Text style={{ color: autoRest ? '#F39C12' : '#333', fontSize: 10, fontWeight: '900' }}>AUTO-REST: {autoRest ? 'ON' : 'OFF'}</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setRestIncludeWarmup(!restIncludeWarmup)}>
              <Text style={{ color: restIncludeWarmup ? '#F39C12' : '#333', fontSize: 10, fontWeight: '900' }}>WARMUPS: {restIncludeWarmup ? 'INC' : 'EXC'}</Text>
            </TouchableOpacity>
          </View>
        </View>

        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
          {state.currentDay.exercises.map((ex, idx) => {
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
                key={ex.id + idx}
                exercise={ex}
                lastBestSet={prevBestSet}
                lastDate={prevSession?.date || null}
                personalBest={state.personalBests[resolveId(ex.name)] || null}
                onUpdateSet={updateSet}
                onAddSet={addSet}
                onRemoveExercise={(id) => setState(p => ({ ...p, currentDay: { ...p.currentDay, exercises: p.currentDay.exercises.filter(e => e.id !== id) } }))}
                onCompleteSet={completeSet}
                onUpdateNotes={updateExerciseNotes}
                onSetRest={(id, secs) => setState(p => ({
                  ...p,
                  currentDay: {
                    ...p.currentDay,
                    exercises: p.currentDay.exercises.map(e => e.id === id ? { ...e, restTime: secs } : e)
                  }
                }))}
              />
            );
          })}

          <TouchableOpacity style={styles.addExBtn} onPress={() => setView('ADD_EXERCISE')}>
            <Text style={styles.addExTxt}>+ ADD EXERCISE</Text>
          </TouchableOpacity>
        </ScrollView>

        <RestTimer
          timeLeft={Math.ceil(timer.remainingMs / 1000)}
          isActive={timer.active}
          isPaused={timer.paused}
          exerciseName="Rest"
          onSkip={() => dispatchTimer({ type: 'RESET' })}
          onPause={() => dispatchTimer({ type: 'PAUSE' })}
          onResume={() => dispatchTimer({ type: 'RESUME' })}
          onAdjust={(ms) => dispatchTimer({ type: 'ADJUST', ms })}
        />
      </View>
    );
  };

  const renderAddExercise = () => {
    const query = customExName.toLowerCase();
    
    // Filter finalDB instead of static EXERCISES
    const filtered = finalDB.filter(ex => ex.name.toLowerCase().includes(query));

    // Group by category (Push, Pull, Legs, Core etc.)
    const grouped = filtered.reduce((acc, ex) => {
      if (!acc[ex.category]) acc[ex.category] = [];
      acc[ex.category].push(ex);
      return acc;
    }, {} as Record<string, typeof EXERCISES>);

    const addEx = (exId: string) => {
      const dbEx = EXERCISE_MAP[exId];
      if (!dbEx) return;
      const newEx: Exercise = {
        id: exId,
        name: dbEx.name,
        sets: [{ id: Math.random().toString(36).substr(2, 9), weight: 0, reps: 0, completed: false, type: 'N' as const }],
        restTime: dbEx.restTime || 60
      };
      setState(prev => ({
        ...prev,
        currentDay: { ...prev.currentDay, exercises: [...prev.currentDay.exercises, newEx] }
      }));
      setCustomExName('');
      setView('ACTIVE');
    };

    const handleCreateCustom = () => {
      if (!customExName) return;
      const cleanName = customExName.trim();
      const newId = `custom_${Date.now()}`;
      const newCustom = {
         id: newId,
         name: cleanName,
         category: 'Custom',
         muscle: 'Various',
         restTime: 60
      };
      const newEx: Exercise = {
        id: newId,
        name: cleanName,
        sets: [{ id: Math.random().toString(36).substr(2, 9), weight: 0, reps: 0, completed: false, type: 'N' as const }],
        restTime: 60
      };
      setState(p => ({
         ...p,
         customExercises: [...(p.customExercises || []), newCustom],
         currentDay: { ...p.currentDay, exercises: [...p.currentDay.exercises, newEx] }
      }));
      setCustomExName('');
      setView('ACTIVE');
    };

    return (
      <View style={styles.viewContainer}>
        <View style={styles.header}>
          <Text style={styles.brand}>ADD EXERCISE</Text>
          <TouchableOpacity onPress={() => setView('ACTIVE')}>
            <Text style={{ color: '#F39C12', fontWeight: 'bold' }}>CLOSE</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.customInputWrap}>
          <Text style={styles.inputLabel}>SEARCH OR CUSTOM</Text>
          <View style={styles.textInputBox}>
            <TextInput
              style={[styles.setupInput, { color: '#FFF' }]}
              placeholder="Search or enter custom..."
              placeholderTextColor="#444"
              value={customExName}
              onChangeText={setCustomExName}
            />
          </View>
          {customExName.length > 0 && filtered.length === 0 && (
            <TouchableOpacity
              style={styles.addExBtn}
              onPress={handleCreateCustom}
            >
              <Text style={styles.addExTxt}>CREATE CUSTOM: {customExName}</Text>
            </TouchableOpacity>
          )}
        </View>

        <ScrollView style={{ flex: 1, paddingTop: 10 }}>
          {Object.entries(grouped).map(([category, exercises]) => (
            <View key={category} style={{ marginBottom: 24 }}>
              <Text style={styles.inputLabel}>{category.toUpperCase()}</Text>
              <View style={styles.chipGrid}>
                {exercises.map(ex => (
                  <TouchableOpacity
                    key={ex.id}
                    style={styles.chip}
                    onPress={() => addEx(ex.id)}
                  >
                    <Text style={styles.chipTxt}>{ex.name}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          ))}
          {filtered.length > 0 && <View style={{ height: 40 }} />}
        </ScrollView>
      </View>
    );
  };

  const renderFinishSession = () => {
    return (
      <View style={styles.viewContainer}>
        <View style={styles.header}>
          <Text style={styles.brand}>FINISH SESSION</Text>
          <TouchableOpacity onPress={() => setView('ACTIVE')}>
            <Text style={{ color: '#F39C12', fontWeight: 'bold' }}>BACK</Text>
          </TouchableOpacity>
        </View>

        <ScrollView keyboardShouldPersistTaps="handled" style={{ flex: 1 }}>
          <Text style={styles.inputLabel}>HOW DID IT FEEL? (FATIGUE 1-10)</Text>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 32 }}>
            {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(s => (
              <TouchableOpacity 
                key={s} 
                onPress={() => setFatigueScore(s)}
                style={[
                  { width: 30, height: 30, borderRadius: 15, backgroundColor: '#111', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#333' },
                  fatigueScore === s && { backgroundColor: '#F39C12', borderColor: '#F39C12' }
                ]}
              >
                <Text style={{ color: fatigueScore === s ? '#000' : '#888', fontWeight: '900', fontSize: 12 }}>{s}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={styles.inputLabel}>SESSION NOTES</Text>
          <TextInput
            style={[styles.notesInput, { height: 120, textAlignVertical: 'top' }]}
            placeholder="How was the energy? Any injuries or equipment issues?"
            placeholderTextColor="#444"
            multiline
            value={sessionNotes}
            onChangeText={setSessionNotes}
          />
          
          <TouchableOpacity style={[styles.finishBtn, { paddingVertical: 18, marginTop: 24 }]} onPress={finalizeSession}>
            <Text style={[styles.finishTxt, { textAlign: 'center', fontSize: 16 }]}>LOG SESSION 🔥</Text>
          </TouchableOpacity>
        </ScrollView>
      </View>
    );
  };

  const renderHistoryDetail = () => {
    const day = state.history.find(d => d.id === selectedHistoryId);
    if (!day) return null;

    return (
      <View style={styles.viewContainer}>
        <View style={styles.header}>
          <View>
            <Text style={styles.brand}>SESSION LOG</Text>
            <Text style={styles.historyDate}>{new Date(day.date).toDateString()}</Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 16 }}>
            <TouchableOpacity onPress={() => generateWorkoutReport(state, day.id)}>
              <Text style={{ color: '#F39C12', fontWeight: 'bold' }}>PDF</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setView('HOME')}>
              <Text style={{ color: '#FFF', fontWeight: 'bold' }}>BACK</Text>
            </TouchableOpacity>
          </View>
        </View>

        <ScrollView style={{ flex: 1 }}>
          <View style={[styles.resumeBanner, { borderColor: '#333', marginBottom: 20 }]}>
            <Text style={styles.resumeLabel}>SESSION SUMMARY: {day.name.toUpperCase()}</Text>
            <View style={{ flexDirection: 'row', gap: 20, marginTop: 10 }}>
              <View>
                <Text style={{ color: '#F39C12', fontSize: 18, fontWeight: '900' }}>{Math.round(day.exercises.reduce((v: number, e: any) => v + e.sets.reduce((sv: number, s: any) => s.completed ? sv + volume(s.weight, s.reps) : sv, 0), 0))}kg</Text>
                <Text style={{ color: '#444', fontSize: 10, fontWeight: '800' }}>VOLUME</Text>
              </View>
              <View>
                <Text style={{ color: '#F39C12', fontSize: 18, fontWeight: '900' }}>{day.exercises.length}</Text>
                <Text style={{ color: '#444', fontSize: 10, fontWeight: '800' }}>EXERCISES</Text>
              </View>
              {day.fatigue && (
                <View>
                  <Text style={{ color: '#F39C12', fontSize: 18, fontWeight: '900' }}>{day.fatigue}/10</Text>
                  <Text style={{ color: '#444', fontSize: 10, fontWeight: '800' }}>FATIGUE</Text>
                </View>
              )}
            </View>
            {day.notes && (
              <View style={{ marginTop: 15, padding: 10, backgroundColor: '#000', borderRadius: 8 }}>
                <Text style={{ color: '#666', fontSize: 12 }}>{day.notes}</Text>
              </View>
            )}
          </View>

          {day.exercises.map((ex, i) => (
            <View key={i} style={{ marginBottom: 24, padding: 16, backgroundColor: '#0A0A0A', borderRadius: 12, borderWidth: 1, borderColor: '#1A1A1A' }}>
              <Text style={{ color: '#FFF', fontSize: 16, fontWeight: '900', marginBottom: 8 }}>{ex.name}</Text>
              {ex.notes && <Text style={{ color: '#F39C12', fontSize: 11, marginBottom: 12, fontStyle: 'italic' }}>💬 {ex.notes}</Text>}
              <View style={{ gap: 6 }}>
                {ex.sets.map((s, si) => (
                  <View key={si} style={{ flexDirection: 'row', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: '#111', paddingVertical: 4 }}>
                    <Text style={{ color: '#888', fontSize: 13 }}>Set {si + 1} ({s.type === 'W' ? 'Warmup' : s.type === 'D' ? 'Drop' : s.type === 'F' ? 'Failure' : 'Normal'})</Text>
                    <Text style={{ color: '#AAA', fontSize: 13, fontWeight: '700' }}>{s.weight}kg &times; {s.reps}</Text>
                  </View>
                ))}
              </View>
            </View>
          ))}
        </ScrollView>
      </View>
    );
  };

  if (loading) return <View style={styles.bg}><Text style={{ color: '#666' }}>Resuming...</Text></View>;

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="light-content" />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        <View style={styles.container}>
          {view === 'HOME' && renderHome()}
          {view === 'SETUP' && renderSetup()}
          {view === 'ACTIVE' && renderActive()}
          {view === 'ADD_EXERCISE' && renderAddExercise()}
          {view === 'ROUTINE_BUILDER' && renderRoutineBuilder()}
          {view === 'FINISH_SESSION' && renderFinishSession()}
          {view === 'HISTORY_DETAIL' && renderHistoryDetail()}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#000' },
  bg: { flex: 1, backgroundColor: '#000', justifyContent: 'center', alignItems: 'center' },
  container: { flex: 1 },
  viewContainer: { flex: 1, paddingHorizontal: 16 },
  homeHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 24, paddingHorizontal: 4 },
  brand: { color: '#FFF', fontSize: res(28), fontWeight: '900', letterSpacing: -1 },

  // HOME 
  resumeBanner: { backgroundColor: '#1A1A1A', padding: res(20), borderRadius: 20, marginBottom: 32, borderWidth: 1, borderColor: '#F39C12' },
  resumeLabel: { color: '#F39C12', fontSize: res(11), fontWeight: '900', marginBottom: 6, letterSpacing: 1 },
  resumeTitle: { color: '#FFF', fontSize: res(20), fontWeight: '800' },
  resumeCta: { color: '#F39C12', fontSize: res(12), fontWeight: '700', marginTop: 12 },
  sectionTitle: { color: '#FFF', fontSize: res(16), fontWeight: '800', marginBottom: 12, marginLeft: 4 },
  historyScroll: { gap: 12, paddingBottom: 20 },
  historyCard: { backgroundColor: '#111', padding: res(16), borderRadius: 12, borderWidth: 1, borderColor: '#222' },
  routineCard: { backgroundColor: '#1A1A1A', padding: res(16), borderRadius: 12, borderWidth: 1, borderColor: '#333', marginRight: 16, width: SCREEN_WIDTH * 0.6, minWidth: 200, height: 110, justifyContent: 'center' },
  routineName: { color: '#FFF', fontSize: res(16), fontWeight: '900', marginBottom: 4 },
  routineCount: { color: '#F39C12', fontSize: res(12), fontWeight: '700' },
  historyExCount: { color: '#AAA', fontSize: res(12) },
  historyDate: { color: '#888', fontSize: res(12), fontWeight: '600' },

  // SETUP
  centerView: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 32 },
  setupTitle: { color: '#FFF', fontSize: res(28), fontWeight: '900', marginBottom: 8, textAlign: 'center' },
  setupSub: { color: '#666', fontSize: res(13), textAlign: 'center', marginBottom: 40 },
  inputWrap: { width: '100%', marginBottom: 40 },
  textInputBox: { backgroundColor: '#111', width: '100%', borderRadius: 12, padding: res(20), borderWidth: 1, borderColor: '#333' },
  setupInput: { color: '#FFF', fontSize: res(18), fontWeight: '700', textAlign: 'center' },

  // ACTIVE
  header: { paddingVertical: res(15), flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: '#222', marginBottom: 16 },
  sessionName: { color: '#FFF', fontSize: res(18), fontWeight: '900' },
  headerRight: { flexDirection: 'row', alignItems: 'center' },
  finishBtn: { backgroundColor: '#F39C12', paddingVertical: 8, paddingHorizontal: res(15), borderRadius: 8 },
  finishTxt: { color: '#000', fontWeight: '800', fontSize: res(13) },
  scroll: { paddingBottom: 40 },
  addExBtn: { backgroundColor: '#1A1A1A', padding: res(16), borderRadius: 12, alignItems: 'center', borderWidth: 1, borderColor: '#333', marginTop: 20 },
  addExTxt: { color: '#FFF', fontWeight: '700', fontSize: res(14) },

  // ADD EXERCISE
  customInputWrap: { marginBottom: 32 },
  inputLabel: { color: '#666', fontSize: res(11), fontWeight: '900', marginBottom: 12, letterSpacing: 1 },
  chipGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  chip: { backgroundColor: '#111', paddingVertical: 12, paddingHorizontal: 20, borderRadius: 12, borderWidth: 1, borderColor: '#222' },
  chipTxt: { color: '#FFF', fontSize: res(13), fontWeight: '800' },

  // GLOBAL
  notesInput: { backgroundColor: '#0A0A0A', borderLeftWidth: 2, borderLeftColor: '#F39C12', padding: 12, color: '#AAA', fontSize: res(12), marginBottom: 16, borderRadius: 4 },
  primaryBtn: { backgroundColor: '#F39C12', paddingVertical: res(16), borderRadius: 16, alignItems: 'center', width: '100%' },
  primaryBtnTxt: { color: '#000', fontSize: res(16), fontWeight: '900' },

  // STATS
  statsRow: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: res(16), paddingVertical: 12, backgroundColor: '#111', borderRadius: 16, marginHorizontal: 8, marginBottom: 16, borderWidth: 1, borderColor: '#222' },
  statItem: { alignItems: 'center', flex: 1 },
  statVal: { color: '#FFF', fontSize: res(16), fontWeight: '900' },
  statLab: { color: '#444', fontSize: res(8), fontWeight: '900', marginTop: 2 },
});
