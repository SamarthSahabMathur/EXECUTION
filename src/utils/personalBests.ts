import {
  ExerciseInfo,
  WorkoutSetLike,
  getExerciseMeta,
  oneRepMax,
  resolveId,
  volume,
} from './exerciseDb';

export interface PBRecord {
  weight: number;
  reps: number;
  date: number;
  estimated1RM?: number;
}

export interface ExercisePBEntry {
  bestWeight?: PBRecord;
  bestVolume?: PBRecord;
  best1RM?: PBRecord;
  bestBodyweightReps?: PBRecord;
  bestAssisted?: { assistanceWeight: number; reps: number; date: number };
  bestDuration?: { duration: number; date: number };
  bestWeightPerRepRange: { [reps: number]: PBRecord };
}

export type PersonalBestsMap = Record<string, ExercisePBEntry>;

export interface SessionLike {
  date: number;
  exercises: Array<{
    id?: string;
    name: string;
    sets: WorkoutSetLike[];
  }>;
}

export interface SetPBCheckResult {
  isPB: boolean;
  isWeightPR: boolean;
  is1RMPR: boolean;
  isVolumePR: boolean;
  isRepPR: boolean;
  isBodyweightPR: boolean;
  isDurationPR: boolean;
  pctImprovement: string;
}

export interface SummaryPRItem {
  exerciseId: string;
  exerciseName: string;
  weight: number;
  reps: number;
  duration?: number;
  prevBest?: number;
  label: string;
}

export function snapshotPersonalBests(pbs: PersonalBestsMap | undefined): PersonalBestsMap {
  if (!pbs) return {};
  return JSON.parse(JSON.stringify(pbs));
}

function emptyEntry(): ExercisePBEntry {
  return {
    bestWeightPerRepRange: {},
  };
}

export function isSetPersonalBest(
  set: WorkoutSetLike,
  baselineEntry: ExercisePBEntry | undefined,
  meta?: ExerciseInfo
): SetPBCheckResult {
  const empty: SetPBCheckResult = {
    isPB: false,
    isWeightPR: false,
    is1RMPR: false,
    isVolumePR: false,
    isRepPR: false,
    isBodyweightPR: false,
    isDurationPR: false,
    pctImprovement: '0.0',
  };

  if (!set.completed || set.type === 'W') return empty;

  const tracking = meta?.trackingType ?? 'weight_reps';

  if (tracking === 'duration') {
    const dur = Math.max(0, Number(set.duration ?? set.reps) || 0);
    if (dur <= 0) return empty;
    const prevDur = baselineEntry?.bestDuration?.duration ?? 0;
    if (prevDur > 0 && dur > prevDur) {
      return {
        ...empty,
        isPB: true,
        isDurationPR: true,
        pctImprovement: (((dur - prevDur) / prevDur) * 100).toFixed(1),
      };
    }
    return empty;
  }

  const reps = Math.max(0, Number(set.reps) || 0);
  const weight = Math.max(0, Number(set.weight) || 0);
  if (reps <= 0) return empty;

  // Assisted bodyweight set: lower assistance = harder, never reward increasing assistance
  if (tracking === 'assisted_bodyweight') {
    const assist = Math.max(0, Number(set.assistanceWeight ?? set.weight) || 0);
    const prevAssist = baselineEntry?.bestAssisted;
    if (!prevAssist) return empty;
    const isAssistedPR =
      (assist < prevAssist.assistanceWeight && reps >= 1) ||
      (assist === prevAssist.assistanceWeight && reps > prevAssist.reps);
    if (!isAssistedPR) return empty;
    const pct =
      assist < prevAssist.assistanceWeight && prevAssist.assistanceWeight > 0
        ? (((prevAssist.assistanceWeight - assist) / prevAssist.assistanceWeight) * 100).toFixed(1)
        : prevAssist.reps > 0
        ? (((reps - prevAssist.reps) / prevAssist.reps) * 100).toFixed(1)
        : '0.0';
    return {
      ...empty,
      isPB: true,
      isWeightPR: assist < prevAssist.assistanceWeight,
      isRepPR: assist === prevAssist.assistanceWeight && reps > prevAssist.reps,
      pctImprovement: pct,
    };
  }

  // Bodyweight-only set
  if (weight === 0 && (tracking === 'bodyweight_reps' || meta?.equipment === 'bodyweight')) {
    const prevBwReps = baselineEntry?.bestBodyweightReps?.reps ?? 0;
    if (prevBwReps > 0 && reps > prevBwReps) {
      return {
        ...empty,
        isPB: true,
        isBodyweightPR: true,
        pctImprovement: (((reps - prevBwReps) / prevBwReps) * 100).toFixed(1),
      };
    }
    return empty;
  }

  if (weight <= 0 || !baselineEntry) return empty;

  const prevBestWeight = baselineEntry.bestWeight?.weight ?? 0;
  const prevBestWeightReps = baselineEntry.bestWeight?.reps ?? 0;
  const prevBest1RM =
    baselineEntry.best1RM?.estimated1RM ??
    (baselineEntry.bestWeight
      ? baselineEntry.bestWeight.estimated1RM ?? oneRepMax(baselineEntry.bestWeight.weight, baselineEntry.bestWeight.reps)
      : 0);
  const prevBestVol = baselineEntry.bestVolume
    ? volume(baselineEntry.bestVolume.weight, baselineEntry.bestVolume.reps)
    : 0;
  const prevAtReps = baselineEntry.bestWeightPerRepRange?.[reps]?.weight ?? 0;

  const curr1RM = oneRepMax(weight, reps);
  const currVol = volume(weight, reps);

  // Moving from bodyweight-only baseline to first added external weight is also a Weight PR
  const upgradedFromBodyweight =
    prevBestWeight === 0 &&
    (tracking === 'bodyweight_reps' || tracking === 'weighted_bodyweight') &&
    (baselineEntry.bestBodyweightReps?.reps ?? 0) > 0;

  const isWeightPR =
    upgradedFromBodyweight ||
    (prevBestWeight > 0 &&
      (weight > prevBestWeight || (weight === prevBestWeight && reps > prevBestWeightReps)));
  const is1RMPR = prevBest1RM > 0 && curr1RM > prevBest1RM;
  const isVolumePR = prevBestVol > 0 && currVol > prevBestVol;
  const isRepPR = prevAtReps > 0 && weight > prevAtReps;

  const isPB = isWeightPR || is1RMPR || isVolumePR || isRepPR;
  if (!isPB) return empty;

  const pctImprovement =
    prevBest1RM > 0 && curr1RM > prevBest1RM
      ? (((curr1RM - prevBest1RM) / prevBest1RM) * 100).toFixed(1)
      : prevBestWeight > 0 && weight > prevBestWeight
      ? (((weight - prevBestWeight) / prevBestWeight) * 100).toFixed(1)
      : prevBestVol > 0 && currVol > prevBestVol
      ? (((currVol - prevBestVol) / prevBestVol) * 100).toFixed(1)
      : '0.0';

  return {
    isPB,
    isWeightPR,
    is1RMPR,
    isVolumePR,
    isRepPR,
    isBodyweightPR: false,
    isDurationPR: false,
    pctImprovement,
  };
}

