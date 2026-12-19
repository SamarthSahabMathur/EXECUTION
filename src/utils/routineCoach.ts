import { Routine, WorkoutDay } from './storage';
import { getLocalDate } from './time';
import type { WeeklySchedule } from './weeklySchedule';
import { getWeekdayKey, normalizeWeeklySchedule } from './weeklySchedule';
import { normalizeName, resolveId } from './exerciseDb';
import {
  analyzeMuscleRecovery,
  getExerciseMuscleProfile,
  MUSCLE_DISPLAY_NAMES,
  MuscleGroup,
  MuscleRecoverySummary,
} from './muscleRecovery';
import {
  DeloadReadinessReport,
  evaluateDeloadReadiness,
} from './performanceIntelligence';

export interface AlternativeRoutineOption {
  routine: Routine;
  note: string;
  isReady: boolean;
  recentlyTrainedOverlap: MuscleGroup[];
}

export interface NextWorkoutSuggestion {
  type: 'routine' | 'rest' | 'create_routine';
  recommendedRoutine: Routine | null;
  alternativeRoutines: AlternativeRoutineOption[];
  headline: string;
  badge: string;
  reasonSummary: string;
  details: string[];
  muscleFocus: string[];
  daysSinceLastWorkout: number | null;
  lastCompletedSessionName: string | null;
  deloadReport: DeloadReadinessReport;
  muscleRecovery: MuscleRecoverySummary;
  consecutiveTrainingDays: number;
}

export const orderRoutinesForSplit = (routines: Routine[]): Routine[] => {
  return [...(routines || [])]
    .map((r, idx) => ({ routine: r, idx }))
    .sort((a, b) => {
      const ao = typeof a.routine.sequenceOrder === 'number' ? a.routine.sequenceOrder : a.idx;
      const bo = typeof b.routine.sequenceOrder === 'number' ? b.routine.sequenceOrder : b.idx;
      return ao - bo;
    })
    .map((x) => x.routine);
};

const hasCompletedActivity = (session: WorkoutDay): boolean =>
  (session.exercises || []).some((e) =>
    (e.sets || []).some((s) => s.completed && (s.reps > 0 || (s.duration ?? 0) > 0))
  );

export const matchSessionToRoutineIndex = (
  session: WorkoutDay,
  orderedRoutines: Routine[]
): number => {
  if (!session || orderedRoutines.length === 0) return -1;
  const sessionNorm = normalizeName(session.name || '');

  // 1. Exact name match
  const exactIdx = orderedRoutines.findIndex((r) => normalizeName(r.name) === sessionNorm);
  if (exactIdx !== -1) return exactIdx;

  // 2. Partial / base name match (e.g. "Push A (Modified)" vs "Push A")
  const partialIdx = orderedRoutines.findIndex((r) => {
    const rn = normalizeName(r.name);
    return rn.length >= 3 && (sessionNorm.includes(rn) || rn.includes(sessionNorm));
  });
  if (partialIdx !== -1) return partialIdx;

  // 3. Exercise list similarity (>= 50% overlap)
  const sessionIds = new Set((session.exercises || []).map((e) => resolveId(e.name)));
  if (sessionIds.size === 0) return -1;

  let bestIdx = -1;
  let bestScore = 0;
  orderedRoutines.forEach((r, idx) => {
    const planned = (r.plannedExercises || []).map(resolveId);
    if (planned.length === 0) return;
    const overlap = planned.filter((id) => sessionIds.has(id)).length;
    const ratio = overlap / Math.max(planned.length, sessionIds.size);
    if (ratio >= 0.45 && ratio > bestScore) {
      bestScore = ratio;
      bestIdx = idx;
    }
  });

  return bestIdx;
};

