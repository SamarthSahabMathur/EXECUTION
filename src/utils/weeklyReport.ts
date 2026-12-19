import { Routine, WorkoutDay } from './storage';
import type { WeeklySchedule } from './weeklySchedule';
import { getLocalDate } from './time';
import {
  computeExerciseSessionMetrics,
  getExerciseMeta,
} from './exerciseDb';
import {
  analyzeMuscleRecovery,
  MUSCLE_DISPLAY_NAMES,
  MuscleRecoverySummary,
} from './muscleRecovery';
import {
  analyzeExercisePerformance,
  DeloadReadinessReport,
  evaluateDeloadReadiness,
  ExercisePerformanceReport,
} from './performanceIntelligence';
import {
  calculateTargets,
  evaluateWeightCalibration,
  CalibrationResult,
} from './nutrition';
import { suggestNextWorkout } from './routineCoach';

export interface WeeklyStrengthHighlight {
  exerciseName: string;
  trendStatus: ExercisePerformanceReport['trendStatus'];
  detail: string;
}

export interface WeeklyCoachReport {
  generatedAt: number;
  windowLabel: string;
  trainingSummary: {
    sessionsCompleted: number;
    targetSessionsPerWeek: number;
    totalWorkingSets: number;
    totalWeightedVolumeKg: number;
    avgSessionDurationMin: number | null;
    restDaysLogged: number;
  };
  strengthProgress: {
    improved: WeeklyStrengthHighlight[];
    steady: WeeklyStrengthHighlight[];
    attentionNeeded: WeeklyStrengthHighlight[];
  };
  muscleWorkload: {
    summary: MuscleRecoverySummary;
    topWorked: { label: string; sets: number }[];
    highVolumeWarnings: string[];
    unworkedMajorMuscles: string[];
  };
  recoveryOverview: {
    avgSleepHours: number | null;
    sleepLoggedCount: number;
    avgFatigue: number | null;
    fatigueLoggedCount: number;
    deloadReport: DeloadReadinessReport;
  };
  nutritionSummary: {
    daysLoggedOutOf7: number;
    targetCalories: number;
    targetProtein: number;
    avgCalories: number | null;
    avgProtein: number | null;
    avgCarbs: number | null;
    avgFat: number | null;
    proteinOnTargetDays: number;
    calorieOnTargetDays: number;
    weightCalibration: CalibrationResult | null;
    correlationalNote: string;
  };
  coachObservations: string[];
  nextWeekRecommendations: string[];
  dataCompleteness: {
    hasWorkouts: boolean;
    hasNutrition: boolean;
    hasWeightTrend: boolean;
    notes: string[];
  };
}

/**
 * Generates an honest, strictly evidence-grounded weekly AI Coach Report.
 * Every numeric statement comes directly from stored sessions, nutrition logs, and weigh-ins.
 */