export function mergeSessionIntoPersonalBests(
  baselinePBs: PersonalBestsMap,
  session: SessionLike,
  customExercises: ExerciseInfo[] = []
): PersonalBestsMap {
  const next = snapshotPersonalBests(baselinePBs);
  const date = session.date || Date.now();

  for (const ex of session.exercises) {
    const resId = resolveId(ex.name);
    const meta = getExerciseMeta(ex.name, customExercises);
    const tracking = meta.trackingType;

    if (!next[resId]) {
      next[resId] = emptyEntry();
    }
    const pb = next[resId];
    if (!pb.bestWeightPerRepRange) pb.bestWeightPerRepRange = {};

    for (const set of ex.sets) {
      if (!set.completed || set.type === 'W') continue;

      if (tracking === 'duration') {
        const dur = Math.max(0, Number(set.duration ?? set.reps) || 0);
        if (dur > 0 && (!pb.bestDuration || dur > pb.bestDuration.duration)) {
          pb.bestDuration = { duration: dur, date };
        }
        continue;
      }

      const reps = Math.max(0, Number(set.reps) || 0);
      const weight = Math.max(0, Number(set.weight) || 0);
      if (reps <= 0) continue;

      if (tracking === 'assisted_bodyweight') {
        const assist = Math.max(0, Number(set.assistanceWeight ?? set.weight) || 0);
        if (
          !pb.bestAssisted ||
          assist < pb.bestAssisted.assistanceWeight ||
          (assist === pb.bestAssisted.assistanceWeight && reps > pb.bestAssisted.reps)
        ) {
          pb.bestAssisted = { assistanceWeight: assist, reps, date };
        }
        continue;
      }

      if (weight === 0 && (tracking === 'bodyweight_reps' || meta.equipment === 'bodyweight')) {
        if (!pb.bestBodyweightReps || reps > pb.bestBodyweightReps.reps) {
          pb.bestBodyweightReps = { weight: 0, reps, date, estimated1RM: 0 };
        }
        continue;
      }

      if (weight <= 0) continue;

      const est1RM = oneRepMax(weight, reps);
      const record: PBRecord = { weight, reps, date, estimated1RM: est1RM };

      if (
        !pb.bestWeight ||
        weight > pb.bestWeight.weight ||
        (weight === pb.bestWeight.weight && reps > pb.bestWeight.reps)
      ) {
        pb.bestWeight = record;
      }

      const prevBest1RM = pb.best1RM?.estimated1RM ?? 0;
      if (!pb.best1RM || est1RM > prevBest1RM || (est1RM === prevBest1RM && weight > pb.best1RM.weight)) {
        pb.best1RM = record;
      }

      const prevVol = pb.bestVolume ? volume(pb.bestVolume.weight, pb.bestVolume.reps) : 0;
      const currVol = volume(weight, reps);
      if (!pb.bestVolume || currVol > prevVol) {
        pb.bestVolume = record;
      }

      const prevAtReps = pb.bestWeightPerRepRange[reps];
      if (!prevAtReps || weight > prevAtReps.weight) {
        pb.bestWeightPerRepRange[reps] = record;
      }
    }
  }

  return next;
}

