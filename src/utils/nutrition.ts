// ---- Types ----
export type Gender = "male" | "female";
export type ActivityLevel = "sedentary" | "light" | "moderate" | "active" | "extra_active";
export type GoalMode = "maintain" | "cut" | "bulk" | "recomp";

export interface UserGoals {
  target_protein: number;
  target_calories: number;
  target_carbs?: number;
  target_fat?: number;
  age?: number;
  height_cm?: number;
  gender?: Gender;
  activity_level?: ActivityLevel;
  activity_multiplier?: number;
  goal_type?: GoalMode;
  current_weight?: number;
  target_weight?: number;
  bmr?: number;
  tdee?: number;
  eff_window_size?: number;
  calc_version?: string;
  effective_weight?: number;
  workout_days?: number;
  progression_mode?: 'beginner' | 'hypertrophy' | 'advanced';
  is_estimated?: boolean;
  custom_calories?: number;
  custom_protein?: number;
}

export function getMissingProfileFields(goals?: Partial<UserGoals>): string[] {
  const missing: string[] = [];
  if (!goals?.current_weight || goals.current_weight <= 0) missing.push('Weight');
  if (!goals?.height_cm || goals.height_cm <= 0) missing.push('Height');
  if (!goals?.age || goals.age <= 0) missing.push('Age');
  if (!goals?.gender) missing.push('Gender');
  if (!goals?.activity_level) missing.push('Activity Level');
  return missing;
}

export type GoalsStatus = "loading" | "ready" | "missing" | "error";

export function getGoalsStatus(
  goals?: Partial<UserGoals>,
  loading?: boolean,
  error?: boolean
): GoalsStatus {
  if (loading) return "loading";
  if (error) return "error";
  if (!goals) return "missing";

  const hasProtein = typeof goals.target_protein === "number" && goals.target_protein > 0;
  const hasCalories = typeof goals.target_calories === "number" && goals.target_calories > 0;

  return hasProtein && hasCalories ? "ready" : "missing";
}

/**
 * Guard for invalid backend values
 */
export function sanitizeGoals(
  g?: Partial<UserGoals>
): UserGoals | undefined {
  if (!g) return undefined;
  return g as UserGoals;
}

// ---- Constants ----
export const ACTIVITY_MULTIPLIER: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  extra_active: 1.9,
};

export const ACTIVITY_DESCRIPTIONS: Record<
  ActivityLevel,
  { label: string; factor: number; detail: string }
> = {
  sedentary: {
    label: 'Sedentary (1.2x)',
    factor: 1.2,
    detail: 'Desk/study routine with little daily walking (<5k steps/day), even with brief workouts.',
  },
  light: {
    label: 'Lightly Active (1.375x)',
    factor: 1.375,
    detail: 'Mostly seated day plus regular walking (~5k–7.5k steps/day) and 2–3 workouts/wk.',
  },
  moderate: {
    label: 'Moderately Active (1.55x)',
    factor: 1.55,
    detail: 'Active campus/work routine (~7.5k–10k steps/day) plus 3–5 training sessions/wk.',
  },
  active: {
    label: 'Very Active (1.725x)',
    factor: 1.725,
    detail: 'High daily movement or manual work (>10k steps/day) plus frequent intense training.',
  },
  extra_active: {
    label: 'Extremely Active (1.9x)',
    factor: 1.9,
    detail: 'Very demanding physical job or twice-daily athletic endurance/resistance training.',
  },
};

// protein heuristics (g/kg)
const PROTEIN_PER_KG: Record<GoalMode, number> = {
  maintain: 1.6,
  recomp: 1.8,
  cut: 2.0,
  bulk: 1.8,
};

// kcal adjustments (moderate, sustainable baselines)
const KCAL_ADJUST: Record<GoalMode, number> = {
  maintain: 0,
  recomp: 0,
  cut: -500,
  bulk: +350,
};

// Scientific Safety Floors
const METABOLIC_FLOOR = 1200; // kcal
const PROTEIN_FLOOR_PER_KG = 1.2; // g/kg

// ---- Helpers ----
const round = (n: number, step = 5) => Math.round(n / step) * step;

