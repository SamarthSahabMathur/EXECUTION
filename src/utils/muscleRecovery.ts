import { WorkoutDay } from './storage';

export type MuscleGroup =
  | 'chest'
  | 'back'
  | 'shoulders'
  | 'biceps'
  | 'triceps'
  | 'quads'
  | 'hamstrings'
  | 'glutes'
  | 'calves'
  | 'core'
  | 'forearms';

export const ALL_MUSCLE_GROUPS: MuscleGroup[] = [
  'chest',
  'back',
  'shoulders',
  'biceps',
  'triceps',
  'quads',
  'hamstrings',
  'glutes',
  'calves',
  'core',
  'forearms',
];

export const MUSCLE_DISPLAY_NAMES: Record<MuscleGroup, string> = {
  chest: 'Chest',
  back: 'Back',
  shoulders: 'Shoulders',
  biceps: 'Biceps',
  triceps: 'Triceps',
  quads: 'Quads',
  hamstrings: 'Hamstrings',
  glutes: 'Glutes',
  calves: 'Calves',
  core: 'Core',
  forearms: 'Forearms',
};

export interface ExerciseMuscleProfile {
  primaryMuscles: MuscleGroup[];
  secondaryMuscles: MuscleGroup[];
  involvement: Partial<Record<MuscleGroup, number>>;
  isMapped: boolean;
}

const profile = (
  primaryMuscles: MuscleGroup[],
  secondaryMuscles: MuscleGroup[] = []
): ExerciseMuscleProfile => {
  const involvement: Partial<Record<MuscleGroup, number>> = {};
  for (const m of primaryMuscles) {
    involvement[m] = 1.0;
  }
  for (const m of secondaryMuscles) {
    if (involvement[m] === undefined) {
      involvement[m] = 0.5;
    }
  }
  return {
    primaryMuscles,
    secondaryMuscles,
    involvement,
    isMapped: primaryMuscles.length > 0,
  };
};

export const normalizeMuscleExerciseKey = (nameOrId: string): string =>
  (nameOrId || '')
    .toLowerCase()
    .trim()
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ');

/**
 * Centralized anatomical mapping for all built-in exercises (IDs and names).
 * Primary muscles receive 1.0 effective set stimulus; secondary muscles receive 0.5.
 */
