import React, { 
  useState, 
  useEffect, 
  useRef, 
  useReducer, 
  useMemo, 
  useCallback 
} from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  StyleSheet,
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StatusBar,
  Alert,
  KeyboardAvoidingView,
  Platform,
  TextInput,
  Dimensions,
  Vibration,
  ActivityIndicator,
  Animated as RNAnimated,
  Pressable,
  Easing as RNEasing,
  AppState as RNAppState,
  Linking,
  Share,
  Modal,
} from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import * as Haptics from 'expo-haptics';
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  AppState,
  WorkoutDay,
  Exercise,
  WorkoutSet,
  loadAppState,
  saveAppState,
  volume,
  resolveId,
  generateUUID,
  saveSessionToSupabase,
  syncToCloud,
  EXERCISES,
  Routine,
  oneRepMax,
  getExerciseMeta,
  computeExerciseSessionMetrics,
} from './src/utils/storage';
import {
  snapshotPersonalBests,
  mergeSessionIntoPersonalBests,
  recalculatePersonalBestsFromHistory,
} from './src/utils/personalBests';
import { ExerciseCard } from './src/components/ExerciseCard';
import { generateWorkoutReport } from './src/utils/pdfExport';
import { NutritionScreen } from './src/components/NutritionScreen';
import { InductionRecipeScreen } from './src/components/InductionRecipeScreen';
import { NutritionHistoryScreen } from './src/components/NutritionHistoryScreen';
import { supabase } from './src/utils/supabase';
import { AuthModal } from './src/components/AuthModal';
import { getNextSet, getExecutionScore, getExecutionScoreBreakdown, getCoachingInsight, ExecutionPayload, ProgressionMode } from './src/utils/coach';
import { suggestNextWorkout, orderRoutinesForSplit } from './src/utils/routineCoach';
import { getWeekdayKey, normalizeWeeklySchedule, removeRoutineFromWeeklySchedule } from './src/utils/weeklySchedule';
import {
  DEFAULT_WORKOUT_REMINDERS,
  CustomReminder,
  formatReminderTime12h,
  requestWorkoutReminderPermission,
  syncWorkoutReminders,
  syncCustomReminders,
  scheduleRestTimerAlert,
  cancelRestTimerAlert,
} from './src/utils/workoutReminders';
import { ParsedVoiceIntent } from './src/utils/voiceCommands';
import VoiceAssistantOverlay, { VoiceExecutionResult } from './src/components/ui/VoiceAssistantOverlay';
import {
  addMealEntryRecord,
  deleteMealEntryRecord,
  hasRecentLocalNutritionMutation,
  loadMealEntriesForDate,
  markLocalNutritionMutation,
} from './src/utils/mealEntriesStorage';
import { loadCustomFoods } from './src/utils/customFoodsStorage';
import { serializeAppBackup, parseAndValidateBackup } from './src/utils/backupExport';
import { FoodItem, addNutritionTotals } from './src/utils/nutritionCalculator';
import { generateWeeklyCoachReport } from './src/utils/weeklyReport';
import SuggestedWorkoutCard from './src/components/ui/SuggestedWorkoutCard';
import WeeklyCoachReportCard from './src/components/ui/WeeklyCoachReportCard';
import {
  getCachedUserId,
  invalidateUserCache,
  syncRoutine,
  syncDeleteRoutine,
  syncWeeklySchedule,
  syncCustomRemindersCloud,
  syncWeightLog,
  syncDeleteWeightLog,
  syncUserGoals,
  syncNutritionLog,
  syncDeleteSession,
  flushPendingSyncQueue,
  getPendingSyncCount,
  verifySupabaseConnection,
  fireAndForget,
} from './src/utils/backgroundSync';
import { createAbort, Colors, Gradients, Spacing, Typography, Radius, Shadows } from "./src/theme";
import { confirmAlert } from './src/utils/alerts';
import { createAppStyles } from "./src/theme/styles";
import ErrorBoundary from "./src/components/ui/ErrorBoundary";
import BottomNav, { useBottomNavHeight } from "./src/components/ui/BottomNav";
import { LinearGradient } from 'expo-linear-gradient';
import AppleText from './src/components/ui/AppleText';
import AppleCard from './src/components/ui/AppleCard';
import PressableCard from './src/components/ui/PressableCard';
import AppleButton from './src/components/ui/AppleButton';
import StatusChip from './src/components/ui/StatusChip';
import RoutineCard from './src/components/RoutineCard';
import NewRoutineCard from './src/components/ui/NewRoutineCard';
import FirstRunTutorial from './src/components/ui/FirstRunTutorial';

import QuickInputModal from './src/components/ui/QuickInputModal';
import { 
  calculateTargets, 
  UserGoals, 
  ActivityLevel,
  ACTIVITY_DESCRIPTIONS,
  calculateTargetsWithHistory, 
  getWeightAnalysis, 
  shouldPersistTargets, 
  getLocalISODate,
  getGoalsStatus,
  sanitizeGoals,
} from './src/utils/nutrition';
import {
  MEDICAL_COACHING_DISCLAIMER,
  SAFETY_STOP_WARNING,
  TRANSPARENCY_FAQ,
  WEIGHT_CALIBRATION_DISCLAIMER,
} from './src/utils/safety';
import WeightHistoryModal from './src/components/ui/WeightHistoryModal';
import ExecutionScoreModal from './src/components/ui/ExecutionScoreModal';
import RoutinesScreen from './src/components/RoutinesScreen';
import StartWorkoutScreen from './src/components/StartWorkoutScreen';
import SortableExerciseList from './src/components/ui/SortableExerciseList';
import RecompPlanScreen from './src/components/RecompPlanScreen';
import WorkoutSummaryScreen from './src/components/WorkoutSummaryScreen';
import FatigueInputModal from './src/components/ui/FatigueInputModal';
import CustomRemindersCard from './src/components/ui/CustomRemindersCard';
import ExerciseSearchModal from './src/components/ExerciseSearchModal';
import WeightLogScreen from './src/components/WeightLogScreen';
import StreakCalendar from './src/components/StreakCalendar';
import ProgressChartScreen from './src/components/ProgressChartScreen';
import { 
  Dumbbell, 
  RotateCcw, 
  Settings as SettingsIcon, 
  Cloud,
  CloudOff,
  CheckCircle2,
  AlertCircle,
  ChevronRight,
  CheckCircle,
  TrendingDown,
  TrendingUp,
  Award,
  LayoutGrid,
  Mic,
} from 'lucide-react-native';
import WeightSparkline from './src/components/ui/WeightSparkline';
import { useNavigationStack, ViewMode } from './src/hooks/useNavigationStack';
import { useTransition } from './src/hooks/useTransition';
import { useCardWidth } from './src/hooks/useCardWidth';
import Animated, { 
  withTiming, 
  runOnJS, 
  useSharedValue, 
  useAnimatedStyle 
} from 'react-native-reanimated';

type TabMode = 'WORKOUT' | 'NUTRITION' | 'PLAN' | 'HISTORY';
type ViewState = ViewMode; // Use imported ViewMode for consistency

export type DashboardData = {
   score: number;
   streak: number;
   insight: string | null;
   snapshot: {
      workout: { completed: boolean; name: string | null };
      nutrition: { protein: number; calories: number };
      recovery: { sleep: number; fatigue: number };
   };
   goals: UserGoals;
};

interface TimerState {
  active: boolean;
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

const recalculatePBsFromHistory = (history: WorkoutDay[]) =>
  recalculatePersonalBestsFromHistory(history);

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
      if (!state.active || !state.paused) return state;
      const remains = Math.max(0, state.deadline - Date.now());
      return remains <= 0 ? { ...state, active: false, paused: false, deadline: 0, remainingMs: 0 } : { ...state, remainingMs: remains };
    case 'RESET':
      return { active: false, paused: false, deadline: 0, remainingMs: 0 };
    default:
      return state;
  }
}

const INITIAL_STATE: AppState = {
  version: 4,
  exerciseDbVersion: 1,
  currentDay: { id: generateUUID(), name: '', date: Date.now(), exercises: [], startTime: null },
  history: [],
  routines: [],
  workoutReminders: DEFAULT_WORKOUT_REMINDERS,
  customReminders: [],
  customExercises: [],
  personalBests: {},
  userGoals: undefined,
  nutritionLogs: {},
  weightLogs: {},
  syncing: false
};

const FIRST_RUN_TUTORIAL_KEY = '@execution:first_run_tutorial_v1';

// ── CONFETTI ANIMATION ──────────────────────────────────────────────────────
// Lightweight pure-JS confetti. No external package. No Supabase calls.
const CONFETTI_COLORS = ['#FF3B30','#FF9500','#FFCC00','#34C759','#007AFF','#AF52DE','#FF2D55'];
const CONFETTI_COUNT  = 24;

const ConfettiAnimation = ({ active }: { active: boolean }) => {
  const particles = useRef(
    Array.from({ length: CONFETTI_COUNT }, (_, i) => ({
      xPct:  0.05 + (i / CONFETTI_COUNT) * 0.9,
      anim:  new RNAnimated.Value(0),
      color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      size:  6 + (i % 5) * 2,
      delay: i * 40,
      spin:  i % 2 === 0 ? 1 : -1,
    }))
  ).current;

  useEffect(() => {
    if (!active) return;
    const anims = particles.map(p => {
      p.anim.setValue(0);
      return RNAnimated.sequence([
        RNAnimated.delay(p.delay),
        RNAnimated.timing(p.anim, { toValue: 1, duration: 1600, useNativeDriver: true }),
      ]);
    });
    RNAnimated.parallel(anims).start();
  }, [active]);

  if (!active) return null;

  return (
    <View style={confettiSt.overlay} pointerEvents="none">
      {particles.map((p, i) => {
        const translateY = p.anim.interpolate({ inputRange: [0,1], outputRange: [0, -700] });
        const translateX = p.anim.interpolate({ inputRange: [0,1], outputRange: [0, (p.xPct - 0.5) * 120] });
        const rotate     = p.anim.interpolate({ inputRange: [0,1], outputRange: ['0deg', `${p.spin * 540}deg`] });
        const opacity    = p.anim.interpolate({ inputRange: [0, 0.7, 1], outputRange: [1, 1, 0] });
        const scale      = p.anim.interpolate({ inputRange: [0, 0.1, 0.9, 1], outputRange: [0, 1.2, 1, 0] });
        return (
          <RNAnimated.View
            key={i}
            style={{
              position: 'absolute',
              bottom: 80,
              left: `${p.xPct * 100}%` as any,
              width: p.size, height: p.size,
              borderRadius: p.size / 2,
              backgroundColor: p.color,
              opacity,
              transform: [{ translateX }, { translateY }, { rotate }, { scale }],
            }}
          />
        );
      })}
    </View>
  );
};
const confettiSt = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFillObject, zIndex: 1000, overflow: 'hidden' },
});

// ── SYNC ANIMATION ────────────────────────────────────────────────────────
const AnimatedSyncIcon = ({ isSyncing, color }: { isSyncing: boolean; color: string }) => {
  const spinValue = useRef(new RNAnimated.Value(0)).current;

  useEffect(() => {
    console.log('[DEBUG] SyncIcon isSyncing:', isSyncing);
    if (isSyncing) {
      spinValue.setValue(0);
      RNAnimated.loop(
        RNAnimated.timing(spinValue, {
          toValue: 1,
          duration: 1200,
          easing: RNEasing.linear,
          useNativeDriver: true,
        })
      ).start();
    } else {
      spinValue.stopAnimation();
      RNAnimated.timing(spinValue, {
        toValue: 0,
        duration: 300,
        easing: RNEasing.linear,
        useNativeDriver: true,
      }).start();
    }
  }, [isSyncing, spinValue]);

  const spin = spinValue.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg']
  });

  return (
    <RNAnimated.View 
      style={{ 
        transform: [{ rotate: spin }],
        backgroundColor: isSyncing ? 'rgba(0,122,255,0.1)' : 'transparent',
        borderRadius: 10,
        padding: 4,
      }}
    >
      <Cloud size={20} color={color} />
    </RNAnimated.View>
  );
};

