// src/utils/coach.ts
// Pure JS logic. Zero DB queries inside this file.
// Expects pre-fetched, cached data from the active session components.

import {
  EQUIPMENT_INCREMENTS,
  EquipmentType,
  ExerciseInfo,
  TrackingType,
  roundToIncrement,
} from './exerciseDb';

interface CoachContext {
  fatigue: number; // 1-10 (0 if unlogged)
  sleep_hours: number; // 0 if unlogged
  whey_taken: boolean;
  protein: number;
  target_protein: number;
  calories: number;
  target_calories: number;
  pr_hit: boolean; // Did they hit a PR today?
  progress_stalled: boolean; // Has their strength stalled recently?
  goal_type?: 'cut' | 'bulk' | 'recomp' | 'maintain';
  symptom_alert?: boolean;
  weight_trend?: { change: number; direction: 'up' | 'down' | 'stable' } | null;
}

export function getCoachingInsight(ctx: CoachContext): string | null {
  // 0. Pain / symptom safety alert takes strict priority
  if (ctx.symptom_alert) {
    return 'Pain or symptom alert active → prioritize rest today and consult a professional if discomfort persists';
  }

  // 1. Critical Health & Recovery
  if (ctx.fatigue > 8 && ctx.sleep_hours > 0 && ctx.sleep_hours < 5) {
    return 'High fatigue + low sleep → consider a lighter session or rest day today';
  }

  // 1.1 Weight & Fatigue Correlation
  if (ctx.weight_trend?.direction === 'up' && ctx.fatigue > 7) {
    return 'Weight spike + fatigue detected: likely transient water retention from training stress.';
  }

  // 2. Fundamental Nutrition Rules (never nag about supplements if protein target is met)
  if (ctx.target_protein > 0 && ctx.protein < ctx.target_protein - 30) {
    return 'Protein gap today: paneer, eggs, dal, soya, chicken, or a whey scoop can help close it';
  }

  if (!ctx.whey_taken && ctx.target_protein > 0 && ctx.protein < ctx.target_protein) {
    return 'Protein still remaining today — top up with a protein-rich meal or optional shake';
  }

  // 3. Context-Aware Performance Rules
  if (ctx.pr_hit && ctx.protein < ctx.target_protein) {
    return 'New PR achieved! Fuel up with adequate protein & sleep for recovery';
  }

  if (ctx.weight_trend?.direction === 'down' && ctx.protein >= ctx.target_protein - 10 && ctx.target_protein > 0) {
    return 'Weight trending down with strong protein intake — lean tissue retention looks on track.';
  }

  if (ctx.progress_stalled) {
    return 'Recent training volume dipped — check sleep, technique, and whether a deload helps';
  }

  // 4. Minor Tweaks (respect goal mode)
  if (ctx.goal_type !== 'bulk' && ctx.target_calories > 0 && ctx.calories > ctx.target_calories + 250) {
    return 'Above target calories today — keep balance over the full week rather than over-restricting tomorrow';
  }

  if (ctx.target_protein > 0 && ctx.protein < ctx.target_protein - 10) {
    return 'Slightly short on protein: curd, eggs, tofu, or a bowl of dal can close the gap';
  }

  // Everything looks good!
  return null;
}

// ── DETERMINISTIC PROGRESSION ENGINE ──

export interface HistoricSet {
  weight: number;
  reps: number;
  completed?: boolean;
  type?: 'N' | 'W' | 'D' | 'F';
  duration?: number;
  assistanceWeight?: number;
  rir?: number; // Optional Reps in Reserve (0 = failure, 4 = 4+ left)
  rpe?: number; // Optional Rate of Perceived Exertion
}

export const RIR_GUIDE: { rir: number; label: string; shortLabel: string; description: string }[] = [
  { rir: 0, label: '0 RIR', shortLabel: 'Max', description: '0 reps left (absolute limit — avoid doing this on heavy compounds)' },
  { rir: 1, label: '1 RIR', shortLabel: '1 left', description: 'Could maybe squeeze out 1 more rep cleanly' },
  { rir: 2, label: '2 RIR', shortLabel: '2 left', description: 'Sweet spot for muscle & strength: hard effort with 2 crisp reps left' },
  { rir: 3, label: '3 RIR', shortLabel: '3 left', description: 'Solid technical work with 3 reps left in reserve' },
  { rir: 4, label: '4+ RIR', shortLabel: '4+ left', description: 'Light / warm-feeling effort (4 or more reps left)' },
];

export const resolveSetRir = (s: HistoricSet): number | undefined => {
  if (typeof s.rir === 'number' && !Number.isNaN(s.rir)) return Math.max(0, Math.min(10, s.rir));
  if (typeof s.rpe === 'number' && !Number.isNaN(s.rpe)) return Math.max(0, Math.min(10, 10 - s.rpe));
  return undefined;
};

export const resolveAverageRir = (sets: HistoricSet[]): number | undefined => {
  const vals = sets
    .filter((s) => s.completed !== false && s.type !== 'W')
    .map(resolveSetRir)
    .filter((v): v is number => v !== undefined);
  if (vals.length === 0) return undefined;
  return vals.reduce((a, b) => a + b, 0) / vals.length;
};

export type ProgressionMode = 'beginner' | 'hypertrophy' | 'advanced';

export interface RecoveryState {
  fatigue: number;
  sleep: number;
}

export interface NextSetTarget {
  weight: number;
  reps: number;
  duration?: number;
  assistanceWeight?: number;
  note?: string;
  reason?: string;
  fallback?: string;
  effortCue?: string;
  action?: 'progress' | 'build_reps' | 'maintain' | 'reduce' | 'deload' | 'recover' | 'pain_hold';
}

export interface NextSetOptions {
  daysSinceLastSession?: number;
  consistentTopSessions?: number;
  previousSessionWeight?: number;
  symptomAlert?: boolean;
  reportedPain?: boolean;
}

export const MODE_REP_RANGES: Record<ProgressionMode, [number, number]> = {
  beginner: [5, 8],
  hypertrophy: [8, 12],
  advanced: [4, 6],
};

function oneRM(w: number, r: number) {
  if (w <= 0) return 0;
  if (r <= 1) return w;
  return w * (1 + r / 30);
}

function getRecoveryAdjustment(recovery: RecoveryState) {
  const highFatigue = recovery.fatigue > 8;
  const poorSleep = recovery.sleep > 0 && recovery.sleep < 5;

  if (highFatigue && poorSleep) {
    // Capped at 10% total reduction when underperforming; holds load if session succeeded
    return { factor: 0.9, holdProgression: true, label: 'High fatigue & poor sleep' };
  }
  if (highFatigue || poorSleep) {
    return {
      factor: 0.95,
      holdProgression: true,
      label: highFatigue ? 'High fatigue' : 'Low sleep',
    };
  }
  return { factor: 1.0, holdProgression: false, label: null };
}

function getQualifyingWorkingSets(sets: HistoricSet[], isDuration: boolean): HistoricSet[] {
  if (!sets || sets.length === 0) return [];
  return sets.filter((s) => {
    if (s.completed === false) return false;
    if (s.type === 'W') return false;
    if (isDuration) return (s.duration ?? s.reps) > 0;
    return s.reps > 0;
  });
}

function resolveWorkingWeight(workingSets: HistoricSet[]): number {
  const weighted = workingSets.filter((s) => s.weight > 0);
  if (weighted.length === 0) return 0;
  // Use heaviest working set weight (handles ramp-up working sets cleanly)
  return Math.max(...weighted.map((s) => s.weight));
}

function applyControlledReduction(
  workingWeight: number,
  increment: number,
  factor: number
): number {
  if (workingWeight <= 0) return 0;
  const step = increment > 0 ? increment : 2.5;
  const reduced = roundToIncrement(workingWeight * factor, step);
  if (reduced >= workingWeight) {
    return Math.max(0, roundToIncrement(workingWeight - step, step));
  }
  return Math.max(step, reduced);
}