const evaluateRoutineOverlap = (
  routine: Routine,
  muscleRecovery: MuscleRecoverySummary
): {
  primaryMuscles: MuscleGroup[];
  recentlyTrainedOverlap: MuscleGroup[];
  recoveringOverlap: MuscleGroup[];
  readyScore: number;
} => {
  const muscleScores: Partial<Record<MuscleGroup, number>> = {};
  for (const name of routine.plannedExercises || []) {
    const prof = getExerciseMuscleProfile(name);
    for (const m of prof.primaryMuscles) {
      muscleScores[m] = (muscleScores[m] ?? 0) + 1;
    }
  }
  const primaryMuscles = (Object.entries(muscleScores) as [MuscleGroup, number][])
    .sort((a, b) => b[1] - a[1])
    .map(([m]) => m);

  const recentlyTrainedOverlap: MuscleGroup[] = [];
  const recoveringOverlap: MuscleGroup[] = [];
  for (const m of primaryMuscles) {
    const st = muscleRecovery.muscles[m]?.status;
    if (st === 'Recently Trained') recentlyTrainedOverlap.push(m);
    else if (st === 'Recovery in Progress') recoveringOverlap.push(m);
  }

  // Higher score = better readiness
  const readyScore =
    recentlyTrainedOverlap.length * -3 +
    recoveringOverlap.length * -1 +
    primaryMuscles.length * 0.2;

  return {
    primaryMuscles,
    recentlyTrainedOverlap,
    recoveringOverlap,
    readyScore,
  };
};

const countConsecutiveTrainingDays = (
  completedHistory: WorkoutDay[],
  now: number
): number => {
  if (completedHistory.length === 0) return 0;
  const dateSet = new Set(completedHistory.map((d) => getLocalDate(new Date(d.date))));
  const todayStr = getLocalDate(new Date(now));
  let cursor = new Date(now);
  // Start checking from today if worked out today, otherwise from yesterday
  if (!dateSet.has(todayStr)) {
    cursor = new Date(now - 86400000);
  }
  let streak = 0;
  while (dateSet.has(getLocalDate(cursor)) && streak < 14) {
    streak++;
    cursor = new Date(cursor.getTime() - 86400000);
  }
  return streak;
};

/**
 * Intelligent next-workout coach for self-guided trainees.
 * Combines saved routine sequence, last session time gap, muscle recovery overlap,
 * recent sleep/fatigue signals, rest-day pacing, and safe ramp-in after breaks.
 */