// ── REST TIMER OVERLAY ────────────────────────────────────────────────────────
// Mounted/unmounted by completeSet. Counts down and auto-dismisses.
const RestTimerOverlay = ({ active, totalSeconds, exerciseName, onDismiss }: {
  active: boolean;
  totalSeconds: number;
  exerciseName: string;
  onDismiss: () => void;
}) => {
  const [remaining, setRemaining] = useState(totalSeconds);
  const [paused, setPaused] = useState(false);
  // Elite Hardening: Use endTime to survive backgrounding/throttling
  const endTimeRef = useRef<number | null>(null);

  useEffect(() => {
    if (active) {
      setPaused(false);
      endTimeRef.current = Date.now() + totalSeconds * 1000;
      setRemaining(totalSeconds);
    } else {
      setPaused(false);
      endTimeRef.current = null;
    }
  }, [active, totalSeconds]);

  const adjustSeconds = useCallback((delta: number) => {
    if (paused) {
      setRemaining(prev => {
        const next = Math.max(0, prev + delta);
        if (next <= 0) onDismiss();
        return next;
      });
      return;
    }
    if (endTimeRef.current) {
      endTimeRef.current += delta * 1000;
      const diff = Math.max(0, Math.ceil((endTimeRef.current - Date.now()) / 1000));
      setRemaining(diff);
      if (diff <= 0) {
        if (Platform.OS !== 'web') {
          Vibration.vibrate([0, 500, 200, 500]);
        }
        onDismiss();
      }
    }
  }, [paused, onDismiss]);

  useEffect(() => {
    if (!active || paused) return;
    
    const tick = () => {
      if (!endTimeRef.current) return;
      const now = Date.now();
      const diff = Math.max(0, Math.ceil((endTimeRef.current - now) / 1000));
      setRemaining(diff);
      if (diff <= 0) {
        if (Platform.OS !== 'web') {
          Vibration.vibrate([0, 500, 200, 500]);
        }
        onDismiss();
      }
    };

    const t = setInterval(tick, 500);

    // AppState listener for background drift survival
    const subscription = RNAppState.addEventListener('change', (nextAppState) => {
      if (nextAppState === 'active' && !paused && endTimeRef.current) {
        tick(); // Force immediate recalculation on resume
      }
    });

    return () => {
      clearInterval(t);
      subscription.remove();
    };
  }, [active, paused, onDismiss]);

  if (!active) return null;

  const mins = Math.floor(remaining / 60);
  const secs = remaining % 60;
  const timeStr = `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  const progressPct = Math.min(100, Math.max(0, (remaining / Math.max(1, totalSeconds)) * 100));

  return (
    <View style={timerStyles.overlay}>
      <View style={timerStyles.sheet}>
        <AppleText style={timerStyles.restLabel}>REST TIMER</AppleText>
        <AppleText style={timerStyles.countdown}>{timeStr}</AppleText>
        <AppleText style={timerStyles.exName} numberOfLines={1}>{exerciseName}</AppleText>

        {/* +15 / -15 adjustment row */}
        <View style={timerStyles.adjustRow}>
          <TouchableOpacity
            style={timerStyles.adjustBtn}
            onPress={() => adjustSeconds(-15)}
          >
            <AppleText style={timerStyles.adjustTxt}>−15s</AppleText>
          </TouchableOpacity>
          <View style={timerStyles.adjustDivider} />
          <TouchableOpacity
            style={timerStyles.adjustBtn}
            onPress={() => adjustSeconds(15)}
          >
            <AppleText style={timerStyles.adjustTxt}>+15s</AppleText>
          </TouchableOpacity>
        </View>

        <View style={timerStyles.btnRow}>
          <TouchableOpacity 
            style={[timerStyles.btn, timerStyles.btnSecondary]} 
            onPress={() => {
              if (!paused) {
                endTimeRef.current = null;
              } else {
                endTimeRef.current = Date.now() + remaining * 1000;
              }
              setPaused(p => !p);
            }}
          >
            <AppleText style={timerStyles.btnSecTxt}>{paused ? 'Resume' : 'Pause'}</AppleText>
          </TouchableOpacity>
          <TouchableOpacity style={[timerStyles.btn, timerStyles.btnPrimary]} onPress={onDismiss}>
            <AppleText style={timerStyles.btnPriTxt}>Skip Rest</AppleText>
          </TouchableOpacity>
        </View>
        <View style={timerStyles.progressTrack}>
          <View style={[timerStyles.progressFill, { width: `${progressPct}%` as any }]} />
        </View>
      </View>
    </View>
  );
};

const timerStyles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFillObject, justifyContent: 'flex-end', zIndex: 999, backgroundColor: 'rgba(0,0,0,0.40)' },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: Radius.xl, borderTopRightRadius: Radius.xl,
    paddingTop: Spacing.xl, paddingHorizontal: Spacing.xl, paddingBottom: Spacing.xxl,
    alignItems: 'center',
    ...Shadows.lg,
    ...Platform.select({
      ios: { shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 24, shadowOffset: { width: 0, height: -8 } },
      android: { elevation: 24 },
      default: { boxShadow: '0 -8px 24px rgba(0,0,0,0.15)' },
    }),
  },
  restLabel: { fontSize: 11, fontWeight: '800', letterSpacing: 3, color: Colors.primary, marginBottom: 12 },
  countdown: { fontSize: 72, fontWeight: '800', color: Colors.textPrimary, lineHeight: 84 },
  exName: { fontSize: 14, color: Colors.textSecondary, marginTop: 8, marginBottom: 16 },
  adjustRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#F2F2F7', borderRadius: 14, marginBottom: 20, overflow: 'hidden', width: '100%' },
  adjustBtn: { flex: 1, height: 44, justifyContent: 'center', alignItems: 'center' },
  adjustTxt: { fontSize: 15, fontWeight: '700', color: Colors.primary },
  adjustDivider: { width: 1, height: 24, backgroundColor: '#E0E0E0' },
  btnRow: { flexDirection: 'row', gap: 12, width: '100%', marginBottom: 20 },
  btn: { flex: 1, height: 52, borderRadius: 16, justifyContent: 'center', alignItems: 'center' },
  btnPrimary: { backgroundColor: Colors.primary },
  btnSecondary: { backgroundColor: '#F0F0F0' },
  btnPriTxt: { color: '#FFF', fontWeight: '700', fontSize: 15 },
  btnSecTxt: { color: Colors.textPrimary, fontWeight: '600', fontSize: 15 },
  progressTrack: { width: '100%', height: 4, backgroundColor: '#F0F0F0', borderRadius: 2, overflow: 'hidden' },
  progressFill: { height: 4, backgroundColor: Colors.primary, borderRadius: 2 },
});

const SessionStats = ({ startTime, exercises }: { startTime: number | null, exercises: Exercise[] }) => {
  const totalVolume = exercises.reduce((v, e) =>
    v + e.sets.reduce((sv, s) => s.completed ? sv + volume(s.weight, s.reps) : sv, 0), 0
  );
  const completedSets = exercises.reduce((v, e) =>
    v + e.sets.filter(s => s.completed).length, 0
  );

  const [elapsed, setElapsed] = useState('0:00');
  useEffect(() => {
    if (!startTime) return;
    const t = setInterval(() => {
      const diff = Date.now() - startTime;
      const mins = Math.floor(diff / 60000);
      const secs = Math.floor((diff % 60000) / 1000);
      setElapsed(`${mins}:${secs < 10 ? '0' : ''}${secs}`);
    }, 1000);
    return () => clearInterval(t);
  }, [startTime]);

  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-around', paddingVertical: 16, backgroundColor: '#FFF', borderRadius: 20, marginHorizontal: 16, marginBottom: 16, elevation: 1 }}>
      <View style={{ alignItems: 'center' }}>
        <AppleText variant="caption" style={{ fontWeight: '700', fontSize: 16 }} allowFontScaling={false}>{elapsed}</AppleText>
        <AppleText variant="caption" style={{ opacity: 0.6 }}>TIME</AppleText>
      </View>
      <View style={{ alignItems: 'center' }}>
        <AppleText variant="caption" style={{ fontWeight: '700', fontSize: 16 }} allowFontScaling={false}>{Math.round(totalVolume)}kg</AppleText>
        <AppleText variant="caption" style={{ opacity: 0.6 }}>VOLUME</AppleText>
      </View>
      <View style={{ alignItems: 'center' }}>
        <AppleText variant="caption" style={{ fontWeight: '700', fontSize: 16 }} allowFontScaling={false}>{completedSets}</AppleText>
        <AppleText variant="caption" style={{ opacity: 0.6 }}>SETS</AppleText>
      </View>
    </View>
  );
};

const MetricItem = ({ label, value }: { label: string; value: string | number }) => (
  <View style={styles.metricItem}>
    <AppleText variant="caption" style={styles.metricLabel} numberOfLines={1}>{label}</AppleText>
    <AppleText style={styles.metricValue} numberOfLines={1}>{value}</AppleText>
  </View>
);

const SummaryHeader = ({
  startTime,
  exercises,
  userBodyweightKg,
}: {
  startTime?: number | null;
  exercises: Exercise[];
  userBodyweightKg?: number;
}) => {
  const [elapsed, setElapsed] = useState('0:00');

  useEffect(() => {
    if (!startTime) return;
    const tick = () => {
      const diff = Date.now() - startTime;
      const mins = Math.floor(diff / 60000);
      const secs = Math.floor((diff % 60000) / 1000);
      setElapsed(`${mins}m ${secs < 10 ? '0' : ''}${secs}s`);
    };
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [startTime]);

  const { totalVolume, setsCompleted } = exercises.reduce(
    (acc, ex) => {
      const m = computeExerciseSessionMetrics(ex.sets, getExerciseMeta(ex.name), userBodyweightKg);
      return {
        totalVolume: acc.totalVolume + m.totalVolume,
        setsCompleted: acc.setsCompleted + m.workingSetsCount,
      };
    },
    { totalVolume: 0, setsCompleted: 0 }
  );

  return (
    <View style={styles.summaryRow}>
      <MetricItem label="Duration" value={elapsed} />
      <MetricItem label="Volume" value={`${Math.round(totalVolume)} kg`} />
      <MetricItem label="Sets Done" value={setsCompleted} />
    </View>
  );
};

function ExecutionApp() {
  const [state, setState] = useState<AppState>(INITIAL_STATE);
  const stateRef = useRef(state);
  stateRef.current = state;
  const [timer, dispatchTimer] = useReducer(timerReducer, TIMER_INITIAL);
  
  const { 
    stack, 
    currentView: view, 
    pushView: setView, 
    popView: goBack, 
    replaceView: replace, 
    onTransitionEnd 
  } = useNavigationStack('HOME');

  const { progress, isAnimating } = useTransition(view, { onEnd: onTransitionEnd });
  const cardWidth = useCardWidth();
  
  const insets = useSafeAreaInsets();
  const [currentTab, setCurrentTab] = useState<TabMode>('WORKOUT');
  const [selectedHistoryId, setSelectedHistoryId] = useState<string | null>(null);
  const [editingRoutineId, setEditingRoutineId] = useState<string | null>(null);
  
  // Hydration state
  const [isHydrated, setIsHydrated] = useState(false);
  const [isSoftHydrated, setIsSoftHydrated] = useState(false);
  const [loading, setLoading] = useState(true);
  const [showFirstRunTutorial, setShowFirstRunTutorial] = useState(false);
  const tutorialCheckStartedRef = useRef(false);

  // Home states
  const [setupName, setSetupName] = useState('');
  const [customExName, setCustomExName] = useState('');
  const [routineName, setRoutineName] = useState('');
  const [routineExercises, setRoutineExercises] = useState<string[]>([]);
  const [cloudSyncStatus, setCloudSyncStatus] = useState<'offline'|'syncing'|'saved'>('offline');
  const [syncToast, setSyncToast] = useState<{ type: 'syncing' | 'ok' | 'info' | 'error'; text: string } | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [syncVerifyResult, setSyncVerifyResult] = useState<{ ok: boolean; msg: string } | null>(null);
  const [isVerifyingSync, setIsVerifyingSync] = useState(false);

  // Dashboard & Sync
  const [dashboardData, setDashboardData] = useState<DashboardData | null>(null);
  const [lastFetchTime, setLastFetchTime] = useState(0);
  const [dashboardError, setDashboardError] = useState<string | null>(null);
  const [isActionInProgress, setIsActionInProgress] = useState(false);
  const [completedSession, setCompletedSession] = useState<WorkoutDay | null>(null);
  const [pendingStart, setPendingStart] = useState<{ name: string; routine?: Routine } | null>(null);
  const [showFatigueModal, setShowFatigueModal] = useState(false);
  const [showExerciseSearch, setShowExerciseSearch] = useState(false);

  const recoveryContext = useMemo(() => ({
    fatigue: state.currentDay?.fatigue || state.history[state.history.length - 1]?.fatigue || 5,
    sleep: state.currentDay?.sleepHours || 7,
    logged: !!(state.currentDay?.fatigue || state.currentDay?.sleepHours),
    symptomAlert: !!state.currentDay?.symptomAlert,
  }), [state.currentDay?.fatigue, state.currentDay?.sleepHours, state.currentDay?.symptomAlert, state.history]);

  // Goals & Profile
  const [isLoadingGoals, setIsLoadingGoals] = useState(false);
  const [goalsError, setGoalsError] = useState(false);
  const lastGoodGoalsRef = useRef<UserGoals | undefined>(undefined);
  const reqIdRef = useRef(0);
  const weightReqIdRef = useRef(0);
  const weightAbortCtrlRef = useRef<AbortController | null>(null);

  // Onboarding & Modals
  const [onboardingStep, setOnboardingStep] = useState(1);
  const [obGoal, setObGoal] = useState<'cut'|'bulk'|'recomp'|'maintain'>('recomp');
  const [obWeight, setObWeight] = useState('');
  const [obTargetWeight, setObTargetWeight] = useState('');
  const [obAge, setObAge] = useState('');
  const [obHeight, setObHeight] = useState('');
  const [obGender, setObGender] = useState<'male' | 'female'>('male');
  const [obActivity, setObActivity] = useState<ActivityLevel>('moderate');
  const [obExperience, setObExperience] = useState<ProgressionMode>('beginner');
  const [obError, setObError] = useState<string | null>(null);

  const [editWeight, setEditWeight] = useState('');
  const [editTargetWeight, setEditTargetWeight] = useState('');
  const [editAge, setEditAge] = useState('25');
  const [editHeight, setEditHeight] = useState('175');
  const [editGender, setEditGender] = useState<'male' | 'female'>('male');
  const [editActivity, setEditActivity] = useState<ActivityLevel>('moderate');
  const [editGoalMode, setEditGoalMode] = useState<'maintain' | 'cut' | 'bulk' | 'recomp'>('recomp');
  const [editProgressionMode, setEditProgressionMode] = useState<ProgressionMode>('hypertrophy');
  const [editCustomCalories, setEditCustomCalories] = useState<string>('');
  const [editCustomProtein, setEditCustomProtein] = useState<string>('');
  const [showTransparencyModal, setShowTransparencyModal] = useState(false);
  const [showEstimateNote, setShowEstimateNote] = useState(false);
  const [authModalVisible, setAuthModalVisible] = useState(false);
  const [signedInEmail, setSignedInEmail] = useState<string | null>(null);
  const [editingRoutineExercises, setEditingRoutineExercises] = useState<string[]>([]);
  
  const [goalsModalVisible, setGoalsModalVisible] = useState(false);
  const [scoreModalVisible, setScoreModalVisible] = useState(false);
  const [goalsModalConfig, setGoalsModalConfig] = useState<{ title: string, key: string, suffix: string, initial: number }>({ title: '', key: '', suffix: '', initial: 0 });
  const [historyModalVisible, setHistoryModalVisible] = useState(false);

  const [notesModal, setNotesModal] = useState<{ visible: boolean; id: string; notes: string }>({ visible: false, id: '', notes: '' });
  const [voiceVisible, setVoiceVisible] = useState(false);
  const [voiceCustomFoods, setVoiceCustomFoods] = useState<FoodItem[]>([]);
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [restoreModalVisible, setRestoreModalVisible] = useState(false);
  const [restoreJsonText, setRestoreJsonText] = useState('');
  const [restoreError, setRestoreError] = useState('');
  const navHeight = useBottomNavHeight();
  
  // SHARED VALUES FOR THREAD-SAFE INTERACTIONS
  const isDraggingLock = useSharedValue(false);
  // React state mirror — updated via runOnJS, NEVER reads .value during render
  const [isScrollLocked, setIsScrollLocked] = useState(false);
  const scrollRef = useRef<any>(null);

  const confirmAction = confirmAlert;

  useEffect(() => {
    let isMounted = true;
    const abort = createAbort();
    
    const boot = async () => {
      let didResolve = false;
      const MAX_WAIT = 1500;

      try {
        // Always hydrate local state first so a slow network never overwrites saved data
        const saved = await loadAppState();
        if (isMounted && saved) {
          const backfilledPBs = recalculatePBsFromHistory(saved.history || []);
          setState({ ...saved, personalBests: backfilledPBs });
          if (saved.userGoals) lastGoodGoalsRef.current = sanitizeGoals(saved.userGoals);
          const hasExistingUsage = !!saved.userGoals || (saved.history?.length || 0) > 0 || (saved.routines?.length || 0) > 0;
          if (hasExistingUsage && !(await AsyncStorage.getItem(FIRST_RUN_TUTORIAL_KEY))) {
            await AsyncStorage.setItem(FIRST_RUN_TUTORIAL_KEY, 'seen');
          }
        }

        await Promise.race([
          (async () => {
             const { data: userAuth } = await supabase.auth.getUser();
             if (isMounted && userAuth.user) {
                  if (!saved && !(await AsyncStorage.getItem(FIRST_RUN_TUTORIAL_KEY))) {
                    await AsyncStorage.setItem(FIRST_RUN_TUTORIAL_KEY, 'seen');
                  }
                  setSignedInEmail(userAuth.user.email ?? null);
                  setCloudSyncStatus('saved');
                  setLastSyncedAt(Date.now());
                  await flushPendingSyncQueue().catch(() => {});
                  setPendingSyncCount(await getPendingSyncCount());
                  await Promise.all([
                    fetchGoals(), 
                    fetchWeightLogs(),
                    fetchHistory(),
                    fetchRoutines(),
                    fetchWeeklySchedule(),
                    fetchCustomReminders(),
                    fetchNutritionLogs()
                  ]);
                 setView('HOME');
             } else if (isMounted) {
                setCloudSyncStatus('offline');
                if (!saved?.userGoals) setView('ONBOARDING');
             }
             didResolve = true;
          })(),
          new Promise(res => setTimeout(res, MAX_WAIT))
        ]);
      } catch(err) {
         if (isMounted) setCloudSyncStatus('offline');
      } finally {
         if (isMounted) {
            setLoading(false);
            setIsHydrated(true);
            setIsSoftHydrated(!didResolve);
         }
      }
    };
    boot();

    return () => {
      isMounted = false;
      abort?.abort();
    };
  }, []);

  useEffect(() => {
    if (!isHydrated || view !== 'HOME' || !state.userGoals || tutorialCheckStartedRef.current) return;
    tutorialCheckStartedRef.current = true;
    AsyncStorage.getItem(FIRST_RUN_TUTORIAL_KEY)
      .then((seen) => {
        if (!seen) setShowFirstRunTutorial(true);
      })
      .catch((error) => console.warn('[Tutorial] Could not read first-run status:', error));
  }, [isHydrated, view, state.userGoals]);

  const finishFirstRunTutorial = useCallback(() => {
    setShowFirstRunTutorial(false);
    AsyncStorage.setItem(FIRST_RUN_TUTORIAL_KEY, 'seen').catch((error) =>
      console.warn('[Tutorial] Could not save first-run status:', error)
    );
  }, []);

  // Elite Hardening: Global Persistence Effect
  useEffect(() => {
    if (isHydrated) {
      saveAppState(state);
    }
  }, [state, isHydrated]);

  useEffect(() => {
    if (!isHydrated) return;
    syncWorkoutReminders(state.workoutReminders, state.weeklySchedule, state.routines)
      .catch((error) => console.warn('[Reminders] Could not sync workout reminders:', error));
  }, [isHydrated, state.workoutReminders, state.weeklySchedule, state.routines]);

  useEffect(() => {
    if (!isHydrated) return;
    syncCustomReminders(state.customReminders)
      .catch((error) => console.warn('[Reminders] Could not sync custom reminders:', error));
    syncCustomRemindersCloud(state.customReminders || []);
  }, [isHydrated, state.customReminders]);

  useEffect(() => {
    const sub = RNAppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        flushPendingSyncQueue()
          .then(async (res) => {
            setPendingSyncCount(res.remaining);
          })
          .catch(() => {});
        const latest = stateRef.current;
        syncWorkoutReminders(latest.workoutReminders, latest.weeklySchedule, latest.routines).catch(() => {});
        syncCustomReminders(latest.customReminders).catch(() => {});
      }
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    const handleIncomingUrl = (url?: string | null) => {
      if (!url) return;
      const lower = url.toLowerCase();
      if (lower.includes('voice')) {
        setVoiceVisible(true);
      } else if (lower.includes('nutrition')) {
        setView('HOME');
        setCurrentTab('NUTRITION');
      } else if (lower.includes('plan')) {
        setView('HOME');
        setCurrentTab('PLAN');
      }
    };
    Linking.getInitialURL().then(handleIncomingUrl).catch(() => {});
    const sub = Linking.addEventListener('url', (ev) => handleIncomingUrl(ev.url));
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (!voiceVisible) return;
    loadCustomFoods().then(setVoiceCustomFoods).catch(() => {});
  }, [voiceVisible]);


  const fetchGoals = async () => {
    const reqId = ++reqIdRef.current;
    setIsLoadingGoals(true);
    setGoalsError(false);

    try {
      const uid = await getCachedUserId();
      if (!uid) return;
      const { data: goals, error } = await supabase.from('user_goals').select('*').eq('user_id', uid).maybeSingle();
      if (reqIdRef.current !== reqId) return;
      if (error) throw error;

      const sanitized = sanitizeGoals(goals || undefined);
      if (sanitized) {
        setState(prev => ({ 
          ...prev, 
          userGoals: sanitized
        }));
        lastGoodGoalsRef.current = sanitized;

        // Populate edit states
        setEditWeight(sanitized.current_weight?.toString() || '');
        setEditTargetWeight(sanitized.target_weight?.toString() || '');
        if (sanitized.age) setEditAge(sanitized.age.toString());
        if (sanitized.height_cm) setEditHeight(sanitized.height_cm.toString());
        if (sanitized.gender) setEditGender(sanitized.gender);
        if (sanitized.activity_level) setEditActivity(sanitized.activity_level);
        if (sanitized.goal_type) setEditGoalMode(sanitized.goal_type);
        if (sanitized.progression_mode) setEditProgressionMode(sanitized.progression_mode);
        if (sanitized.custom_calories) setEditCustomCalories(String(sanitized.custom_calories));
        if (sanitized.custom_protein) setEditCustomProtein(String(sanitized.custom_protein));
      } else if (stateRef.current.userGoals) {
        // Preserve local onboarding goals on brand-new cloud accounts and upload them
        syncUserGoals(stateRef.current.userGoals);
      } else {
        setState(prev => ({ ...prev, userGoals: undefined }));
      }
    } catch (e) {
      if (reqIdRef.current !== reqId) return;
      setGoalsError(true);
    } finally {
      if (reqIdRef.current === reqId) {
        setIsLoadingGoals(false);
      }
    }
  };

  const fetchWeightLogs = async () => {
    const id = ++weightReqIdRef.current;
    if (weightAbortCtrlRef.current) weightAbortCtrlRef.current.abort();
    weightAbortCtrlRef.current = new AbortController();

    try {
        const uid = await getCachedUserId();
        if (!uid) return;

        const { data, error } = await supabase
            .from('weight_logs')
            .select('date, weight')
            .eq('user_id', uid)
            .order('date', { ascending: true })
            .limit(30)
            .abortSignal(weightAbortCtrlRef.current.signal);

        if (id !== weightReqIdRef.current) return;
        if (error) throw error;

        const mapped: Record<string, number> = {};
        data?.forEach(d => mapped[d.date] = d.weight);

        setState(prev => ({ ...prev, weightLogs: mapped }));
    } catch (e: any) {
        if (e.name === 'AbortError') return;
    }
  };

  const fetchHistory = async () => {
    try {
        const uid = await getCachedUserId();
        if (!uid) return;

        // 1. Fetch sessions
        const { data: sessions, error: sErr } = await supabase
            .from('workout_sessions')
            .select('*')
            .eq('user_id', uid)
            .order('date', { ascending: false });

        if (sErr) throw sErr;
        if (!sessions || sessions.length === 0) return;

        // 2. Fetch sets for all these sessions
        const sessionIds = sessions.map(s => s.id);
        const { data: sets, error: setErr } = await supabase
            .from('workout_sets')
            .select('*')
            .in('session_id', sessionIds);

        if (setErr) throw setErr;

        // 3. Assemble relational history
        const cloudHistory: WorkoutDay[] = sessions.map(s => {
            const sessionSets = (sets || []).filter(st => st.session_id === s.id);
            
            // Group sets by exercise name to reconstruct Exercise[] array
            const exercisesMap: Record<string, any[]> = {};
            sessionSets.forEach(st => {
                if (!exercisesMap[st.exercise]) exercisesMap[st.exercise] = [];
                exercisesMap[st.exercise].push({
                    id: generateUUID(),
                    weight: st.weight,
                    reps: st.reps,
                    completed: true,
                    type: st.set_type || 'N',
                    ...(st.duration_sec != null ? { duration: st.duration_sec } : {}),
                    ...(st.assistance_weight != null ? { assistanceWeight: st.assistance_weight } : {}),
                    ...(st.rir != null ? { rir: st.rir } : {}),
                    ...(st.rpe != null ? { rpe: st.rpe } : {}),
                });
            });

            return {
                id: s.id,
                name: s.name || 'Workout',
                date: new Date(s.date).getTime(),
                fatigue: s.fatigue,
                ...(typeof s.sleep_hours === 'number' ? { sleepHours: s.sleep_hours } : {}),
                notes: s.notes,
                exercises: Object.entries(exercisesMap).map(([name, sArr], idx) => {
                    const cleanName = name.charAt(0).toUpperCase() + name.slice(1);
                    const canonicalId = resolveId(cleanName);
                    const exInfo = EXERCISES.find(e => e.id === canonicalId);
                    return {
                        id: canonicalId,
                        name: exInfo?.name || cleanName,
                        sets: sArr,
                        restTime: exInfo?.restTime || 60,
                        order: idx
                    };
                })
            };
        });

        // 4. Merge with local (Cloud wins on ID conflict)
        setState(prev => {
            const merged = [...prev.history];
            cloudHistory.forEach(ch => {
                if (!merged.find(mh => mh.id === ch.id)) {
                    merged.push(ch);
                }
            });
            const nextPBs = recalculatePBsFromHistory(merged);
            return { ...prev, history: merged.sort((a,b) => a.date - b.date), personalBests: nextPBs };
        });
    } catch (e) {
        console.warn('[Sync] History fetch failed:', e);
    }
  };

  const fetchRoutines = async () => {
    try {
      const uid = await getCachedUserId();
      if (!uid) return;
      const { data, error } = await supabase
          .from('routines')
          .select('*')
          .eq('user_id', uid);

        if (error) throw error;
        if (!data) return;

        const cloudRoutines: Routine[] = data.map(r => ({
            id: r.id,
            name: r.name,
            plannedExercises: r.planned_exercises,
            ...(typeof r.sequence_order === 'number' ? { sequenceOrder: r.sequence_order } : {}),
        }));

        setState(prev => {
            const merged = [...prev.routines];
            cloudRoutines.forEach(cr => {
                if (!merged.find(mr => mr.id === cr.id)) merged.push(cr);
            });
            return { ...prev, routines: orderRoutinesForSplit(merged) };
        });
    } catch (e) {
        console.warn('[Sync] Routine fetch failed:', e);
    }
  };

  const fetchCustomReminders = async () => {
    try {
      const uid = await getCachedUserId();
      if (!uid) return;
      const { data, error } = await supabase
        .from('custom_reminders')
        .select('reminders')
        .eq('user_id', uid)
        .maybeSingle();

      if (error) {
        if (error.code === 'PGRST205' || error.code === '42P01') return;
        throw error;
      }
      if (!data?.reminders || !Array.isArray(data.reminders)) return;
      setState((prev) => {
        const local = prev.customReminders || [];
        if (local.length > 0) return prev;
        return { ...prev, customReminders: data.reminders as CustomReminder[] };
      });
    } catch (e) {
      console.warn('[Sync] Custom reminders fetch failed:', e);
    }
  };

  const fetchWeeklySchedule = async () => {
    try {
      const uid = await getCachedUserId();
      if (!uid) return;
      const { data, error } = await supabase
        .from('weekly_schedules')
        .select('schedule')
        .eq('user_id', uid)
        .maybeSingle();

      if (error) {
        if (error.code === 'PGRST205' || error.code === '42P01') {
          console.warn('[Sync] Apply the weekly training schedule migration to enable schedule cloud sync.');
          return;
        }
        throw error;
      }
      if (!data?.schedule) {
        const localSchedule = stateRef.current.weeklySchedule;
        if (localSchedule) syncWeeklySchedule(normalizeWeeklySchedule(localSchedule));
        return;
      }

      const cloudSchedule = normalizeWeeklySchedule(data.schedule);
      const localSchedule = stateRef.current.weeklySchedule;
      if (localSchedule) {
        syncWeeklySchedule(normalizeWeeklySchedule(localSchedule));
        return;
      }
      setState((prev) => prev.weeklySchedule
        ? prev
        : { ...prev, weeklySchedule: cloudSchedule });
    } catch (e) {
      console.warn('[Sync] Weekly schedule fetch failed:', e);
    }
  };

  const fetchNutritionLogs = async () => {
    try {
      const uid = await getCachedUserId();
      if (!uid) return;
      const { data, error } = await supabase
          .from('nutrition_logs')
          .select('*')
          .eq('user_id', uid);

        if (error) throw error;
        if (!data) return;

        const cloudLogs: Record<string, any> = {};
        data.forEach(log => {
            cloudLogs[log.date] = {
                protein: log.protein,
                calories: log.calories,
                carbs: log.carbs || 0,
                fat: log.fat || 0,
                whey_taken: log.whey_taken,
                eggs_count: log.eggs_count
            };
        });

        setState(prev => {
            const merged = { ...(prev.nutritionLogs || {}) };
            for (const [dateKey, row] of Object.entries(cloudLogs)) {
                if (!hasRecentLocalNutritionMutation(dateKey)) {
                    merged[dateKey] = row;
                }
            }
            return { ...prev, nutritionLogs: merged };
        });
    } catch (e) {
        console.warn('[Sync] Nutrition fetch failed:', e);
    }
  };

  const loadDashboard = async (force = false) => {
    setCloudSyncStatus('syncing');
    setSyncToast({ type: 'syncing', text: 'Syncing with cloud...' });
    const start = Date.now();

    if (!force && start - lastFetchTime < 300000) {
      setCloudSyncStatus('saved');
      setSyncToast({ type: 'ok', text: 'Cloud backup up to date' });
      setTimeout(() => setSyncToast(null), 1600);
      return;
    }

    const uid = await getCachedUserId();
    if (!uid) {
      setCloudSyncStatus('offline');
      setSyncToast({ type: 'info', text: 'Offline mode — tap Cloud Sync in Settings to sign in' });
      setTimeout(() => setSyncToast(null), 2400);
      return;
    }

    try {
      const check = await verifySupabaseConnection();
      if (!check.ok) {
        throw new Error(check.message);
      }

      await Promise.all([
        fetchGoals(),
        fetchWeightLogs(),
        fetchHistory(),
        fetchRoutines(),
        fetchNutritionLogs(),
      ]);

      const today = getLocalISODate();
      const todayLog = state.nutritionLogs?.[today] || { protein: 0, calories: 0 };
      const goals = state.userGoals || { target_protein: 150, target_calories: 2500 };
      const workoutDone = state.history.some(h => getLocalISODate(new Date(h.date)) === today);
      const localScore = getExecutionScore({
        workout: { completed: workoutDone, isRestDay: !!state.restDays?.[today] },
        nutrition: { protein: todayLog.protein || 0, calories: todayLog.calories || 0 },
        recovery: recoveryContext,
        goals: { target_protein: goals.target_protein, target_calories: goals.target_calories },
      });

      const weightLogs = state.weightLogs || {};
      const weightsAsc = Object.entries(weightLogs)
          .sort(([a], [b]) => (a < b ? -1 : 1))
          .map(([, w]) => w);
      const { trend } = getWeightAnalysis(weightsAsc);

      // detect Strength Stall (last session volume < 7-day avg by 10%+)
      let progressStalled = false;
      const recentHistory = state.history.slice(-5);
      if (recentHistory.length >= 2) {
         const sessionVol = (h: WorkoutDay) =>
           h.exercises.reduce(
             (v, e) => v + computeExerciseSessionMetrics(e.sets, getExerciseMeta(e.name, state.customExercises), state.userGoals?.current_weight).totalVolume,
             0
           );
         const lastVol = sessionVol(recentHistory[recentHistory.length - 1]);
         const prevVols = recentHistory.slice(0, -1).map(sessionVol).filter((v) => v > 0);
         if (prevVols.length > 0 && lastVol > 0) {
           const avgPrev = prevVols.reduce((a, b) => a + b, 0) / prevVols.length;
           if (lastVol < avgPrev * 0.9) progressStalled = true;
         }
      }

      // detect PR Hit (did any exercise in last session match/beat PB?)
      const lastSession = state.history[state.history.length - 1];
      let prHit = false;
      if (lastSession) {
         lastSession.exercises.forEach(ex => {
            const pb = state.personalBests[resolveId(ex.name)];
            const bestWeight = pb?.bestWeight;
            if (bestWeight) {
               ex.sets.forEach(s => {
                  if (s.weight >= bestWeight.weight && s.reps >= bestWeight.reps) prHit = true;
               });
            }
         });
      }

      const insight = getCoachingInsight({
        fatigue: recoveryContext.fatigue,
        sleep_hours: recoveryContext.sleep,
        whey_taken: !!state.nutritionLogs?.[getLocalISODate()]?.whey_taken,
        protein: state.nutritionLogs?.[getLocalISODate()]?.protein || 0,
        target_protein: state.userGoals?.target_protein || 0,
        calories: state.nutritionLogs?.[getLocalISODate()]?.calories || 0,
        target_calories: state.userGoals?.target_calories || 0,
        pr_hit: prHit, 
        progress_stalled: progressStalled,
        goal_type: state.userGoals?.goal_type,
        symptom_alert: recoveryContext.symptomAlert,
        weight_trend: trend || { change: 0, direction: 'stable' }
      });

      setDashboardData({ 
        score: localScore, 
        streak: state.history.length, 
        insight,
        goals: state.userGoals 
      } as any);
      
      // Ensure brief visual feedback
      const elapsed = Date.now() - start;
      if (elapsed < 600) await new Promise(r => setTimeout(r, 600 - elapsed));

      setCloudSyncStatus('saved');
      setLastSyncedAt(Date.now());
      setSyncToast({ type: 'ok', text: 'Cloud sync complete' });
      setTimeout(() => setSyncToast(null), 2000);
      setLastFetchTime(Date.now());
    } catch (e: any) {
      console.error('[Sync] Dashboard load failed:', e);
      setCloudSyncStatus('offline');
      setSyncToast({ type: 'error', text: e?.message ? 'Cloud sync failed — saved locally' : 'Offline — saved locally' });
      setTimeout(() => setSyncToast(null), 2600);
    }
 };

  const updateSet = useCallback((exId: string, setId: string, updates: Partial<WorkoutSet>) => {
    setState(p => ({
      ...p,
      currentDay: {
        ...p.currentDay,
        exercises: p.currentDay.exercises.map(e => e.id === exId ? {
          ...e,
          sets: e.sets.map(s => s.id === setId ? { ...s, ...updates } : s)
        } : e)
      }
    }));
  }, []);

  const addSet = useCallback((exId: string) => {
    setState(p => ({
      ...p,
      currentDay: {
        ...p.currentDay,
        exercises: p.currentDay.exercises.map(e => e.id === exId ? {
          ...e,
          sets: [...e.sets, { id: generateUUID(), weight: e.sets[e.sets.length - 1]?.weight || 0, reps: e.sets[e.sets.length - 1]?.reps || 0, type: 'N', completed: false }]
        } : e)
      }
    }));
  }, []);

  // Remove a single set (swipe-to-delete)
  const removeSet = useCallback((exId: string, setId: string) => {
    setState(p => ({
      ...p,
      currentDay: {
        ...p.currentDay,
        exercises: p.currentDay.exercises.map(e => e.id !== exId ? e : {
          ...e,
          sets: e.sets.filter(s => s.id !== setId)
        })
      }
    }));
  }, []);

  // REST TIMER STATE — drives the RestTimer modal overlay
  const [restTimer, setRestTimer] = useState<{ active: boolean; seconds: number; exerciseName: string }>({
    active: false, seconds: 0, exerciseName: ''
  });

  // CONFETTI STATE
  const [showConfetti, setShowConfetti] = useState(false);

  const completeSet = useCallback((exId: string, setId: string) => {
    const currentEx = stateRef.current.currentDay.exercises.find(e => e.id === exId);
    const currentSet = currentEx?.sets.find(s => s.id === setId);
    const wasCompleted = currentSet?.completed ?? false;

    if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    // Keep baselinePersonalBests & persistent personalBests untouched mid-workout;
    // PRs are committed atomically upon workout completion so summary & badges stay accurate.
    setState(p => ({
      ...p,
      baselinePersonalBests: p.baselinePersonalBests ?? snapshotPersonalBests(p.personalBests),
      currentDay: {
        ...p.currentDay,
        exercises: p.currentDay.exercises.map(e => e.id !== exId ? e : {
          ...e,
          sets: e.sets.map(s => s.id !== setId ? s : { ...s, completed: !s.completed })
        })
      }
    }));

    // Trigger rest timer outside the state updater (plus background phone notification)
    if (!wasCompleted && currentEx) {
      const secs = currentEx.restTime || 60;
      const exName = currentEx.name || '';
      setRestTimer({ active: true, seconds: secs, exerciseName: exName });
      scheduleRestTimerAlert(secs, exName);
    }
  }, []);

  const handleOrderChange = useCallback((ids: string[]) => {
    setState(p => ({
       ...p,
       currentDay: {
          ...p.currentDay,
          exercises: ids.map((id, idx) => {
              const ex = p.currentDay.exercises.find(e => e.id === id);
              return ex ? { ...ex, order: idx } : null;
          }).filter(x => x) as Exercise[]
       }
    }));
  }, []);

  const handleDragStart = useCallback(() => setIsScrollLocked(true), []);
  const handleDragEnd = useCallback(() => setIsScrollLocked(false), []);

  const handleRemoveExercise = useCallback((id: string) => {
    confirmAction('Remove', 'Delete this exercise?', () => 
      setState(p => ({ 
        ...p, 
        currentDay: { 
          ...p.currentDay, 
          exercises: p.currentDay.exercises.filter(e => e.id !== id) 
        } 
      })), 'Delete');
  }, []);

  const handleSetRest = useCallback((exId: string, secs: number) => {
    setState(p => ({
       ...p,
       currentDay: {
          ...p.currentDay,
          exercises: p.currentDay.exercises.map(e => e.id === exId ? { ...e, restTime: secs } : e)
       }
    }));
  }, []);

  const updateExerciseNotes = useCallback((id: string, notes: string) => {
    setNotesModal({ visible: true, id, notes });
  }, []);

  const saveNotes = (notes: string) => {
    setState(p => ({
      ...p,
      currentDay: {
        ...p.currentDay,
        exercises: p.currentDay.exercises.map(e => e.id === notesModal.id ? { ...e, notes } : e)
      }
    }));
    setNotesModal({ visible: false, id: '', notes: '' });
  };

  const handleToggleStar = useCallback((exId: string) => {
    setState(p => ({
       ...p,
       currentDay: {
          ...p.currentDay,
          exercises: p.currentDay.exercises.map(e => e.id === exId ? { ...e, isStarred: !e.isStarred } : e)
       }
    }));
  }, []);

  const handleTogglePain = useCallback((exId: string) => {
    setState(p => ({
      ...p,
      currentDay: {
        ...p.currentDay,
        exercises: p.currentDay.exercises.map(e =>
          e.id === exId ? { ...e, reportedPain: !e.reportedPain } : e
        ),
      },
    }));
  }, []);

  const handleDismissTimer = useCallback(() => {
    setRestTimer(t => ({ ...t, active: false }));
    cancelRestTimerAlert();
  }, []);

  const startRoutine = (r: Routine) => {
    setState(p => ({
      ...p,
      baselinePersonalBests: snapshotPersonalBests(p.personalBests),
      currentDay: {
        id: generateUUID(),
        name: r.name,
        date: Date.now(),
        exercises: r.plannedExercises.map((exNameOrId, idx) => {
          const ex = EXERCISES.find(e =>
            e.name === exNameOrId || e.id === exNameOrId ||
            e.name.toLowerCase().replace(/\s+/g, '_') === exNameOrId
          );
          const meta = getExerciseMeta(exNameOrId, p.customExercises);
          const canonicalId = ex?.id || resolveId(exNameOrId);
          return {
            id: canonicalId, // Use canonical ID for history tracking
            name: ex?.name ?? exNameOrId,
            sets: [{ id: generateUUID(), weight: 0, reps: 0, type: 'N', completed: false }],
            restTime: meta.defaultRestTime || 90,
            order: idx,
          };
        }),
        startTime: Date.now(),
        endTime: null,
        fatigue: undefined,
        notes: undefined,
      }
    }));
    setView('ACTIVE');
  };

  const updateUserProfile = (data: any) => {
    // INSTANT optimistic update — preserve existing scientific fields
    const profileGoals: UserGoals = {
      ...(stateRef.current.userGoals || {}),
      goal_type: data.goal_type,
      current_weight: data.current_weight,
      target_weight: data.target_weight,
      target_protein: data.target_protein,
      target_calories: data.target_calories,
      workout_days: data.workout_days,
      progression_mode: data.progression_mode
    };
    setState(prev => ({ ...prev, userGoals: { ...(prev.userGoals || {}), ...profileGoals } }));
    lastGoodGoalsRef.current = profileGoals;
    if (Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    // Sync in background
    syncUserGoals(profileGoals);
  };



  const renderHome = (navHeight: number) => {
    const activeWorkoutExists = state.currentDay && state.currentDay.exercises.length > 0;
    const recentHistory = state.history.slice().reverse().slice(0, 5);

    // Compute totals for history rows
    const historyStats = (h: WorkoutDay) => {
      const totalVol = h.exercises.reduce(
        (v, e) => v + computeExerciseSessionMetrics(e.sets, getExerciseMeta(e.name, state.customExercises), state.userGoals?.current_weight).totalVolume,
        0
      );
      const durationMin = (h.startTime && h.endTime)
        ? Math.round((h.endTime - h.startTime) / 60000)
        : null;
      const dateStr = new Date(h.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
      return { totalVol, durationMin, dateStr };
    };

    return (
      <Animated.ScrollView
        ref={scrollRef}
        style={styles.container}
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 140 }}
        showsVerticalScrollIndicator={false}
        scrollEnabled={!isScrollLocked}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        {/* ── APP HEADER ─────────────────────────────────────────── */}
        <View style={hStyles.topRow}>
          <AppleText style={hStyles.appTitle}>Execution</AppleText>
          <View style={hStyles.topIcons}>
            <TouchableOpacity
              style={[
                hStyles.syncPillBtn,
                cloudSyncStatus === 'saved' && hStyles.syncPillSaved,
                cloudSyncStatus === 'syncing' && hStyles.syncPillSyncing,
              ]}
              onPress={() => {
                if (!signedInEmail && cloudSyncStatus === 'offline') {
                  setAuthModalVisible(true);
                } else {
                  loadDashboard(true);
                }
              }}
              activeOpacity={0.75}
            >
              {cloudSyncStatus === 'syncing' ? (
                <ActivityIndicator size="small" color={Colors.primary} style={{ transform: [{ scale: 0.72 }] }} />
              ) : cloudSyncStatus === 'saved' ? (
                <Cloud size={15} color="#248A3D" strokeWidth={2.3} />
              ) : (
                <CloudOff size={14} color="#636366" strokeWidth={2.2} />
              )}
              <AppleText
                style={[
                  hStyles.syncPillTxt,
                  cloudSyncStatus === 'saved' && { color: '#248A3D' },
                  cloudSyncStatus === 'syncing' && { color: Colors.primary },
                ]}
              >
                {cloudSyncStatus === 'syncing' ? 'Syncing' : cloudSyncStatus === 'saved' ? 'Synced' : 'Local'}
              </AppleText>
            </TouchableOpacity>
            <TouchableOpacity style={hStyles.iconBtn} onPress={() => setView('SETTINGS')} activeOpacity={0.7}>
              <SettingsIcon size={20} color={Colors.textSecondary} />
            </TouchableOpacity>
          </View>
        </View>

        {/* ── EXECUTION SCORE & TREND ────────────────────────────── */}
        {(() => {
          const today = getLocalISODate();
          const todayLog = state.nutritionLogs?.[today] || { protein: 0, calories: 0 };
          const goals = state.userGoals || { target_protein: 150, target_calories: 2500 };
          const workoutDone = state.history.some(h => getLocalISODate(new Date(h.date)) === today);
          const isRestDay = !!state.restDays?.[today];
          
          const score = getExecutionScore({
            workout: { completed: workoutDone, isRestDay },
            nutrition: { protein: todayLog.protein || 0, calories: todayLog.calories || 0 },
            recovery: recoveryContext,
            goals: { target_protein: goals.target_protein, target_calories: goals.target_calories }
          });

          // 7-day weight trend (robust version)
          const weightLogs = state.weightLogs || {};
          const weightValues = Object.entries(weightLogs)
            .sort(([a], [b]) => (a < b ? -1 : 1))
            .map(([, w]) => w);
          const { trend: robustTrend } = getWeightAnalysis(weightValues);
          const trendVal = robustTrend?.change || 0;

          return (
            <>
              <View style={hStyles.scoreTrendRow}>
                <TouchableOpacity 
                  style={hStyles.scoreCard} 
                  activeOpacity={0.8}
                  onPress={() => setScoreModalVisible(true)}
                >
                  <View style={hStyles.scoreRing}>
                    <AppleText style={hStyles.scoreVal}>{score}</AppleText>
                  </View>
                  <View style={{ marginLeft: 12, flex: 1 }}>
                    <AppleText style={hStyles.scoreTitle}>CONSISTENCY SCORE</AppleText>
                    <AppleText style={hStyles.scoreSub}>
                      {isRestDay ? 'Planned Rest Day' : "Tap for breakdown"}
                    </AppleText>
                  </View>
                </TouchableOpacity>
                <TouchableOpacity 
                  style={hStyles.trendMiniCard}
                  activeOpacity={0.8}
                  onPress={() => setView('WEIGHT_LOG')}
                >
                  <AppleText style={hStyles.scoreTitle}>7-DAY TREND</AppleText>
                  <AppleText style={[hStyles.trendVal, { color: trendVal > 0 ? '#FF3B30' : trendVal < 0 ? '#34C759' : '#8E8E93' }]}>
                    {trendVal > 0 ? '+' : ''}{trendVal.toFixed(1)}kg
                  </AppleText>
                </TouchableOpacity>
              </View>
              {!workoutDone && (
                <TouchableOpacity
                  onPress={() => setState(p => ({ ...p, restDays: { ...(p.restDays || {}), [today]: !isRestDay } }))}
                  style={{ alignSelf: 'flex-start', marginBottom: 12, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12, backgroundColor: isRestDay ? 'rgba(52,199,89,0.14)' : 'rgba(142,142,147,0.12)' }}
                >
                  <AppleText style={{ fontSize: 12, fontWeight: '600', color: isRestDay ? Colors.success : Colors.textSecondary }}>
                    {isRestDay ? '✓ Marked as Rest / Recovery Day (tap to switch to training day)' : 'Taking a planned Rest Day? Tap to score recovery fairly'}
                  </AppleText>
                </TouchableOpacity>
              )}
            </>
          );
        })()}

        {/* ── WEIGHT CARD ────────────────────────────────────────── */}
        {renderWeightCard()}

        {/* ── SUGGESTED NEXT WORKOUT COACH CARD ──────────────────── */}
        {!activeWorkoutExists && (() => {
          const todayKey = getLocalISODate();
          const todayWeekday = getWeekdayKey(new Date());
          const isRestToday = Boolean(state.restDays?.[todayKey]) || state.weeklySchedule?.[todayWeekday]?.type === 'rest';
          const nextSuggestion = suggestNextWorkout({
            routines: state.routines,
            history: state.history,
            restDays: state.restDays,
            weeklySchedule: state.weeklySchedule,
          });
          return (
            <SuggestedWorkoutCard
              suggestion={nextSuggestion}
              isRestDayToday={isRestToday}
              onToggleRestDay={() =>
                setState((p) => ({
                  ...p,
                  restDays: { ...(p.restDays || {}), [todayKey]: !p.restDays?.[todayKey] },
                }))
              }
              onOpenRoutines={() => {
                setEditingRoutineId(null);
                setRoutineName('');
                setEditingRoutineExercises([]);
                setView('ROUTINE_BUILDER');
              }}
              onStartRoutine={(routine) => {
                setPendingStart({ name: routine.name, routine });
                setShowFatigueModal(true);
              }}
            />
          );
        })()}

        {/* ── RESUME WORKOUT CARD ────────────────────────────────── */}
        {activeWorkoutExists && (
          <View style={hStyles.resumeCard}>
            <View style={hStyles.resumeLeft}>
              <View style={hStyles.resumeIconWrap}>
                <Dumbbell size={22} color={Colors.primary} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <AppleText style={hStyles.resumeName} numberOfLines={1}>
                  {state.currentDay.name || 'Current Session'}
                </AppleText>
                <AppleText style={hStyles.resumeSub}>
                  {state.currentDay.exercises.length} exercises • Last: {new Date(state.currentDay.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                </AppleText>
              </View>
            </View>
            <TouchableOpacity
              style={hStyles.resumePill}
              onPress={() => setView('ACTIVE')}
              activeOpacity={0.8}
            >
              <AppleText style={hStyles.resumePillTxt}>▶ Resume Workout</AppleText>
            </TouchableOpacity>
          </View>
        )}

        {/* ── REPEAT LAST SESSION ────────────────────────────────── */}
        {!activeWorkoutExists && state.history.length > 0 && (() => {
          const last = state.history[state.history.length - 1];
          return (
            <View style={[hStyles.resumeCard, { marginBottom: 12 }]}>
              <View style={hStyles.resumeLeft}>
                <View style={[hStyles.resumeIconWrap, { backgroundColor: 'rgba(52,199,89,0.10)' }]}>
                  <CheckCircle size={22} color={Colors.success} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <AppleText style={hStyles.resumeName} numberOfLines={1}>
                    Repeat: {last.name || 'Last Workout'}
                  </AppleText>
                  <AppleText style={hStyles.resumeSub}>
                    {last.exercises.length} exercises • {new Date(last.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                  </AppleText>
                </View>
              </View>
              <TouchableOpacity
                style={[hStyles.resumePill, { backgroundColor: Colors.success }]}
                onPress={() => {
                  const cloned = last.exercises.map((e, idx) => ({
                    ...e,
                    id: resolveId(e.name),
                    order: idx,
                    sets: e.sets.map(s => ({ ...s, id: generateUUID(), completed: false }))
                  }));
                  setState(p => ({
                    ...p,
                    baselinePersonalBests: snapshotPersonalBests(p.personalBests),
                    currentDay: {
                      id: generateUUID(),
                      name: last.name || 'Workout',
                      date: Date.now(),
                      exercises: cloned,
                      startTime: Date.now(),
                      endTime: null,
                      fatigue: undefined,
                      notes: undefined,
                    }
                  }));
                  setView('ACTIVE');
                }}
                activeOpacity={0.8}
              >
                <AppleText style={hStyles.resumePillTxt}>Repeat</AppleText>
              </TouchableOpacity>
            </View>
          );
        })()}

        {/* ── QUICK ACTIONS GRID ─────────────────────────────────── */}
        {!activeWorkoutExists && <View style={hStyles.quickGrid}>
          <TouchableOpacity
            style={[hStyles.quickCard, hStyles.quickCardFull]}
            onPress={() => setView('START_WORKOUT')}
            activeOpacity={0.8}
          >
            <View style={[hStyles.quickIcon, { backgroundColor: 'rgba(0,122,255,0.10)' }]}>
              <Dumbbell size={20} color={Colors.primary} />
            </View>
            <AppleText style={hStyles.quickTitle}>Start Workout</AppleText>
            <AppleText style={hStyles.quickSub}>Choose a routine or begin an empty session</AppleText>
          </TouchableOpacity>
        </View>}

        {/* ── MY ROUTINES ────────────────────────────────────────── */}
        {state.routines.length > 0 && <>
        <View style={hStyles.sectionRow}>
          <AppleText style={hStyles.sectionTitle}>My Routines</AppleText>
          <TouchableOpacity 
            onPress={() => setView('ROUTINES_LIST')}
            hitSlop={{ top: 20, bottom: 20, left: 20, right: 20 }}
          >
            <AppleText style={hStyles.seeAll}>See All</AppleText>
          </TouchableOpacity>
        </View>
        <View style={hStyles.routineGrid}>
          {state.routines.map(r => (
              <RoutineCard
                key={r.id}
                name={r.name}
                count={r.plannedExercises.length}
                onPress={() => startRoutine(r)}
                onDelete={() => confirmAction('Delete Routine', 'Remove this routine?', () => {
                  // INSTANT UI remove
                  const nextSchedule = removeRoutineFromWeeklySchedule(stateRef.current.weeklySchedule, r.id);
                  setState(p => ({
                    ...p,
                    routines: p.routines.filter(x => x.id !== r.id),
                    ...(nextSchedule ? { weeklySchedule: nextSchedule } : {}),
                  }));
                  if (nextSchedule) syncWeeklySchedule(nextSchedule);
                  // Background delete
                  syncDeleteRoutine(r.id);
                }, 'Delete')}
              />
            ))}
          <NewRoutineCard onPress={() => {
            setEditingRoutineId(null);
            setRoutineName('');
            setEditingRoutineExercises([]);
            setView('ROUTINE_BUILDER');
          }} />
        </View>
        </>}

        {/* ── RECENT HISTORY ─────────────────────────────────────── */}
        {recentHistory.length > 0 && (
          <>
            <View style={hStyles.sectionRow}>
              <AppleText style={hStyles.sectionTitle}>Recent History</AppleText>
              <TouchableOpacity onPress={() => setCurrentTab('HISTORY')}>
                <AppleText style={hStyles.seeAll}>See All</AppleText>
              </TouchableOpacity>
            </View>
            <View style={hStyles.historyList}>
              {recentHistory.map((h, idx) => {
                const { totalVol, durationMin, dateStr } = historyStats(h);
                return (
                  <TouchableOpacity
                    key={h.id}
                    style={[hStyles.historyRow, idx < recentHistory.length - 1 && hStyles.historyRowBorder]}
                    onPress={() => { setSelectedHistoryId(h.id); setView('HISTORY_DETAIL'); }}
                    activeOpacity={0.7}
                  >
                    <View style={[hStyles.historyIcon, { backgroundColor: idx % 2 === 0 ? 'rgba(0,122,255,0.10)' : 'rgba(52,199,89,0.10)' }]}>
                      <Dumbbell size={18} color={idx % 2 === 0 ? Colors.primary : Colors.success} />
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <AppleText style={hStyles.historyName} numberOfLines={1}>{h.name || 'Workout'}</AppleText>
                      <AppleText style={hStyles.historySub}>
                        {h.exercises.length} exercises
                      </AppleText>
                      <AppleText style={hStyles.historySub} numberOfLines={1}>
                        {dateStr}{durationMin ? ` • ${durationMin}m` : ''}{totalVol > 0 ? ` • ${Math.round(totalVol).toLocaleString()} kg` : ''}
                      </AppleText>
                    </View>
                    <ChevronRight size={16} color={Colors.border} />
                  </TouchableOpacity>
                );
              })}
            </View>
          </>
        )}
      </Animated.ScrollView>
    );
  };

  const renderHistoryTab = (navHeight: number) => {
    const calcStats = (h: WorkoutDay) => {
      const totalVol = h.exercises.reduce(
        (v, e) => v + computeExerciseSessionMetrics(e.sets, getExerciseMeta(e.name, state.customExercises), state.userGoals?.current_weight).totalVolume,
        0
      );
      const dMin = (h.startTime && h.endTime)
        ? Math.round((h.endTime - h.startTime) / 60000)
        : null;
      return { totalVol, dMin };
    };

    return (
      <View style={styles.container}>
        <View style={{ paddingHorizontal: 20, paddingTop: 20, paddingBottom: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <AppleText style={{ fontSize: 32, fontWeight: '700' }}>History</AppleText>
          <TouchableOpacity
            style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(0,122,255,0.09)', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, gap: 6 }}
            onPress={() => setView('PROGRESS_CHART')}
            activeOpacity={0.7}
          >
            <TrendingUp size={16} color={Colors.primary} />
            <AppleText style={{ color: Colors.primary, fontWeight: '700', fontSize: 13 }}>Charts</AppleText>
          </TouchableOpacity>
        </View>
        <Animated.ScrollView
          style={styles.scroll}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 140 }}
          showsVerticalScrollIndicator={false}
        >
          <StreakCalendar workoutHistory={state.history} style={{ marginBottom: 16 }} />

          <WeeklyCoachReportCard
            report={generateWeeklyCoachReport({
              history: state.history,
              nutritionLogs: state.nutritionLogs || {},
              weightLogs: state.weightLogs || [],
              restDays: state.restDays,
              routines: state.routines,
              weeklySchedule: state.weeklySchedule,
              userGoals: state.userGoals,
            })}
          />

          {state.history.length === 0 ? (
            <View style={hStyles.historyEmpty}>
              <View style={hStyles.historyEmptyIcon}>
                <Dumbbell size={19} color={Colors.primary} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <AppleText style={hStyles.historyName}>No sessions yet</AppleText>
                <AppleText style={hStyles.historySub}>Save a workout to start tracking progress.</AppleText>
              </View>
              <TouchableOpacity
                onPress={() => setView('START_WORKOUT')}
                style={hStyles.historyEmptyAction}
                activeOpacity={0.75}
              >
                <AppleText style={hStyles.historyEmptyActionText}>Start</AppleText>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={hStyles.historyList}>
              {state.history.slice().reverse().map((h, idx, arr) => {
                const { totalVol, dMin } = calcStats(h);
                const dateStr = new Date(h.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
                return (
                  <View key={h.id} style={[hStyles.historyRow, idx < arr.length - 1 && hStyles.historyRowBorder]}>
                    <TouchableOpacity
                      style={{ flex: 1, flexDirection: 'row', alignItems: 'center' }}
                      onPress={() => { setSelectedHistoryId(h.id); setView('HISTORY_DETAIL'); }}
                      activeOpacity={0.7}
                    >
                      <View style={[hStyles.historyIcon, { backgroundColor: idx % 2 === 0 ? 'rgba(0,122,255,0.10)' : 'rgba(52,199,89,0.10)' }]}>
                        <Dumbbell size={18} color={idx % 2 === 0 ? Colors.primary : Colors.success} />
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <AppleText style={hStyles.historyName} numberOfLines={1}>{h.name || 'Workout'}</AppleText>
                        <AppleText style={hStyles.historySub}>{h.exercises.length} exercises</AppleText>
                        <AppleText style={hStyles.historySub} numberOfLines={1}>
                          {dateStr}{dMin ? ` • ${dMin}m` : ''}{totalVol > 0 ? ` • ${Math.round(totalVol).toLocaleString()} kg` : ''}
                        </AppleText>
                      </View>
                      <ChevronRight size={16} color={Colors.border} style={{ marginRight: 8 }} />
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={{ padding: 12 }}
                      onPress={() => confirmAction('Delete', 'Remove this history record?', () => {
                        setState(p => {
                          const remaining = p.history.filter(x => x.id !== h.id);
                          return {
                            ...p,
                            history: remaining,
                            personalBests: recalculatePBsFromHistory(remaining),
                          };
                        });
                        syncDeleteSession(h.id);
                      }, 'Delete'
                      )}
                      hitSlop={{ top: 20, bottom: 20, left: 20, right: 20 }}
                    >
                      <AppleText style={{ color: Colors.error, fontSize: 18, fontWeight: '600', opacity: 0.8 }}>×</AppleText>
                    </TouchableOpacity>
                  </View>
                );
              })}
            </View>
          )}
        </Animated.ScrollView>
      </View>
    );
  };



  const renderActiveWorkout = () => (
    <View style={{ flex: 1, backgroundColor: '#F2F2F7' }}>
      {/* ACTIVE WORKOUT HEADER — matches Edit Workout screenshot */}
      <View style={styles.header}>
        <TouchableOpacity
          style={{ paddingHorizontal: 16, height: 44, justifyContent: 'center' }}
          onPress={() => confirmAction('Cancel Session', 'Discard all progress?', () => {
             setState(p => ({
               ...p,
               baselinePersonalBests: undefined,
               currentDay: { ...INITIAL_STATE.currentDay, id: generateUUID() },
             }));
             goBack();
          }, 'Discard')}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <AppleText style={{ color: Colors.primary, fontWeight: '500', fontSize: 16 }}>Cancel</AppleText>
        </TouchableOpacity>

        <View style={{ flex: 1, alignItems: 'center' }}>
          <AppleText style={{ fontSize: 16, fontWeight: '600', color: Colors.textPrimary }} numberOfLines={1}>
            {state.currentDay.name || 'Edit Workout'}
          </AppleText>
        </View>

        <TouchableOpacity
          style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: 'rgba(0,122,255,0.10)', justifyContent: 'center', alignItems: 'center', marginRight: 8 }}
          onPress={() => setVoiceVisible(true)}
          accessibilityRole="button"
          accessibilityLabel="Open voice coach"
        >
          <Mic size={18} color={Colors.primary} />
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.saveBtn}
          onPress={() => {
            if (state.currentDay.exercises.length === 0) return;
            const isDone = state.currentDay.exercises.every(e => e.sets.every(s => s.completed));
            if (!isDone) {
               confirmAction('Incomplete Session', 'Some sets aren\'t checked yet.', () => finalizeSession(), 'Finish Anyway');
            } else {
               finalizeSession();
            }
          }}
        >
          <AppleText style={styles.saveBtnTxt}>Save</AppleText>
        </TouchableOpacity>
      </View>

      <Animated.ScrollView 
        ref={scrollRef}
        style={styles.scroll}
        contentContainerStyle={{ paddingBottom: 140 }}
        scrollEnabled={!isScrollLocked}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        <SummaryHeader
          startTime={state.currentDay.startTime}
          exercises={state.currentDay.exercises}
          userBodyweightKg={state.userGoals?.current_weight}
        />
        
        <SortableExerciseList 
          exercises={state.currentDay.exercises}
          onOrderChange={handleOrderChange}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
          scrollRef={scrollRef}
          progressionMode={state.userGoals?.progression_mode || 'hypertrophy'}
          recovery={recoveryContext}
          personalBests={state.baselinePersonalBests ?? state.personalBests}
          onUpdateSet={updateSet}
          onAddSet={addSet}
          onRemoveExercise={handleRemoveExercise}
          onRemoveSet={removeSet}
          onCompleteSet={completeSet}
          onSetRest={handleSetRest}
          onUpdateNotes={updateExerciseNotes}
          onToggleStar={handleToggleStar}
          onTogglePain={handleTogglePain}
          history={state.history}
        />

        <TouchableOpacity 
           activeOpacity={0.8}
           onPress={() => setShowExerciseSearch(true)}
           style={styles.addExerciseMain}
        >
           <AppleText style={styles.addExerciseTxt}>+ ADD EXERCISE</AppleText>
        </TouchableOpacity>
      </Animated.ScrollView>


    </View>
  );

  const finalizeSession = () => {
     const finished = { ...state.currentDay, date: Date.now(), endTime: Date.now() };
     setCompletedSession(finished);
     setView('WORKOUT_SUMMARY');
  };

  const handleSaveCompletedSession = () => {
     if (!completedSession) {
        replace('HOME');
        return;
     }
     const finished = completedSession;
     setState(p => {
        const baseline = p.baselinePersonalBests ?? p.personalBests;
        const nextPBs = mergeSessionIntoPersonalBests(baseline, finished, p.customExercises);
        return {
          ...p,
          history: [...p.history, finished],
          personalBests: nextPBs,
          baselinePersonalBests: undefined,
          currentDay: { ...INITIAL_STATE.currentDay, id: generateUUID() }
        };
     });
     setShowConfetti(true);
     setTimeout(() => setShowConfetti(false), 2800);
     replace('HOME');
     if (Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
     saveSessionToSupabase(finished);
     setCompletedSession(null);
  };

  const handleDiscardCompletedSession = () => {
     setState(p => ({
        ...p,
        baselinePersonalBests: undefined,
        currentDay: { ...INITIAL_STATE.currentDay, id: generateUUID() }
     }));
     setCompletedSession(null);
     replace('HOME');
  };

  const logWeight = (val: number | string) => {
    const numVal = typeof val === 'number' ? val : parseFloat(String(val));
    if (isNaN(numVal)) return;

    const safeWeight = Math.min(250, Math.max(30, numVal));
    const today = getLocalISODate();

    // 1. Compute updated goals & update both weightLogs and userGoals atomically
    const nextLogs = { ...(stateRef.current.weightLogs || {}), [today]: safeWeight };
    const weightsAsc = Object.entries(nextLogs)
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([, w]) => w);
    const prevGoals = stateRef.current.userGoals;
    const nextGoals = calculateTargetsWithHistory(prevGoals || {}, weightsAsc);
    const weightChanged = shouldPersistTargets(prevGoals?.effective_weight, nextGoals.effective_weight!);

    setState(p => ({
      ...p,
      weightLogs: { ...(p.weightLogs || {}), [today]: safeWeight },
      ...(weightChanged ? { userGoals: { ...(p.userGoals || {}), ...nextGoals } } : {}),
    }));
    if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setGoalsModalVisible(false);

    // 2. Background sync (global persistence effect saves AppState)
    syncWeightLog(today, safeWeight, weightChanged ? nextGoals : undefined);
  };

  const deleteWeightLog = (date: string) => {
    // INSTANT UI remove (global persistence effect saves AppState)
    setState(p => {
      const nextLogs = { ...(p.weightLogs || {}) };
      delete nextLogs[date];
      return { ...p, weightLogs: nextLogs };
    });
    if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    // Background delete
    syncDeleteWeightLog(date);
  };

  const renderWeightCard = () => {
    const today = getLocalISODate();
    const weightLogs = state.weightLogs || {};
    const todayWeight = weightLogs[today];
    
    const weightsAsc = Object.entries(weightLogs)
        .sort(([a], [b]) => (a < b ? -1 : 1))
        .map(([, w]) => w);
    
    const { trend, avg } = getWeightAnalysis(weightsAsc);

    return (
        <PressableCard onPress={() => setView('WEIGHT_LOG')} style={{ marginBottom: Spacing.lg }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
                <View>
                    <AppleText variant="caption" style={{ opacity: 0.6 }}>Body Weight</AppleText>
                    <View style={{ flexDirection: 'row', alignItems: 'flex-end', marginTop: 6 }}>
                        <AppleText variant="largeTitle" allowFontScaling={false}>{todayWeight ? todayWeight : (avg ? avg.toFixed(1) : 'No data yet')}</AppleText>
                        <AppleText variant="title" style={{ marginLeft: 4, marginBottom: 2, opacity: (todayWeight || avg) ? 1 : 0 }} allowFontScaling={false}>kg</AppleText>
                    </View>
                    {trend ? (
                        <AppleText variant="caption" style={{ marginTop: 6, opacity: 0.7 }}>
                            {trend.direction === 'down' ? '↓' : '↑'} {Math.abs(trend.change)} kg (7d avg)
                        </AppleText>
                    ) : (
                        <AppleText variant="caption" style={{ marginTop: 6, opacity: 0.5 }}>
                            {weightsAsc.length > 0 ? 'Building trend...' : 'Log your first weight'}
                        </AppleText>
                    )}
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                    {weightsAsc.length >= 2 && (
                        <WeightSparkline data={weightsAsc.slice(-7)} />
                    )}
                </View>
            </View>
            <TouchableOpacity 
                style={{ position: 'absolute', right: 0, top: 0, height: 44, paddingHorizontal: 16, justifyContent: 'center', alignItems: 'center' }}
                onPress={() => setView('WEIGHT_HISTORY')}
                accessibilityRole="button"
                accessibilityLabel="View history"
            >
                <AppleText variant="caption" color={Colors.primary} style={{ fontWeight: '600', opacity: 0.8, letterSpacing: 0.5 }}>HISTORY</AppleText>
            </TouchableOpacity>
        </PressableCard>
    );
  };

  const renderAddExercise = () => (
     <View style={{ flex: 1 }}>
        <View style={styles.header}>
           <TouchableOpacity onPress={() => goBack()}><AppleText variant="caption">CANCEL</AppleText></TouchableOpacity>
           <AppleText variant="title">EXERCISES</AppleText>
           <View style={{ width: 60 }} />
        </View>
        <TextInput style={{ margin: 16, padding: 12, backgroundColor: '#eee', borderRadius: Radius.md }} placeholder="Search..." value={customExName} onChangeText={setCustomExName} />
        <ScrollView style={{ flex: 1, paddingHorizontal: 16 }}>
           {/* Search canonical exercises */}
           {EXERCISES.filter(e => e.name.toLowerCase().includes(customExName.toLowerCase())).map(e => (
              <TouchableOpacity key={e.name} style={{ padding: 16, borderBottomWidth: 1, borderBottomColor: '#eee' }} onPress={() => {
                    setState(p => ({ ...p, currentDay: { ...p.currentDay, exercises: [...p.currentDay.exercises, { id: e.id, name: e.name, sets: [{ id: generateUUID(), weight: 0, reps: 0, type: 'N', completed: false }], category: e.category, restTime: 60 }] } }));
                    setView('ACTIVE');
              }}><AppleText>{e.name}</AppleText></TouchableOpacity>
           ))}
        </ScrollView>
     </View>
  );


  const saveTimer = useRef<NodeJS.Timeout | null>(null);

  // Debounced Scientific Update
  useEffect(() => {
    if (view !== 'SETTINGS') return;

    const w = parseFloat(editWeight) || 70;
    const h = parseFloat(editHeight) || 175;
    const a = parseInt(editAge) || 25;
    const customCal = parseInt(editCustomCalories, 10);
    const customProt = parseInt(editCustomProtein, 10);

    const results = calculateTargets({
        weightKg: w,
        heightCm: h,
        age: a,
        gender: editGender,
        activity: editActivity,
        goal: editGoalMode,
        customCalories: Number.isFinite(customCal) && customCal >= 1200 ? customCal : undefined,
        customProtein: Number.isFinite(customProt) && customProt >= 40 ? customProt : undefined,
    });

    const newGoals: UserGoals = {
        current_weight: w,
        target_weight: parseFloat(editTargetWeight) || w,
        age: a,
        height_cm: h,
        gender: editGender,
        activity_level: editActivity,
        goal_type: editGoalMode,
        progression_mode: editProgressionMode,
        target_protein: results.protein,
        target_calories: results.calories,
        target_carbs: results.carbs,
        target_fat: results.fat,
        bmr: results.bmr,
        tdee: results.tdee,
        is_estimated: results.isEstimated,
        custom_calories: Number.isFinite(customCal) && customCal >= 1200 ? customCal : undefined,
        custom_protein: Number.isFinite(customProt) && customProt >= 40 ? customProt : undefined,
    };

    setState(prev => ({ ...prev, userGoals: { ...(prev.userGoals || {}), ...newGoals } }));

    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      syncUserGoals({ ...(stateRef.current.userGoals || {}), ...newGoals });
      setCloudSyncStatus('saved');
    }, 1000);

    return () => { if (saveTimer.current) clearTimeout(saveTimer.current); };
  }, [editWeight, editTargetWeight, editAge, editHeight, editGender, editActivity, editGoalMode, editProgressionMode, editCustomCalories, editCustomProtein, view]);

  const renderSettings = () => (
     <ScrollView style={{ flex: 1, backgroundColor: Colors.background }} contentContainerStyle={{ padding: 20, paddingBottom: 100 }}>
        <View style={{ width: '100%', maxWidth: 640, alignSelf: 'center' }}>
        <TouchableOpacity 
          onPress={(e) => { e.stopPropagation(); goBack(); }} 
          style={{ width: 44, height: 44, marginLeft: -12, justifyContent: 'center', alignItems: 'center' }}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <AppleText variant="caption">← BACK</AppleText>
        </TouchableOpacity>
        <AppleText variant="largeTitle" style={{ marginBottom: 4, marginTop: 8 }}>Settings</AppleText>
        <AppleText variant="caption" style={{ marginBottom: 22, opacity: 0.7 }}>
          Profile, targets, progression & cloud backup
        </AppleText>

        <AppleText variant="caption" style={{ fontWeight: '800', color: Colors.textSecondary, letterSpacing: 1, marginBottom: 10 }}>
          BODY PROFILE & ACTIVITY
        </AppleText>
        <View style={{ gap: 16 }}>
            <View style={{ flexDirection: 'row', gap: 12 }}>
                <GoalControl label="WEIGHT" value={`${editWeight}kg`} onPress={() => { setGoalsModalConfig({ title: 'CURRENT WEIGHT', key: 'weight', suffix: 'kg', initial: parseFloat(editWeight)||70 }); setGoalsModalVisible(true); }} style={{ flex: 1 }} />
                <GoalControl label="TARGET" value={`${editTargetWeight}kg`} onPress={() => { setGoalsModalConfig({ title: 'TARGET WEIGHT', key: 'target', suffix: 'kg', initial: parseFloat(editTargetWeight)||70 }); setGoalsModalVisible(true); }} style={{ flex: 1 }} />
            </View>

            <View style={{ flexDirection: 'row', gap: 12 }}>
                <GoalControl label="HEIGHT" value={`${editHeight}cm`} onPress={() => { setGoalsModalConfig({ title: 'HEIGHT (CM)', key: 'height', suffix: 'cm', initial: parseFloat(editHeight)||175 }); setGoalsModalVisible(true); }} style={{ flex: 1 }} />
                <GoalControl label="AGE" value={`${editAge}`} onPress={() => { setGoalsModalConfig({ title: 'AGE', key: 'age', suffix: '', initial: parseInt(editAge)||25 }); setGoalsModalVisible(true); }} style={{ flex: 1 }} />
            </View>

            <View>
                <AppleText variant="caption" style={{ marginBottom: 8, fontWeight: '700' }}>GENDER</AppleText>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                    {['male', 'female'].map((g: any) => (
                        <TouchableOpacity key={g} onPress={() => setEditGender(g)} style={[styles.pill, { flex: 1, minWidth: 110, alignItems: 'center' }, editGender === g && styles.pillActive]}>
                            <AppleText style={[styles.pillText, editGender === g && styles.pillTextActive]}>{g.toUpperCase()}</AppleText>
                        </TouchableOpacity>
                    ))}
                </View>
            </View>

            <View>
                <AppleText variant="caption" style={{ marginBottom: 8, fontWeight: '700' }}>DAILY ACTIVITY (INCLUDES NON-GYM MOVEMENT)</AppleText>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                    {(['sedentary', 'light', 'moderate', 'active', 'extra_active'] as ActivityLevel[]).map((a) => (
                        <TouchableOpacity key={a} onPress={() => setEditActivity(a)} style={[styles.pill, { flexGrow: 1, minWidth: 96, alignItems: 'center' }, editActivity === a && styles.pillActive]}>
                            <AppleText style={[styles.pillText, editActivity === a && styles.pillTextActive]}>
                              {a === 'extra_active' ? 'EXTREME (1.9)' : a.toUpperCase()}
                            </AppleText>
                        </TouchableOpacity>
                    ))}
                </View>
                <AppleText variant="caption" style={{ marginTop: 8, opacity: 0.75, lineHeight: 18 }}>
                  {ACTIVITY_DESCRIPTIONS[editActivity].label}: {ACTIVITY_DESCRIPTIONS[editActivity].detail}
                </AppleText>
            </View>

            <View>
                <AppleText variant="caption" style={{ fontWeight: '800', color: Colors.textSecondary, letterSpacing: 1, marginTop: 8, marginBottom: 10 }}>
                  GOALS & PROGRESSION
                </AppleText>
                <AppleText variant="caption" style={{ marginBottom: 8, fontWeight: '700' }}>MODE</AppleText>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                    {['cut', 'bulk', 'recomp', 'maintain'].map((m: any) => (
                        <TouchableOpacity key={m} onPress={() => setEditGoalMode(m as any)} style={[styles.pill, { flexGrow: 1, minWidth: 74, alignItems: 'center' }, editGoalMode === m && styles.pillActive]}>
                            <AppleText style={[styles.pillText, editGoalMode === m && styles.pillTextActive]}>{m.toUpperCase()}</AppleText>
                        </TouchableOpacity>
                    ))}
                </View>
            </View>

            <View>
                <AppleText variant="caption" style={{ marginBottom: 8, fontWeight: '700' }}>PROGRESSION ENGINE</AppleText>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                    {(['beginner', 'hypertrophy', 'advanced'] as const).map((pm) => (
                        <TouchableOpacity key={pm} onPress={() => setEditProgressionMode(pm)} style={[styles.pill, { flexGrow: 1, minWidth: 96, alignItems: 'center' }, editProgressionMode === pm && styles.pillActive]}>
                            <AppleText style={[styles.pillText, editProgressionMode === pm && styles.pillTextActive]}>{pm.toUpperCase()}</AppleText>
                        </TouchableOpacity>
                    ))}
                </View>
            </View>

            <View style={{ flexDirection: 'row', gap: 12 }}>
                <GoalControl label="CUSTOM KCAL" value={editCustomCalories ? `${editCustomCalories} kcal` : 'Auto'} onPress={() => { setGoalsModalConfig({ title: 'CUSTOM CALORIES (0 = AUTO)', key: 'custom_cal', suffix: 'kcal', initial: parseInt(editCustomCalories, 10) || 0 }); setGoalsModalVisible(true); }} style={{ flex: 1 }} />
                <GoalControl label="CUSTOM PROTEIN" value={editCustomProtein ? `${editCustomProtein}g` : 'Auto'} onPress={() => { setGoalsModalConfig({ title: 'CUSTOM PROTEIN (0 = AUTO)', key: 'custom_prot', suffix: 'g', initial: parseInt(editCustomProtein, 10) || 0 }); setGoalsModalVisible(true); }} style={{ flex: 1 }} />
            </View>

            <AppleCard style={{ marginTop: 12, backgroundColor: '#EFF6FF', borderColor: '#BFDBFE', borderWidth: 1, elevation: 0, shadowOpacity: 0 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <View>
                        <AppleText variant="caption" color={Colors.primary}>EST. DAILY TARGET</AppleText>
                        <AppleText style={{ fontSize: 24, fontWeight: '900' }} allowFontScaling={false}>{state.userGoals?.target_calories} kcal</AppleText>
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                        <AppleText variant="caption" color={Colors.primary}>PROTEIN TARGET</AppleText>
                        <AppleText style={{ fontSize: 24, fontWeight: '900' }} allowFontScaling={false}>{state.userGoals?.target_protein}g</AppleText>
                    </View>
                </View>
                <AppleText variant="caption" style={{ marginTop: 8, opacity: 0.75 }}>
                  Carbs ~{state.userGoals?.target_carbs ?? '-'}g · Fat ~{state.userGoals?.target_fat ?? '-'}g · BMR ~{state.userGoals?.bmr ?? '-'} · TDEE ~{state.userGoals?.tdee ?? '-'} kcal
                </AppleText>
                <TouchableOpacity onPress={() => setShowEstimateNote((v) => !v)} style={{ marginTop: 6 }}>
                  <AppleText variant="caption" color={Colors.primary} style={{ fontWeight: '700' }}>
                    {showEstimateNote ? 'Hide estimate note ▴' : 'About estimate & 7-day calibration ▾'}
                  </AppleText>
                </TouchableOpacity>
                {showEstimateNote ? (
                  <AppleText variant="caption" style={{ marginTop: 6, opacity: 0.75, lineHeight: 17 }}>
                    {WEIGHT_CALIBRATION_DISCLAIMER}
                  </AppleText>
                ) : null}
            </AppleCard>

            <AppleCard style={{ marginTop: 8 }}>
                <TouchableOpacity
                  onPress={() => setShowTransparencyModal((v) => !v)}
                  style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
                  activeOpacity={0.75}
                >
                  <View style={{ flex: 1, marginRight: 10 }}>
                    <AppleText variant="caption" style={{ fontWeight: '800', color: Colors.error }}>
                      SAFETY, MEDICAL DISCLAIMER & HOW IT WORKS
                    </AppleText>
                    <AppleText variant="caption" style={{ opacity: 0.7, marginTop: 2 }}>
                      {showTransparencyModal
                        ? 'Tap to collapse'
                        : 'Educational aid · stop if sharp pain or dizziness · tap to read'}
                    </AppleText>
                  </View>
                  <AppleText variant="caption" color={Colors.primary} style={{ fontWeight: '700' }}>
                    {showTransparencyModal ? 'Hide ▴' : 'Read ▾'}
                  </AppleText>
                </TouchableOpacity>
                {showTransparencyModal ? (
                  <View style={{ marginTop: 12, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#E5E5EA', gap: 10 }}>
                    <AppleText variant="caption" style={{ color: Colors.error, fontWeight: '600', lineHeight: 17 }}>
                      {SAFETY_STOP_WARNING}
                    </AppleText>
                    <AppleText variant="caption" style={{ opacity: 0.8, lineHeight: 17 }}>
                      {MEDICAL_COACHING_DISCLAIMER}
                    </AppleText>
                    {TRANSPARENCY_FAQ.map((f) => (
                      <View key={f.title}>
                        <AppleText variant="caption" style={{ fontWeight: '700' }}>{f.title}</AppleText>
                        <AppleText variant="caption" style={{ opacity: 0.75, lineHeight: 16 }}>{f.body}</AppleText>
                      </View>
                    ))}
                  </View>
                ) : null}
            </AppleCard>

            <AppleText variant="caption" style={{ fontWeight: '800', color: Colors.textSecondary, letterSpacing: 1, marginTop: 8, marginBottom: 2 }}>
              CUSTOM NOTIFICATIONS & REMINDERS
            </AppleText>
            <CustomRemindersCard
              reminders={state.customReminders || []}
              onAddReminder={handleAddCustomReminder}
              onToggleReminder={handleToggleCustomReminder}
              onDeleteReminder={handleDeleteCustomReminder}
            />

            <AppleText variant="caption" style={{ fontWeight: '800', color: Colors.textSecondary, letterSpacing: 1, marginTop: 4, marginBottom: 2 }}>
              CLOUD SYNC & BACKUP
            </AppleText>
            <AppleCard style={{ marginTop: 0 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    {signedInEmail ? (
                      <CheckCircle2 size={18} color="#248A3D" />
                    ) : (
                      <CloudOff size={18} color="#8E8E93" />
                    )}
                    <AppleText style={{ fontSize: 15, fontWeight: '700', color: Colors.textPrimary }}>
                      {signedInEmail ? 'Cloud Sync Active' : 'Local Storage Only'}
                    </AppleText>
                  </View>
                  <View style={{
                    paddingHorizontal: 8,
                    paddingVertical: 3,
                    borderRadius: 10,
                    backgroundColor: signedInEmail ? 'rgba(52,199,89,0.12)' : 'rgba(142,142,147,0.12)',
                  }}>
                    <AppleText style={{ fontSize: 11, fontWeight: '700', color: signedInEmail ? '#248A3D' : '#636366' }}>
                      {signedInEmail ? 'Connected' : 'Offline'}
                    </AppleText>
                  </View>
                </View>

                <AppleText variant="caption" style={{ marginBottom: 4 }}>
                  {signedInEmail ? `Signed in as ${signedInEmail}` : 'Sign in to back up workouts, custom foods & weight history.'}
                </AppleText>
                <AppleText variant="caption" style={{ opacity: 0.65, marginBottom: 14 }}>
                  {lastSyncedAt
                    ? `Last synced at ${new Date(lastSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · ${state.history.length} sessions · ${state.routines.length} routines`
                    : `${state.history.length} workouts · ${state.routines.length} routines stored locally`}
                  {pendingSyncCount > 0 ? ` · ${pendingSyncCount} offline change${pendingSyncCount === 1 ? '' : 's'} queued` : ''}
                </AppleText>

                {!signedInEmail ? (
                  <AppleButton title="Sign In / Create Account" onPress={() => setAuthModalVisible(true)} style={{ marginBottom: 10 }} />
                ) : null}
                <AppleButton
                  title={isVerifyingSync ? 'Checking Cloud Sync...' : 'Sync & Verify Now'}
                  variant="secondary"
                  disabled={isVerifyingSync}
                  onPress={async () => {
                    setIsVerifyingSync(true);
                    setSyncVerifyResult(null);
                    const res = await verifySupabaseConnection();
                    if (res.ok && res.signedIn) {
                      const flushRes = await flushPendingSyncQueue().catch(() => ({ flushed: 0, remaining: 0 }));
                      setPendingSyncCount(flushRes.remaining);
                      await Promise.all([
                        fetchGoals(),
                        fetchWeightLogs(),
                        fetchHistory(),
                        fetchRoutines(),
                        fetchWeeklySchedule(),
                        fetchCustomReminders(),
                        fetchNutritionLogs(),
                      ]);
                      setLastSyncedAt(Date.now());
                      setCloudSyncStatus('saved');
                      setSyncVerifyResult({
                        ok: true,
                        msg: `Cloud backup verified (${res.email || 'Account'}) · Workouts, nutrition & custom foods are in sync.`,
                      });
                      setSyncToast({ type: 'ok', text: 'Cloud backup verified' });
                      setTimeout(() => setSyncToast(null), 2000);
                    } else {
                      setPendingSyncCount(await getPendingSyncCount());
                      setSyncVerifyResult({ ok: false, msg: res.message });
                    }
                    setIsVerifyingSync(false);
                  }}
                />
                {syncVerifyResult ? (
                  <View style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 8,
                    marginTop: 12,
                    padding: 12,
                    borderRadius: 12,
                    backgroundColor: syncVerifyResult.ok ? 'rgba(52,199,89,0.10)' : 'rgba(255,149,0,0.10)',
                  }}>
                    {syncVerifyResult.ok ? (
                      <CheckCircle2 size={16} color="#248A3D" />
                    ) : (
                      <AlertCircle size={16} color="#D97706" />
                    )}
                    <AppleText style={{ flex: 1, fontSize: 12, fontWeight: '600', color: syncVerifyResult.ok ? '#248A3D' : '#B45309', lineHeight: 17 }}>
                      {syncVerifyResult.msg}
                    </AppleText>
                  </View>
                ) : null}
            </AppleCard>

            <AppleCard style={{ marginTop: 12 }}>
              <AppleText style={{ fontSize: 15, fontWeight: '700', color: Colors.textPrimary, marginBottom: 4 }}>
                Data Export & Restore (JSON)
              </AppleText>
              <AppleText variant="caption" style={{ marginBottom: 12, opacity: 0.75 }}>
                Download or share a complete local copy of your workouts, routines, goals, weight history, and custom reminders.
              </AppleText>
              <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
                <AppleButton
                  title="Export JSON Backup"
                  variant="secondary"
                  style={{ flex: 1, minWidth: 140 }}
                  onPress={async () => {
                    try {
                      const foods = await loadCustomFoods().catch(() => []);
                      const jsonStr = serializeAppBackup({ state, customFoods: foods });
                      if (Platform.OS === 'web' && typeof document !== 'undefined') {
                        const blob = new Blob([jsonStr], { type: 'application/json' });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = `execution-backup-${getLocalISODate()}.json`;
                        document.body.appendChild(a);
                        a.click();
                        a.remove();
                        URL.revokeObjectURL(url);
                      } else {
                        await Share.share({
                          message: jsonStr,
                          title: `Execution Backup (${getLocalISODate()})`,
                        });
                      }
                      setSyncToast({ type: 'ok', text: 'Backup exported' });
                      setTimeout(() => setSyncToast(null), 2000);
                    } catch {
                      setSyncToast({ type: 'error', text: 'Could not export backup' });
                      setTimeout(() => setSyncToast(null), 2500);
                    }
                  }}
                />
                <AppleButton
                  title="Restore from JSON"
                  variant="secondary"
                  style={{ flex: 1, minWidth: 140 }}
                  onPress={() => {
                    setRestoreJsonText('');
                    setRestoreError('');
                    setRestoreModalVisible(true);
                  }}
                />
              </View>
            </AppleCard>
        </View>

        <AppleButton title={signedInEmail ? "LOG OUT" : "RESET TO ONBOARDING"} variant="secondary" onPress={() => { supabase.auth.signOut(); invalidateUserCache(); setSignedInEmail(null); setState(INITIAL_STATE); replace('ONBOARDING'); }} style={{ marginTop: 32 }} />
        </View>
     </ScrollView>
  );

  const GoalControl = ({ label, value, onPress, style }: any) => (
    <TouchableOpacity onPress={onPress} style={[{ backgroundColor: Colors.card, padding: 16, borderRadius: Radius.md }, style]}>
        <AppleText variant="caption" style={{ marginBottom: 4, fontWeight: '700' }} color={Colors.textSecondary}>{label}</AppleText>
        <AppleText style={{ fontSize: 18, fontWeight: '800' }}>{value}</AppleText>
    </TouchableOpacity>
  );

  const renderHistoryDetail = () => {
     const h = state.history.find(h => h.id === selectedHistoryId);
     if (!h) return null;
     return (
        <ScrollView style={{ flex: 1, backgroundColor: Colors.background }} contentContainerStyle={{ padding: 20, paddingBottom: 100 }}>
           <TouchableOpacity 
             onPress={(e) => { e.stopPropagation(); goBack(); }} 
             style={{ width: 44, height: 44, marginLeft: -12, justifyContent: 'center', alignItems: 'center' }}
             hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
             accessibilityRole="button"
             accessibilityLabel="Go back"
           >
             <AppleText variant="caption">BACK</AppleText>
           </TouchableOpacity>
           <AppleText variant="largeTitle" style={{ marginTop: 8 }}>{h.name}</AppleText>
           <AppleText variant="caption" style={{ marginBottom: 20 }}>{new Date(h.date).toDateString()}</AppleText>

           <AppleButton 
              title="EXPORT TO PDF" 
              variant="secondary" 
              onPress={() => generateWorkoutReport(state, h.id)}
              style={{ marginBottom: 32 }}
           />

           {h.exercises.map((ex, i) => (
              <AppleCard key={i} style={{ marginBottom: 12, ...Shadows.sm }}>
                 <AppleText variant="title">{ex.name}</AppleText>
                 {ex.sets.map((s, si) => <AppleText key={si} variant="caption">{s.weight}kg x {s.reps}</AppleText>)}
              </AppleCard>
           ))}
        </ScrollView>
     );
  };

  const renderOnboarding = () => {
    const completeOnboarding = () => {
      const weightKg = parseFloat(obWeight);
      const heightCm = parseFloat(obHeight);
      const ageNum = parseInt(obAge, 10);
      if (!Number.isFinite(weightKg) || weightKg < 30 || weightKg > 250) {
        setObError('Please enter your current body weight (30–250 kg).');
        return;
      }
      if (!Number.isFinite(heightCm) || heightCm < 120 || heightCm > 230) {
        setObError('Please enter your height (120–230 cm).');
        return;
      }
      if (!Number.isFinite(ageNum) || ageNum < 13 || ageNum > 90) {
        setObError('Please enter your age (13–90 years).');
        return;
      }
      setObError(null);

      const parsedTarget = parseFloat(obTargetWeight);
      const targetKg = Number.isFinite(parsedTarget) && parsedTarget >= 30 && parsedTarget <= 250 ? parsedTarget : weightKg;
      const goalMode = obGoal || 'recomp';
      const results = calculateTargets({
        weightKg,
        heightCm,
        age: ageNum,
        gender: obGender,
        activity: obActivity,
        goal: goalMode,
      });
      const initialGoals: UserGoals = {
        current_weight: weightKg,
        target_weight: targetKg,
        age: ageNum,
        height_cm: heightCm,
        gender: obGender,
        activity_level: obActivity,
        goal_type: goalMode,
        target_protein: results.protein,
        target_calories: results.calories,
        target_carbs: results.carbs,
        target_fat: results.fat,
        bmr: results.bmr,
        tdee: results.tdee,
        progression_mode: obExperience,
        is_estimated: true,
      };
      const today = getLocalISODate();
      setState(prev => ({
        ...prev,
        userGoals: initialGoals,
        weightLogs: { ...(prev.weightLogs || {}), [today]: weightKg },
      }));
      lastGoodGoalsRef.current = initialGoals;
      syncWeightLog(today, weightKg, initialGoals);
      replace('HOME');
    };

    return (
      <ScrollView style={{ flex: 1, backgroundColor: Colors.background }} contentContainerStyle={[styles.centerView, { paddingVertical: 40 }]}>
        <AppleText style={{ fontSize: 32, fontWeight: '800', marginBottom: 8 }}>EXECUTION</AppleText>
        <AppleText variant="caption" style={{ marginBottom: 24, textAlign: 'center' }}>
          Enter your details so workout progression and estimated nutrition targets fit your experience and body stats.
        </AppleText>

        {obError ? (
          <View style={{ width: '100%', backgroundColor: 'rgba(255,59,48,0.12)', padding: 12, borderRadius: 12, marginBottom: 16 }}>
            <AppleText style={{ color: Colors.error, fontSize: 13, fontWeight: '600' }}>{obError}</AppleText>
          </View>
        ) : null}

        <View style={{ width: '100%', maxWidth: 520, alignSelf: 'center', gap: 16 }}>
          <View>
            <AppleText variant="caption" style={{ marginBottom: 8, fontWeight: '700' }}>TRAINING EXPERIENCE</AppleText>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {(['beginner', 'hypertrophy', 'advanced'] as const).map((m) => (
                <TouchableOpacity
                  key={m}
                  onPress={() => setObExperience(m)}
                  style={[styles.pill, { flexGrow: 1, minWidth: 96, alignItems: 'center' }, obExperience === m && styles.pillActive]}
                >
                  <AppleText style={[styles.pillText, obExperience === m && styles.pillTextActive]}>{m.toUpperCase()}</AppleText>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          <View>
            <AppleText variant="caption" style={{ marginBottom: 8, fontWeight: '700' }}>FITNESS GOAL</AppleText>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {(['cut', 'bulk', 'recomp', 'maintain'] as const).map((g) => (
                <TouchableOpacity
                  key={g}
                  onPress={() => setObGoal(g)}
                  style={[styles.pill, { flexGrow: 1, minWidth: 74, alignItems: 'center' }, obGoal === g && styles.pillActive]}
                >
                  <AppleText style={[styles.pillText, obGoal === g && styles.pillTextActive]}>{g.toUpperCase()}</AppleText>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <AppleText variant="caption" style={{ marginBottom: 4, fontWeight: '700' }}>WEIGHT (KG)</AppleText>
              <TextInput
                style={styles.textInputBox}
                placeholder="e.g. 72"
                keyboardType="decimal-pad"
                value={obWeight}
                onChangeText={setObWeight}
              />
            </View>
            <View style={{ flex: 1 }}>
              <AppleText variant="caption" style={{ marginBottom: 4, fontWeight: '700' }}>TARGET (KG)</AppleText>
              <TextInput
                style={styles.textInputBox}
                placeholder="Optional"
                keyboardType="decimal-pad"
                value={obTargetWeight}
                onChangeText={setObTargetWeight}
              />
            </View>
          </View>

          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <AppleText variant="caption" style={{ marginBottom: 4, fontWeight: '700' }}>HEIGHT (CM)</AppleText>
              <TextInput
                style={styles.textInputBox}
                placeholder="e.g. 175"
                keyboardType="numeric"
                value={obHeight}
                onChangeText={setObHeight}
              />
            </View>
            <View style={{ flex: 1 }}>
              <AppleText variant="caption" style={{ marginBottom: 4, fontWeight: '700' }}>AGE</AppleText>
              <TextInput
                style={styles.textInputBox}
                placeholder="e.g. 22"
                keyboardType="numeric"
                value={obAge}
                onChangeText={setObAge}
              />
            </View>
          </View>

          <View>
            <AppleText variant="caption" style={{ marginBottom: 8, fontWeight: '700' }}>GENDER</AppleText>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {(['male', 'female'] as const).map((g) => (
                <TouchableOpacity
                  key={g}
                  onPress={() => setObGender(g)}
                  style={[styles.pill, { flex: 1, alignItems: 'center' }, obGender === g && styles.pillActive]}
                >
                  <AppleText style={[styles.pillText, obGender === g && styles.pillTextActive]}>{g.toUpperCase()}</AppleText>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          <View>
            <AppleText variant="caption" style={{ marginBottom: 8, fontWeight: '700' }}>DAILY ACTIVITY (BEYOND GYM ALONE)</AppleText>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {(['sedentary', 'light', 'moderate', 'active', 'extra_active'] as ActivityLevel[]).map((a) => (
                <TouchableOpacity
                  key={a}
                  onPress={() => setObActivity(a)}
                  style={[styles.pill, obActivity === a && styles.pillActive]}
                >
                  <AppleText style={[styles.pillText, obActivity === a && styles.pillTextActive]}>
                    {a === 'extra_active' ? 'EXTREME (1.9)' : a.toUpperCase()}
                  </AppleText>
                </TouchableOpacity>
              ))}
            </View>
            <AppleText variant="caption" style={{ marginTop: 6, opacity: 0.75 }}>
              {ACTIVITY_DESCRIPTIONS[obActivity].detail}
            </AppleText>
          </View>

          <AppleButton title="START" onPress={completeOnboarding} style={{ width: '100%', marginTop: 12 }} />
          <AppleButton
            title="SIGN IN WITH EXISTING ACCOUNT"
            variant="secondary"
            onPress={() => setAuthModalVisible(true)}
            style={{ width: '100%' }}
          />
        </View>
      </ScrollView>
    );
  };

  useEffect(() => {
    if (view === 'SETTINGS' && state.userGoals) {
      setEditWeight(state.userGoals.current_weight?.toString() || '');
      setEditTargetWeight(state.userGoals.target_weight?.toString() || '');
    }
  }, [view, state.userGoals]);

  const containerStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ 
       translateY: withTiming(view === 'SETUP' || view === 'SETTINGS' ? (1 - progress.value) * 10 : 0, { duration: 250 }) 
    }]
  }));

  const handleAddCustomReminder = async (
    input: Omit<CustomReminder, 'id' | 'createdAt'>
  ): Promise<boolean> => {
    const newItem: CustomReminder = {
      ...input,
      id: generateUUID(),
      createdAt: Date.now(),
    };
    const permitted = input.enabled ? await requestWorkoutReminderPermission() : true;
    setState((prev) => ({
      ...prev,
      customReminders: [newItem, ...(prev.customReminders || [])],
    }));
    return permitted;
  };

  const handleToggleCustomReminder = async (id: string, enabled: boolean): Promise<boolean> => {
    const permitted = enabled ? await requestWorkoutReminderPermission() : true;
    setState((prev) => ({
      ...prev,
      customReminders: (prev.customReminders || []).map((r) =>
        r.id === id ? { ...r, enabled } : r
      ),
    }));
    return permitted;
  };

  const handleDeleteCustomReminder = (id: string) => {
    setState((prev) => ({
      ...prev,
      customReminders: (prev.customReminders || []).filter((r) => r.id !== id),
    }));
  };

  const handleExecuteVoiceIntent = async (
    intent: ParsedVoiceIntent
  ): Promise<VoiceExecutionResult> => {
    const today = getLocalISODate();

    switch (intent.kind) {
      case 'add_reminder': {
        const createdId = generateUUID();
        const item: CustomReminder = {
          ...intent.reminder,
          id: createdId,
          createdAt: Date.now(),
        };
        const permitted = await requestWorkoutReminderPermission();
        setState((prev) => ({
          ...prev,
          customReminders: [item, ...(prev.customReminders || [])],
        }));
        const timeStr = formatReminderTime12h(item.hour, item.minute);
        const permNote =
          Platform.OS !== 'web' && !permitted
            ? ' (allow notification permission in device settings so it rings on time)'
            : '';
        return {
          ok: true,
          message: `Reminder set: "${item.title}" (${item.repeatType} at ${timeStr})${permNote}.`,
          undoLabel: 'Undo',
          onUndo: () => handleDeleteCustomReminder(createdId),
        };
      }

      case 'log_food': {
        const totalMacros = intent.directMacros
          ? {
              calories: intent.directMacros.calories,
              protein: intent.directMacros.protein,
              carbs: intent.directMacros.carbs || 0,
              fat: intent.directMacros.fat || 0,
            }
          : intent.items.reduce(
              (acc, i) => addNutritionTotals(acc, i.totals),
              { calories: 0, protein: 0, carbs: 0, fat: 0 }
            );

        const itemsSummary = intent.directMacros
          ? intent.directMacros.label
          : intent.items
              .map((i) => `${i.quantity}${i.unit === 'g' || i.unit === 'ml' ? i.unit : ` ${i.unit}`} ${i.food.name}`)
              .join(', ');

        const prevDay = stateRef.current.nutritionLogs?.[today] || {
          protein: 0,
          calories: 0,
          carbs: 0,
          fat: 0,
          whey_taken: false,
          eggs_count: 0,
        };
        const eggsDelta = intent.items.reduce(
          (acc, i) => (i.food.name.toLowerCase().includes('egg') && !i.food.name.toLowerCase().includes('white') ? acc + i.quantity : acc),
          0
        );

        markLocalNutritionMutation(today);
        const { entry } = await addMealEntryRecord(today, totalMacros, itemsSummary, Math.round(eggsDelta));
        const latestPrevDay = stateRef.current.nutritionLogs?.[today] || prevDay;
        const finalDay = {
          ...latestPrevDay,
          protein: Math.round(((latestPrevDay.protein || 0) + totalMacros.protein) * 10) / 10,
          calories: Math.round((latestPrevDay.calories || 0) + totalMacros.calories),
          carbs: Math.round(((latestPrevDay.carbs || 0) + totalMacros.carbs) * 10) / 10,
          fat: Math.round(((latestPrevDay.fat || 0) + totalMacros.fat) * 10) / 10,
          eggs_count: Math.round((latestPrevDay.eggs_count || 0) + eggsDelta),
          whey_taken:
            latestPrevDay.whey_taken || itemsSummary.toLowerCase().includes('whey'),
        };
        setState((prev) => ({
          ...prev,
          nutritionLogs: { ...(prev.nutritionLogs || {}), [today]: finalDay },
        }));
        syncNutritionLog(today, finalDay);

        return {
          ok: true,
          message: `Logged ${itemsSummary} (+${Math.round(totalMacros.calories)} kcal, +${Math.round(totalMacros.protein)}g protein).`,
          undoLabel: 'Undo',
          onUndo: async () => {
            markLocalNutritionMutation(today);
            const list = await loadMealEntriesForDate(today);
            await deleteMealEntryRecord(today, entry.id, list);
            setState((prev) => ({
              ...prev,
              nutritionLogs: { ...(prev.nutritionLogs || {}), [today]: latestPrevDay },
            }));
            syncNutritionLog(today, latestPrevDay);
          },
        };
      }

      case 'log_set': {
        const exercises = stateRef.current.currentDay?.exercises || [];
        if (exercises.length === 0) {
          return { ok: false, message: 'Start a workout first so I can log your set.' };
        }
        const hint = (intent.exerciseHint || '').toLowerCase();
        const targetEx =
          (hint ? exercises.find((e) => e.name.toLowerCase().includes(hint)) : undefined) ||
          exercises.find((e) => e.sets.some((s) => !s.completed)) ||
          exercises[0];
        const targetSet = targetEx.sets.find((s) => !s.completed) || targetEx.sets[targetEx.sets.length - 1];
        if (!targetSet) {
          return { ok: false, message: `No sets available on ${targetEx.name}.` };
        }
        const prevSnapshot = { ...targetSet };
        const patch: Partial<WorkoutSet> = {
          ...(typeof intent.weight === 'number' ? { weight: intent.weight } : {}),
          ...(typeof intent.reps === 'number' ? { reps: intent.reps } : {}),
        };
        updateSet(targetEx.id, targetSet.id, patch);
        if (intent.complete && !targetSet.completed) {
          completeSet(targetEx.id, targetSet.id);
        }
        return {
          ok: true,
          message: `${targetEx.name}: logged ${patch.weight ?? targetSet.weight}kg × ${patch.reps ?? targetSet.reps} reps.`,
          undoLabel: 'Undo',
          onUndo: () => updateSet(targetEx.id, targetSet.id, prevSnapshot),
        };
      }

      case 'complete_set': {
        const exercises = stateRef.current.currentDay?.exercises || [];
        if (exercises.length === 0) {
          return { ok: false, message: 'No active workout open right now.' };
        }
        const targetEx = exercises.find((e) => e.sets.some((s) => !s.completed));
        const nextSet = targetEx?.sets.find((s) => !s.completed);
        if (!targetEx || !nextSet) {
          return { ok: false, message: 'All current sets are already marked complete.' };
        }
        completeSet(targetEx.id, nextSet.id);
        return {
          ok: true,
          message: `Completed set on ${targetEx.name}. Rest timer started.`,
          undoLabel: 'Undo',
          onUndo: () => completeSet(targetEx.id, nextSet.id),
        };
      }

      case 'set_rir': {
        const exercises = stateRef.current.currentDay?.exercises || [];
        const withCompleted = [...exercises]
          .reverse()
          .find((e) => e.sets.some((s) => s.completed && s.type !== 'W'));
        const lastCompleted = withCompleted
          ? [...withCompleted.sets].reverse().find((s) => s.completed && s.type !== 'W')
          : undefined;
        if (!withCompleted || !lastCompleted) {
          return { ok: false, message: 'Complete a working set first before logging RIR.' };
        }
        const prevRir = lastCompleted.rir;
        updateSet(withCompleted.id, lastCompleted.id, {
          rir: intent.rir,
          rpe: 10 - intent.rir,
        });
        return {
          ok: true,
          message: `Set RIR ${intent.rir === 4 ? '4+' : intent.rir} on ${withCompleted.name}.`,
          undoLabel: 'Undo',
          onUndo: () => updateSet(withCompleted.id, lastCompleted.id, { rir: prevRir }),
        };
      }

      case 'rest_timer': {
        if (!restTimer.active) {
          return { ok: false, message: 'Rest timer is not currently running.' };
        }
        if (intent.action === 'skip') {
          handleDismissTimer();
          return { ok: true, message: 'Rest timer skipped.' };
        }
        if (intent.action === 'add_time') {
          const added = intent.seconds || 15;
          setRestTimer((t) => {
            const nextSecs = t.seconds + added;
            scheduleRestTimerAlert(nextSecs, t.exerciseName);
            return { ...t, seconds: nextSecs };
          });
          return { ok: true, message: `Added ${added}s to rest timer.` };
        }
        handleDismissTimer();
        return { ok: true, message: 'Rest timer stopped.' };
      }

      case 'log_weight': {
        logWeight(intent.weightKg);
        return {
          ok: true,
          message: `Logged today's bodyweight as ${intent.weightKg} kg.`,
        };
      }

      case 'mark_rest_day': {
        const prevFlag = Boolean(stateRef.current.restDays?.[today]);
        setState((prev) => ({
          ...prev,
          restDays: { ...(prev.restDays || {}), [today]: true },
        }));
        return {
          ok: true,
          message: 'Marked today as a planned Rest & Recovery Day.',
          undoLabel: 'Undo',
          onUndo: () =>
            setState((prev) => ({
              ...prev,
              restDays: { ...(prev.restDays || {}), [today]: prevFlag },
            })),
        };
      }

      case 'ask_next_workout': {
        const sug = suggestNextWorkout({
          routines: stateRef.current.routines,
          history: stateRef.current.history,
          restDays: stateRef.current.restDays,
          weeklySchedule: stateRef.current.weeklySchedule,
        });
        return {
          ok: true,
          message: `${sug.headline}: ${sug.reasonSummary}`,
        };
      }

      case 'start_workout': {
        const routines = stateRef.current.routines || [];
        let chosen: Routine | undefined;
        if (intent.routineHint) {
          const h = intent.routineHint.toLowerCase();
          chosen = routines.find((r) => r.name.toLowerCase().includes(h));
        }
        if (!chosen) {
          const sug = suggestNextWorkout({
            routines,
            history: stateRef.current.history,
            restDays: stateRef.current.restDays,
            weeklySchedule: stateRef.current.weeklySchedule,
          });
          chosen = sug.recommendedRoutine || routines[0];
        }
        if (!chosen) {
          return {
            ok: false,
            message: 'No saved routines yet. Create a routine first in Plan.',
          };
        }
        setVoiceVisible(false);
        setPendingStart({ name: chosen.name, routine: chosen });
        setShowFatigueModal(true);
        return {
          ok: true,
          message: `Ready to start ${chosen.name} — complete the quick check-in.`,
        };
      }

      case 'navigate': {
        setVoiceVisible(false);
        if (intent.screen === 'CHARTS') setView('PROGRESS_CHART');
        else if (intent.screen === 'SETTINGS') setView('SETTINGS');
        else if (intent.screen === 'WEIGHT_LOG') setView('WEIGHT_LOG');
        else {
          setView('HOME');
          setCurrentTab(intent.screen);
        }
        return { ok: true, message: intent.summary };
      }

      case 'unknown':
      default:
        return { ok: false, message: intent.summary };
    }
  };

  if (loading) return null;

  const status = getGoalsStatus(state.userGoals, isLoadingGoals, goalsError);

  return (
    <ErrorBoundary>
      <KeyboardAvoidingView 
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'} 
        style={{ flex: 1 }}
      >
        <Animated.View style={[styles.container, containerStyle]}>
          {view === 'HOME' && currentTab === 'WORKOUT' && renderHome(navHeight)}
          {view === 'HOME' && currentTab === 'NUTRITION' && (
             <NutritionScreen 
                goals={status === 'loading' && lastGoodGoalsRef.current ? lastGoodGoalsRef.current : state.userGoals}
                goalsStatus={status}
                onSetupProfile={() => setView('SETTINGS')}
                onRetry={fetchGoals}
                isUpdating={isLoadingGoals && !!lastGoodGoalsRef.current}
                localLogs={state.nutritionLogs || {}}
                onUpdateLocalLog={(date, log) => setState(prev => ({ ...prev, nutritionLogs: { ...prev.nutritionLogs, [date]: log } }))}
                onShowRecipe={() => setView('RECIPE')}
                onShowHistory={() => setView('NUTRITION_HISTORY')}
             />
          )}
          {view === 'HOME' && currentTab === 'HISTORY' && renderHistoryTab(navHeight)}
          {view === 'HOME' && currentTab === 'PLAN' && (
             <RecompPlanScreen
               userGoals={state.userGoals}
               weightLogs={state.weightLogs}
               routines={state.routines}
               historyCount={state.history.length}
               onCreateRoutine={() => {
                 setEditingRoutineId(null);
                 setRoutineName('');
                 setEditingRoutineExercises([]);
                 setView('ROUTINE_BUILDER');
               }}
               onManageRoutines={() => setView('ROUTINES_LIST')}
               onSetupProfile={() => setView('SETTINGS')}
              weeklySchedule={state.weeklySchedule}
              onUpdateWeeklySchedule={(weeklySchedule) => {
                const normalized = normalizeWeeklySchedule(weeklySchedule);
                setState((prev) => ({ ...prev, weeklySchedule: normalized }));
                syncWeeklySchedule(normalized);
              }}
              workoutReminders={state.workoutReminders}
              onUpdateWorkoutReminders={async (workoutReminders) => {
                if (workoutReminders.enabled) {
                  const permitted = await requestWorkoutReminderPermission();
                  if (!permitted) return false;
                }
                setState((prev) => ({ ...prev, workoutReminders }));
                return true;
              }}
              customReminders={state.customReminders || []}
              onAddCustomReminder={handleAddCustomReminder}
              onToggleCustomReminder={handleToggleCustomReminder}
              onDeleteCustomReminder={handleDeleteCustomReminder}
             />
          )}

          {view === 'ACTIVE' && renderActiveWorkout()}
          {view === 'ROUTINE_BUILDER' && (
             <RoutineBuilder 
                routineName={routineName}
                setRoutineName={setRoutineName}
                initialSelected={editingRoutineExercises}
                isEditing={!!editingRoutineId}
                onSave={(selected: string[]) => {
                  const targetId = editingRoutineId || generateUUID();
                  const nextRoutine = { id: targetId, name: routineName.trim(), plannedExercises: selected };
                  setState(p => ({
                    ...p,
                    routines: editingRoutineId
                      ? p.routines.map(r => (r.id === editingRoutineId ? nextRoutine : r))
                      : [...p.routines, nextRoutine],
                  }));
                  syncRoutine(nextRoutine);
                  setRoutineName('');
                  setEditingRoutineId(null);
                  setEditingRoutineExercises([]);
                  goBack();
                }}
                onCancel={() => {
                  setRoutineName('');
                  setEditingRoutineId(null);
                  setEditingRoutineExercises([]);
                  goBack();
                }}
             />
          )}
          {view === 'HISTORY_DETAIL' && renderHistoryDetail()}
          {view === 'ONBOARDING' && renderOnboarding()}
          {view === 'SETTINGS' && renderSettings()}
          {view === 'WEIGHT_HISTORY' && (
            <WeightHistoryModal 
              visible={true}
              logs={state.weightLogs || {}}
              onClose={() => goBack()}
              onDelete={deleteWeightLog}
            />
          )}
          {view === 'RECIPE' && (
            <InductionRecipeScreen onBack={goBack} />
          )}
          {view === 'NUTRITION_HISTORY' && (
            <NutritionHistoryScreen 
              localLogs={state.nutritionLogs || {}} 
              onBack={goBack} 
            />
          )}
          {view === 'ROUTINES_LIST' && (
            <RoutinesScreen
              routines={state.routines}
              onBack={goBack}
              onSelect={(r) => {
                 setPendingStart({ name: r.name, routine: r });
                 setShowFatigueModal(true);
              }}
              onEdit={(r) => {
                setEditingRoutineId(r.id);
                setRoutineName(r.name);
                setEditingRoutineExercises(r.plannedExercises || []);
                setView('ROUTINE_BUILDER');
              }}
              onDelete={(id) => {
                const nextSchedule = removeRoutineFromWeeklySchedule(stateRef.current.weeklySchedule, id);
                setState(p => ({
                  ...p,
                  routines: p.routines.filter(x => x.id !== id),
                  ...(nextSchedule ? { weeklySchedule: nextSchedule } : {}),
                }));
                if (nextSchedule) syncWeeklySchedule(nextSchedule);
                syncDeleteRoutine(id);
              }}
              onReorder={(nextRoutines) => {
                setState(p => ({ ...p, routines: nextRoutines }));
                nextRoutines.forEach(r => syncRoutine(r));
              }}
              onCreateNew={() => {
                setEditingRoutineId(null);
                setRoutineName('');
                setEditingRoutineExercises([]);
                setView('ROUTINE_BUILDER');
              }}
            />
          )}
          {view === 'START_WORKOUT' && (
             <StartWorkoutScreen
               routines={state.routines}
               onBack={goBack}
               onStart={(name, routine) => {
                  setPendingStart({ name, routine });
                  setShowFatigueModal(true);
               }}
             />
          )}
          {view === 'WORKOUT_SUMMARY' && completedSession && (
             <WorkoutSummaryScreen
                session={completedSession}
                personalBests={state.baselinePersonalBests ?? state.personalBests}
                userBodyweightKg={state.userGoals?.current_weight}
                onSave={handleSaveCompletedSession}
                onClose={handleDiscardCompletedSession}
             />
          )}
          {view === 'PROGRESS_CHART' && (
             <ProgressChartScreen
                history={state.history}
                onBack={goBack}
             />
          )}
          {view === 'WEIGHT_LOG' && (
             <WeightLogScreen
                weightLogs={state.weightLogs || {}}
                userGoals={state.userGoals}
                nutritionLogs={state.nutritionLogs}
                onApplyCalibratedCalories={(nextCal) => {
                  setEditCustomCalories(String(nextCal));
                  setState((p) => {
                    const prevGoals = p.userGoals || ({} as UserGoals);
                    const updated = calculateTargets({
                      weightKg: prevGoals.current_weight || 70,
                      heightCm: prevGoals.height_cm || 175,
                      age: prevGoals.age || 25,
                      gender: prevGoals.gender || 'male',
                      activity: prevGoals.activity_level || 'moderate',
                      goal: prevGoals.goal_type || 'recomp',
                      activityMultiplier: prevGoals.activity_multiplier,
                      customCalories: nextCal,
                      customProtein: prevGoals.custom_protein,
                    });
                    const merged: UserGoals = {
                      ...prevGoals,
                      target_calories: updated.calories,
                      target_protein: updated.protein,
                      target_carbs: updated.carbs,
                      target_fat: updated.fat,
                      custom_calories: nextCal,
                    };
                    syncUserGoals(merged);
                    return { ...p, userGoals: merged };
                  });
                }}
                onBack={goBack}
                onLogWeight={(date, kg) => {
                   const nextLogs = { ...(stateRef.current.weightLogs || {}), [date]: kg };
                   const weightsAsc = Object.entries(nextLogs)
                     .sort(([a], [b]) => (a < b ? -1 : 1))
                     .map(([, w]) => w);
                   const prevGoals = stateRef.current.userGoals;
                   const nextGoals = calculateTargetsWithHistory(prevGoals || {}, weightsAsc);
                   const weightChanged = shouldPersistTargets(prevGoals?.effective_weight, nextGoals.effective_weight!);

                   setState(p => ({
                      ...p,
                      weightLogs: { ...(p.weightLogs || {}), [date]: kg },
                      ...(weightChanged ? { userGoals: { ...(p.userGoals || {}), ...nextGoals } } : {}),
                   }));
                   syncWeightLog(date, kg, weightChanged ? nextGoals : undefined);
                }}
             />
          )}
        </Animated.View>
      </KeyboardAvoidingView>
      <Animated.View 
         style={{ 
            position: 'absolute', 
            bottom: 0, 
            left: 0, 
            right: 0, 
            opacity: view === 'HOME' ? 1 : 0,
            pointerEvents: view === 'HOME' ? 'auto' : 'none'
         }}
      >
         <BottomNav activeTab={currentTab} onTabChange={setCurrentTab} />
      </Animated.View>
      {showFatigueModal ? (
        <FatigueInputModal
          visible={showFatigueModal}
          onClose={() => setShowFatigueModal(false)}
          onSubmit={(fatigue, sleep, symptomAlert) => {
            if (!pendingStart) return;
            const { name, routine } = pendingStart;
            if (routine) {
              const cloned = routine.plannedExercises.map((exName, idx) => {
                const exInfo = EXERCISES.find(e => e.name === exName || e.id === exName);
                return {
                  id: exInfo?.id || resolveId(exName),
                  name: exInfo?.name || exName,
                  sets: [{ id: generateUUID(), weight: 0, reps: 0, completed: false, type: 'N' as const }],
                  restTime: exInfo?.restTime || 90,
                  order: idx,
                };
              });
              setState(p => ({
                ...p,
                baselinePersonalBests: snapshotPersonalBests(p.personalBests),
                currentDay: {
                  id: generateUUID(),
                  name,
                  date: Date.now(),
                  exercises: cloned,
                  startTime: Date.now(),
                  endTime: null,
                  fatigue,
                  sleepHours: sleep,
                  symptomAlert: !!symptomAlert,
                  notes: undefined,
                }
              }));
            } else {
              setState(p => ({
                ...p,
                baselinePersonalBests: snapshotPersonalBests(p.personalBests),
                currentDay: {
                  id: generateUUID(),
                  name,
                  date: Date.now(),
                  exercises: [],
                  startTime: Date.now(),
                  endTime: null,
                  fatigue,
                  sleepHours: sleep,
                  symptomAlert: !!symptomAlert,
                  notes: undefined,
                }
              }));
            }
            setShowFatigueModal(false);
            setPendingStart(null);
            setView('ACTIVE');
          }}
        />
      ) : null}
      {showExerciseSearch ? (
        <ExerciseSearchModal
          visible={showExerciseSearch}
          onClose={() => setShowExerciseSearch(false)}
          excludeIds={state.currentDay.exercises.map(e => e.id)}
          onSelect={(ex) => {
            setState(p => ({
              ...p,
              baselinePersonalBests: p.baselinePersonalBests ?? snapshotPersonalBests(p.personalBests),
              currentDay: {
                ...p.currentDay,
                exercises: [
                  ...p.currentDay.exercises,
                  {
                    id: ex.id,
                    name: ex.name,
                    sets: [{ id: generateUUID(), weight: 0, reps: 0, type: 'N', completed: false }],
                    restTime: ex.defaultRestTime || ex.restTime || 90,
                  }
                ]
              }
            }));
          }}
        />
      ) : null}
      {/* REST TIMER OVERLAY — replaces the old RestTimer component */}
      <RestTimerOverlay
        active={restTimer.active}
        totalSeconds={restTimer.seconds}
        exerciseName={restTimer.exerciseName}
        onDismiss={handleDismissTimer}
      />
      {/* CONFETTI */}
      <ConfettiAnimation active={showConfetti} />

      <Modal
        visible={restoreModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setRestoreModalVisible(false)}
      >
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', alignItems: 'center', padding: 20 }}>
          <View style={{ width: '100%', maxWidth: 440, backgroundColor: '#FFF', borderRadius: 20, padding: 18 }}>
            <AppleText style={{ fontSize: 18, fontWeight: '800', marginBottom: 6 }}>Restore from JSON Backup</AppleText>
            <AppleText variant="caption" style={{ opacity: 0.75, marginBottom: 10 }}>
              Paste the contents of a previously exported Execution `.json` backup below.
            </AppleText>
            <TextInput
              style={{
                backgroundColor: '#F2F2F7',
                borderRadius: 12,
                padding: 12,
                height: 150,
                textAlignVertical: 'top',
                fontSize: 12,
                color: Colors.textPrimary,
              }}
              multiline
              placeholder='{"schemaVersion":1,"app":"Execution","state":{...}}'
              placeholderTextColor="#AEAEB2"
              value={restoreJsonText}
              onChangeText={setRestoreJsonText}
            />
            {restoreError ? (
              <AppleText style={{ color: '#D93025', fontSize: 12, fontWeight: '600', marginTop: 8 }}>
                {restoreError}
              </AppleText>
            ) : null}
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
              <AppleButton
                title="Cancel"
                variant="secondary"
                style={{ flex: 1 }}
                onPress={() => setRestoreModalVisible(false)}
              />
              <AppleButton
                title="Restore Data"
                style={{ flex: 1 }}
                onPress={async () => {
                  const res = parseAndValidateBackup(restoreJsonText);
                  if (!res.valid) {
                    setRestoreError(res.error);
                    return;
                  }
                  const restored = res.payload.state;
                  setState((prev) => {
                    const nextHistory = restored.history ?? prev.history;
                    return {
                      ...prev,
                      ...restored,
                      personalBests: recalculatePBsFromHistory(nextHistory),
                    };
                  });
                  if (res.payload.customFoods && res.payload.customFoods.length > 0) {
                    await AsyncStorage.setItem('@execution_custom_foods_v1', JSON.stringify(res.payload.customFoods)).catch(() => {});
                  }
                  setRestoreModalVisible(false);
                  setSyncToast({ type: 'ok', text: 'Backup restored cleanly' });
                  setTimeout(() => setSyncToast(null), 2200);
                }}
              />
            </View>
          </View>
        </View>
      </Modal>

      {view !== 'ONBOARDING' && (
        <VoiceAssistantOverlay
          visible={voiceVisible}
          onOpen={() => setVoiceVisible(true)}
          onClose={() => setVoiceVisible(false)}
          customFoods={voiceCustomFoods}
          bottomOffset={view === 'HOME' ? navHeight + 14 : 24}
          showFloatingButton={view === 'HOME'}
          onExecuteIntent={handleExecuteVoiceIntent}
        />
      )}

      <QuickInputModal
        visible={goalsModalVisible}
        title={goalsModalConfig.title}
        initialValue={goalsModalConfig.initial}
        suffix={goalsModalConfig.suffix}
        max={goalsModalConfig.key === 'custom_cal' ? 6000 : 500}
        onClose={() => setGoalsModalVisible(false)}
        onSubmit={(val: number | string) => {
            const num = typeof val === 'number' ? val : parseFloat(val);
            if (goalsModalConfig.key === 'log_weight') {
              logWeight(num);
            } else {
              if (goalsModalConfig.key === 'weight') setEditWeight(num.toString());
              if (goalsModalConfig.key === 'target') setEditTargetWeight(num.toString());
              if (goalsModalConfig.key === 'age') setEditAge(num.toString());
              if (goalsModalConfig.key === 'height') setEditHeight(num.toString());
              if (goalsModalConfig.key === 'custom_cal') setEditCustomCalories(num > 0 ? Math.round(num).toString() : '');
              if (goalsModalConfig.key === 'custom_prot') setEditCustomProtein(num > 0 ? Math.round(num).toString() : '');
              setGoalsModalVisible(false);
            }
        }}
      />

      <QuickInputModal
        visible={notesModal.visible}
        title="EXERCISE NOTES"
        initialValue={notesModal.notes}
        isNumeric={false}
        onClose={() => setNotesModal({ ...notesModal, visible: false })}
        onSubmit={(val) => saveNotes(val.toString())}
      />
      <WeightHistoryModal 
        visible={historyModalVisible}
        logs={state.weightLogs || {}}
        onClose={() => setHistoryModalVisible(false)}
        onDelete={deleteWeightLog}
      />

      <FirstRunTutorial
        visible={showFirstRunTutorial && view === 'HOME'}
        onFinish={finishFirstRunTutorial}
        onOpenTab={setCurrentTab}
      />

      <AuthModal
        visible={authModalVisible}
        onClose={() => setAuthModalVisible(false)}
        onAuthSuccess={async (email) => {
          setSignedInEmail(email);
          const flushRes = await flushPendingSyncQueue().catch(() => ({ flushed: 0, remaining: 0 }));
          setPendingSyncCount(flushRes.remaining);
          await Promise.all([
            fetchGoals(),
            fetchWeightLogs(),
            fetchHistory(),
            fetchRoutines(),
            fetchWeeklySchedule(),
            fetchCustomReminders(),
            fetchNutritionLogs(),
          ]);
          const check = await verifySupabaseConnection();
          setCloudSyncStatus(check.ok && check.signedIn ? 'saved' : 'offline');
          if (check.ok && check.signedIn) setLastSyncedAt(Date.now());
          setSyncVerifyResult({
            ok: check.ok && check.signedIn,
            msg: check.ok && check.signedIn ? `Cloud backup connected (${check.email || 'Account'}).` : check.message,
          });
          setSyncToast(
            check.ok && check.signedIn
              ? { type: 'ok', text: 'Signed in & backed up' }
              : { type: 'info', text: 'Signed in' }
          );
          setTimeout(() => setSyncToast(null), 2200);
          replace('HOME');
        }}
      />

      {(() => {
          const today = getLocalISODate();
          const todayLog = state.nutritionLogs?.[today] || { protein: 0, calories: 0 };
          const goals = state.userGoals || { target_protein: 150, target_calories: 2500 };
          const workoutDone = state.history.some(h => getLocalISODate(new Date(h.date)) === today);
          const isRestDay = !!state.restDays?.[today];

          const detail = getExecutionScoreBreakdown({
            workout: { completed: workoutDone, isRestDay },
            nutrition: { protein: todayLog.protein || 0, calories: todayLog.calories || 0 },
            recovery: recoveryContext,
            goals: { target_protein: goals.target_protein, target_calories: goals.target_calories }
          });
          const recoveryScore = (recoveryContext.sleep >= 6 ? 50 : 25) + (recoveryContext.fatigue <= 7 ? 50 : 25);

          return (
            <ExecutionScoreModal
              visible={scoreModalVisible}
              score={detail.total}
              breakdown={{
                workout: workoutDone,
                protein: todayLog.protein || 0,
                targetProtein: goals.target_protein,
                calories: todayLog.calories || 0,
                targetCalories: goals.target_calories,
                recovery: recoveryScore,
                detail,
              }}
              onClose={() => setScoreModalVisible(false)}
            />
          );
       })()}

      {syncToast && (
        <View style={{ 
          position: 'absolute', top: 52, alignSelf: 'center', 
          backgroundColor: '#FFFFFF',
          borderWidth: 1,
          borderColor:
            syncToast.type === 'ok'
              ? 'rgba(52,199,89,0.28)'
              : syncToast.type === 'error'
              ? 'rgba(255,59,48,0.28)'
              : 'rgba(0,0,0,0.08)',
          paddingHorizontal: 16, paddingVertical: 10,
          borderRadius: 24, zIndex: 99999, flexDirection: 'row', alignItems: 'center', gap: 8,
          shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 14, shadowOffset: { width: 0, height: 4 }, elevation: 8
        }}>
          {syncToast.type === 'syncing' ? (
            <ActivityIndicator size="small" color={Colors.primary} />
          ) : syncToast.type === 'ok' ? (
            <CheckCircle2 size={16} color="#248A3D" />
          ) : syncToast.type === 'error' ? (
            <AlertCircle size={16} color={Colors.error} />
          ) : (
            <CloudOff size={15} color="#636366" />
          )}
          <AppleText style={{ color: '#1C1C1E', fontWeight: '600', fontSize: 13 }}>{syncToast.text}</AppleText>
        </View>
      )}
    </ErrorBoundary>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <StatusBar barStyle="dark-content" translucent backgroundColor="transparent" />
        <LinearGradient
          colors={Gradients.premium}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          style={{ flex: 1 }}
        >
          <SafeAreaView style={{ flex: 1 }} edges={['top', 'left', 'right']}>
             <View 
                pointerEvents="none" 
                style={{ 
                  position: 'absolute', 
                  top: -120, 
                  left: -80, 
                  width: 320, 
                  height: 320, 
                  borderRadius: 160, 
                  backgroundColor: 'rgba(255,255,255,0.25)' 
                }} 
             />
             <View 
                pointerEvents="none" 
                style={{ 
                  position: 'absolute', 
                  bottom: 40, 
                  right: -100, 
                  width: 300, 
                  height: 300, 
                  borderRadius: 150, 
                  backgroundColor: 'rgba(0,122,255,0.06)' 
                }} 
             />
             <ExecutionApp />
          </SafeAreaView>
        </LinearGradient>
      </GestureHandlerRootView>
    </SafeAreaProvider>
  );
}