const clamp = (v: number, min: number, max: number) =>
  Math.max(min, Math.min(max, v));

const round1 = (v: number) => Math.round(v * 10) / 10;
const round0 = (v: number) => Math.round(v);

// Canonical Date Derivation
export function getLocalISODate(d = new Date()) {
  const offset = d.getTimezoneOffset() * 60000;
  const local = new Date(d.getTime() - offset);
  return local.toISOString().slice(0, 10); // YYYY-MM-DD
}

export type Trend = { change: number; direction: "up" | "down" | "stable" };

/**
 * Signal Processing: Calculates the smoothed effective weight (Trimmed Mean)
 * and the trajectory trend from the last 7 logged weigh-ins.
 */
export function getWeightAnalysis(weightsAsc: number[]) {
  if (!weightsAsc || weightsAsc.length === 0) {
    return { avg: null as number | null, trend: null as Trend | null };
  }

  // Window: last 7 logged entries
  const recent = weightsAsc.slice(-7);
  const windowSize = recent.length;

  // ---- Trimmed mean logic (only if N >= 5)
  let used = [...recent];
  if (windowSize >= 5) {
    const min = Math.min(...recent);
    const max = Math.max(...recent);

    // Remove exactly one instance of min and max
    let removedMin = false, removedMax = false;
    used = recent.filter((w) => {
      if (!removedMin && w === min) { removedMin = true; return false; }
      if (!removedMax && w === max) { removedMax = true; return false; }
      return true;
    });
  }

  const avg = round1(used.reduce((a, b) => a + b, 0) / used.length);

  // ---- Trend detection (first 3 vs last 3 logs)
  if (windowSize < 4) {
    return { avg, trend: null };
  }

  const first3 = recent.slice(0, 3).reduce((a, b) => a + b, 0) / 3;
  const last3 = recent.slice(-3).reduce((a, b) => a + b, 0) / 3;
  const diff = last3 - first3;

  // Threshold (0.15kg) + Deadband (0.05kg)
  const TH = 0.15, DB = 0.05;
  let direction: Trend["direction"] = "stable";
  if (diff > TH + DB) direction = "up";
  else if (diff < -TH - DB) direction = "down";

  return {
    avg,
    trend: { change: round1(diff), direction }
  };
}

/**
 * Hysteresis Guard: Prevents DB thrashing for small shifts.
 */
export function shouldPersistTargets(prevEff: number | undefined, nextEff: number) {
  if (prevEff === undefined) return true;
  return Math.abs(round1(nextEff) - round1(prevEff)) >= 0.2;
}

// ---- Core formulas ----
export function calculateBMR(weightKg: number, heightCm: number, age: number, gender: Gender): number {
  const base = 10 * weightKg + 6.25 * heightCm - 5 * age;
  return gender === "male" ? base + 5 : base - 161;
}

export function calculateTDEE(
  bmr: number,
  activity: ActivityLevel,
  customMultiplier?: number
): number {
  const mult =
    customMultiplier && Number.isFinite(customMultiplier)
      ? clamp(customMultiplier, 1.1, 2.2)
      : ACTIVITY_MULTIPLIER[activity] ?? ACTIVITY_MULTIPLIER.moderate;
  return bmr * mult;
}