function resolveAssistedWeight(workingSets: HistoricSet[]): number {
  const vals = workingSets
    .map((s) => s.assistanceWeight ?? s.weight)
    .filter((v) => v >= 0);
  if (vals.length === 0) return 0;
  // Minimum assistance across working sets = hardest working load
  return Math.min(...vals);
}

function getEffortCue(mode: ProgressionMode): string {
  if (mode === 'beginner') {
    return 'Effort cue: finish each set with ~2–3 clean reps left in the tank (avoid grinding to failure).';
  }
  if (mode === 'advanced') {
    return 'Effort cue: heavy controlled execution (~1–2 RIR); stop if bar speed or bracing breaks.';
  }
  return 'Effort cue: aim for 1–2 reps short of technical failure with full range of motion.';
}

function assistedProgression(
  workingSets: HistoricSet[],
  recovery: RecoveryState,
  range: [number, number],
  increment: number,
  mode: ProgressionMode,
  options?: NextSetOptions
): NextSetTarget {
  const [minRange, maxRange] = range;
  const step = increment > 0 ? increment : 2.5;
  const assist = resolveAssistedWeight(workingSets);
  const adj = getRecoveryAdjustment(recovery);
  const effortCue = getEffortCue(mode);
  const avgReps = workingSets.reduce((sum, s) => sum + s.reps, 0) / workingSets.length;
  const allHitMax = workingSets.every((s) => s.reps >= maxRange);
  const daysGap = options?.daysSinceLastSession ?? 0;

  if (options?.symptomAlert) {
    return {
      weight: assist,
      assistanceWeight: assist,
      reps: minRange,
      action: 'recover',
      note: 'Recovery / symptom safety hold',
      reason: 'Pain or symptom flag reported — avoid progression until recovered.',
      fallback: 'Skip this movement or stop immediately if discomfort is present.',
      effortCue,
    };
  }

  if (daysGap >= 14) {
    const moreAssist = roundToIncrement(assist + step * 2, step);
    return {
      weight: moreAssist,
      assistanceWeight: moreAssist,
      reps: minRange,
      action: 'deload',
      note: `${daysGap}d break — +${roundToIncrement(step * 2, step)}kg assist`,
      reason: `Returning after ${daysGap} days away — adding counterbalance assistance eases joint & tendon re-acclimation.`,
      fallback: `Add +${step}kg more assistance if pull-up form feels heavy or shoulder tension rises.`,
      effortCue,
    };
  }

  if (allHitMax && workingSets.length >= 2) {
    if (adj.holdProgression || daysGap >= 7) {
      return {
        weight: assist,
        assistanceWeight: assist,
        reps: maxRange,
        action: 'maintain',
        note: adj.holdProgression ? `Hold ${assist}kg assist (${adj.label})` : `Hold ${assist}kg assist after ${daysGap}d gap`,
        reason: adj.holdProgression
          ? `${adj.label} — keeping assistance steady instead of making the movement harder today.`
          : `Returning after ${daysGap} days off — confirming clean reps at ${assist}kg assistance first.`,
        fallback: `Increase assistance to ${assist + step}kg if reps drop below ${minRange}.`,
        effortCue,
      };
    }
    const nextAssist = Math.max(0, roundToIncrement(assist - step, step));
    return {
      weight: nextAssist,
      assistanceWeight: nextAssist,
      reps: minRange,
      action: 'progress',
      note: nextAssist === 0 ? 'Ready for unassisted reps!' : `Reduce assist to ${nextAssist}kg`,
      reason: `All working sets hit ${maxRange}+ reps at ${assist}kg assistance — reducing assistance increases load.`,
      fallback: `If ${minRange} clean reps aren't achievable at ${nextAssist}kg assist, return to ${assist}kg assist.`,
      effortCue,
    };
  }

  if (avgReps < minRange) {
    const moreAssist = roundToIncrement(assist + step, step);
    return {
      weight: moreAssist,
      assistanceWeight: moreAssist,
      reps: minRange,
      action: 'reduce',
      note: `Increase assist to ${moreAssist}kg`,
      reason: `Average reps (${avgReps.toFixed(1)}) fell below ${minRange} — adding ${step}kg assistance restores target rep quality.`,
      fallback: `Focus on full chest-to-bar control without swinging.`,
      effortCue,
    };
  }

  const nextRep = adj.holdProgression ? Math.round(avgReps) : Math.min(maxRange, Math.floor(avgReps) + 1);
  return {
    weight: assist,
    assistanceWeight: assist,
    reps: nextRep,
    action: 'build_reps',
    reason: `Building rep volume (${assist}kg assist) toward ${maxRange} reps across sets before lowering assistance.`,
    fallback: `If grip or lats fatigue early, keep at ${Math.max(minRange, Math.round(avgReps))} clean reps at ${assist}kg assist.`,
    effortCue,
  };
}

function applyDetrainingOrSymptomCheck(
  mode: ProgressionMode,
  workingWeight: number,
  range: [number, number],
  increment: number,
  isDuration: boolean,
  options?: NextSetOptions
): NextSetTarget | null {
  const [minRange] = range;
  const effortCue = getEffortCue(mode);
  const step = increment > 0 ? increment : 2.5;

  if (options?.symptomAlert) {
    return {
      weight: workingWeight,
      reps: minRange,
      duration: isDuration ? minRange : undefined,
      action: 'recover',
      note: 'Safety hold — stop if symptomatic',
      reason: 'Acute pain, dizziness, or chest discomfort reported — never push weight increases today.',
      fallback: 'Rest and consider medical clearance before resuming training.',
      effortCue,
    };
  }

  const daysGap = options?.daysSinceLastSession ?? 0;
  if (daysGap >= 14) {
    if (isDuration) {
      const reducedDur = Math.max(15, Math.round(minRange * 0.85));
      return {
        weight: 0,
        reps: reducedDur,
        duration: reducedDur,
        action: 'deload',
        note: `${daysGap}d break — ease back in`,
        reason: `Returning after ${daysGap} days away — starting with conservative ${reducedDur}s holds to rebuild tolerance safely.`,
        fallback: 'Stop early if core bracing slips or lower back arches.',
        effortCue,
      };
    }
    const reduced =
      workingWeight > 0 ? applyControlledReduction(workingWeight, step, 0.9) : 0;
    return {
      weight: reduced,
      reps: minRange,
      action: 'deload',
      note: `${daysGap}d break — ease back (~10% lighter)`,
      reason: `Returning after ${daysGap} days since your last session — easing load by ~10% limits severe soreness and restores form.`,
      fallback: `If ${reduced > 0 ? `${reduced}kg` : 'this'} still feels heavy, drop another ${step}kg and treat today as a warm-back-in session.`,
      effortCue,
    };
  }

  return null;
}