const styles = createAppStyles({
  container: { flex: 1, backgroundColor: 'transparent' },
  viewContainer: { paddingHorizontal: 16, paddingTop: 12 },
  
  // DASHBOARD
  homeHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 },
  headerIcon: { width: 44, height: 44, justifyContent: 'center', alignItems: 'center', backgroundColor: '#FFF', borderRadius: 12, ...Shadows.sm },
  
  resumeCard: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    backgroundColor: '#FFF', 
    padding: 16, 
    borderRadius: 20, 
    marginBottom: 24, 
    ...Shadows.md 
  },
  resumeIcon: { width: 44, height: 44, borderRadius: 12, backgroundColor: Colors.primary, justifyContent: 'center', alignItems: 'center', marginRight: 16 },
  
  startHero: { 
     flexDirection: 'row', 
     justifyContent: 'space-between', 
     alignItems: 'center', 
     backgroundColor: '#FFF', 
     padding: 24, 
     borderRadius: 24, 
     marginBottom: 24,
     borderWidth: 1,
     borderColor: 'rgba(0,122,255,0.1)'
  },
  heroTxt: { fontSize: 18, fontWeight: '800', color: Colors.textPrimary },

  sectionHeadRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  gridContainer: { flexDirection: 'row', flexWrap: 'wrap', gap: 16, marginBottom: 24 },
  
  historyCardMinimal: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    backgroundColor: '#FFF', 
    padding: 12, 
    borderRadius: 16, 
    marginBottom: 12 
  },
  historyDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: Colors.success, marginRight: 12 },

  // ACTIVE WORKOUT
  header: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    paddingHorizontal: 4, 
    height: 54, 
    backgroundColor: '#F8F8F8',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E5E5EA',
  },
  saveBtn: {
    backgroundColor: Colors.primary,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    marginRight: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  saveBtnTxt: { color: '#FFF', fontWeight: '700', fontSize: 15 },
  scroll: { flex: 1 },
  summaryRow: { 
    flexDirection: 'row', 
    justifyContent: 'space-between', 
    paddingHorizontal: 20, 
    paddingVertical: 16, 
    backgroundColor: '#FFF', 
    borderRadius: 20, 
    marginHorizontal: 16, 
    marginTop: 12,
    marginBottom: 20,
    ...Shadows.sm
  },
  metricItem: { alignItems: 'center' },
  metricLabel: { fontSize: 10, fontWeight: '800', opacity: 0.5, marginBottom: 4 },
  metricValue: { fontSize: 16, fontWeight: '700', color: Colors.textPrimary },

  addExerciseMain: {
     margin: 16,
     height: 56,
     borderRadius: 18,
     backgroundColor: Colors.primary,
     justifyContent: 'center',
     alignItems: 'center',
     ...Shadows.md
  },
  addExerciseTxt: { color: '#FFF', fontWeight: '800', fontSize: 16 },

  // LEGACY & SETTINGS
  sectionTitle: { marginBottom: 16 },
  centerView: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32 },
  textInputBox: { width: '100%', height: 48, backgroundColor: '#FFF', borderRadius: 12, paddingHorizontal: 16, marginTop: 12, borderWidth: 1, borderColor: '#E5E5EA' },
  pill: { backgroundColor: '#E5E5EA', paddingHorizontal: 12, paddingVertical: 10, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  pillActive: { backgroundColor: Colors.primary },
  pillText: { fontWeight: '700', fontSize: 12, color: Colors.textSecondary },
  pillTextActive: { color: '#fff' },
});