// ---- Public API ----
export function calculateTargets(p: {
    weightKg: number;
    heightCm: number;
    age: number;
    gender: Gender;
    activity: ActivityLevel;
    goal: GoalMode;
    activityMultiplier?: number;
    customCalories?: number;
    customProtein?: number;
}): { calories: number; protein: number; carbs: number; fat: number; bmr: number; tdee: number; isEstimated: boolean } {
  // Basic sanity (prevents garbage-in)
  const weightKg = clamp(p.weightKg, 30, 250);
  const heightCm = clamp(p.heightCm, 120, 230);
  const age = clamp(p.age, 13, 90);

  const bmr = calculateBMR(weightKg, heightCm, age, p.gender);
  const tdee = calculateTDEE(bmr, p.activity, p.activityMultiplier);

  // Adjust calories by goal with safety rails against extreme deficits or reckless surpluses
  let caloriesRaw = tdee;
  if (p.goal === 'cut') {
    const safeDeficit = Math.min(Math.abs(KCAL_ADJUST.cut), Math.round(tdee * 0.22));
    caloriesRaw = Math.max(tdee - safeDeficit, bmr, METABOLIC_FLOOR);
  } else if (p.goal === 'bulk') {
    const safeSurplus = Math.min(KCAL_ADJUST.bulk, Math.round(tdee * 0.15));
    caloriesRaw = tdee + safeSurplus;
  } else {
    caloriesRaw = tdee + KCAL_ADJUST[p.goal];
  }

  // Respect explicit user manual override if provided (within safe floor)
  const computedCalories = clamp(round(caloriesRaw), METABOLIC_FLOOR, 4500);
  const calories =
    p.customCalories && p.customCalories >= METABOLIC_FLOOR
      ? clamp(round(p.customCalories), METABOLIC_FLOOR, 5000)
      : computedCalories;

  // Protein based on bodyweight, not calories
  const computedProtein = Math.max(
    weightKg * PROTEIN_FLOOR_PER_KG,
    weightKg * PROTEIN_PER_KG[p.goal]
  );
  const proteinG =
    p.customProtein && p.customProtein >= 40
      ? Math.min(350, p.customProtein)
      : computedProtein;

  // 25% calories from fat (minimum 40g for hormonal health), remainder carbohydrates
  const fatG = Math.max(40, Math.round((calories * 0.25) / 9));
  const carbsG = Math.max(50, Math.round((calories - round0(proteinG) * 4 - fatG * 9) / 4));

  return {
    calories: round0(calories),
    protein: round0(proteinG),
    carbs: carbsG,
    fat: fatG,
    bmr: round0(bmr),
    tdee: round0(tdee),
    isEstimated: true,
  };
}

/**
 * Main Controller: Adapts targets using smoothed weight history.
 */
export function calculateTargetsWithHistory(
    profile: any, 
    weightsAsc: number[]
): UserGoals {
    const { avg } = getWeightAnalysis(weightsAsc);
    
    // Effective Weight (Smoothed)
    const effectiveWeight = avg ?? profile.current_weight ?? 70;

    const base = calculateTargets({
        weightKg: effectiveWeight,
        heightCm: profile.height_cm || 175,
        age: profile.age || 25,
        gender: profile.gender || 'male',
        activity: profile.activity_level || 'moderate',
        goal: profile.goal_type || 'recomp',
        activityMultiplier: profile.activity_multiplier,
        customCalories: profile.custom_calories,
        customProtein: profile.custom_protein,
    });

    return {
        ...profile,
        ...base,
        target_calories: base.calories,
        target_protein: base.protein,
        target_carbs: base.carbs,
        target_fat: base.fat,
        effective_weight: round1(effectiveWeight),
        calc_version: "msj_v2_trimmed_hyst",
        eff_window_size: Math.min(7, weightsAsc.length),
        is_estimated: true,
    };
}

// ── SEVEN-DAY BODYWEIGHT CALIBRATION ENGINE ───────────────────────────────────

export interface CalibrationResult {
  dailyWeights: Array<{ date: string; weight: number }>;
  movingAvg7d: number | null;
  previous7dAvg: number | null;
  weeklyTrendKg: number | null;
  estimatedWeeklyChangeKg: number | null;
  adherenceLoggedDays: number;
  avgLoggedCalories: number | null;
  status:
    | 'insufficient_data'
    | 'low_adherence'
    | 'on_track'
    | 'suggest_decrease'
    | 'suggest_increase'
    | 'at_safety_floor';
  suggestedCalories: number | null;
  deltaCalories: number;
  explanation: string;
}

