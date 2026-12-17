import { WorkoutDay } from './storage';
import {
  computeExerciseSessionMetrics,
  computeSetEffectiveLoad,
  getExerciseMeta,
  normalizeName,
  oneRepMax,
  resolveId,
} from './exerciseDb';
import { resolveAverageRir } from './coach';
import { MuscleRecoverySummary } from './muscleRecovery';

export type PerformanceTrendStatus =
  | 'Improving'
  | 'Stable'
  | 'Plateaued'
  | 'Temporary Dip'
  | 'Regressing'
  | 'Insufficient Data';

export interface ExerciseSessionSummaryPoint {
  date: number;
  dateLabel: string;
  workingSets: number;
  totalReps: number;
  totalDurationSec: number;
  effectiveVolume: number;
  bestE1RM: number;
  maxWeight: number;
  minAssistanceWeight: number | null;
  avgWorkingWeight: number;
  avgRepsPerSet: number;
  avgRir?: number;
  bestSetLabel: string;
  fatigue?: number;
  sleepHours?: number;
  reportedPain?: boolean;
}

export interface ExercisePerformanceReport {
  exerciseName: string;
  trackingType: string;
  sessionCount: number;
  trendStatus: PerformanceTrendStatus;
  latest?: ExerciseSessionSummaryPoint;
  previous?: ExerciseSessionSummaryPoint;
  comparableLoadTrend: string;
  summary: string;
  actionHint: string;
  sessions: ExerciseSessionSummaryPoint[];
}

const sameExercise = (a: string, b: string): boolean => {
  const na = normalizeName(a);
  const nb = normalizeName(b);
  if (!na || !nb) return false;
  return na === nb || resolveId(na) === resolveId(nb);
};

/**
 * Analyzes longitudinal performance for a single exercise across stored sessions.
 * Reuses computeExerciseSessionMetrics so volume/e1RM/BW/assistance/duration math never diverges.
 */