function beginnerProgression(
  sets: HistoricSet[],
  recovery: RecoveryState,
  range: [number, number],
  increment: number,
  trackingType: TrackingType,
  options?: NextSetOptions
): NextSetTarget {
  const [minRange, maxRange] = range;
  const isDuration = trackingType === 'duration';
  const workingSets = getQualifyingWorkingSets(sets, isDuration);
  const effortCue = getEffortCue('beginner');

  if (workingSets.length === 0) {
    return isDuration
      ? {
          weight: 0,
          reps: minRange,
          duration: minRange,
          action: 'maintain',
          reason: `First session baseline: start with controlled ${minRange}s holds.`,
          fallback: 'End the hold sooner if your hips sag or lower back feels strained.',
          effortCue,
        }
      : {
          weight: trackingType === 'bodyweight_reps' || trackingType === 'assisted_bodyweight' ? 0 : 20,
          reps: minRange,
          action: 'maintain',
          reason:
            trackingType === 'bodyweight_reps'
              ? `First session baseline: start with ${minRange} controlled bodyweight reps.`
              : `No prior completed sets logged — start with an empty bar / light 20kg warm-up weight and find a comfortable ${minRange}–${maxRange} rep load.`,
          fallback: 'If 20kg feels heavy or uncomfortable, switch to lighter dumbbells or a machine variation.',
          effortCue,
        };
  }

  if (trackingType === 'assisted_bodyweight') {
    return assistedProgression(workingSets, recovery, range, increment, 'beginner', options);
  }

  const workingWeight = resolveWorkingWeight(workingSets);
  const guard = applyDetrainingOrSymptomCheck('beginner', workingWeight, range, increment, isDuration, options);
  if (guard) return guard;

  const adj = getRecoveryAdjustment(recovery);
  const daysGap = options?.daysSinceLastSession ?? 0;

  if (isDuration) {
    const durations = workingSets.map((s) => s.duration ?? s.reps);
    const allHitMax = durations.every((d) => d >= maxRange);
    const avgDur = Math.round(durations.reduce((a, b) => a + b, 0) / durations.length);
    const nextDur =
      allHitMax && !adj.holdProgression && daysGap < 7 && durations.length >= 2
        ? maxRange + 5
        : Math.min(maxRange, avgDur + 5);
    return {
      weight: 0,
      reps: nextDur,
      duration: nextDur,
      action: allHitMax ? 'progress' : 'build_reps',
      reason: `Previous avg hold ${avgDur}s — building steady core endurance.`,
      fallback: `Stop at ${avgDur}s if bracing fails.`,
      effortCue,
    };
  }

  const allHitMax = workingSets.every((s) => s.reps >= maxRange);
  const avgReps = workingSets.reduce((sum, s) => sum + s.reps, 0) / workingSets.length;
  const minReps = Math.min(...workingSets.map((s) => s.reps));
  const step = increment > 0 ? increment : 2.5;
  const avgRir = resolveAverageRir(workingSets);

  if (trackingType === 'bodyweight_reps' && workingWeight === 0) {
    if (allHitMax && workingSets.length >= 2 && !adj.holdProgression && daysGap < 7) {
      return step > 0 && increment > 0
        ? {
            weight: step,
            reps: minRange,
            action: 'progress',
            note: `Add ${step}kg`,
            reason: `All ${workingSets.length} working sets hit ${maxRange}+ reps cleanly — ready for a light +${step}kg load.`,
            fallback: `If +${step}kg feels too heavy for ${minRange} reps, keep bodyweight and work toward ${maxRange + 2} reps.`,
            effortCue,
          }
        : {
            weight: 0,
            reps: Math.round(avgReps) + 1,
            action: 'build_reps',
            reason: 'Aiming for +1 clean bodyweight rep per set.',
            fallback: `Stay at ${Math.round(avgReps)} clean reps rather than rushing partial reps.`,
            effortCue,
          };
    }
    const nextBwReps = adj.holdProgression
      ? Math.max(minRange, Math.round(avgReps))
      : Math.min(maxRange, Math.floor(avgReps) + 1);
    return {
      weight: 0,
      reps: nextBwReps,
      action: 'build_reps',
      reason: `Building bodyweight control toward ${maxRange} clean reps across sets.`,
      fallback: `If fatigue builds, match ${Math.round(avgReps)} reps with clean form.`,
      effortCue,
    };
  }

  // Detect overly rapid load jump vs prior session that caused reps to drop below minRange
  if (
    options?.previousSessionWeight &&
    options.previousSessionWeight > 0 &&
    workingWeight - options.previousSessionWeight > Math.max(step * 2, 5) &&
    avgReps < minRange
  ) {
    const safeReturn = Math.max(
      options.previousSessionWeight,
      applyControlledReduction(workingWeight, step, 0.9)
    );
    return {
      weight: safeReturn,
      reps: minRange,
      action: 'reduce',
      note: 'Ease jump — rebuild clean reps',
      reason: `Weight jumped from ${options.previousSessionWeight}kg to ${workingWeight}kg and reps dropped below ${minRange}. Stepping back to ${safeReturn}kg.`,
      fallback: `Stay at ${options.previousSessionWeight}kg until hitting ${maxRange} reps cleanly.`,
      effortCue,
    };
  }

  // Top-of-range mastery: require >= 2 working sets (and no multi-session single-outlier hold when consistentTopSessions === 1)
  if (allHitMax) {
    if (workingSets.length < 2) {
      return {
        weight: workingWeight,
        reps: maxRange,
        action: 'maintain',
        note: 'Repeat with 2+ sets to earn weight jump',
        reason: `Only 1 working set reached ${maxRange} reps — complete 2+ working sets at ${workingWeight}kg before increasing weight.`,
        fallback: `If fatigued, finish at ${minRange}–${maxRange} reps with solid form.`,
        effortCue,
      };
    }
    if (options?.consistentTopSessions !== undefined && options.consistentTopSessions < 2) {
      return {
        weight: workingWeight,
        reps: maxRange,
        action: 'maintain',
        note: `Confirm ${workingWeight}kg × ${maxRange} once more`,
        reason: `Hit ${maxRange} reps in 1 session — repeating ${workingWeight}kg × ${maxRange} one more session prevents chasing lucky spikes.`,
        fallback: `Stay at ${workingWeight}kg for ${minRange}–${maxRange} reps if it feels heavy.`,
        effortCue,
      };
    }
    if (adj.holdProgression || daysGap >= 7) {
      return {
        weight: workingWeight,
        reps: maxRange,
        action: 'maintain',
        note: adj.holdProgression ? 'Hold weight for recovery' : `Hold weight after ${daysGap}d gap`,
        reason: adj.holdProgression
          ? `${adj.label} detected — holding ${workingWeight}kg stabilizes recovery instead of pushing heavier today.`
          : `Returning after ${daysGap} days off — matching ${workingWeight}kg × ${maxRange} first keeps joints safe.`,
        fallback: `If warm-ups feel sluggish, reduce to ${applyControlledReduction(workingWeight, step, 0.9)}kg.`,
        effortCue,
      };
    }
    if (avgRir !== undefined && avgRir <= 0.5) {
      return {
        weight: workingWeight,
        reps: maxRange,
        action: 'maintain',
        note: `Repeat ${workingWeight}kg cleanly (near max effort)`,
        reason: `Hit ${maxRange} reps at ${workingWeight}kg, but logged ~${avgRir.toFixed(1)} RIR (near-maximal strain). Repeat ${workingWeight}kg until sets finish with 1–2 reps in reserve before adding ${step}kg.`,
        fallback: `Stop 1–2 reps shy of failure if bar speed slows.`,
        effortCue,
      };
    }
    const nextW = roundToIncrement(workingWeight + step, step);
    const rirNote = avgRir !== undefined && avgRir >= 2 ? ` (with ~${Math.round(avgRir)} RIR in reserve)` : '';
    return {
      weight: nextW,
      reps: minRange,
      action: 'progress',
      reason: `All ${workingSets.length} working sets completed ${maxRange}+ reps cleanly at ${workingWeight}kg${rirNote} — progressing +${step}kg.`,
      fallback: `If ${nextW}kg feels heavy or reps fall below ${minRange}, drop back to ${workingWeight}kg.`,
      effortCue,
    };
  }

  // Meaningful underperformance (< minRange across sets or severe drop below minRange - 1)
  if (avgReps < minRange || minReps < minRange - 1) {
    if (avgRir !== undefined && avgRir >= 3) {
      return {
        weight: workingWeight,
        reps: minRange,
        action: 'maintain',
        note: 'Keep weight (high reps in reserve logged)',
        reason: `Logged ${Math.round(avgRir)} RIR despite stopping below ${minRange} reps — holding ${workingWeight}kg rather than dropping weight unnecessarily.`,
        fallback: `Complete ${minRange}–${maxRange} reps if energy feels normal.`,
        effortCue,
      };
    }
    // Mixed sets where average is still comfortably in range (e.g. 8, 8, 3 outlier) -> hold rather than crashing weight
    if (avgReps >= minRange + 0.5 && !adj.holdProgression) {
      return {
        weight: workingWeight,
        reps: minRange,
        action: 'maintain',
        note: 'Stabilize all sets in range',
        reason: `One set dipped to ${minReps} reps while average stayed strong (${avgReps.toFixed(1)}). Hold ${workingWeight}kg until all sets hit ${minRange}+.`,
        fallback: `If fatigue persists, lighten to ${applyControlledReduction(workingWeight, step, 0.9)}kg.`,
        effortCue,
      };
    }
    const dropFactor = adj.holdProgression ? adj.factor : 0.9;
    const reduced = applyControlledReduction(workingWeight, step, dropFactor);
    return {
      weight: reduced,
      reps: minRange,
      action: 'reduce',
      note: adj.holdProgression ? `${adj.label} adjustment` : 'Reset to hit target reps cleanly',
      reason: `Average reps (${avgReps.toFixed(1)}) missed the ${minRange}–${maxRange} range at ${workingWeight}kg — adjusting to ${reduced}kg rebuilds clean technique.`,
      fallback: `If ${reduced}kg still dips below ${minRange} reps, take longer rest (${2}–${3} min).`,
      effortCue,
    };
  }

  const nextRep = adj.holdProgression ? Math.round(avgReps) : Math.min(maxRange, Math.floor(avgReps) + 1);
  return {
    weight: workingWeight,
    reps: nextRep,
    action: 'build_reps',
    reason: `Within ${minRange}–${maxRange} range at ${workingWeight}kg (avg ${avgReps.toFixed(1)} reps) — aim for ${nextRep} reps today.`,
    fallback: `If form slows down early, matching ${Math.round(avgReps)} reps is still a productive session.`,
    effortCue,
  };
}