const BUILTIN_MUSCLE_PROFILES: Record<string, ExerciseMuscleProfile> = {
  // PUSH — Chest
  'bench press': profile(['chest'], ['shoulders', 'triceps']),
  'incline bench press': profile(['chest', 'shoulders'], ['triceps']),
  'decline bench press': profile(['chest'], ['triceps', 'shoulders']),
  'dumbbell press': profile(['chest'], ['shoulders', 'triceps']),
  'incline dumbbell press': profile(['chest', 'shoulders'], ['triceps']),
  'chest fly': profile(['chest'], ['shoulders']),
  'machine chest press': profile(['chest'], ['shoulders', 'triceps']),
  'pec deck fly': profile(['chest'], ['shoulders']),
  'cable fly': profile(['chest'], ['shoulders']),
  'push up': profile(['chest'], ['shoulders', 'triceps', 'core']),

  // PUSH — Shoulders
  'overhead press': profile(['shoulders'], ['triceps', 'core']),
  'dumbbell shoulder press': profile(['shoulders'], ['triceps']),
  'arnold press': profile(['shoulders'], ['triceps']),
  'machine shoulder press': profile(['shoulders'], ['triceps']),
  'lateral raise': profile(['shoulders'], []),
  'front raise': profile(['shoulders'], []),
  'upright row': profile(['shoulders'], ['back', 'biceps']),

  // PUSH — Triceps
  'tricep pushdown': profile(['triceps'], []),
  'overhead tricep extension': profile(['triceps'], []),
  'skull crusher': profile(['triceps'], []),
  'close grip bench press': profile(['triceps', 'chest'], ['shoulders']),
  'dips': profile(['triceps', 'chest'], ['shoulders']),
  'weighted dip': profile(['triceps', 'chest'], ['shoulders']),

  // PULL — Back & Rear Shoulders
  'pull up': profile(['back'], ['biceps', 'forearms']),
  'weighted pull up': profile(['back'], ['biceps', 'forearms']),
  'assisted pull up': profile(['back'], ['biceps', 'forearms']),
  'lat pulldown': profile(['back'], ['biceps', 'forearms']),
  'barbell row': profile(['back'], ['biceps', 'shoulders', 'forearms', 'core']),
  'dumbbell row': profile(['back'], ['biceps', 'shoulders', 'forearms']),
  'seated cable row': profile(['back'], ['biceps', 'shoulders', 'forearms']),
  't bar row': profile(['back'], ['biceps', 'shoulders', 'forearms']),
  'chest supported row': profile(['back'], ['biceps', 'shoulders']),
  'face pull': profile(['shoulders', 'back'], ['biceps']),
  'reverse fly': profile(['shoulders', 'back'], []),

  // PULL — Biceps
  'barbell curl': profile(['biceps'], ['forearms']),
  'dumbbell curl': profile(['biceps'], ['forearms']),
  'hammer curl': profile(['biceps', 'forearms'], []),
  'preacher curl': profile(['biceps'], ['forearms']),
  'cable curl': profile(['biceps'], ['forearms']),
  'concentration curl': profile(['biceps'], ['forearms']),

  // LEGS — Quads, Hamstrings, Glutes, Calves
  'squat': profile(['quads', 'glutes'], ['hamstrings', 'core']),
  'leg press': profile(['quads', 'glutes'], ['hamstrings']),
  'hack squat': profile(['quads'], ['glutes']),
  'leg extension': profile(['quads'], []),
  'lunges': profile(['quads', 'glutes'], ['hamstrings', 'core']),
  'bulgarian split squat': profile(['quads', 'glutes'], ['hamstrings', 'core']),
  'romanian deadlift': profile(['hamstrings', 'glutes'], ['back', 'forearms']),
  'leg curl': profile(['hamstrings'], []),
  'good morning': profile(['hamstrings', 'glutes'], ['back', 'core']),
  'hip thrust': profile(['glutes'], ['hamstrings']),
  'glute bridge': profile(['glutes'], ['hamstrings']),
  'deadlift': profile(['hamstrings', 'glutes', 'back'], ['quads', 'forearms', 'core']),
  'standing calf raise': profile(['calves'], []),
  'seated calf raise': profile(['calves'], []),
  'calf raise': profile(['calves'], []),

  // CORE
  'plank': profile(['core'], ['shoulders']),
  'ab wheel rollout': profile(['core'], ['shoulders']),
  'ab wheel': profile(['core'], ['shoulders']),
  'cable crunch': profile(['core'], []),
  'hanging leg raise': profile(['core'], ['forearms']),
  'leg raise': profile(['core'], []),
  'crunch': profile(['core'], []),
  'russian twist': profile(['core'], []),
  'mountain climber': profile(['core'], ['quads', 'shoulders']),
};

/**
 * Resolves primary and secondary muscle groups for built-in or custom exercises.
 * Uses conservative keyword inference for custom exercises rather than fabricating exact claims.
 */