export const analyzeExercisePerformance = (
  exerciseName: string,
  history: WorkoutDay[],
  options: { bodyweightKg?: number } = {}
): ExercisePerformanceReport => {
  const meta = getExerciseMeta(exerciseName);
  const matchingSessions: ExerciseSessionSummaryPoint[] = [];

  const chronological = [...(history || [])].sort((a, b) => a.date - b.date);

  for (const session of chronological) {
    const ex = (session.exercises || []).find((e) => sameExercise(e.name, exerciseName));
    if (!ex) continue;

    const metrics = computeExerciseSessionMetrics(ex.sets || [], meta, options.bodyweightKg);
    const workingSetsList = (ex.sets || []).filter(
      (s) => s.completed && s.type !== 'W' && (s.reps > 0 || (s.duration ?? 0) > 0)
    );
    if (workingSetsList.length === 0) continue;

    const avgWorkingWeight =
      workingSetsList.reduce((acc, s) => acc + (s.weight || 0), 0) / workingSetsList.length;
    const avgRepsPerSet = metrics.totalReps / workingSetsList.length;
    const avgRir = resolveAverageRir(workingSetsList);
    const assistVals = workingSetsList
      .map((s) => s.assistanceWeight)
      .filter((v): v is number => typeof v === 'number' && v >= 0);

    let bestSetLabel = '';
    if (meta.trackingType === 'duration') {
      const topDur = Math.max(...workingSetsList.map((s) => s.duration ?? s.reps));
      bestSetLabel = `${topDur}s hold`;
    } else if (meta.trackingType === 'assisted_bodyweight') {
      const lowestAssist = assistVals.length > 0 ? Math.min(...assistVals) : 0;
      const topRep = Math.max(...workingSetsList.map((s) => s.reps));
      bestSetLabel = `${lowestAssist}kg assist × ${topRep}`;
    } else if (meta.trackingType === 'bodyweight_reps') {
      const topSet = [...workingSetsList].sort(
        (a, b) => (b.weight || 0) * 100 + b.reps - ((a.weight || 0) * 100 + a.reps)
      )[0];
      bestSetLabel =
        topSet.weight > 0 ? `BW + ${topSet.weight}kg × ${topSet.reps}` : `BW × ${topSet.reps}`;
    } else {
      const topSet = [...workingSetsList].sort(
        (a, b) => b.weight * (1 + b.reps / 30) - a.weight * (1 + a.reps / 30)
      )[0];
      bestSetLabel = `${topSet.weight}kg × ${topSet.reps}`;
    }

    const maxWeight = Math.max(0, ...workingSetsList.map((s) => s.weight || 0));
    const bestE1RM = Math.max(
      0,
      ...workingSetsList.map((s) =>
        oneRepMax(computeSetEffectiveLoad(s, meta.trackingType, options.bodyweightKg), s.reps)
      )
    );

    matchingSessions.push({
      date: session.date,
      dateLabel: new Date(session.date).toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
      }),
      workingSets: metrics.workingSetsCount,
      totalReps: metrics.totalReps,
      totalDurationSec: metrics.totalDurationSec,
      effectiveVolume: metrics.totalVolume,
      bestE1RM: Math.round(bestE1RM * 10) / 10,
      maxWeight,
      minAssistanceWeight: assistVals.length > 0 ? Math.min(...assistVals) : null,
      avgWorkingWeight: Math.round(avgWorkingWeight * 10) / 10,
      avgRepsPerSet: Math.round(avgRepsPerSet * 10) / 10,
      avgRir: avgRir !== undefined ? Math.round(avgRir * 10) / 10 : undefined,
      bestSetLabel,
      fatigue: session.fatigue,
      sleepHours: session.sleepHours,
      reportedPain: ex.reportedPain,
    });
  }

  if (matchingSessions.length === 0) {
    return {
      exerciseName: meta.name || exerciseName,
      trackingType: meta.trackingType,
      sessionCount: 0,
      trendStatus: 'Insufficient Data',
      comparableLoadTrend: 'No completed working sessions recorded yet.',
      summary: 'Complete at least 2 sessions on this movement to unlock progression trends.',
      actionHint: `Aim for ${meta.defaultRepRange[0]}–${meta.defaultRepRange[1]} controlled reps.`,
      sessions: [],
    };
  }

  const latest = matchingSessions[matchingSessions.length - 1];
  if (matchingSessions.length === 1) {
    return {
      exerciseName: meta.name || exerciseName,
      trackingType: meta.trackingType,
      sessionCount: 1,
      trendStatus: 'Insufficient Data',
      latest,
      comparableLoadTrend: `Baseline recorded (${latest.bestSetLabel}).`,
      summary: `1 session logged (${latest.workingSets} working sets, best ${latest.bestSetLabel}).`,
      actionHint: 'Log a second session at a comparable effort to establish your progression trend.',
      sessions: matchingSessions,
    };
  }

  const previous = matchingSessions[matchingSessions.length - 2];
  const scorePoint = (p: ExerciseSessionSummaryPoint): number => {
    if (meta.trackingType === 'duration') return p.totalDurationSec;
    if (meta.trackingType === 'assisted_bodyweight') {
      const assist = p.minAssistanceWeight ?? 0;
      return (100 - assist) * 10 + p.avgRepsPerSet;
    }
    if (meta.trackingType === 'bodyweight_reps' && p.maxWeight === 0) {
      return p.totalReps;
    }
    return p.bestE1RM > 0 ? p.bestE1RM : p.effectiveVolume;
  };

  const latestScore = scorePoint(latest);
  const prevScore = scorePoint(previous);
  const priorThird = matchingSessions.length >= 3 ? matchingSessions[matchingSessions.length - 3] : undefined;
  const thirdScore = priorThird ? scorePoint(priorThird) : undefined;

  let comparableLoadTrend = `Latest ${latest.bestSetLabel} vs prior ${previous.bestSetLabel}.`;
  if (
    meta.trackingType === 'weight_reps' &&
    Math.abs(latest.avgWorkingWeight - previous.avgWorkingWeight) <= (meta.weightIncrement || 2.5)
  ) {
    const repDelta = Math.round((latest.avgRepsPerSet - previous.avgRepsPerSet) * 10) / 10;
    const sign = repDelta > 0 ? '+' : '';
    comparableLoadTrend = `At ~${latest.avgWorkingWeight}kg: ${sign}${repDelta} reps/set vs last session (${latest.avgRepsPerSet} vs ${previous.avgRepsPerSet}).`;
  } else if (meta.trackingType === 'duration') {
    const secDelta = latest.totalDurationSec - previous.totalDurationSec;
    const sign = secDelta > 0 ? '+' : '';
    comparableLoadTrend = `Total hold time ${latest.totalDurationSec}s (${sign}${secDelta}s vs prior session).`;
  } else if (meta.trackingType === 'assisted_bodyweight') {
    comparableLoadTrend = `Latest ${latest.bestSetLabel} vs prior ${previous.bestSetLabel} (lower assistance = stronger).`;
  }

  let trendStatus: PerformanceTrendStatus = 'Stable';
  let summary = '';
  let actionHint = '';

  const relDelta = prevScore > 0 ? (latestScore - prevScore) / prevScore : 0;
  const hadRecoveryStrain =
    (typeof latest.fatigue === 'number' && latest.fatigue >= 4) ||
    (typeof latest.sleepHours === 'number' && latest.sleepHours > 0 && latest.sleepHours < 6) ||
    (latest.date - previous.date) / 86400000 >= 10;

  if (latest.reportedPain) {
    trendStatus = 'Temporary Dip';
    summary = `Pain was flagged on ${latest.dateLabel}. Progression checks are paused on this movement.`;
    actionHint = 'Only resume loading once movement is completely pain-free.';
  } else if (relDelta >= 0.025 || latest.maxWeight > previous.maxWeight) {
    trendStatus = 'Improving';
    summary = `Trending up over ${matchingSessions.length} sessions (${comparableLoadTrend})`;
    actionHint = 'Stay patient with your current progression plan; add load only when top-of-range sets finish smoothly.';
  } else if (relDelta <= -0.04) {
    // Distinguish temporary dip (1 isolated drop or poor recovery/gap) from sustained decline
    if (thirdScore !== undefined && prevScore < thirdScore * 0.97) {
      trendStatus = 'Regressing';
      summary = `Performance dipped across 2 consecutive sessions (${comparableLoadTrend})`;
      actionHint = 'Check sleep, nutrition, and recent training volume; consider trimming 1 set or repeating current load.';
    } else {
      trendStatus = 'Temporary Dip';
      summary = hadRecoveryStrain
        ? `Single-session dip likely linked to fatigue/sleep or time off (${comparableLoadTrend})`
        : `Minor single-session dip after prior steady work (${comparableLoadTrend})`;
      actionHint = 'Hold the same working weight next session instead of dropping weight prematurely.';
    }
  } else if (priorThird && thirdScore !== undefined) {
    const spread3 =
      Math.max(latestScore, prevScore, thirdScore) - Math.min(latestScore, prevScore, thirdScore);
    const baseline = Math.max(latestScore, 1);
    const sameWeight3 =
      Math.abs(latest.avgWorkingWeight - previous.avgWorkingWeight) <= (meta.weightIncrement || 2.5) &&
      Math.abs(previous.avgWorkingWeight - priorThird.avgWorkingWeight) <= (meta.weightIncrement || 2.5);
    if (
      sameWeight3 &&
      spread3 / baseline <= 0.02 &&
      (latest.avgRir === undefined || latest.avgRir <= 1.5) &&
      !hadRecoveryStrain
    ) {
      trendStatus = 'Plateaued';
      summary = `Performance held nearly flat across the last 3 sessions at ~${latest.avgWorkingWeight}kg (${latest.bestSetLabel}).`;
      actionHint =
        'Try adding 1 clean rep on your first set, lengthening rest to 2–3 minutes, or rotating an accessory angle if fatigue is accumulating.';
    } else {
      trendStatus = 'Stable';
      summary = `Consistent output across recent sessions (${comparableLoadTrend})`;
      actionHint = 'Build 1 extra rep per set until reaching the top of your target rep range.';
    }
  } else {
    trendStatus = 'Stable';
    summary = `Consistent with your previous session (${comparableLoadTrend})`;
    actionHint = 'Keep stacking clean reps before jumping load.';
  }

  return {
    exerciseName: meta.name || exerciseName,
    trackingType: meta.trackingType,
    sessionCount: matchingSessions.length,
    trendStatus,
    latest,
    previous,
    comparableLoadTrend,
    summary,
    actionHint,
    sessions: matchingSessions,
  };
};