function hypertrophyProgression(
  sets: HistoricSet[],
  recovery: RecoveryState,
  range: [number, number],
  increment: number,
  trackingType: TrackingType,
  options?: NextSetOptions
): NextSetTarget {
  const [minRange, maxRange] = range;
  const isDuration = trackingType === 'duration';
  const workingSets = getQualifyingWorkingSets(sets, isDuration);
  const effortCue = getEffortCue('hypertrophy');

  if (workingSets.length === 0) {
    return isDuration
      ? {
          weight: 0,
          reps: minRange,
          duration: minRange,
          action: 'maintain',
          reason: `No completed holds yet — begin with ${minRange}s clean holds.`,
          fallback: 'Stop when abs/core tension gives way.',
          effortCue,
        }
      : {
          weight: trackingType === 'bodyweight_reps' || trackingType === 'assisted_bodyweight' ? 0 : 20,
          reps: minRange,
          action: 'maintain',
          reason:
            trackingType === 'bodyweight_reps'
              ? `No completed sets yet — start at ${minRange} controlled bodyweight reps.`
              : `No prior completed sets logged — test weight safely targeting ${minRange}–${maxRange} reps.`,
          fallback: 'Start lighter than you think on set 1 and build up based on bar speed.',
          effortCue,
        };
  }

  if (trackingType === 'assisted_bodyweight') {
    return assistedProgression(workingSets, recovery, range, increment, 'hypertrophy', options);
  }

  const workingWeight = resolveWorkingWeight(workingSets);
  const guard = applyDetrainingOrSymptomCheck('hypertrophy', workingWeight, range, increment, isDuration, options);
  if (guard) return guard;

  const adj = getRecoveryAdjustment(recovery);
  const daysGap = options?.daysSinceLastSession ?? 0;
  const step = increment > 0 ? increment : 2.5;

  if (isDuration) {
    const durations = workingSets.map((s) => s.duration ?? s.reps);
    const avgDur = Math.round(durations.reduce((a, b) => a + b, 0) / durations.length);
    const allHitMax = durations.every((d) => d >= maxRange);
    const nextDur = allHitMax && !adj.holdProgression && daysGap < 7 ? maxRange + 5 : Math.min(maxRange, avgDur + 5);
    return {
      weight: 0,
      reps: nextDur,
      duration: nextDur,
      action: allHitMax ? 'progress' : 'build_reps',
      reason: `Targeting gradual hold progression from ${avgDur}s avg.`,
      fallback: `Hold at ${avgDur}s if bracing drops.`,
      effortCue,
    };
  }

  const avgReps = workingSets.reduce((sum, s) => sum + s.reps, 0) / workingSets.length;
  const minReps = Math.min(...workingSets.map((s) => s.reps));
  const avgRir = resolveAverageRir(workingSets);
  const allExceededOrHitTop = workingSets.every((s) => s.reps >= maxRange);
  const allFarAboveMax = workingSets.every((s) => s.reps > maxRange);
  const anyExceededMax = workingSets.some((s) => s.reps > maxRange);

  if (trackingType === 'bodyweight_reps' && workingWeight === 0) {
    if ((allExceededOrHitTop || (anyExceededMax && avgReps >= maxRange)) && !adj.holdProgression && daysGap < 7) {
      if (options?.consistentTopSessions !== undefined && options.consistentTopSessions < 2 && !allFarAboveMax) {
        return {
          weight: 0,
          reps: maxRange,
          action: 'maintain',
          note: `Repeat ${maxRange} reps to confirm progression`,
          reason: `Confirm ${maxRange} clean bodyweight reps once more before adding external load.`,
          fallback: `Match ${Math.round(avgReps)} clean reps if tired.`,
          effortCue,
        };
      }
      return increment > 0
        ? {
            weight: step,
            reps: minRange,
            action: 'progress',
            note: `Add ${step}kg`,
            reason: `Exceeded/mastered ${maxRange} bodyweight reps — ready to add +${step}kg.`,
            fallback: `Drop added weight if form turns jerky or reps fall under ${minRange}.`,
            effortCue,
          }
        : {
            weight: 0,
            reps: Math.round(avgReps) + 1,
            action: 'build_reps',
            reason: 'Strong bodyweight endurance — aim +1 rep per set.',
            fallback: 'Slow tempo on lowering phase if reps feel easy.',
            effortCue,
          };
    }
    return {
      weight: 0,
      reps: adj.holdProgression ? Math.max(minRange, Math.round(avgReps)) : Math.min(maxRange, Math.floor(avgReps) + 1),
      action: 'build_reps',
      reason: `Progressing bodyweight reps toward ${maxRange} per set.`,
      fallback: `Stop 1–2 reps before form breakdown.`,
      effortCue,
    };
  }

  // Sharp rep crash inside mixed sets (e.g. 12, 10, 4): stabilize before adding load
  if (minReps < minRange - 2 && workingSets[0].reps >= maxRange - 1 && !allFarAboveMax) {
    return {
      weight: workingWeight,
      reps: Math.max(minRange, Math.round(avgReps)),
      action: 'maintain',
      note: 'Even out sets before adding load',
      reason: `Final set dropped sharply to ${minReps} reps — hold ${workingWeight}kg until all sets stay above ${minRange} reps.`,
      fallback: `Rest a full 2–3 minutes between sets or trim ${step}kg on the last set.`,
      effortCue,
    };
  }

  // Exceeding 12 reps or hitting top of range across working sets -> progress weight
  if (allExceededOrHitTop || (anyExceededMax && avgReps >= maxRange)) {
    if (
      options?.consistentTopSessions !== undefined &&
      options.consistentTopSessions < 2 &&
      !allFarAboveMax
    ) {
      return {
        weight: workingWeight,
        reps: maxRange,
        action: 'maintain',
        note: `Confirm ${workingWeight}kg × ${maxRange} once more`,
        reason: `Hit ${maxRange} reps once at ${workingWeight}kg — confirm once more before bumping to ${roundToIncrement(workingWeight + step, step)}kg.`,
        fallback: `Focus on crisp control for ${minRange}–${maxRange} reps.`,
        effortCue,
      };
    }
    if (adj.holdProgression || daysGap >= 7) {
      return {
        weight: workingWeight,
        reps: maxRange,
        action: 'maintain',
        note: adj.holdProgression ? 'Hold weight due to recovery' : `Hold weight after ${daysGap}d break`,
        reason: adj.holdProgression
          ? `${adj.label} — holding ${workingWeight}kg avoids overloading recovery.`
          : `Returning after ${daysGap} days away — lock in ${workingWeight}kg × ${maxRange} first.`,
        fallback: `If ${workingWeight}kg feels heavy early on, drop by ${step}kg.`,
        effortCue,
      };
    }
    if (avgRir !== undefined && avgRir <= 0.5 && !allFarAboveMax) {
      return {
        weight: workingWeight,
        reps: maxRange,
        action: 'maintain',
        note: `Consolidate ${workingWeight}kg before adding weight`,
        reason: `Hit ${maxRange} reps at ${workingWeight}kg near failure (~${avgRir.toFixed(1)} RIR) — repeat until sets finish at 1–2 RIR before adding ${step}kg.`,
        fallback: `If the last set breaks form, stop 1–2 reps shy of failure.`,
        effortCue,
      };
    }
    const nextW = roundToIncrement(workingWeight + step, step);
    const rirNote = avgRir !== undefined && avgRir >= 2 ? ` with ~${Math.round(avgRir)} RIR to spare` : '';
    return {
      weight: nextW,
      reps: minRange,
      action: 'progress',
      reason: `All working sets hit ${maxRange}+ reps at ${workingWeight}kg${rirNote} — increasing +${step}kg and resetting target to ${minRange} reps.`,
      fallback: `If ${nextW}kg feels heavy (<${minRange} reps), switch back to ${workingWeight}kg.`,
      effortCue,
    };
  }

  // Below minimum target range -> controlled adjustment only if meaningfully below
  if (avgReps < minRange) {
    if (avgRir !== undefined && avgRir >= 3) {
      return {
        weight: workingWeight,
        reps: minRange,
        action: 'maintain',
        note: 'Hold load (high RIR reserve)',
        reason: `Sets finished below ${minRange} reps but with ~${Math.round(avgRir)} RIR left in reserve — keeping ${workingWeight}kg steady.`,
        fallback: `Push smoothly toward ${minRange}–${maxRange} reps leaving ~1–2 RIR.`,
        effortCue,
      };
    }
    if (avgReps >= minRange - 2 && !adj.holdProgression) {
      return {
        weight: workingWeight,
        reps: minRange,
        action: 'maintain',
        reason: `Slightly under ${minRange} reps (avg ${avgReps.toFixed(1)}) — holding ${workingWeight}kg rather than dropping weight prematurely.`,
        fallback: `Take full rest between sets; reduce by ${step}kg only if reps drop below ${minRange - 2}.`,
        effortCue,
      };
    }
    const factor = adj.holdProgression ? adj.factor : 0.925;
    const reduced = applyControlledReduction(workingWeight, step, factor);
    return {
      weight: reduced,
      reps: minRange,
      action: 'reduce',
      note: 'Stepping back into target rep range',
      reason: `Average reps (${avgReps.toFixed(1)}) dropped below ${minRange} — easing to ${reduced}kg brings sets back into optimal hypertrophy range.`,
      fallback: `Stay at ${reduced}kg until hitting ${minRange}–${maxRange} clean reps across sets.`,
      effortCue,
    };
  }

  // Within [minRange, maxRange) -> retain working weight, aim +1 rep
  const nextRep = adj.holdProgression ? Math.round(avgReps) : Math.min(maxRange, Math.floor(avgReps) + 1);
  return {
    weight: workingWeight,
    reps: nextRep,
    action: 'build_reps',
    reason: `Double progression in progress at ${workingWeight}kg (avg ${avgReps.toFixed(1)} reps) — aim for ${nextRep} reps today.`,
    fallback: `Matching ${Math.round(avgReps)} clean reps keeps momentum steady without forcing bad form.`,
    effortCue,
  };
}