export const suggestNextWorkout = (params: {
  routines: Routine[];
  history: WorkoutDay[];
  restDays?: string[] | Record<string, boolean>;
  weeklySchedule?: WeeklySchedule;
  now?: number;
  latestSleepHours?: number;
  latestFatigue?: number;
}): NextWorkoutSuggestion => {
  const now = params.now ?? Date.now();
  const orderedRoutines = orderRoutinesForSplit(params.routines || []);
  const completedHistory = [...(params.history || [])]
    .filter((s) => typeof s.date === 'number' && hasCompletedActivity(s))
    .sort((a, b) => a.date - b.date);

  const muscleRecovery = analyzeMuscleRecovery(completedHistory, {
    now,
    latestSleepHours: params.latestSleepHours,
    latestFatigue: params.latestFatigue,
  });
  const deloadReport = evaluateDeloadReadiness({
    history: completedHistory,
    muscleRecovery,
    now,
    latestSleepHours: params.latestSleepHours,
    latestFatigue: params.latestFatigue,
  });

  const todayStr = getLocalDate(new Date(now));
  const todayWeekday = getWeekdayKey(new Date(now));
  const todayPlan = normalizeWeeklySchedule(params.weeklySchedule)[todayWeekday];
  const isScheduledRestToday = todayPlan.type === 'rest';
  const restDayList = Array.isArray(params.restDays)
    ? params.restDays
    : Object.keys(params.restDays || {}).filter((k) => Boolean((params.restDays as Record<string, boolean>)[k]));
  const isMarkedRestToday = restDayList.includes(todayStr);

  if (orderedRoutines.length === 0) {
    if (isMarkedRestToday || isScheduledRestToday) {
      return {
        type: 'rest',
        recommendedRoutine: null,
        alternativeRoutines: [],
        headline: 'Rest & Recovery Day',
        badge: 'Scheduled Rest Day',
        reasonSummary: isMarkedRestToday
          ? 'Today is marked as a rest day.'
          : 'Today is a rest day in your weekly schedule.',
        details: [
          isMarkedRestToday
            ? 'This is a one-time rest day saved for today.'
            : 'This rest day repeats every week until you change the schedule.',
          'Create a routine whenever you are ready to add a planned training day.',
        ],
        muscleFocus: [],
        daysSinceLastWorkout: null,
        lastCompletedSessionName: null,
        deloadReport,
        muscleRecovery,
        consecutiveTrainingDays: 0,
      };
    }
    return {
      type: 'create_routine',
      recommendedRoutine: null,
      alternativeRoutines: [],
      headline: 'Create Your Split',
      badge: 'Setup Needed',
      reasonSummary: 'Add your first workout routine so Coach can sequence your Push/Pull/Legs or Upper/Lower days automatically.',
      details: ['Tap My Routines or Plan to save 2–6 routines in your weekly split order.'],
      muscleFocus: [],
      daysSinceLastWorkout: null,
      lastCompletedSessionName: null,
      deloadReport,
      muscleRecovery,
      consecutiveTrainingDays: 0,
    };
  }

  const lastSession = completedHistory[completedHistory.length - 1] ?? null;
  const daysSinceLastWorkout = lastSession
    ? Math.max(0, Math.floor((now - lastSession.date) / 86400000))
    : null;
  const trainedToday = lastSession
    ? getLocalDate(new Date(lastSession.date)) === todayStr
    : false;
  const consecutiveDays = countConsecutiveTrainingDays(completedHistory, now);

  // Determine the cyclic next routine from saved order
  const lastRoutineIdx = lastSession ? matchSessionToRoutineIndex(lastSession, orderedRoutines) : -1;
  const cyclicIdx =
    lastRoutineIdx !== -1 ? (lastRoutineIdx + 1) % orderedRoutines.length : 0;
  const cyclicRoutine = orderedRoutines[cyclicIdx];

  // Score all routines by muscle readiness & time since last performed
  const evaluations = orderedRoutines.map((r, idx) => {
    const overlap = evaluateRoutineOverlap(r, muscleRecovery);
    const lastMatchedSession = [...completedHistory]
      .reverse()
      .find((s) => matchSessionToRoutineIndex(s, orderedRoutines) === idx);
    const daysSinceThisRoutine = lastMatchedSession
      ? Math.max(0, Math.round((now - lastMatchedSession.date) / 86400000))
      : 99;
    return {
      routine: r,
      idx,
      overlap,
      daysSinceThisRoutine,
    };
  });

  const cyclicEval = evaluations[cyclicIdx];
  const scheduledRoutineEval = todayPlan.type === 'routine'
    ? evaluations.find((evaluation) => evaluation.routine.id === todayPlan.routineId)
    : undefined;
  const plannedEval = scheduledRoutineEval ?? cyclicEval;

  // Use today's scheduled routine when available, then allow recovery needs to choose a fresher alternative.
  let selectedEval = plannedEval;
  let swappedForRecovery = false;
  if (
    plannedEval.overlap.recentlyTrainedOverlap.length > 0 &&
    orderedRoutines.length > 1
  ) {
    const fresherAlt = evaluations
      .filter((e) => e.idx !== plannedEval.idx && e.overlap.recentlyTrainedOverlap.length === 0)
      .sort((a, b) => b.daysSinceThisRoutine - a.daysSinceThisRoutine)[0];
    if (fresherAlt) {
      selectedEval = fresherAlt;
      swappedForRecovery = true;
    }
  }

  // Evaluate whether Rest Day is the smartest primary call right now
  const latestFatigue = params.latestFatigue ?? lastSession?.fatigue;
  const latestSleep = params.latestSleepHours ?? lastSession?.sleepHours;
  const severeRecoveryStrain =
    (typeof latestFatigue === 'number' && latestFatigue >= 4 && typeof latestSleep === 'number' && latestSleep > 0 && latestSleep < 6) ||
    (consecutiveDays >= 4 && (deloadReport.triggeredCount >= 2 || (typeof latestFatigue === 'number' && latestFatigue >= 4)));

  const shouldRecommendRest =
    isMarkedRestToday ||
    isScheduledRestToday ||
    trainedToday ||
    severeRecoveryStrain ||
    (orderedRoutines.length >= 2 &&
      evaluations.every((e) => e.overlap.recentlyTrainedOverlap.length > 0) &&
      (daysSinceLastWorkout ?? 1) === 0);

  const alternativeRoutines: AlternativeRoutineOption[] = orderedRoutines
    .map((r) => {
      const ov = evaluations.find((e) => e.routine.id === r.id)!;
      const isScheduledToday = scheduledRoutineEval?.routine.id === r.id;
      const isNextInOrder = r.id === cyclicRoutine.id;
      let note = '';
      if (ov.overlap.recentlyTrainedOverlap.length > 0) {
        const names = ov.overlap.recentlyTrainedOverlap.map((m) => MUSCLE_DISPLAY_NAMES[m]).join(', ');
        note = `${names} trained <24h ago`;
      } else if (isScheduledToday) {
        note = 'Planned for today';
      } else if (isNextInOrder) {
        note = 'Next in your split order';
      } else if (ov.daysSinceThisRoutine >= 99) {
        note = 'Not logged recently';
      } else {
        note = `Last done ${ov.daysSinceThisRoutine}d ago`;
      }
      return {
        routine: r,
        note,
        isReady: ov.overlap.recentlyTrainedOverlap.length === 0,
        recentlyTrainedOverlap: ov.overlap.recentlyTrainedOverlap,
      };
    });

  const buildDetails = (targetEval: typeof selectedEval): string[] => {
    const details: string[] = [];
    if (lastSession) {
      const gapText =
        daysSinceLastWorkout === 0
          ? 'earlier today'
          : daysSinceLastWorkout === 1
          ? 'yesterday'
          : `${daysSinceLastWorkout} days ago`;
      details.push(`Last completed session: ${lastSession.name} (${gapText}).`);
    } else {
      details.push(scheduledRoutineEval
        ? `No prior completed workouts found — ${scheduledRoutineEval.routine.name} is on today's schedule.`
        : 'No prior completed workouts found — starting at routine #1 of your split.');
    }

    if (isScheduledRestToday) {
      details.push('Your weekly schedule marks today as a rest day.');
    } else if (scheduledRoutineEval) {
      details.push(`${scheduledRoutineEval.routine.name} is assigned to ${todayWeekday.charAt(0).toUpperCase() + todayWeekday.slice(1)} in your weekly schedule.`);
    } else if (todayPlan.type === 'routine') {
      details.push('The routine assigned to today is no longer available; falling back to your saved split order.');
    }

    if (swappedForRecovery) {
      const overlapNames = plannedEval.overlap.recentlyTrainedOverlap
        .map((m) => MUSCLE_DISPLAY_NAMES[m])
        .join(', ');
      details.push(
        `Planned routine (${plannedEval.routine.name}) overlaps with recently trained ${overlapNames}; suggesting ${targetEval.routine.name} gives those muscles more time before training them again.`
      );
    } else if (!scheduledRoutineEval && lastRoutineIdx !== -1 && orderedRoutines.length > 1) {
      details.push(
        `Follows your saved sequence after ${orderedRoutines[lastRoutineIdx].name}.`
      );
    }

    if (targetEval.overlap.primaryMuscles.length > 0) {
      const targetSummary = targetEval.overlap.primaryMuscles
        .slice(0, 3)
        .map((m) => `${MUSCLE_DISPLAY_NAMES[m]} (${muscleRecovery.muscles[m]?.status ?? 'Ready'})`)
        .join(' • ');
      details.push(`Muscle status: ${targetSummary}.`);
    }

    if (daysSinceLastWorkout !== null && daysSinceLastWorkout >= 14) {
      details.push(
        `Returning after ${daysSinceLastWorkout} days off: warm up thoroughly and leave 2–3 reps in reserve today.`
      );
    } else if (daysSinceLastWorkout !== null && daysSinceLastWorkout >= 7) {
      details.push(
        `${daysSinceLastWorkout} days since your last session — hold current weights and ease back into rhythm.`
      );
    }

    if (deloadReport.triggeredCount >= 2 || deloadReport.status === 'Pain Safety Pause') {
      details.push(`Recovery note: ${deloadReport.headline}`);
    }

    return details;
  };

  if (shouldRecommendRest) {
    const restReasons: string[] = [];
    if (isMarkedRestToday) {
      restReasons.push('Today is logged as a planned Rest Day.');
    } else if (isScheduledRestToday) {
      restReasons.push('Today is a rest day in your weekly schedule.');
    } else if (trainedToday && lastSession) {
      restReasons.push(`You already completed ${lastSession.name} today — recovery helps lock in that training stimulus.`);
    } else if (severeRecoveryStrain) {
      restReasons.push(
        `${consecutiveDays} consecutive training day(s) paired with elevated fatigue or short sleep suggest taking a lighter recovery day first.`
      );
    } else {
      restReasons.push('Major muscle groups from your split were trained very recently.');
    }

    const details = buildDetails(selectedEval);
    if (deloadReport.shouldRecommendDeload) {
      details.push(deloadReport.optionalGuidance);
    }

    return {
      type: 'rest',
      recommendedRoutine: selectedEval.routine,
      alternativeRoutines,
      headline: isMarkedRestToday || isScheduledRestToday ? 'Rest & Recovery Day' : `Rest Day (Next up: ${selectedEval.routine.name})`,
      badge: severeRecoveryStrain ? 'Recovery Priority' : 'Rest Recommended',
      reasonSummary: restReasons[0],
      details,
      muscleFocus: selectedEval.overlap.primaryMuscles
        .slice(0, 3)
        .map((m) => MUSCLE_DISPLAY_NAMES[m]),
      daysSinceLastWorkout,
      lastCompletedSessionName: lastSession?.name ?? null,
      deloadReport,
      muscleRecovery,
      consecutiveTrainingDays: consecutiveDays,
    };
  }

  let badge = 'Up Next in Split';
  let reasonSummary = `Follows ${lastSession ? lastSession.name : 'your saved split order'} with primary muscles ready to train.`;

  if (swappedForRecovery) {
    badge = 'Smart Rotation';
    reasonSummary = `${plannedEval.routine.name} is planned next, but its main muscles were trained within 24 hours. ${selectedEval.routine.name} gives them more recovery time.`;
  } else if (scheduledRoutineEval) {
    badge = 'Scheduled Today';
    reasonSummary = `${selectedEval.routine.name} is assigned to today in your weekly schedule.`;
  } else if (!lastSession) {
    badge = 'Start Here';
    reasonSummary = `Starting at routine #1 (${selectedEval.routine.name}) from your saved plan.`;
  } else if (daysSinceLastWorkout !== null && daysSinceLastWorkout >= 7) {
    badge = 'Ramp-In Session';
    reasonSummary = `${daysSinceLastWorkout} days since your last session (${lastSession.name}) — ease back in with ${selectedEval.routine.name} at controlled effort.`;
  } else if (deloadReport.status === 'Consider Volume Trim' || deloadReport.status === 'Deload Recommended') {
    badge = 'Lighter Session Suggested';
    reasonSummary = `${selectedEval.routine.name} is next in your plan, with a suggested 1-set trim or lighter effort due to recent fatigue/sleep signals.`;
  }

  return {
    type: 'routine',
    recommendedRoutine: selectedEval.routine,
    alternativeRoutines: alternativeRoutines.filter((a) => a.routine.id !== selectedEval.routine.id),
    headline: selectedEval.routine.name,
    badge,
    reasonSummary,
    details: buildDetails(selectedEval),
    muscleFocus: selectedEval.overlap.primaryMuscles
      .slice(0, 3)
      .map((m) => MUSCLE_DISPLAY_NAMES[m]),
    daysSinceLastWorkout,
    lastCompletedSessionName: lastSession?.name ?? null,
    deloadReport,
    muscleRecovery,
    consecutiveTrainingDays: consecutiveDays,
  };
};