export const getExerciseMuscleProfile = (
  nameOrId: string,
  fallbackMuscleHint?: string
): ExerciseMuscleProfile => {
  const key = normalizeMuscleExerciseKey(nameOrId);
  if (BUILTIN_MUSCLE_PROFILES[key]) {
    return BUILTIN_MUSCLE_PROFILES[key];
  }

  // Fallback keyword inference for custom exercises
  const hint = normalizeMuscleExerciseKey(fallbackMuscleHint || '');
  const text = `${key} ${hint}`.trim();

  if (text.includes('bench') || text.includes('chest') || text.includes('pec') || text.includes('pushup') || text.includes('push up')) {
    return profile(['chest'], ['shoulders', 'triceps']);
  }
  if (text.includes('shoulder') || text.includes('ohp') || text.includes('lateral') || text.includes('delt') || text.includes('military press')) {
    return profile(['shoulders'], ['triceps']);
  }
  if (text.includes('tricep') || text.includes('pushdown') || text.includes('skull') || text.includes('dip')) {
    return profile(['triceps'], ['chest', 'shoulders']);
  }
  if (text.includes('pull up') || text.includes('pullup') || text.includes('chin up') || text.includes('lat') || text.includes('row') || text.includes('back')) {
    return profile(['back'], ['biceps', 'forearms']);
  }
  if (text.includes('curl') || text.includes('bicep')) {
    return profile(['biceps'], ['forearms']);
  }
  if (text.includes('squat') || text.includes('leg press') || text.includes('quad') || text.includes('lunge') || text.includes('split squat')) {
    return profile(['quads', 'glutes'], ['hamstrings', 'core']);
  }
  if (text.includes('rdl') || text.includes('romanian') || text.includes('hamstring') || text.includes('leg curl')) {
    return profile(['hamstrings', 'glutes'], ['back']);
  }
  if (text.includes('deadlift')) {
    return profile(['hamstrings', 'glutes', 'back'], ['quads', 'forearms', 'core']);
  }
  if (text.includes('glute') || text.includes('hip thrust')) {
    return profile(['glutes'], ['hamstrings']);
  }
  if (text.includes('calf') || text.includes('calves')) {
    return profile(['calves'], []);
  }
  if (text.includes('plank') || text.includes('crunch') || text.includes('core') || text.includes('ab ') || text.includes('abs') || text.includes('leg raise')) {
    return profile(['core'], []);
  }
  if (text.includes('forearm') || text.includes('wrist')) {
    return profile(['forearms'], []);
  }

  return {
    primaryMuscles: [],
    secondaryMuscles: [],
    involvement: {},
    isMapped: false,
  };
};

export type RecoveryStatus =
  | 'Recently Trained'
  | 'Recovery in Progress'
  | 'Ready for Consideration'
  | 'Insufficient Data';

export interface MuscleRecoveryItem {
  muscle: MuscleGroup;
  label: string;
  weeklyEffectiveSets: number;
  directSetsLast7Days: number;
  sessionsLast7Days: number;
  lastTrainedTimestamp: number | null;
  hoursSinceLastTrained: number | null;
  lastSessionStimulus: number;
  status: RecoveryStatus;
  reason: string;
}

export interface MuscleRecoverySummary {
  muscles: Record<MuscleGroup, MuscleRecoveryItem>;
  list: MuscleRecoveryItem[];
  overallReadiness: 'Good' | 'Moderate' | 'Fatigued' | 'Insufficient Data';
  highWorkloadMuscles: MuscleGroup[];
  lowCoverageMuscles: MuscleGroup[];
  sessionsAnalyzedLast7Days: number;
  sessionsAnalyzedLast14Days: number;
}

const getSetRirValue = (s: { rir?: number; rpe?: number }): number | undefined => {
  if (typeof s.rir === 'number' && !Number.isNaN(s.rir)) return s.rir;
  if (typeof s.rpe === 'number' && !Number.isNaN(s.rpe)) return Math.max(0, 10 - s.rpe);
  return undefined;
};

/**
 * Evaluates recent training workload and conservative recovery status per muscle group.
 * Intentionally avoids fabricated percentage readiness scores or medical claims.
 */