// ── HOME SCREEN STYLES (separate from global styles)
const hStyles = StyleSheet.create({
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 20,
    marginTop: 4,
  },
  appTitle: {
    fontSize: 32,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  topIcons: { flexDirection: 'row', gap: 12 },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FFF',
    justifyContent: 'center',
    alignItems: 'center',
    ...Platform.select({
      ios:     { shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 8, shadowOffset: { width: 0, height: 2 } },
      android: { elevation: 2 },
      default: { boxShadow: '0 2px 8px rgba(0,0,0,0.06)' },
    }),
  },
  syncDot: {
    position: 'absolute',
    bottom: 8,
    right: 8,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.success,
    borderWidth: 1.5,
    borderColor: '#FFF',
  },
  syncPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 36,
    paddingHorizontal: 12,
    borderRadius: 18,
    backgroundColor: '#FFF',
    ...Platform.select({
      ios: { shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 8, shadowOffset: { width: 0, height: 2 } },
      android: { elevation: 2 },
      default: { boxShadow: '0 2px 8px rgba(0,0,0,0.06)' },
    }),
  },
  syncPillSaved: {
    backgroundColor: 'rgba(52,199,89,0.12)',
  },
  syncPillSyncing: {
    backgroundColor: 'rgba(0,122,255,0.10)',
  },
  syncPillTxt: {
    fontSize: 12,
    fontWeight: '700',
    color: '#636366',
  },
  scoreTrendRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 20,
  },
  scoreCard: {
    flex: 1.6,
    backgroundColor: '#FFF',
    borderRadius: Radius.lg,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    ...Shadows.md,
  },
  trendMiniCard: {
    flex: 1,
    backgroundColor: '#FFF',
    borderRadius: Radius.lg,
    padding: 16,
    justifyContent: 'center',
    ...Shadows.md,
  },
  scoreRing: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(0,122,255,0.08)',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: Colors.primary,
  },
  scoreVal: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.primary,
  },
  scoreTitle: {
    fontSize: 10,
    fontWeight: '800',
    color: Colors.textSecondary,
    letterSpacing: 1,
  },
  scoreSub: {
    fontSize: 11,
    color: Colors.textSecondary,
    marginTop: 1,
  },
  trendVal: {
    fontSize: 20,
    fontWeight: '800',
    marginTop: 4,
  },

  // Resume workout card — matches screenshot
  resumeCard: {
    backgroundColor: '#FFF',
    borderRadius: 16,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
    ...Platform.select({
      ios:     { shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 12, shadowOffset: { width: 0, height: 4 } },
      android: { elevation: 3 },
      default: { boxShadow: '0 4px 12px rgba(0,0,0,0.06)' },
    }),
  },
  resumeLeft: { flex: 1, flexDirection: 'row', alignItems: 'center', minWidth: 0 },
  resumeIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: 'rgba(0,122,255,0.10)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
    flexShrink: 0,
  },
  resumeName: { fontSize: 16, fontWeight: '700', color: Colors.textPrimary, marginBottom: 2 },
  resumeSub: { fontSize: 12, color: Colors.textSecondary },
  resumePill: {
    backgroundColor: Colors.primary,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 24,
    flexShrink: 0,
    marginLeft: 12,
  },
  resumePillTxt: { color: '#FFF', fontWeight: '700', fontSize: 13 },

  // Quick action 2-column grid
  quickGrid: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 24,
  },
  quickCard: {
    flex: 1,
    backgroundColor: '#FFF',
    borderRadius: 16,
    padding: 16,
    ...Platform.select({
      ios:     { shadowColor: '#000', shadowOpacity: 0.04, shadowRadius: 8, shadowOffset: { width: 0, height: 2 } },
      android: { elevation: 2 },
      default: { boxShadow: '0 2px 8px rgba(0,0,0,0.04)' },
    }),
  },
  quickCardFull: { width: '100%' },
  quickIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 10,
  },
  quickTitle: { fontSize: 14, fontWeight: '700', color: Colors.textPrimary, marginBottom: 2 },
  quickSub: { fontSize: 12, color: Colors.textSecondary },

  // Section headers
  sectionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  sectionTitle: { fontSize: 18, fontWeight: '700', color: Colors.textPrimary },
  seeAll: { fontSize: 14, color: Colors.primary, fontWeight: '600' },

  // Routine grid
  routineGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 24,
  },

  // History list card
  historyList: {
    backgroundColor: '#FFF',
    borderRadius: 16,
    overflow: 'hidden',
    marginBottom: 24,
    ...Platform.select({
      ios:     { shadowColor: '#000', shadowOpacity: 0.04, shadowRadius: 8, shadowOffset: { width: 0, height: 2 } },
      android: { elevation: 2 },
      default: { boxShadow: '0 2px 8px rgba(0,0,0,0.04)' },
    }),
  },
  historyEmpty: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    backgroundColor: '#FFF',
    borderRadius: 16,
    marginBottom: 24,
    ...Platform.select({
      ios: { shadowColor: '#000', shadowOpacity: 0.04, shadowRadius: 8, shadowOffset: { width: 0, height: 2 } },
      android: { elevation: 2 },
      default: { boxShadow: '0 2px 8px rgba(0,0,0,0.04)' },
    }),
  },
  historyEmptyIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: 'rgba(0,122,255,0.10)',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  historyEmptyAction: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: 'rgba(0,122,255,0.09)',
  },
  historyEmptyActionText: { color: Colors.primary, fontSize: 12, fontWeight: '700' },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 12,
  },
  historyRowBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#F0F0F0',
  },
  historyIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    flexShrink: 0,
  },
  historyName: { fontSize: 15, fontWeight: '700', color: Colors.textPrimary, marginBottom: 2 },
  historySub: { fontSize: 12, color: Colors.textSecondary, lineHeight: 18 },
});