export function evaluateWeightCalibration(params: {
  weightLogs: Record<string, number>;
  goal: GoalMode;
  currentTargetCalories: number;
  bmr?: number;
  nutritionLogs?: Record<string, { calories: number; protein?: number }>;
  referenceDateMs?: number;
}): CalibrationResult {
  const {
    weightLogs = {},
    goal,
    currentTargetCalories,
    bmr = 1400,
    nutritionLogs,
    referenceDateMs,
  } = params;

  const dailyWeights = Object.entries(weightLogs)
    .filter(([, w]) => Number.isFinite(w) && w >= 30 && w <= 250)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([date, weight]) => ({ date, weight: round1(weight) }));

  if (dailyWeights.length === 0) {
    return {
      dailyWeights: [],
      movingAvg7d: null,
      previous7dAvg: null,
      weeklyTrendKg: null,
      estimatedWeeklyChangeKg: null,
      adherenceLoggedDays: 0,
      avgLoggedCalories: null,
      status: 'insufficient_data',
      suggestedCalories: null,
      deltaCalories: 0,
      explanation:
        'Log fasted morning weight consistently for 10–14 days before evaluating calorie target adjustments.',
    };
  }

  const latestMs = referenceDateMs ?? new Date(dailyWeights[dailyWeights.length - 1].date + 'T00:00:00Z').getTime();
  const DAY_MS = 86400000;

  const recent7dEntries = dailyWeights.filter(
    (d) => latestMs - new Date(d.date + 'T00:00:00Z').getTime() < 7 * DAY_MS
  );
  const prev7dEntries = dailyWeights.filter((d) => {
    const age = latestMs - new Date(d.date + 'T00:00:00Z').getTime();
    return age >= 7 * DAY_MS && age < 14 * DAY_MS;
  });

  const avg = (arr: Array<{ weight: number }>) =>
    arr.length > 0 ? round1(arr.reduce((s, x) => s + x.weight, 0) / arr.length) : null;

  const movingAvg7d = avg(recent7dEntries.length > 0 ? recent7dEntries : dailyWeights.slice(-7));
  const previous7dAvg = avg(prev7dEntries);

  const firstMs = new Date(dailyWeights[0].date + 'T00:00:00Z').getTime();
  const spanDays = Math.max(0, Math.round((latestMs - firstMs) / DAY_MS));

  const weeklyTrendKg =
    movingAvg7d !== null && previous7dAvg !== null ? round1(movingAvg7d - previous7dAvg) : null;
  const estimatedWeeklyChangeKg = weeklyTrendKg;

  // Evaluate calorie logging adherence across last 14 days when nutritionLogs supplied
  let adherenceLoggedDays = 0;
  let avgLoggedCalories: number | null = null;
  if (nutritionLogs) {
    const recentNutrition = Object.entries(nutritionLogs)
      .filter(([date, log]) => {
        const ms = new Date(date + 'T00:00:00Z').getTime();
        const age = latestMs - ms;
        return age >= 0 && age < 14 * DAY_MS && (log?.calories ?? 0) > 0;
      })
      .map(([, log]) => log.calories);
    adherenceLoggedDays = recentNutrition.length;
    if (adherenceLoggedDays > 0) {
      avgLoggedCalories = Math.round(
        recentNutrition.reduce((a, b) => a + b, 0) / adherenceLoggedDays
      );
    }
  }

  // Require sufficient data (at least 3 logs in each 7-day window and >=10 day span)
  if (
    spanDays < 10 ||
    recent7dEntries.length < 3 ||
    prev7dEntries.length < 3 ||
    movingAvg7d === null ||
    previous7dAvg === null ||
    weeklyTrendKg === null
  ) {
    return {
      dailyWeights,
      movingAvg7d,
      previous7dAvg,
      weeklyTrendKg,
      estimatedWeeklyChangeKg,
      adherenceLoggedDays,
      avgLoggedCalories,
      status: 'insufficient_data',
      suggestedCalories: null,
      deltaCalories: 0,
      explanation:
        'Need at least 2 weeks with 3+ weigh-ins per week before adjusting calories. Single-day weight changes reflect water and food volume rather than tissue change.',
    };
  }

  // Require adherence data if nutritionLogs is supplied and shows sparse logging or large target drift
  if (nutritionLogs && adherenceLoggedDays < 5) {
    return {
      dailyWeights,
      movingAvg7d,
      previous7dAvg,
      weeklyTrendKg,
      estimatedWeeklyChangeKg,
      adherenceLoggedDays,
      avgLoggedCalories,
      status: 'low_adherence',
      suggestedCalories: null,
      deltaCalories: 0,
      explanation: `Only ${adherenceLoggedDays} days of food logs recorded over 14 days. Track nutrition consistently for 5+ days before attributing weight plateaus to calorie targets.`,
    };
  }

  const safeFloor = Math.max(METABOLIC_FLOOR, Math.round(bmr));
  const absWeekly = Math.abs(weeklyTrendKg);

  // Deadband for normal daily/weekly fluid fluctuations
  if (goal === 'maintain' || goal === 'recomp') {
    if (absWeekly <= 0.25) {
      return {
        dailyWeights,
        movingAvg7d,
        previous7dAvg,
        weeklyTrendKg,
        estimatedWeeklyChangeKg,
        adherenceLoggedDays,
        avgLoggedCalories,
        status: 'on_track',
        suggestedCalories: null,
        deltaCalories: 0,
        explanation: `7-day average shifted ${weeklyTrendKg > 0 ? '+' : ''}${weeklyTrendKg} kg/wk — steady within normal water fluctuation range. Hold ${currentTargetCalories} kcal.`,
      };
    }
    const delta = weeklyTrendKg > 0.25 ? -100 : 100;
    const candidate = clamp(round(currentTargetCalories + delta), safeFloor, 4500);
    if (candidate === currentTargetCalories && delta < 0) {
      return {
        dailyWeights,
        movingAvg7d,
        previous7dAvg,
        weeklyTrendKg,
        estimatedWeeklyChangeKg,
        adherenceLoggedDays,
        avgLoggedCalories,
        status: 'at_safety_floor',
        suggestedCalories: null,
        deltaCalories: 0,
        explanation: `Already at safe minimum calorie floor (${safeFloor} kcal). Prioritize NEAT/steps rather than cutting food further.`,
      };
    }
    return {
      dailyWeights,
      movingAvg7d,
      previous7dAvg,
      weeklyTrendKg,
      estimatedWeeklyChangeKg,
      adherenceLoggedDays,
      avgLoggedCalories,
      status: delta < 0 ? 'suggest_decrease' : 'suggest_increase',
      suggestedCalories: candidate,
      deltaCalories: candidate - currentTargetCalories,
      explanation: `7-day average shifted ${weeklyTrendKg > 0 ? '+' : ''}${weeklyTrendKg} kg/wk vs last week. A modest ${delta > 0 ? '+' : ''}${delta} kcal adjustment nudges back toward equilibrium.`,
    };
  }

  if (goal === 'cut') {
    // Healthy sustainable fat-loss zone: -0.2 to -0.8 kg/wk
    if (weeklyTrendKg <= -0.2 && weeklyTrendKg >= -0.8) {
      return {
        dailyWeights,
        movingAvg7d,
        previous7dAvg,
        weeklyTrendKg,
        estimatedWeeklyChangeKg,
        adherenceLoggedDays,
        avgLoggedCalories,
        status: 'on_track',
        suggestedCalories: null,
        deltaCalories: 0,
        explanation: `7-day average dropped ${weeklyTrendKg} kg/wk — right inside a sustainable fat-loss pace. Keep calories at ${currentTargetCalories} kcal.`,
      };
    }
    if (weeklyTrendKg < -0.9) {
      const candidate = clamp(round(currentTargetCalories + 150), safeFloor, 4500);
      return {
        dailyWeights,
        movingAvg7d,
        previous7dAvg,
        weeklyTrendKg,
        estimatedWeeklyChangeKg,
        adherenceLoggedDays,
        avgLoggedCalories,
        status: 'suggest_increase',
        suggestedCalories: candidate,
        deltaCalories: candidate - currentTargetCalories,
        explanation: `Weight is dropping rapidly (${weeklyTrendKg} kg/wk). Adding +150 kcal helps protect muscle mass and workout recovery.`,
      };
    }
    // Stalled (>-0.2 kg/wk loss)
    if (
      nutritionLogs &&
      avgLoggedCalories !== null &&
      avgLoggedCalories > currentTargetCalories + 150
    ) {
      return {
        dailyWeights,
        movingAvg7d,
        previous7dAvg,
        weeklyTrendKg,
        estimatedWeeklyChangeKg,
        adherenceLoggedDays,
        avgLoggedCalories,
        status: 'low_adherence',
        suggestedCalories: null,
        deltaCalories: 0,
        explanation: `Average logged intake (${avgLoggedCalories} kcal) is above your ${currentTargetCalories} kcal target. Match your current target before lowering calories further.`,
      };
    }
    if (currentTargetCalories - 100 < safeFloor) {
      return {
        dailyWeights,
        movingAvg7d,
        previous7dAvg,
        weeklyTrendKg,
        estimatedWeeklyChangeKg,
        adherenceLoggedDays,
        avgLoggedCalories,
        status: 'at_safety_floor',
        suggestedCalories: null,
        deltaCalories: 0,
        explanation: `Already near safe calorie floor (~${safeFloor} kcal). Increase daily steps modestly rather than lowering calories.`,
      };
    }
    const candidate = clamp(round(currentTargetCalories - 100), safeFloor, 4500);
    return {
      dailyWeights,
      movingAvg7d,
      previous7dAvg,
      weeklyTrendKg,
      estimatedWeeklyChangeKg,
      adherenceLoggedDays,
      avgLoggedCalories,
      status: 'suggest_decrease',
      suggestedCalories: candidate,
      deltaCalories: candidate - currentTargetCalories,
      explanation: `7-day trend is flat/up (${weeklyTrendKg >= 0 ? '+' : ''}${weeklyTrendKg} kg/wk) despite consistent logging. A conservative -100 kcal trim keeps fat loss moving safely.`,
    };
  }

  // Goal === 'bulk' (healthy lean gain: +0.15 to +0.4 kg/wk)
  if (weeklyTrendKg >= 0.15 && weeklyTrendKg <= 0.45) {
    return {
      dailyWeights,
      movingAvg7d,
      previous7dAvg,
      weeklyTrendKg,
      estimatedWeeklyChangeKg,
      adherenceLoggedDays,
      avgLoggedCalories,
      status: 'on_track',
      suggestedCalories: null,
      deltaCalories: 0,
      explanation: `7-day average gained +${weeklyTrendKg} kg/wk — ideal lean muscle-gain rate. Maintain ${currentTargetCalories} kcal.`,
    };
  }
  if (weeklyTrendKg > 0.55) {
    const candidate = clamp(round(currentTargetCalories - 100), safeFloor, 4500);
    return {
      dailyWeights,
      movingAvg7d,
      previous7dAvg,
      weeklyTrendKg,
      estimatedWeeklyChangeKg,
      adherenceLoggedDays,
      avgLoggedCalories,
      status: 'suggest_decrease',
      suggestedCalories: candidate,
      deltaCalories: candidate - currentTargetCalories,
      explanation: `Weight gained quickly (+${weeklyTrendKg} kg/wk). Trimming -100 kcal slows unnecessary fat gain.`,
    };
  }
  // Not gaining on bulk
  if (
    nutritionLogs &&
    avgLoggedCalories !== null &&
    avgLoggedCalories < currentTargetCalories - 150
  ) {
    return {
      dailyWeights,
      movingAvg7d,
      previous7dAvg,
      weeklyTrendKg,
      estimatedWeeklyChangeKg,
      adherenceLoggedDays,
      avgLoggedCalories,
      status: 'low_adherence',
      suggestedCalories: null,
      deltaCalories: 0,
      explanation: `Average intake (${avgLoggedCalories} kcal) is below your ${currentTargetCalories} kcal goal. Consistently hitting your current target comes first.`,
    };
  }
  const bulkUp = clamp(round(currentTargetCalories + 150), safeFloor, 4500);
  return {
    dailyWeights,
    movingAvg7d,
    previous7dAvg,
    weeklyTrendKg,
    estimatedWeeklyChangeKg,
    adherenceLoggedDays,
    avgLoggedCalories,
    status: 'suggest_increase',
    suggestedCalories: bulkUp,
    deltaCalories: bulkUp - currentTargetCalories,
    explanation: `7-day trend stayed flat/down (${weeklyTrendKg} kg/wk) despite hitting calories. A modest +150 kcal boost supports lean gain.`,
  };
}