export function recalculatePersonalBestsFromHistory(
  history: SessionLike[],
  customExercises: ExerciseInfo[] = []
): PersonalBestsMap {
  let pbs: PersonalBestsMap = {};
  for (const day of history) {
    pbs = mergeSessionIntoPersonalBests(pbs, day, customExercises);
  }
  return pbs;
}

export function evaluateSessionPRs(
  session: SessionLike,
  baselinePBs: PersonalBestsMap,
  customExercises: ExerciseInfo[] = []
): SummaryPRItem[] {
  const prs: SummaryPRItem[] = [];

  for (const ex of session.exercises) {
    const resId = resolveId(ex.name);
    const meta = getExerciseMeta(ex.name, customExercises);
    const baseline = baselinePBs[resId] || (ex.id ? baselinePBs[ex.id] : undefined);

    if (meta.trackingType === 'duration') {
      const prevDur = baseline?.bestDuration?.duration ?? 0;
      let bestSessionDur = 0;
      for (const s of ex.sets) {
        if (!s.completed || s.type === 'W') continue;
        const d = Math.max(0, Number(s.duration ?? s.reps) || 0);
        if (d > bestSessionDur) bestSessionDur = d;
      }
      if (bestSessionDur > prevDur && prevDur > 0) {
        prs.push({
          exerciseId: resId,
          exerciseName: ex.name,
          weight: 0,
          reps: bestSessionDur,
          duration: bestSessionDur,
          prevBest: prevDur,
          label: `${bestSessionDur}s (+${bestSessionDur - prevDur}s)`,
        });
      }
      continue;
    }

    let bestWeightSet: { weight: number; reps: number } | null = null;
    let best1RMSet: { weight: number; reps: number; e1rm: number } | null = null;
    let bestVolSet: { weight: number; reps: number; vol: number } | null = null;
    let bestBwReps = 0;
    let bestAssistedSet: { assist: number; reps: number } | null = null;

    for (const s of ex.sets) {
      if (!s.completed || s.type === 'W') continue;
      const r = Math.max(0, Number(s.reps) || 0);
      const w = Math.max(0, Number(s.weight) || 0);
      if (r <= 0) continue;

      if (meta.trackingType === 'assisted_bodyweight') {
        const assist = Math.max(0, Number(s.assistanceWeight ?? s.weight) || 0);
        if (
          !bestAssistedSet ||
          assist < bestAssistedSet.assist ||
          (assist === bestAssistedSet.assist && r > bestAssistedSet.reps)
        ) {
          bestAssistedSet = { assist, reps: r };
        }
        continue;
      }

      if (w === 0 && (meta.trackingType === 'bodyweight_reps' || meta.equipment === 'bodyweight')) {
        if (r > bestBwReps) bestBwReps = r;
        continue;
      }
      if (w <= 0) continue;

      if (!bestWeightSet || w > bestWeightSet.weight || (w === bestWeightSet.weight && r > bestWeightSet.reps)) {
        bestWeightSet = { weight: w, reps: r };
      }
      const e1rm = oneRepMax(w, r);
      if (!best1RMSet || e1rm > best1RMSet.e1rm) {
        best1RMSet = { weight: w, reps: r, e1rm };
      }
      const vol = volume(w, r);
      if (!bestVolSet || vol > bestVolSet.vol) {
        bestVolSet = { weight: w, reps: r, vol };
      }
    }

    if (meta.trackingType === 'assisted_bodyweight') {
      const prevAssist = baseline?.bestAssisted;
      if (
        bestAssistedSet &&
        prevAssist &&
        (bestAssistedSet.assist < prevAssist.assistanceWeight ||
          (bestAssistedSet.assist === prevAssist.assistanceWeight && bestAssistedSet.reps > prevAssist.reps))
      ) {
        const lessAssist = prevAssist.assistanceWeight - bestAssistedSet.assist;
        prs.push({
          exerciseId: resId,
          exerciseName: ex.name,
          weight: bestAssistedSet.assist,
          reps: bestAssistedSet.reps,
          prevBest: prevAssist.assistanceWeight,
          label:
            lessAssist > 0
              ? `${bestAssistedSet.assist}kg assist × ${bestAssistedSet.reps} (-${lessAssist}kg assist)`
              : `${bestAssistedSet.assist}kg assist × ${bestAssistedSet.reps} (+${bestAssistedSet.reps - prevAssist.reps} reps)`,
        });
      }
      continue;
    }

    const prevWeight = baseline?.bestWeight?.weight ?? 0;
    const prevWeightReps = baseline?.bestWeight?.reps ?? 0;
    const prev1RM =
      baseline?.best1RM?.estimated1RM ??
      (baseline?.bestWeight ? baseline.bestWeight.estimated1RM ?? oneRepMax(baseline.bestWeight.weight, baseline.bestWeight.reps) : 0);
    const prevVol = baseline?.bestVolume ? volume(baseline.bestVolume.weight, baseline.bestVolume.reps) : 0;
    const prevBwReps = baseline?.bestBodyweightReps?.reps ?? 0;

    const hitWeight =
      !!bestWeightSet &&
      ((prevWeight === 0 && (meta.trackingType === 'bodyweight_reps' || meta.trackingType === 'weighted_bodyweight') && prevBwReps > 0) ||
        (prevWeight > 0 &&
          (bestWeightSet.weight > prevWeight ||
            (bestWeightSet.weight === prevWeight && bestWeightSet.reps > prevWeightReps))));
    const hit1RM = !!best1RMSet && prev1RM > 0 && best1RMSet.e1rm > prev1RM;
    const hitVol = !!bestVolSet && prevVol > 0 && bestVolSet.vol > prevVol;

    if (hitWeight && bestWeightSet) {
      const diff = bestWeightSet.weight - prevWeight;
      const tags: string[] = [
        prevWeight === 0
          ? `+${bestWeightSet.weight}kg × ${bestWeightSet.reps}`
          : diff > 0
          ? `${bestWeightSet.weight}kg × ${bestWeightSet.reps} (+${diff.toFixed(1)}kg)`
          : `${bestWeightSet.weight}kg × ${bestWeightSet.reps} (+${bestWeightSet.reps - prevWeightReps} reps)`,
      ];
      if (hit1RM && best1RMSet) tags.push(`1RM ${best1RMSet.e1rm}kg`);
      if (hitVol && bestVolSet) tags.push(`Vol PR`);
      prs.push({
        exerciseId: resId,
        exerciseName: ex.name,
        weight: bestWeightSet.weight,
        reps: bestWeightSet.reps,
        prevBest: prevWeight,
        label: tags.join(' · '),
      });
    } else if (hit1RM && best1RMSet) {
      const tags = [`${best1RMSet.weight}kg × ${best1RMSet.reps} (Est. 1RM ${best1RMSet.e1rm}kg)`];
      if (hitVol) tags.push('Vol PR');
      prs.push({
        exerciseId: resId,
        exerciseName: ex.name,
        weight: best1RMSet.weight,
        reps: best1RMSet.reps,
        prevBest: prev1RM,
        label: tags.join(' · '),
      });
    } else if (hitVol && bestVolSet) {
      prs.push({
        exerciseId: resId,
        exerciseName: ex.name,
        weight: bestVolSet.weight,
        reps: bestVolSet.reps,
        prevBest: prevVol,
        label: `${bestVolSet.weight}kg × ${bestVolSet.reps} (Vol PR ${Math.round(bestVolSet.vol)}kg)`,
      });
    } else if (bestBwReps > 0 && prevBwReps > 0 && bestBwReps > prevBwReps) {
      prs.push({
        exerciseId: resId,
        exerciseName: ex.name,
        weight: 0,
        reps: bestBwReps,
        prevBest: prevBwReps,
        label: `${bestBwReps} reps (+${bestBwReps - prevBwReps})`,
      });
    }
  }

  return prs;
}