export const generateWeeklyCoachReport = (params: {
  history: WorkoutDay[];
  nutritionLogs: Record<string, any>;
  weightLogs?: { date: string; weight: number }[] | Record<string, number>;
  restDays?: string[] | Record<string, boolean>;
  routines?: Routine[];
  weeklySchedule?: WeeklySchedule;
  userGoals?: any;
  now?: number;
}): WeeklyCoachReport => {
  const now = params.now ?? Date.now();
  const sevenDaysMs = 7 * 86400000;

  // Build trailing 7 calendar local dates [today-6 .. today]
  const weekDates: string[] = [];
  for (let i = 6; i >= 0; i--) {
    weekDates.push(getLocalDate(new Date(now - i * 86400000)));
  }
  const weekDateSet = new Set(weekDates);

  const windowStartLabel = new Date(now - 6 * 86400000).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
  });
  const windowEndLabel = new Date(now).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
  });

  // 1. Filter completed sessions inside trailing 7 days
  const allHistory = [...(params.history || [])].sort((a, b) => a.date - b.date);
  const weekSessions = allHistory.filter((s) => {
    if (typeof s.date !== 'number') return false;
    const localDay = getLocalDate(new Date(s.date));
    const inDateWindow = weekDateSet.has(localDay) || (now - s.date <= sevenDaysMs && now >= s.date);
    const hasSets = (s.exercises || []).some((e) =>
      (e.sets || []).some((st) => st.completed && (st.reps > 0 || (st.duration ?? 0) > 0))
    );
    return inDateWindow && hasSets;
  });

  // Normalize weightLogs to { [date]: weight } map AND sorted array
  const weightMap: Record<string, number> = Array.isArray(params.weightLogs)
    ? Object.fromEntries(params.weightLogs.map((w) => [w.date, w.weight]))
    : { ...(params.weightLogs || {}) };
  const sortedWeights = Object.entries(weightMap)
    .filter(([, w]) => typeof w === 'number' && w > 0)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const latestBw =
    sortedWeights.length > 0
      ? sortedWeights[sortedWeights.length - 1][1]
      : params.userGoals?.current_weight || params.userGoals?.weight || 0;

  let totalWorkingSets = 0;
  let totalWeightedVolumeKg = 0;
  const durationsMin: number[] = [];
  const weekExerciseNames = new Set<string>();

  for (const session of weekSessions) {
    if (
      typeof session.startTime === 'number' &&
      typeof session.endTime === 'number' &&
      session.endTime > session.startTime
    ) {
      const mins = Math.round((session.endTime - session.startTime) / 60000);
      if (mins >= 5 && mins <= 240) durationsMin.push(mins);
    }

    for (const ex of session.exercises || []) {
      weekExerciseNames.add(ex.name);
      const meta = getExerciseMeta(ex.name);
      const metrics = computeExerciseSessionMetrics(ex.sets || [], meta, latestBw > 0 ? latestBw : undefined);
      totalWorkingSets += metrics.workingSetsCount;
      totalWeightedVolumeKg += metrics.totalVolume;
    }
  }

  const targetSessionsPerWeek =
    params.routines && params.routines.length >= 2 && params.routines.length <= 6
      ? params.routines.length
      : 4;

  const restDayList = Array.isArray(params.restDays)
    ? params.restDays
    : Object.keys(params.restDays || {}).filter((k) => Boolean((params.restDays as Record<string, boolean>)[k]));
  const restDaysLogged = restDayList.filter((d) => weekDateSet.has(d)).length;

  // 2. Strength & performance intelligence for exercises performed this week
  const improved: WeeklyStrengthHighlight[] = [];
  const steady: WeeklyStrengthHighlight[] = [];
  const attentionNeeded: WeeklyStrengthHighlight[] = [];

  for (const exName of Array.from(weekExerciseNames)) {
    const perf = analyzeExercisePerformance(exName, allHistory, {
      bodyweightKg: latestBw > 0 ? latestBw : undefined,
    });
    if (perf.sessionCount === 0 || !perf.latest) continue;
    const item: WeeklyStrengthHighlight = {
      exerciseName: perf.exerciseName,
      trendStatus: perf.trendStatus,
      detail:
        perf.sessionCount === 1
          ? `Baseline logged: ${perf.latest.bestSetLabel}`
          : `${perf.latest.bestSetLabel} — ${perf.comparableLoadTrend}`,
    };
    if (perf.trendStatus === 'Improving') {
      improved.push(item);
    } else if (
      perf.trendStatus === 'Plateaued' ||
      perf.trendStatus === 'Temporary Dip' ||
      perf.trendStatus === 'Regressing'
    ) {
      attentionNeeded.push(item);
    } else {
      steady.push(item);
    }
  }

  // 3. Muscle workload & recovery
  const muscleRecovery = analyzeMuscleRecovery(allHistory, { now });
  const topWorked = muscleRecovery.list
    .filter((m) => m.weeklyEffectiveSets > 0)
    .sort((a, b) => b.weeklyEffectiveSets - a.weeklyEffectiveSets)
    .slice(0, 5)
    .map((m) => ({ label: m.label, sets: m.weeklyEffectiveSets }));

  const highVolumeWarnings = muscleRecovery.highWorkloadMuscles.map(
    (m) =>
      `${MUSCLE_DISPLAY_NAMES[m]} reached ~${muscleRecovery.muscles[m].weeklyEffectiveSets} weighted sets in 7d (higher weekly workload).`
  );
  const unworkedMajorMuscles =
    weekSessions.length >= 2
      ? muscleRecovery.lowCoverageMuscles.map((m) => MUSCLE_DISPLAY_NAMES[m])
      : [];

  // 4. Recovery & Deload Readiness
  const sleepEntries = weekSessions
    .map((s) => s.sleepHours)
    .filter((v): v is number => typeof v === 'number' && v > 0);
  const fatigueEntries = weekSessions
    .map((s) => s.fatigue)
    .filter((v): v is number => typeof v === 'number' && v > 0);

  const avgSleepHours =
    sleepEntries.length > 0
      ? Math.round((sleepEntries.reduce((a, b) => a + b, 0) / sleepEntries.length) * 10) / 10
      : null;
  const avgFatigue =
    fatigueEntries.length > 0
      ? Math.round((fatigueEntries.reduce((a, b) => a + b, 0) / fatigueEntries.length) * 10) / 10
      : null;

  const deloadReport = evaluateDeloadReadiness({
    history: allHistory,
    muscleRecovery,
    now,
  });

  // 5. Nutrition & Bodyweight Calibration Integration
  const computedTargets =
    params.userGoals?.weight && params.userGoals?.height && params.userGoals?.age
      ? calculateTargets(params.userGoals)
      : null;

  const targetCalories = Math.round(
    params.userGoals?.targetCalories || computedTargets?.calories || 2200
  );
  const targetProtein = Math.round(
    params.userGoals?.targetProtein || computedTargets?.protein || 130
  );

  const loggedNutDays = weekDates
    .map((d) => ({ date: d, log: params.nutritionLogs?.[d] }))
    .filter((x) => x.log && ((x.log.calories || 0) > 0 || (x.log.protein || 0) > 0));

  const daysLoggedOutOf7 = loggedNutDays.length;
  const avgCalories =
    daysLoggedOutOf7 > 0
      ? Math.round(loggedNutDays.reduce((s, x) => s + (x.log.calories || 0), 0) / daysLoggedOutOf7)
      : null;
  const avgProtein =
    daysLoggedOutOf7 > 0
      ? Math.round(loggedNutDays.reduce((s, x) => s + (x.log.protein || 0), 0) / daysLoggedOutOf7)
      : null;
  const avgCarbs =
    daysLoggedOutOf7 > 0
      ? Math.round(loggedNutDays.reduce((s, x) => s + (x.log.carbs || 0), 0) / daysLoggedOutOf7)
      : null;
  const avgFat =
    daysLoggedOutOf7 > 0
      ? Math.round(loggedNutDays.reduce((s, x) => s + (x.log.fat || 0), 0) / daysLoggedOutOf7)
      : null;

  const proteinOnTargetDays = loggedNutDays.filter(
    (x) => (x.log.protein || 0) >= targetProtein * 0.9
  ).length;
  const calorieOnTargetDays = loggedNutDays.filter(
    (x) =>
      targetCalories > 0 &&
      Math.abs((x.log.calories || 0) - targetCalories) <= Math.max(200, targetCalories * 0.12)
  ).length;

  const weightCalibration =
    sortedWeights.length > 0
      ? evaluateWeightCalibration({
          weightLogs: weightMap,
          goal: params.userGoals?.goal_type || params.userGoals?.mode || 'recomp',
          currentTargetCalories: targetCalories,
          bmr: computedTargets?.bmr,
          nutritionLogs: params.nutritionLogs,
          referenceDateMs: now,
        })
      : null;

  const hasValidWeightTrend =
    weightCalibration !== null &&
    weightCalibration.status !== 'insufficient_data' &&
    weightCalibration.estimatedWeeklyChangeKg !== null;

  let correlationalNote = '';
  if (daysLoggedOutOf7 === 0) {
    correlationalNote =
      'No nutrition days logged in the past 7 days — log meals to connect protein & energy intake with workout recovery.';
  } else if (daysLoggedOutOf7 < 3) {
    correlationalNote = `Partial nutrition data (${daysLoggedOutOf7}/7 days logged). Log at least 4–5 days per week before adjusting nutrition targets.`;
  } else {
    const protGap = targetProtein - (avgProtein ?? 0);
    if (protGap >= 20 && weekSessions.length >= 2) {
      correlationalNote = `Average protein was ~${avgProtein}g vs ${targetProtein}g target across ${daysLoggedOutOf7}/7 logged days while training ${weekSessions.length}x — closing that protein gap may help muscle recovery.`;
    } else if (proteinOnTargetDays >= Math.ceil(daysLoggedOutOf7 * 0.7)) {
      correlationalNote = `Strong protein consistency (${proteinOnTargetDays}/${daysLoggedOutOf7} logged days within target range, avg ~${avgProtein}g/day) supporting training recovery.`;
    } else {
      correlationalNote = `Logged ${daysLoggedOutOf7}/7 days averaging ~${avgCalories} kcal and ~${avgProtein}g protein/day.`;
    }
    if (hasValidWeightTrend && weightCalibration.estimatedWeeklyChangeKg !== null) {
      const sign = weightCalibration.estimatedWeeklyChangeKg > 0 ? '+' : '';
      correlationalNote += ` 7-day bodyweight trend: ${sign}${weightCalibration.estimatedWeeklyChangeKg} kg/wk.`;
    }
  }

  // 6. Data completeness & strictly grounded Coach Observations
  const completenessNotes: string[] = [];
  if (weekSessions.length === 0) completenessNotes.push('No completed workouts logged in the past 7 days.');
  if (sleepEntries.length === 0 && weekSessions.length > 0) completenessNotes.push('Sleep hours were not logged with this week’s workouts.');
  if (daysLoggedOutOf7 < 4) completenessNotes.push(`Nutrition logged on ${daysLoggedOutOf7}/7 days (partial intake picture).`);
  if (!hasValidWeightTrend) completenessNotes.push('Need regular weigh-ins across 2 weeks for reliable 7-day weight calibration.');

  const coachObservations: string[] = [];
  if (weekSessions.length > 0) {
    coachObservations.push(
      `Completed ${weekSessions.length} workout session${weekSessions.length !== 1 ? 's' : ''} totaling ${totalWorkingSets} working sets.`
    );
  } else {
    coachObservations.push('No completed workouts recorded this week — consistency matters most when resuming.');
  }

  if (improved.length > 0) {
    coachObservations.push(
      `${improved.length} exercise${improved.length !== 1 ? 's' : ''} showed clear upward progression (${improved.slice(0, 2).map((i) => i.exerciseName).join(', ')}).`
    );
  }
  if (attentionNeeded.length > 0) {
    coachObservations.push(
      `${attentionNeeded.length} movement${attentionNeeded.length !== 1 ? 's' : ''} showed a plateau or dip (${attentionNeeded.slice(0, 2).map((i) => i.exerciseName).join(', ')}).`
    );
  }
  if (deloadReport.triggeredCount >= 2 || deloadReport.status === 'Pain Safety Pause') {
    coachObservations.push(deloadReport.explanation);
  } else if (avgSleepHours !== null && avgSleepHours < 6.5) {
    coachObservations.push(
      `Average logged sleep around workouts was ${avgSleepHours}h — adding sleep may improve bar speed and set recovery.`
    );
  }
  if (daysLoggedOutOf7 >= 3 && avgProtein !== null && avgProtein < targetProtein * 0.85) {
    coachObservations.push(
      `Protein averaged ~${avgProtein}g/day on logged days vs ${targetProtein}g target — prioritize affordable high-protein staples.`
    );
  }

  // 7. Next-Week Recommendations grounded in routineCoach + report
  const nextUp = suggestNextWorkout({
    routines: params.routines || [],
    history: allHistory,
    restDays: params.restDays,
    weeklySchedule: params.weeklySchedule,
    now,
  });

  const nextWeekRecommendations: string[] = [];
  if (nextUp.recommendedRoutine) {
    nextWeekRecommendations.push(
      `Start your next training day with ${nextUp.recommendedRoutine.name} (${nextUp.muscleFocus.join(', ') || 'full sequence'}).`
    );
  } else {
    nextWeekRecommendations.push('Save 2–4 routines in Plan/My Routines so Coach can guide your split rotation.');
  }

  if (deloadReport.shouldRecommendDeload) {
    nextWeekRecommendations.push(deloadReport.optionalGuidance);
  } else if (deloadReport.status === 'Consider Volume Trim') {
    nextWeekRecommendations.push(
      'Keep working weights steady early next week and trim 1 accessory set if fatigue stays high.'
    );
  } else if (improved.length > 0) {
    nextWeekRecommendations.push(
      `Continue patient double progression on ${improved[0].exerciseName} (~1–2 clean RIR before adding weight).`
    );
  }

  if (daysLoggedOutOf7 < 4 || (avgProtein !== null && avgProtein < targetProtein * 0.9)) {
    nextWeekRecommendations.push(
      `Aim for ${targetProtein}g protein on at least 5 of 7 days (e.g., extra paneer/soya/dal/eggs/whey).`
    );
  }

  if (unworkedMajorMuscles.length > 0 && weekSessions.length >= 3) {
    nextWeekRecommendations.push(
      `Check weekly split balance: ${unworkedMajorMuscles.slice(0, 3).join(', ')} had no direct logged work in the last 7 days.`
    );
  }

  return {
    generatedAt: now,
    windowLabel: `${windowStartLabel} – ${windowEndLabel}`,
    trainingSummary: {
      sessionsCompleted: weekSessions.length,
      targetSessionsPerWeek,
      totalWorkingSets,
      totalWeightedVolumeKg: Math.round(totalWeightedVolumeKg),
      avgSessionDurationMin:
        durationsMin.length > 0
          ? Math.round(durationsMin.reduce((a, b) => a + b, 0) / durationsMin.length)
          : null,
      restDaysLogged,
    },
    strengthProgress: {
      improved,
      steady,
      attentionNeeded,
    },
    muscleWorkload: {
      summary: muscleRecovery,
      topWorked,
      highVolumeWarnings,
      unworkedMajorMuscles,
    },
    recoveryOverview: {
      avgSleepHours,
      sleepLoggedCount: sleepEntries.length,
      avgFatigue,
      fatigueLoggedCount: fatigueEntries.length,
      deloadReport,
    },
    nutritionSummary: {
      daysLoggedOutOf7,
      targetCalories,
      targetProtein,
      avgCalories,
      avgProtein,
      avgCarbs,
      avgFat,
      proteinOnTargetDays,
      calorieOnTargetDays,
      weightCalibration,
      correlationalNote,
    },
    coachObservations,
    nextWeekRecommendations,
    dataCompleteness: {
      hasWorkouts: weekSessions.length > 0,
      hasNutrition: daysLoggedOutOf7 > 0,
      hasWeightTrend: hasValidWeightTrend,
      notes: completenessNotes,
    },
  };
};