function advancedProgression(
  sets: HistoricSet[],
  recovery: RecoveryState,
  range: [number, number],
  increment: number,
  trackingType: TrackingType,
  options?: NextSetOptions
): NextSetTarget {
  const [minRange, maxRange] = range;
  const isDuration = trackingType === 'duration';
  const workingSets = getQualifyingWorkingSets(sets, isDuration);
  const effortCue = getEffortCue('advanced');

  if (workingSets.length === 0) {
    return isDuration
      ? {
          weight: 0,
          reps: minRange,
          duration: minRange,
          action: 'maintain',
          reason: `Starting baseline hold: ${minRange}s.`,
          fallback: 'Stop when spine stability drops.',
          effortCue,
        }
      : {
          weight: trackingType === 'bodyweight_reps' || trackingType === 'assisted_bodyweight' ? 0 : 20,
          reps: minRange,
          action: 'maintain',
          reason:
            trackingType === 'bodyweight_reps'
              ? `Baseline target: ${minRange} controlled reps.`
              : `No prior sets recorded — ramp up gradually to a challenging ${minRange}–${maxRange} rep working weight.`,
          fallback: 'Keep 2 reps in reserve while establishing your heavy baseline.',
          effortCue,
        };
  }

  if (trackingType === 'assisted_bodyweight') {
    return assistedProgression(workingSets, recovery, range, increment, 'advanced', options);
  }

  const workingWeight = resolveWorkingWeight(workingSets);
  const guard = applyDetrainingOrSymptomCheck('advanced', workingWeight, range, increment, isDuration, options);
  if (guard) return guard;

  const adj = getRecoveryAdjustment(recovery);
  const daysGap = options?.daysSinceLastSession ?? 0;
  const step = increment > 0 ? increment : 2.5;

  if (isDuration) {
    const durations = workingSets.map((s) => s.duration ?? s.reps);
    const avgDur = Math.round(durations.reduce((a, b) => a + b, 0) / durations.length);
    const nextDur = durations.every((d) => d >= maxRange) && !adj.holdProgression ? maxRange + 5 : Math.min(maxRange, avgDur + 5);
    return {
      weight: 0,
      reps: nextDur,
      duration: nextDur,
      action: 'build_reps',
      reason: `Targeting ${nextDur}s braced holds.`,
      fallback: 'End hold if core tension drops.',
      effortCue,
    };
  }

  const topSet = workingSets.reduce((a, b) =>
    oneRM(b.weight, b.reps) > oneRM(a.weight, a.reps) ? b : a
  );
  const est1RM = Math.round(oneRM(topSet.weight, topSet.reps));
  const avgReps = workingSets.reduce((sum, s) => sum + s.reps, 0) / workingSets.length;
  const allHitMax = workingSets.every((s) => s.reps >= maxRange);
  const avgRir = resolveAverageRir(workingSets);

  if (trackingType === 'bodyweight_reps' && workingWeight === 0) {
    if (allHitMax && !adj.holdProgression && daysGap < 7) {
      return increment > 0
        ? {
            weight: step,
            reps: minRange,
            action: 'progress',
            note: `Add ${step}kg`,
            reason: `Mastered ${maxRange} reps across sets — progress to +${step}kg.`,
            fallback: `Stay unweighted if reps drop below ${minRange}.`,
            effortCue,
          }
        : {
            weight: 0,
            reps: Math.round(avgReps) + 1,
            action: 'build_reps',
            reason: 'Aiming for +1 rep per working set.',
            fallback: `Stop before technique degrades.`,
            effortCue,
          };
    }
    return {
      weight: 0,
      reps: adj.holdProgression ? Math.max(minRange, Math.round(avgReps)) : Math.min(maxRange, Math.floor(avgReps) + 1),
      action: 'build_reps',
      reason: `Maintaining bodyweight intensity toward ${maxRange} reps.`,
      fallback: 'Hold reps steady if recovery feels sluggish.',
      effortCue,
    };
  }

  // Preserve current working weight when appropriate; only progress on clean upper-range execution
  if (allHitMax || (topSet.weight === workingWeight && topSet.reps >= maxRange && avgReps >= maxRange - 0.5)) {
    if (options?.consistentTopSessions !== undefined && options.consistentTopSessions < 2) {
      return {
        weight: workingWeight,
        reps: maxRange,
        action: 'maintain',
        note: `Confirm ${workingWeight}kg × ${maxRange} once more`,
        reason: `Heavy top set hit ${maxRange} reps (Est. 1RM ~${est1RM}kg) — confirm one more session before adding ${step}kg.`,
        fallback: `Hold at ${minRange}–${maxRange} reps if bar speed slows.`,
        effortCue,
      };
    }
    if (adj.holdProgression || daysGap >= 7) {
      return {
        weight: workingWeight,
        reps: maxRange,
        action: 'maintain',
        note: adj.holdProgression ? 'Hold weight due to recovery' : `Hold load after ${daysGap}d break`,
        reason: adj.holdProgression
          ? `${adj.label} — preserving ${workingWeight}kg (Est. 1RM ~${est1RM}kg) rather than peaking load.`
          : `Returning after ${daysGap} days away — holding ${workingWeight}kg first.`,
        fallback: `Take an extra warm-up set and trim ${step}kg if bar feels heavy.`,
        effortCue,
      };
    }
    if (avgRir !== undefined && avgRir <= 0.5) {
      return {
        weight: workingWeight,
        reps: maxRange,
        action: 'maintain',
        note: `Match ${workingWeight}kg with cleaner bar speed`,
        reason: `Hit ${maxRange} reps at ${workingWeight}kg (Est. 1RM ~${est1RM}kg) at ~${avgRir.toFixed(1)} RIR — stabilize at 1–2 RIR before adding ${step}kg.`,
        fallback: `Trim ${step}kg if bar speed slows on set 1.`,
        effortCue,
      };
    }
    const nextW = roundToIncrement(workingWeight + step, step);
    return {
      weight: nextW,
      reps: minRange,
      action: 'progress',
      reason: `Top working sets at ${workingWeight}kg hit ${maxRange} reps cleanly (Est. 1RM ~${est1RM}kg) — stepping up +${step}kg.`,
      fallback: `If ${nextW}kg feels heavy or bracing breaks, work at ${workingWeight}kg.`,
      effortCue,
    };
  }

  // Underperformance (< minRange) -> controlled reduction unless stopped early with >= 3 RIR
  if (avgReps < minRange) {
    if (avgRir !== undefined && avgRir >= 3) {
      return {
        weight: workingWeight,
        reps: minRange,
        action: 'maintain',
        note: 'Hold load (high RIR reserve)',
        reason: `Stopped shy of ${minRange} reps with ~${Math.round(avgRir)} RIR remaining — preserving ${workingWeight}kg.`,
        fallback: `Aim for ${minRange}–${maxRange} reps with 1–2 reps in reserve.`,
        effortCue,
      };
    }
    const factor = adj.holdProgression ? adj.factor : 0.95;
    const reduced = applyControlledReduction(workingWeight, step, factor);
    return {
      weight: reduced,
      reps: minRange,
      action: 'reduce',
      note: 'Controlled backoff to stay in strength zone',
      reason: `Reps fell below ${minRange} at ${workingWeight}kg (Est. 1RM ~${est1RM}kg) — adjusting slightly to ${reduced}kg preserves bar speed.`,
      fallback: `Prioritize crisp velocity and stop with 1–2 reps in reserve.`,
      effortCue,
    };
  }

  // Within target range: preserve working weight; adjust slightly only on severe combined stress
  if (recovery.fatigue > 8 && recovery.sleep > 0 && recovery.sleep < 5) {
    const reduced = applyControlledReduction(workingWeight, step, 0.925);
    return {
      weight: reduced,
      reps: minRange,
      action: 'reduce',
      note: 'High fatigue & low sleep recovery cap',
      reason: `Severe fatigue + poor sleep detected — trimming heavy load to ${reduced}kg reduces CNS stress while maintaining strength skill.`,
      fallback: 'Keep sets sub-maximal today and focus on sleep.',
      effortCue,
    };
  }

  const nextRep = adj.holdProgression ? Math.round(avgReps) : Math.min(maxRange, Math.floor(avgReps) + 1);
  return {
    weight: workingWeight,
    reps: nextRep,
    action: 'build_reps',
    reason: `Holding ${workingWeight}kg (Est. 1RM ~${est1RM}kg) — aim for ${nextRep} strong reps today.`,
    fallback: `Stop set if bar speed drops sharply; matching ${Math.round(avgReps)} reps is plenty.`,
    effortCue,
  };
}