export const analyzeMuscleRecovery = (
  history: WorkoutDay[],
  options: {
    now?: number;
    latestSleepHours?: number;
    latestFatigue?: number;
  } = {}
): MuscleRecoverySummary => {
  const now = options.now ?? Date.now();
  const sevenDaysMs = 7 * 86400000;
  const fourteenDaysMs = 14 * 86400000;

  const recent14 = (history || [])
    .filter((d) => typeof d.date === 'number' && d.date <= now + 86400000 && now - d.date <= fourteenDaysMs)
    .sort((a, b) => a.date - b.date);

  const recent7 = recent14.filter((d) => now - d.date <= sevenDaysMs);

  const accum: Record<
    MuscleGroup,
    {
      weeklyEffectiveSets: number;
      directSetsLast7Days: number;
      sessionIds7d: Set<string>;
      lastTrainedTimestamp: number | null;
      lastSessionStimulus: number;
      lastSessionDirect: boolean;
    }
  > = {} as any;

  for (const m of ALL_MUSCLE_GROUPS) {
    accum[m] = {
      weeklyEffectiveSets: 0,
      directSetsLast7Days: 0,
      sessionIds7d: new Set(),
      lastTrainedTimestamp: null,
      lastSessionStimulus: 0,
      lastSessionDirect: false,
    };
  }

  for (const session of recent14) {
    const isWithin7Days = now - session.date <= sevenDaysMs;
    const sessionStimulus: Partial<Record<MuscleGroup, number>> = {};
    const sessionDirect = new Set<MuscleGroup>();

    for (const ex of session.exercises || []) {
      const mProfile = getExerciseMuscleProfile(ex.name || ex.id);
      if (!mProfile.isMapped) continue;

      const workingSets = (ex.sets || []).filter(
        (s) => s.completed && s.type !== 'W'
      );
      if (workingSets.length === 0) continue;

      for (const s of workingSets) {
        const rir = getSetRirValue(s);
        // Slightly higher stimulus weight for high-effort sets (0-1 RIR); lower for warm-ish 4+ RIR
        const effortMult =
          rir === undefined ? 1.0 : rir <= 1 ? 1.15 : rir >= 4 ? 0.75 : 1.0;

        for (const [m, weight] of Object.entries(mProfile.involvement) as [MuscleGroup, number][]) {
          const stim = weight * effortMult;
          sessionStimulus[m] = (sessionStimulus[m] ?? 0) + stim;
          if (weight >= 1.0) sessionDirect.add(m);

          if (isWithin7Days) {
            accum[m].weeklyEffectiveSets += stim;
            if (weight >= 1.0) accum[m].directSetsLast7Days += 1;
            accum[m].sessionIds7d.add(session.id || String(session.date));
          }
        }
      }
    }

    for (const [m, stim] of Object.entries(sessionStimulus) as [MuscleGroup, number][]) {
      if (stim > 0 && (accum[m].lastTrainedTimestamp === null || session.date >= accum[m].lastTrainedTimestamp!)) {
        accum[m].lastTrainedTimestamp = session.date;
        accum[m].lastSessionStimulus = Math.round(stim * 10) / 10;
        accum[m].lastSessionDirect = sessionDirect.has(m);
      }
    }
  }

  const latestSessionWithSleep = [...recent7].reverse().find((s) => typeof s.sleepHours === 'number');
  const latestSessionWithFatigue = [...recent7].reverse().find((s) => typeof s.fatigue === 'number');
  const effectiveSleep = options.latestSleepHours ?? latestSessionWithSleep?.sleepHours;
  const effectiveFatigue = options.latestFatigue ?? latestSessionWithFatigue?.fatigue;
  const systemicRecoveryPenaltyHours =
    (typeof effectiveSleep === 'number' && effectiveSleep < 6 ? 12 : 0) +
    (typeof effectiveFatigue === 'number' && effectiveFatigue >= 4 ? 12 : 0);

  const muscles: Record<MuscleGroup, MuscleRecoveryItem> = {} as any;
  const list: MuscleRecoveryItem[] = [];
  const highWorkloadMuscles: MuscleGroup[] = [];
  const lowCoverageMuscles: MuscleGroup[] = [];

  for (const m of ALL_MUSCLE_GROUPS) {
    const data = accum[m];
    const weeklyRounded = Math.round(data.weeklyEffectiveSets * 2) / 2;
    const hoursSince =
      data.lastTrainedTimestamp !== null
        ? Math.max(0, Math.round((now - data.lastTrainedTimestamp) / 3600000))
        : null;

    let status: RecoveryStatus;
    let reason: string;

    if (hoursSince === null || data.lastSessionStimulus < 0.4) {
      status = 'Insufficient Data';
      reason =
        recent14.length > 0
          ? 'Not directly logged in the past 14 days.'
          : 'No recent workout logs available.';
      if (recent7.length >= 2 && m !== 'forearms' && m !== 'calves') {
        lowCoverageMuscles.push(m);
      }
    } else {
      // Conservative recovery window: 48h baseline for primary muscles; +12h for high stimulus or sleep/fatigue strain
      const highStimulusExtra = data.lastSessionStimulus >= 7 ? 12 : 0;
      const baseReadyHours = data.lastSessionDirect ? 48 : 36;
      const readyThresholdHours = baseReadyHours + highStimulusExtra + systemicRecoveryPenaltyHours;

      if (hoursSince < 24 && (data.lastSessionDirect || data.lastSessionStimulus >= 2.0)) {
        status = 'Recently Trained';
        reason = `Trained ~${hoursSince}h ago (${data.lastSessionStimulus} weighted sets).`;
      } else if (hoursSince < readyThresholdHours) {
        status = 'Recovery in Progress';
        const extras: string[] = [];
        if (highStimulusExtra > 0) extras.push('higher session volume');
        if (systemicRecoveryPenaltyHours > 0) extras.push('sleep/fatigue factored in');
        reason =
          extras.length > 0
            ? `Trained ~${hoursSince}h ago; ${extras.join(' & ')}.`
            : `Trained ~${hoursSince}h ago; typical 48h spacing still active.`;
      } else {
        status = 'Ready for Consideration';
        reason = `Last trained ~${Math.round(hoursSince / 24)}d ago (${weeklyRounded} weighted sets/7d).`;
      }
    }

    if (weeklyRounded >= 18) {
      highWorkloadMuscles.push(m);
    }

    const item: MuscleRecoveryItem = {
      muscle: m,
      label: MUSCLE_DISPLAY_NAMES[m],
      weeklyEffectiveSets: weeklyRounded,
      directSetsLast7Days: data.directSetsLast7Days,
      sessionsLast7Days: data.sessionIds7d.size,
      lastTrainedTimestamp: data.lastTrainedTimestamp,
      hoursSinceLastTrained: hoursSince,
      lastSessionStimulus: data.lastSessionStimulus,
      status,
      reason,
    };
    muscles[m] = item;
    list.push(item);
  }

  let overallReadiness: MuscleRecoverySummary['overallReadiness'] = 'Insufficient Data';
  if (recent14.length > 0) {
    const recoveringCount = list.filter((i) => i.status === 'Recently Trained').length;
    if ((typeof effectiveFatigue === 'number' && effectiveFatigue >= 4) || (typeof effectiveSleep === 'number' && effectiveSleep < 5.5)) {
      overallReadiness = 'Fatigued';
    } else if (recoveringCount >= 4 || highWorkloadMuscles.length >= 2) {
      overallReadiness = 'Moderate';
    } else {
      overallReadiness = 'Good';
    }
  }

  return {
    muscles,
    list,
    overallReadiness,
    highWorkloadMuscles,
    lowCoverageMuscles,
    sessionsAnalyzedLast7Days: recent7.length,
    sessionsAnalyzedLast14Days: recent14.length,
  };
};

/**
 * Summarizes the top primary muscles targeted by a routine's exercise list.
 */
export const getRoutineMuscleFocus = (exerciseNames: string[]): MuscleGroup[] => {
  const scores: Partial<Record<MuscleGroup, number>> = {};
  for (const name of exerciseNames || []) {
    const p = getExerciseMuscleProfile(name);
    for (const [m, w] of Object.entries(p.involvement) as [MuscleGroup, number][]) {
      scores[m] = (scores[m] ?? 0) + w;
    }
  }
  return (Object.entries(scores) as [MuscleGroup, number][])
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([m]) => m);
};