// ── SUB-COMPONENTS (Isolated to satisfy Hooks constraints) ────────────────
const ROUTINE_CATEGORIES = ['All', 'Push', 'Pull', 'Legs', 'Core'] as const;

const RoutineBuilder = ({
  routineName,
  setRoutineName,
  initialSelected = [],
  isEditing = false,
  onSave,
  onCancel,
}: any) => {
  const [selectedExercises, setSelectedExercises] = useState<string[]>(initialSelected);
  const [searchQ, setSearchQ] = useState('');
  const [selectedCat, setSelectedCat] = useState<(typeof ROUTINE_CATEGORIES)[number]>('All');
  const initialKey = (initialSelected || []).join('|');

  useEffect(() => {
    setSelectedExercises(initialSelected);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEditing, initialKey]);

  const toggleEx = (name: string) => {
    setSelectedExercises(prev =>
      prev.includes(name) ? prev.filter(x => x !== name) : [...prev, name]
    );
  };

  const q = searchQ.trim().toLowerCase();
  const grouped: Record<string, typeof EXERCISES> = {};
  EXERCISES.filter((e) => {
    const matchesCat =
      selectedCat === 'All' || (e.category || '').toLowerCase() === selectedCat.toLowerCase();
    const matchesSearch =
      !q ||
      e.name.toLowerCase().includes(q) ||
      (e.muscle || '').toLowerCase().includes(q) ||
      (e.category || '').toLowerCase().includes(q);
    return matchesCat && matchesSearch;
  }).forEach((e) => {
    const cat = e.category || 'Other';
    if (!grouped[cat]) grouped[cat] = [];
    grouped[cat].push(e);
  });

  const canSave = routineName.trim().length > 0 && selectedExercises.length > 0;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#F2F2F7' }} edges={['bottom']}>
      <View style={[styles.header, { paddingHorizontal: 16 }]}>
        <TouchableOpacity onPress={onCancel} style={{ paddingRight: 16 }}>
          <AppleText style={{ color: Colors.primary, fontSize: 16 }}>Cancel</AppleText>
        </TouchableOpacity>
        <AppleText style={{ flex: 1, fontSize: 16, fontWeight: '600', textAlign: 'center' }}>
          {isEditing ? 'Edit Routine' : 'New Routine'}
        </AppleText>
        <TouchableOpacity
          onPress={() => onSave(selectedExercises)}
          disabled={!canSave}
          style={[styles.saveBtn, !canSave && { opacity: 0.4 }]}
        >
          <AppleText style={styles.saveBtnTxt}>Save</AppleText>
        </TouchableOpacity>
      </View>

      <View style={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8, gap: 8 }}>
        <TextInput
          style={{ padding: 14, backgroundColor: '#FFF', borderRadius: 14, fontSize: 16, fontWeight: '600', color: Colors.textPrimary }}
          placeholder="Routine Name (e.g. Push Day)"
          placeholderTextColor="#8E8E93"
          value={routineName}
          onChangeText={setRoutineName}
          returnKeyType="done"
        />
        <TextInput
          style={{ paddingHorizontal: 12, paddingVertical: 10, backgroundColor: '#E5E5EA', borderRadius: 10, fontSize: 15, color: Colors.textPrimary }}
          placeholder="Search exercises or muscles..."
          placeholderTextColor="#636366"
          value={searchQ}
          onChangeText={setSearchQ}
          autoCorrect={false}
        />

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ gap: 8, paddingVertical: 2 }}
        >
          {ROUTINE_CATEGORIES.map((cat) => {
            const active = selectedCat === cat;
            return (
              <TouchableOpacity
                key={cat}
                onPress={() => setSelectedCat(cat)}
                style={{
                  paddingHorizontal: 14,
                  paddingVertical: 6,
                  borderRadius: 16,
                  backgroundColor: active ? Colors.primary : '#E5E5EA',
                }}
                activeOpacity={0.75}
              >
                <AppleText style={{ fontSize: 13, fontWeight: '600', color: active ? '#FFF' : Colors.textSecondary }}>
                  {cat}
                </AppleText>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {selectedExercises.length > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ gap: 6, paddingTop: 2 }}
          >
            {selectedExercises.map((name) => (
              <TouchableOpacity
                key={name}
                onPress={() => toggleEx(name)}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  backgroundColor: '#EFF6FF',
                  borderWidth: 1,
                  borderColor: '#BFDBFE',
                  paddingHorizontal: 10,
                  paddingVertical: 5,
                  borderRadius: 14,
                }}
                activeOpacity={0.75}
              >
                <AppleText style={{ fontSize: 12, fontWeight: '600', color: Colors.primary }}>{name}</AppleText>
                <AppleText style={{ fontSize: 12, fontWeight: '800', color: Colors.primary }}>×</AppleText>
              </TouchableOpacity>
            ))}
          </ScrollView>
        ) : (
          <AppleText style={{ fontSize: 12, color: '#8E8E93', paddingHorizontal: 2 }}>
            {routineName.trim()
              ? 'Tap exercises below to add them to this routine.'
              : 'Enter a routine name and tap exercises below to add.'}
          </AppleText>
        )}
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingBottom: 40 }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        {Object.entries(grouped).map(([cat, exs]) => (
          <View key={cat} style={{ marginBottom: 18 }}>
            <AppleText style={{ marginHorizontal: 20, marginBottom: 6, fontSize: 12, fontWeight: '700', color: '#8E8E93', textTransform: 'uppercase' }}>{cat}</AppleText>
            {exs.map(e => {
              const selected = selectedExercises.includes(e.name);
              return (
                <TouchableOpacity
                  key={e.name}
                  style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 13, backgroundColor: '#FFF', marginBottom: 1, gap: 14 }}
                  onPress={() => toggleEx(e.name)}
                  activeOpacity={0.7}
                >
                  <View style={[{ width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, justifyContent: 'center', alignItems: 'center' }, selected ? { backgroundColor: Colors.primary, borderColor: Colors.primary } : { borderColor: '#C7C7CC' }]}>
                    {selected && <AppleText style={{ color: '#FFF', fontSize: 14, fontWeight: '800' }}>✓</AppleText>}
                  </View>
                  <View style={{ flex: 1 }}>
                    <AppleText style={{ fontSize: 15, color: selected ? Colors.primary : Colors.textPrimary, fontWeight: selected ? '600' : '400' }}>{e.name}</AppleText>
                    <AppleText style={{ fontSize: 11.5, color: '#8E8E93', marginTop: 1 }}>{e.muscle}</AppleText>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
};