export function getNextSet(
  mode: ProgressionMode,
  sets: HistoricSet[],
  fatigue: number,
  sleep: number,
  targetRepsOrMeta: number | Partial<ExerciseInfo> = 8,
  maybeMeta?: Partial<ExerciseInfo> | NextSetOptions,
  maybeOptions?: NextSetOptions
): NextSetTarget {
  const recovery: RecoveryState = { fatigue, sleep };
  const meta =
    typeof targetRepsOrMeta === 'object'
      ? (targetRepsOrMeta as Partial<ExerciseInfo>)
      : maybeMeta && 'equipment' in maybeMeta
      ? (maybeMeta as Partial<ExerciseInfo>)
      : (maybeMeta as Partial<ExerciseInfo> | undefined);
  const options: NextSetOptions | undefined =
    maybeOptions ??
    (typeof targetRepsOrMeta === 'object' && maybeMeta && !('equipment' in maybeMeta) && !('trackingType' in maybeMeta)
      ? (maybeMeta as NextSetOptions)
      : undefined);

  const trackingType: TrackingType = meta?.trackingType ?? 'weight_reps';
  const equipment: EquipmentType = meta?.equipment ?? 'barbell';

  // Pain reporting overrides progression logic across all modes immediately
  if (options?.reportedPain) {
    return {
      weight: 0,
      reps: 0,
      duration: trackingType === 'duration' ? 0 : undefined,
      assistanceWeight: trackingType === 'assisted_bodyweight' ? 0 : undefined,
      action: 'pain_hold',
      note: 'Progression paused — pain reported on this exercise',
      reason:
        'You reported pain on this exercise. Sharp joint pain differs from normal muscular exertion, and this app cannot diagnose or assess the underlying cause.',
      fallback:
        'Stop exercising if pain continues and seek qualified professional or medical evaluation before resuming this movement.',
      effortCue: 'Do not train through joint pain or chase added weight.',
    };
  }

  const increment =
    meta?.weightIncrement !== undefined
      ? meta.weightIncrement
      : EQUIPMENT_INCREMENTS[equipment];

  // Mode-defined rep ranges (with duration override if duration-based)
  const range: [number, number] =
    trackingType === 'duration' && meta?.defaultRepRange
      ? meta.defaultRepRange
      : MODE_REP_RANGES[mode] ?? MODE_REP_RANGES.hypertrophy;

  switch (mode) {
    case 'beginner':
      return beginnerProgression(sets, recovery, range, increment, trackingType, options);
    case 'hypertrophy':
      return hypertrophyProgression(sets, recovery, range, increment, trackingType, options);
    case 'advanced':
      return advancedProgression(sets, recovery, range, increment, trackingType, options);
    default:
      return hypertrophyProgression(sets, recovery, range, increment, trackingType, options);
  }
}

export interface OverloadRecommendation {
  weight?: number;
  reps?: number;
  duration?: number;
  message: string;
  confidence: number;
}

export interface SessionHistoryData {
  date: string | number;
  sets: HistoricSet[];
}