export interface DeloadIndicator {
  label: string;
  detail: string;
  triggered: boolean;
}

export type DeloadReadinessStatus =
  | 'Normal Training'
  | 'Monitor Recovery'
  | 'Consider Volume Trim'
  | 'Deload Recommended'
  | 'Pain Safety Pause';

export interface DeloadReadinessReport {
  status: DeloadReadinessStatus;
  headline: string;
  explanation: string;
  optionalGuidance: string;
  indicators: DeloadIndicator[];
  triggeredCount: number;
  shouldRecommendDeload: boolean;
}

/**
 * Multi-indicator fatigue & deload readiness analyzer.
 * Deliberately avoids fixed-calendar forced deloads (e.g. blind every 4 weeks)
 * and instead weighs real fatigue, sleep, performance trends, workload, RIR strain, and pain.
 */
export const evaluateDeloadReadiness = (params: {
  history: WorkoutDay[];
  muscleRecovery?: MuscleRecoverySummary;
  now?: number;
  latestSleepHours?: number;
  latestFatigue?: number;
}): DeloadReadinessReport => {
  const now = params.now ?? Date.now();
  const recent14 = [...(params.history || [])]
    .filter((d) => typeof d.date === 'number' && now - d.date <= 14 * 86400000)
    .sort((a, b) => a.date - b.date);

  const recent7 = recent14.filter((d) => now - d.date <= 7 * 86400000);
  const lastThree = recent14.slice(-3);

  // 1. Pain safety check
  const painExercises: string[] = [];
  for (const s of lastThree) {
    for (const ex of s.exercises || []) {
      if (ex.reportedPain && !painExercises.includes(ex.name)) {
        painExercises.push(ex.name);
      }
    }
  }

  // 2. Fatigue trend
  const fatigueValues = lastThree
    .map((s) => s.fatigue)
    .filter((v): v is number => typeof v === 'number' && v > 0);
  if (typeof params.latestFatigue === 'number' && params.latestFatigue > 0) {
    fatigueValues.push(params.latestFatigue);
  }
  const highFatigueSessions = fatigueValues.filter((f) => f >= 4).length;
  const fatigueTriggered = highFatigueSessions >= 2 || (fatigueValues[fatigueValues.length - 1] ?? 0) >= 5;

  // 3. Sleep pattern
  const sleepValues = lastThree
    .map((s) => s.sleepHours)
    .filter((v): v is number => typeof v === 'number' && v > 0);
  if (typeof params.latestSleepHours === 'number' && params.latestSleepHours > 0) {
    sleepValues.push(params.latestSleepHours);
  }
  const lowSleepSessions = sleepValues.filter((sl) => sl < 6).length;
  const sleepTriggered = lowSleepSessions >= 2 || ((sleepValues[sleepValues.length - 1] ?? 8) < 5.5);

  // 4. Multi-exercise performance dip / regression
  const uniqueNames = Array.from(
    new Set(recent14.flatMap((s) => (s.exercises || []).map((e) => e.name)))
  ).slice(0, 12);
  let decliningCount = 0;
  const decliningNames: string[] = [];
  for (const exName of uniqueNames) {
    const perf = analyzeExercisePerformance(exName, params.history || []);
    if (perf.trendStatus === 'Regressing' || perf.trendStatus === 'Temporary Dip') {
      decliningCount++;
      decliningNames.push(exName);
    }
  }
  const perfTriggered = decliningCount >= 2;

  // 5. Elevated workload / strain accumulation (7-day high set load or repeated RIR <= 0.5)
  const highWorkloadMuscles = params.muscleRecovery?.highWorkloadMuscles ?? [];
  const nearFailureSets = recent7.flatMap((s) =>
    (s.exercises || []).flatMap((e) =>
      (e.sets || []).filter((st) => st.completed && st.type !== 'W' && typeof st.rir === 'number' && st.rir <= 0)
    )
  ).length;
  const workloadTriggered = highWorkloadMuscles.length >= 2 || nearFailureSets >= 8;

  const indicators: DeloadIndicator[] = [
    {
      label: 'Pain Flag',
      detail:
        painExercises.length > 0
          ? `Reported discomfort on ${painExercises.join(', ')}`
          : 'No pain flags reported across recent sessions',
      triggered: painExercises.length > 0,
    },
    {
      label: 'Accumulated Fatigue',
      detail:
        fatigueValues.length > 0
          ? `${highFatigueSessions} of last ${fatigueValues.length} check-ins rated high fatigue (4–5/5)`
          : 'No recent fatigue scores logged',
      triggered: fatigueTriggered,
    },
    {
      label: 'Sleep Recovery',
      detail:
        sleepValues.length > 0
          ? `${lowSleepSessions} of last ${sleepValues.length} check-ins under 6h sleep`
          : 'No recent sleep hours logged',
      triggered: sleepTriggered,
    },
    {
      label: 'Multi-Exercise Trend',
      detail:
        decliningNames.length > 0
          ? `Noticeable dips in ${decliningNames.slice(0, 3).join(', ')}`
          : 'Working weights and reps remain steady or climbing',
      triggered: perfTriggered,
    },
    {
      label: 'Weekly Workload & Effort',
      detail:
        highWorkloadMuscles.length > 0 || nearFailureSets > 0
          ? `${highWorkloadMuscles.length} high-volume muscle group(s), ${nearFailureSets} 0-RIR sets in 7d`
          : `${recent7.length} session(s) in the last 7 days within sustainable range`,
      triggered: workloadTriggered,
    },
  ];

  const nonPainTriggered = [fatigueTriggered, sleepTriggered, perfTriggered, workloadTriggered].filter(Boolean).length;

  if (painExercises.length > 0) {
    return {
      status: 'Pain Safety Pause',
      headline: 'Pain flag active on recent movement',
      explanation: `Pain was noted on ${painExercises.join(', ')}. Avoid pushing added load or grinding through joint discomfort.`,
      optionalGuidance:
        'Skip or substitute painful movements, keep pain-free exercises lighter (2–3 RIR), and seek professional evaluation if symptoms persist.',
      indicators,
      triggeredCount: nonPainTriggered + 1,
      shouldRecommendDeload: false,
    };
  }

  if (nonPainTriggered >= 3 || (fatigueTriggered && perfTriggered && recent7.length >= 3)) {
    return {
      status: 'Deload Recommended',
      headline: 'Optional light recovery / deload week suggested',
      explanation:
        'Multiple signals (fatigue, sleep, workload, or multi-lift performance dips) suggest recovery is lagging behind training stress.',
      optionalGuidance:
        'Optional reset for 4–7 days: keep movements familiar, cut working sets by ~30–40% (1–2 fewer sets each), trim top weights ~10–15%, and stop at 3–4 RIR.',
      indicators,
      triggeredCount: nonPainTriggered,
      shouldRecommendDeload: true,
    };
  }

  if (nonPainTriggered === 2) {
    return {
      status: 'Consider Volume Trim',
      headline: 'Recovery looks slightly strained — consider trimming 1 set/exercise',
      explanation:
        'Two recovery/performance signals are elevated. A brief volume trim or an extra rest day can restore momentum without resetting weights.',
      optionalGuidance:
        'Hold current weights, leave 2–3 RIR on working sets, and drop 1 set on secondary exercises today.',
      indicators,
      triggeredCount: nonPainTriggered,
      shouldRecommendDeload: false,
    };
  }

  if (nonPainTriggered === 1) {
    return {
      status: 'Monitor Recovery',
      headline: 'One mild recovery note — continue normally with form focus',
      explanation: 'Most markers look healthy; keep an eye on the flagged item over your next 1–2 sessions.',
      optionalGuidance: 'Train as planned and stop sets 1–2 reps short of technical breakdown.',
      indicators,
      triggeredCount: nonPainTriggered,
      shouldRecommendDeload: false,
    };
  }

  return {
    status: 'Normal Training',
    headline: 'Recovery markers look supportive',
    explanation:
      recent14.length === 0
        ? 'No fatigue or performance strain signals detected (limited recent history).'
        : 'Sleep, fatigue, workload, and performance trends support normal progression.',
    optionalGuidance: 'Proceed with your routine targets using clean technique.',
    indicators,
    triggeredCount: 0,
    shouldRecommendDeload: false,
  };
};