export function getOverloadRecommendation(
  recentSessions: SessionHistoryData[],
  equipmentOrMeta: EquipmentType | Partial<ExerciseInfo> = 'barbell',
  repRange?: [number, number],
  options?: { reportedPain?: boolean }
): OverloadRecommendation | null {
  if (options?.reportedPain) return null;
  if (!recentSessions || recentSessions.length === 0) return null;

  const meta = typeof equipmentOrMeta === 'object' ? equipmentOrMeta : undefined;
  const equipment: EquipmentType = meta?.equipment ?? (typeof equipmentOrMeta === 'string' ? equipmentOrMeta : 'barbell');
  const trackingType: TrackingType = meta?.trackingType ?? (equipment === 'bodyweight' ? 'bodyweight_reps' : 'weight_reps');
  const isDuration = trackingType === 'duration';
  const effectiveRange: [number, number] =
    repRange ?? meta?.defaultRepRange ?? MODE_REP_RANGES.hypertrophy;

  const now = Date.now();
  const DAY_MS = 24 * 60 * 60 * 1000;

  // 1. Recency & Activity Check (up to 90 days expected from caller)
  const sessionsLast30Days = recentSessions.filter(
    (s) => now - new Date(s.date).getTime() <= 30 * DAY_MS
  ).length;
  const sessionsLast60Days = recentSessions.filter(
    (s) => now - new Date(s.date).getTime() <= 60 * DAY_MS
  ).length;

  const [minRange, maxRange] = effectiveRange;

  // Configurable equipment-specific increment
  const weightIncrement =
    meta?.weightIncrement !== undefined
      ? meta.weightIncrement
      : EQUIPMENT_INCREMENTS[equipment] ?? 2.5;

  // Calculate session metrics from completed working sets (exclude warm-ups and incomplete sets)
  const sessionMetrics = recentSessions
    .map((session) => {
      const validSets = session.sets.filter((s) => {
        if (s.completed === false) return false;
        if (s.type === 'W') return false;
        if (isDuration) return (s.duration ?? s.reps) > 0;
        if (
          trackingType === 'bodyweight_reps' ||
          trackingType === 'assisted_bodyweight' ||
          equipment === 'bodyweight'
        ) {
          return s.reps > 0;
        }
        return s.reps > 0 && s.weight > 0;
      });

      if (validSets.length === 0) {
        return {
          date: session.date,
          avgReps: 0,
          maxReps: 0,
          minReps: 0,
          weight: 0,
          topSets: [] as HistoricSet[],
        };
      }

      const sortedSets = [...validSets].sort((a, b) => {
        if (isDuration) return (b.duration ?? b.reps) - (a.duration ?? a.reps);
        if (a.weight === 0 && b.weight === 0) return b.reps - a.reps;
        return oneRM(b.weight, b.reps) - oneRM(a.weight, a.reps);
      });

      const top2 = sortedSets.slice(0, 2);
      const avgReps =
        top2.reduce((sum, s) => sum + (isDuration ? s.duration ?? s.reps : s.reps), 0) /
        top2.length;

      // Working weight = top working set weight (or lowest assistance on assisted)
      const reversedValid = [...validSets].reverse();
      const workingSet =
        reversedValid.find((s) => (isDuration ? (s.duration ?? s.reps) : s.reps) >= minRange - 1) ||
        sortedSets[0];
      const workingLoad =
        trackingType === 'assisted_bodyweight'
          ? workingSet.assistanceWeight ?? workingSet.weight
          : workingSet.weight;

      return {
        date: session.date,
        avgReps,
        maxReps: Math.max(...validSets.map((s) => (isDuration ? s.duration ?? s.reps : s.reps))),
        minReps: Math.min(...validSets.map((s) => (isDuration ? s.duration ?? s.reps : s.reps))),
        weight: workingLoad,
        topSets: top2,
      };
    })
    .filter((s) => s.topSets.length > 0);

  const activeSessionsCount = sessionMetrics.length;
  if (activeSessionsCount === 0) return null;

  let phase = activeSessionsCount <= 2 ? 1 : activeSessionsCount <= 4 ? 2 : 3;
  if (sessionsLast60Days === 0) {
    phase = 1;
  } else if (sessionsLast30Days === 0) {
    phase = Math.max(1, phase - 1);
  }

  const recent3 = sessionMetrics.slice(0, 3);
  const currentWorkingWeight = recent3[0].weight;

  const tol = weightIncrement > 0 ? Math.max(0.5, weightIncrement / 2) : 0.5;

  const baseConfidence = phase === 1 ? 0.3 : phase === 2 ? 0.6 : 0.8;
  const recencyFactor = sessionsLast30Days >= 2 ? 1.0 : sessionsLast30Days === 1 ? 0.8 : 0.5;

  // Consistency Check: REQUIRE at least 2 qualifying sessions at comparable working weight
  const matchedWeightSessions = recent3.filter(
    (s) => Math.abs(s.weight - currentWorkingWeight) <= tol
  );
  const consistentSessions = matchedWeightSessions.filter(
    (s) => s.avgReps >= maxRange - 0.5
  ).length;

  const isConsistent = matchedWeightSessions.length >= 2 && consistentSessions >= 2;
  const consistencyFactor = isConsistent ? 1.0 : 0.7;

  // Almost Consistent: exactly 1 qualifying session at current working weight hitting top of range
  const isAlmostConsistent = matchedWeightSessions.length >= 1 && consistentSessions === 1;

  const confidence = Math.min(1.0, baseConfidence * consistencyFactor * recencyFactor);

  // 14-Day Failure Logic (at comparable weight)
  const recent14Days = sessionMetrics.filter(
    (s) => now - new Date(s.date).getTime() <= 14 * DAY_MS
  );
  if (recent14Days.length >= 2) {
    const last2 = recent14Days.slice(0, 2);
    if (
      Math.abs(last2[0].weight - last2[1].weight) <= tol &&
      last2.every((s) => s.avgReps < minRange)
    ) {
      const avgFailureReps = (last2[0].avgReps + last2[1].avgReps) / 2;
      if (isDuration) {
        return {
          duration: minRange,
          message: `Aim for ${minRange}s solid holds next session`,
          confidence,
        };
      }
      if (avgFailureReps < minRange - 2 && currentWorkingWeight > 0) {
        const dropWeight = applyControlledReduction(currentWorkingWeight, weightIncrement, 0.925);
        return {
          weight: dropWeight,
          reps: minRange,
          message: `Drop weight to ${dropWeight}kg to comfortably hit ${minRange}+ reps`,
          confidence,
        };
      }
      return {
        weight: currentWorkingWeight,
        reps: minRange,
        message: `Stay at ${currentWorkingWeight > 0 ? `${currentWorkingWeight}kg` : 'this load'} and aim for ${minRange}+ reps`,
        confidence,
      };
    }
  }

  // Plateau Detection: ONLY when all 3 recent sessions are at comparable working loads
  if (recent3.length >= 3) {
    const sameWeightAcross3 = recent3.every(
      (s) => Math.abs(s.weight - currentWorkingWeight) <= tol
    );
    if (sameWeightAcross3) {
      const maxOfAvg = Math.max(...recent3.map((s) => s.avgReps));
      const minOfAvg = Math.min(...recent3.map((s) => s.avgReps));
      if (maxOfAvg - minOfAvg <= 1 && maxOfAvg < maxRange && maxOfAvg >= minRange) {
        const targetRep = Math.min(maxRange, Math.round(maxOfAvg) + 1);
        return isDuration
          ? {
              duration: targetRep,
              message: `Try to push for ${targetRep}s holds this session`,
              confidence,
            }
          : {
              reps: targetRep,
              weight: currentWorkingWeight,
              message: `Try to push for ${targetRep} reps this session`,
              confidence,
            };
      }
    }
  }

  // Phase 1: Establish baseline (1-2 sessions)
  if (phase === 1) {
    return isDuration
      ? { message: `🎯 Target hold: ${minRange}-${maxRange}s`, confidence }
      : { message: `🎯 Range: ${minRange}-${maxRange} reps`, confidence };
  }

  const latestAvgReps = recent3[0].avgReps;

  // Duration progression
  if (isDuration) {
    if (latestAvgReps >= maxRange && isConsistent) {
      const nextDur = maxRange + 5;
      return { duration: nextDur, message: `🎯 Next: ${nextDur}s holds`, confidence };
    }
    const targetDur = Math.min(maxRange, Math.floor(latestAvgReps) + 5);
    return { duration: targetDur, message: `Aim for ${targetDur}s holds`, confidence };
  }

  // Assisted bodyweight progression (reducing assistance = progressing)
  if (trackingType === 'assisted_bodyweight') {
    const step = weightIncrement > 0 ? weightIncrement : 2.5;
    if (latestAvgReps >= maxRange) {
      if (isConsistent) {
        const nextAssist = Math.max(0, roundToIncrement(currentWorkingWeight - step, step));
        return {
          weight: nextAssist,
          reps: minRange,
          message:
            nextAssist === 0
              ? `🎯 Ready for unassisted reps × ${minRange}`
              : `🎯 Next: reduce assist to ${nextAssist}kg × ${minRange}`,
          confidence,
        };
      }
      return {
        weight: currentWorkingWeight,
        reps: maxRange,
        message: `🎯 Repeat ${maxRange} reps at ${currentWorkingWeight}kg assist once more`,
        confidence,
      };
    }
    const targetRep = Math.min(maxRange, Math.floor(latestAvgReps) + 1);
    return {
      weight: currentWorkingWeight,
      reps: targetRep,
      message: `Aim for ${targetRep} clean reps at ${currentWorkingWeight}kg assist`,
      confidence,
    };
  }

  // Bodyweight-only progression
  if ((trackingType === 'bodyweight_reps' || equipment === 'bodyweight') && currentWorkingWeight === 0) {
    if (latestAvgReps >= maxRange) {
      if (isConsistent) {
        return weightIncrement > 0
          ? {
              weight: weightIncrement,
              reps: minRange,
              message: `🎯 Next: +${weightIncrement}kg × ${minRange} reps`,
              confidence,
            }
          : {
              reps: Math.round(latestAvgReps) + 1,
              weight: 0,
              message: `🎯 Push for ${Math.round(latestAvgReps) + 1} reps`,
              confidence,
            };
      }
      return {
        reps: maxRange,
        weight: 0,
        message: `🎯 Hit ${maxRange} reps once more to lock progression`,
        confidence,
      };
    }
    const targetRep = Math.min(maxRange, Math.floor(latestAvgReps) + 1);
    return {
      reps: targetRep,
      weight: 0,
      message: `Aim for ${targetRep} reps to build consistency`,
      confidence,
    };
  }

  const step = weightIncrement > 0 ? weightIncrement : 2.5;
  const nextWeight = roundToIncrement(currentWorkingWeight + step, step);

  if (phase === 2 || (phase === 3 && !isConsistent)) {
    if (latestAvgReps >= maxRange) {
      if (isConsistent) {
        return {
          weight: nextWeight,
          reps: minRange,
          message: `🎯 Next: ${nextWeight}kg × ${minRange}`,
          confidence,
        };
      }
      if (isAlmostConsistent) {
        return {
          weight: currentWorkingWeight,
          reps: maxRange,
          message: `🎯 Hit ${maxRange} reps once more → unlock ${nextWeight}kg next session`,
          confidence,
        };
      }
      return {
        weight: currentWorkingWeight,
        reps: maxRange,
        message: `🎯 Repeat ${maxRange} reps at ${currentWorkingWeight}kg → then increase weight`,
        confidence,
      };
    }
    const targetRep = Math.min(maxRange, Math.floor(latestAvgReps) + 1);
    return {
      reps: targetRep,
      weight: currentWorkingWeight,
      message: `Aim for ${targetRep} reps to build consistency`,
      confidence,
    };
  }

  // Phase 3 && isConsistent
  if (latestAvgReps >= maxRange - 0.5) {
    return {
      weight: nextWeight,
      reps: minRange,
      message: `🎯 Next: ${nextWeight}kg × ${minRange}`,
      confidence,
    };
  }

  const targetRep = Math.min(maxRange, Math.floor(latestAvgReps) + 1);
  return {
    reps: targetRep,
    weight: currentWorkingWeight,
    message: `Aim for ${targetRep} reps to keep progressing`,
    confidence,
  };
}

// ── DAILY EXECUTION SCORE ENGINE ──

export interface ExecutionPayload {
  workout: { completed: boolean; isRestDay?: boolean };
  nutrition: { protein: number; calories: number };
  recovery: { sleep: number; fatigue: number; logged?: boolean; symptomAlert?: boolean };
  goals: { target_protein: number; target_calories: number };
}

export interface ExecutionScoreBreakdown {
  total: number;
  workoutPts: number;
  proteinPts: number;
  caloriePts: number;
  sleepPts: number;
  fatiguePts: number;
  recoveryLogged: boolean;
  isRestOrRecoveryDay: boolean;
  modeNote: string;
}

/**
 * Smooth gradual calorie scoring (max 10 points):
 * - Within ±200 kcal -> 10 pts
 * - Linear decay from ±200 to ±500 kcal (±300 ≈ 6.7 pts, ±400 ≈ 3.3 pts)
 * - ±500 kcal or more (or missing intake) -> 0 pts
 */
export function getCalorieExecutionPoints(calories: number, targetCalories: number): number {
  if (!targetCalories || targetCalories <= 0 || !calories || calories <= 0) return 0;
  const delta = Math.abs(calories - targetCalories);
  if (delta <= 200) return 10;
  if (delta >= 500) return 0;
  return 10 * (1 - (delta - 200) / 300);
}

export function getExecutionScoreBreakdown(payload: ExecutionPayload): ExecutionScoreBreakdown {
  const { workout, nutrition, recovery, goals } = payload;
  const proteinPts =
    goals.target_protein > 0 && nutrition.protein > 0
      ? Math.min(nutrition.protein / goals.target_protein, 1) * 30
      : 0;
  const caloriePts = getCalorieExecutionPoints(nutrition.calories, goals.target_calories);

  const recoveryLogged = recovery.logged ?? (recovery.sleep > 0 || recovery.fatigue > 0);
  const sleepPts = recovery.sleep > 0 && recovery.sleep >= 6 ? 10 : 0;
  const fatiguePts = recovery.fatigue > 0 && recovery.fatigue <= 7 ? 10 : 0;

  // Rest day or stopping training for pain/symptoms is honored fairly instead of punished as failure
  if (workout.isRestDay || recovery.symptomAlert) {
    const recoveryDayWorkoutPts = workout.completed ? 40 : 0;
    const adherencePool = proteinPts + caloriePts + sleepPts + fatiguePts; // out of 60
    const scaled = workout.completed
      ? Math.round(recoveryDayWorkoutPts + adherencePool)
      : Math.round((adherencePool / 60) * 100);
    return {
      total: Math.min(100, Math.max(0, scaled)),
      workoutPts: workout.completed ? 40 : 40,
      proteinPts: Math.round(proteinPts),
      caloriePts: Math.round(caloriePts),
      sleepPts,
      fatiguePts,
      recoveryLogged,
      isRestOrRecoveryDay: true,
      modeNote: recovery.symptomAlert
        ? 'Recovery protected — resting due to pain/symptom check-in is scored fairly on nutrition & rest.'
        : 'Planned Rest Day — scored from your nutrition consistency and sleep/recovery habits.',
    };
  }

  const workoutPts = workout.completed ? 40 : 0;
  const total = Math.round(workoutPts + proteinPts + caloriePts + sleepPts + fatiguePts);

  return {
    total,
    workoutPts,
    proteinPts: Math.round(proteinPts),
    caloriePts: Math.round(caloriePts),
    sleepPts,
    fatiguePts,
    recoveryLogged,
    isRestOrRecoveryDay: false,
    modeNote: !recoveryLogged
      ? 'Consistency metric balancing workout completion (40), protein (30), calories (10), and sleep/fatigue (20). Check in before training to log recovery.'
      : 'Consistency metric balancing workout completion (40), protein (30), calories (10), sleep (10), and manageable fatigue (10).',
  };
}

export function getExecutionScore(payload: ExecutionPayload): number {
  return getExecutionScoreBreakdown(payload).total;
}
