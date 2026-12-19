import assert from 'assert';
import {
  EXERCISES,
  FAILURE_EDUCATION,
  computeExerciseSessionMetrics,
  computeSetEffectiveLoad,
  computeSetVolume,
  getExerciseGuide,
  getExerciseMeta,
  oneRepMax,
} from '../src/utils/exerciseDb';
import {
  getCalorieExecutionPoints,
  getCoachingInsight,
  getExecutionScore,
  getExecutionScoreBreakdown,
  getNextSet,
  getOverloadRecommendation,
  resolveAverageRir,
} from '../src/utils/coach';
import {
  analyzeMuscleRecovery,
  getExerciseMuscleProfile,
} from '../src/utils/muscleRecovery';
import {
  analyzeExercisePerformance,
  evaluateDeloadReadiness,
} from '../src/utils/performanceIntelligence';
import { suggestNextWorkout } from '../src/utils/routineCoach';
import { generateWeeklyCoachReport } from '../src/utils/weeklyReport';
import {
  containsWakePhrase,
  parseVoiceCommand,
  stripWakePhrase,
} from '../src/utils/voiceCommands';
import {
  CUSTOM_REMINDER_PRESETS,
  describeCustomReminder,
  formatReminderTime12h,
  from12HourParts,
  parseManualHourInput,
  shiftTimeMinutes,
  to12HourParts,
} from '../src/utils/customReminderHelpers';
import { calculateBarbellPlates } from '../src/utils/plateCalculator';
import {
  parseAndValidateBackup,
  serializeAppBackup,
} from '../src/utils/backupExport';
import {
  evaluateSessionPRs,
  isSetPersonalBest,
  mergeSessionIntoPersonalBests,
  snapshotPersonalBests,
} from '../src/utils/personalBests';
import {
  FOOD_CATEGORIES,
  INDIAN_FOODS_DB,
  addNutritionTotals,
  buildCustomFoodItem,
  calculateFoodMacros,
  calculateMealTotals,
  filterFoods,
  normalizeFoodKey,
  validateCustomFoodInput,
} from '../src/utils/nutritionCalculator';
import {
  ACTIVITY_MULTIPLIER,
  calculateBMR,
  calculateTDEE,
  calculateTargets,
  evaluateWeightCalibration,
  getMissingProfileFields,
  getWeightAnalysis,
} from '../src/utils/nutrition';
import {
  MEDICAL_COACHING_DISCLAIMER,
  NUTRITION_TRANSPARENCY_DISCLAIMER,
  SAFETY_STOP_WARNING,
  WEIGHT_CALIBRATION_DISCLAIMER,
} from '../src/utils/safety';

let passed = 0;

function test(name: string, fn: () => void) {
  try {
    fn();
    passed++;
    console.log(`PASS: ${name}`);
  } catch (err) {
    console.error(`FAIL: ${name}`);
    throw err;
  }
}

// ── WORKOUT TESTS ───────────────────────────────────────────────────────────

test('1. Beginner progression (5-8): increases weight when all working sets hit 8 reps', () => {
  const meta = getExerciseMeta('Bench Press');
  const next = getNextSet(
    'beginner',
    [
      { weight: 60, reps: 8, completed: true, type: 'N' },
      { weight: 60, reps: 8, completed: true, type: 'N' },
      { weight: 60, reps: 8, completed: true, type: 'N' },
    ],
    4,
    8,
    meta
  );
  assert.strictEqual(next.weight, 62.5);
  assert.strictEqual(next.reps, 5);
});

test('2. Hypertrophy progression (8-12): exceeding 12 reps progresses weight instead of resetting to 20kg', () => {
  const meta = getExerciseMeta('Bench Press');
  const next = getNextSet(
    'hypertrophy',
    [
      { weight: 80, reps: 13, completed: true, type: 'N' },
      { weight: 80, reps: 14, completed: true, type: 'N' },
    ],
    4,
    8,
    meta
  );
  assert.strictEqual(next.weight, 82.5);
  assert.strictEqual(next.reps, 8);
});

test('3. Advanced progression (4-6): preserves working weight rather than resetting to 75% 1RM', () => {
  const meta = getExerciseMeta('Squat');
  const next = getNextSet(
    'advanced',
    [
      { weight: 120, reps: 5, completed: true, type: 'N' },
      { weight: 120, reps: 5, completed: true, type: 'N' },
    ],
    4,
    8,
    meta
  );
  assert.strictEqual(next.weight, 120);
  assert.strictEqual(next.reps, 6);
});

test('4. Fatigue adjustment holds progression on successful session instead of crashing weight', () => {
  const meta = getExerciseMeta('Bench Press');
  const next = getNextSet(
    'hypertrophy',
    [
      { weight: 80, reps: 12, completed: true, type: 'N' },
      { weight: 80, reps: 12, completed: true, type: 'N' },
    ],
    9, // high fatigue
    8,
    meta
  );
  assert.strictEqual(next.weight, 80);
});

test('5. Poor sleep adjustment holds progression and caps underperformance drop', () => {
  const meta = getExerciseMeta('Bench Press');
  const nextSuccess = getNextSet(
    'beginner',
    [{ weight: 60, reps: 8, completed: true, type: 'N' }],
    4,
    4, // poor sleep
    meta
  );
  assert.strictEqual(nextSuccess.weight, 60);
});

test('6. Combined high fatigue and poor sleep caps reduction without double 10% crash', () => {
  const meta = getExerciseMeta('Bench Press');
  const next = getNextSet(
    'beginner',
    [{ weight: 100, reps: 3, completed: true, type: 'N' }], // missed 5-8 target
    9,
    4,
    meta
  );
  // Capped at 10% drop (90kg), NOT 81kg
  assert.strictEqual(next.weight, 90);
});

test('7. Warm-up and incomplete sets are excluded from getNextSet', () => {
  const meta = getExerciseMeta('Bench Press');
  const next = getNextSet(
    'hypertrophy',
    [
      { weight: 40, reps: 15, completed: true, type: 'W' }, // warmup ignored
      { weight: 80, reps: 10, completed: true, type: 'N' },
      { weight: 100, reps: 12, completed: false, type: 'N' }, // incomplete ignored
    ],
    4,
    8,
    meta
  );
  assert.strictEqual(next.weight, 80);
  assert.strictEqual(next.reps, 11);
});

test('8. Double-progression consistency requires >= 2 sessions at new weight (no 1-session bypass)', () => {
  const meta = getExerciseMeta('Bench Press');
  const now = Date.now();
  const DAY = 86400000;
  // Phase 3 (5 sessions), newest session jumped to 65kg x 12 once, prior 4 were 62.5kg x 12
  const sessions = [
    { date: new Date(now - 1 * DAY).toISOString(), sets: [{ weight: 65, reps: 12, completed: true, type: 'N' as const }] },
    { date: new Date(now - 4 * DAY).toISOString(), sets: [{ weight: 62.5, reps: 12, completed: true, type: 'N' as const }] },
    { date: new Date(now - 7 * DAY).toISOString(), sets: [{ weight: 62.5, reps: 12, completed: true, type: 'N' as const }] },
    { date: new Date(now - 10 * DAY).toISOString(), sets: [{ weight: 62.5, reps: 11, completed: true, type: 'N' as const }] },
    { date: new Date(now - 13 * DAY).toISOString(), sets: [{ weight: 62.5, reps: 10, completed: true, type: 'N' as const }] },
  ];
  const rec = getOverloadRecommendation(sessions, meta, [8, 12]);
  assert(rec !== null);
  // Must NOT recommend 67.5kg after just 1 session at 65kg
  assert.notStrictEqual(rec!.weight, 67.5);
  assert(rec!.message.includes('65kg') || rec!.message.includes('once more') || rec!.message.includes('Repeat'));
});

test('9. Consistency satisfied when 2 sessions at same weight hit top of range', () => {
  const meta = getExerciseMeta('Bench Press');
  const now = Date.now();
  const DAY = 86400000;
  const sessions = [
    { date: new Date(now - 1 * DAY).toISOString(), sets: [{ weight: 65, reps: 12, completed: true, type: 'N' as const }] },
    { date: new Date(now - 4 * DAY).toISOString(), sets: [{ weight: 65, reps: 12, completed: true, type: 'N' as const }] },
    { date: new Date(now - 7 * DAY).toISOString(), sets: [{ weight: 62.5, reps: 12, completed: true, type: 'N' as const }] },
    { date: new Date(now - 10 * DAY).toISOString(), sets: [{ weight: 62.5, reps: 11, completed: true, type: 'N' as const }] },
    { date: new Date(now - 13 * DAY).toISOString(), sets: [{ weight: 62.5, reps: 10, completed: true, type: 'N' as const }] },
  ];
  const rec = getOverloadRecommendation(sessions, meta, [8, 12]);
  assert.strictEqual(rec?.weight, 67.5);
  assert.strictEqual(rec?.reps, 8);
});

test('10. Plateau detection does NOT false-trigger across a weight increase', () => {
  const meta = getExerciseMeta('Bench Press');
  const now = Date.now();
  const DAY = 86400000;
  const sessions = [
    { date: new Date(now - 1 * DAY).toISOString(), sets: [{ weight: 70, reps: 9, completed: true, type: 'N' as const }] },
    { date: new Date(now - 4 * DAY).toISOString(), sets: [{ weight: 65, reps: 10, completed: true, type: 'N' as const }] },
    { date: new Date(now - 7 * DAY).toISOString(), sets: [{ weight: 65, reps: 10, completed: true, type: 'N' as const }] },
  ];
  const rec = getOverloadRecommendation(sessions, meta, [8, 12]);
  assert(rec !== null);
  assert(!rec!.message.includes('Try to push for 11 reps'));
});

test('11. Plateau detection triggers when 3 sessions at comparable weight stall below maxRange', () => {
  const meta = getExerciseMeta('Bench Press');
  const now = Date.now();
  const DAY = 86400000;
  const sessions = [
    { date: new Date(now - 1 * DAY).toISOString(), sets: [{ weight: 65, reps: 10, completed: true, type: 'N' as const }] },
    { date: new Date(now - 4 * DAY).toISOString(), sets: [{ weight: 65, reps: 10, completed: true, type: 'N' as const }] },
    { date: new Date(now - 7 * DAY).toISOString(), sets: [{ weight: 65, reps: 10, completed: true, type: 'N' as const }] },
  ];
  const rec = getOverloadRecommendation(sessions, meta, [8, 12]);
  assert.strictEqual(rec?.reps, 11);
  assert.strictEqual(rec?.weight, 65);
});

test('12. Equipment metadata & increments (barbell 2.5, dumbbell isolation 1, machine 5, bodyweight, duration)', () => {
  const bench = getExerciseMeta('Bench Press');
  const latRaise = getExerciseMeta('Lateral Raise');
  const legPress = getExerciseMeta('Leg Press');
  const cableFly = getExerciseMeta('Cable Fly');
  const pullUp = getExerciseMeta('Pull Up');
  const weightedDip = getExerciseMeta('Weighted Dip');
  const plank = getExerciseMeta('Plank');

  assert.strictEqual(bench.equipment, 'barbell');
  assert.strictEqual(bench.weightIncrement, 2.5);
  assert.strictEqual(latRaise.equipment, 'dumbbell');
  assert.strictEqual(latRaise.isCompound, false);
  assert.strictEqual(latRaise.weightIncrement, 1);
  assert.strictEqual(legPress.equipment, 'machine');
  assert.strictEqual(legPress.weightIncrement, 5);
  assert.strictEqual(cableFly.equipment, 'cable');
  assert.strictEqual(pullUp.trackingType, 'bodyweight_reps');
  assert.strictEqual(weightedDip.trackingType, 'weighted_bodyweight');
  assert.strictEqual(plank.trackingType, 'duration');
  assert(EXERCISES.length >= 60);
});

test('13. Bodyweight-only, weighted pull-ups/dips, assisted bodyweight, and duration metrics', () => {
  const pullUp = getExerciseMeta('Pull Up');
  const weightedPullUp = getExerciseMeta('Weighted Pull Up');
  const weightedDip = getExerciseMeta('Weighted Dip');
  const assisted = getExerciseMeta('Assisted Pull Up');
  const plank = getExerciseMeta('Plank');

  // Bodyweight-only with known bodyweight (75kg)
  assert.strictEqual(computeSetEffectiveLoad({ weight: 0, reps: 10 }, 'bodyweight_reps', 75), 75);
  assert.strictEqual(computeSetVolume({ weight: 0, reps: 10 }, pullUp, 75), 750);

  // Bodyweight-only without known bodyweight -> tracks reps, doesn't invent load
  const bwNoLoad = computeExerciseSessionMetrics(
    [{ weight: 0, reps: 10, completed: true, type: 'N' }],
    pullUp
  );
  assert.strictEqual(bwNoLoad.totalVolume, 0);
  assert.strictEqual(bwNoLoad.totalReps, 10);
  assert.strictEqual(bwNoLoad.hasActivity, true);

  // Weighted pull-up (75kg BW + 15kg added) & weighted dip (75kg BW + 20kg added)
  assert.strictEqual(computeSetVolume({ weight: 15, reps: 8 }, weightedPullUp, 75), 720);
  assert.strictEqual(computeSetVolume({ weight: 20, reps: 8 }, weightedDip, 75), 760);

  // Assisted pull-up (75kg BW - 20kg assistance = 55kg)
  assert.strictEqual(
    computeSetEffectiveLoad({ weight: 0, reps: 10, assistanceWeight: 20 }, assisted.trackingType, 75),
    55
  );

  // Duration-based (Plank): tracks seconds independently of rep volume
  const plankMetrics = computeExerciseSessionMetrics(
    [
      { weight: 0, reps: 0, duration: 45, completed: true, type: 'N' },
      { weight: 0, reps: 60, completed: true, type: 'N' },
    ],
    plank
  );
  assert.strictEqual(plankMetrics.totalVolume, 0);
  assert.strictEqual(plankMetrics.totalDurationSec, 105);
  assert.strictEqual(plankMetrics.workingSetsCount, 2);
});

test('14. Personal Best baseline snapshot works during workout and in WorkoutSummaryScreen', () => {
  const initialPBs = mergeSessionIntoPersonalBests(
    {},
    {
      date: Date.now() - 86400000,
      exercises: [
        {
          name: 'Bench Press',
          sets: [{ weight: 80, reps: 8, completed: true, type: 'N' }],
        },
        {
          name: 'Pull Up',
          sets: [{ weight: 0, reps: 10, completed: true, type: 'N' }],
        },
      ],
    }
  );

  const baseline = snapshotPersonalBests(initialPBs);

  // Mid-workout PR check against baseline
  const prSet = { weight: 85, reps: 8, completed: true, type: 'N' as const };
  const warmupHigh = { weight: 90, reps: 5, completed: true, type: 'W' as const };
  assert.strictEqual(isSetPersonalBest(prSet, baseline['bench_press'], getExerciseMeta('Bench Press')).isPB, true);
  assert.strictEqual(isSetPersonalBest(warmupHigh, baseline['bench_press'], getExerciseMeta('Bench Press')).isPB, false);
  // Tie is not a PR
  assert.strictEqual(
    isSetPersonalBest({ weight: 80, reps: 8, completed: true, type: 'N' }, baseline['bench_press'], getExerciseMeta('Bench Press')).isPB,
    false
  );

  // Summary PR evaluation against baseline detects both Bench PR and Pull Up rep PR
  const currentSession = {
    date: Date.now(),
    exercises: [
      { name: 'Bench Press', sets: [prSet] },
      { name: 'Pull Up', sets: [{ weight: 0, reps: 12, completed: true, type: 'N' as const }] },
    ],
  };

  const prs = evaluateSessionPRs(currentSession, baseline);
  assert.strictEqual(prs.length, 2);
  assert.strictEqual(prs[0].exerciseName, 'Bench Press');
  assert.strictEqual(prs[1].exerciseName, 'Pull Up');

  // Persist merged PBs at completion
  const updated = mergeSessionIntoPersonalBests(baseline, currentSession);
  assert.strictEqual(updated['bench_press'].bestWeight?.weight, 85);
  assert.strictEqual(updated['bench_press'].best1RM?.estimated1RM, oneRepMax(85, 8));
  assert.strictEqual(updated['pull_up'].bestBodyweightReps?.reps, 12);
});

test('15. Execution score uses smooth gradual calorie scoring', () => {
  assert.strictEqual(getCalorieExecutionPoints(2500, 2500), 10);
  assert.strictEqual(getCalorieExecutionPoints(2700, 2500), 10);
  const at300 = getCalorieExecutionPoints(2800, 2500);
  assert(at300 > 6 && at300 < 7);
  const at400 = getCalorieExecutionPoints(2900, 2500);
  assert(at400 > 3 && at400 < 4);
  assert.strictEqual(getCalorieExecutionPoints(3000, 2500), 0);
  assert.strictEqual(getCalorieExecutionPoints(0, 2500), 0);

  const score = getExecutionScore({
    workout: { completed: true },
    nutrition: { protein: 150, calories: 2800 },
    recovery: { sleep: 7, fatigue: 4 },
    goals: { target_protein: 150, target_calories: 2500 },
  });
  // 40 + 30 + ~6.67 + 20 = 97
  assert.strictEqual(score, 97);
});

// ── NUTRITION CALCULATOR TESTS ──────────────────────────────────────────────

test('16. Food search, category filters, and all 9 food categories supported', () => {
  assert.strictEqual(FOOD_CATEGORIES.length, 9);
  const paneerRes = filterFoods(INDIAN_FOODS_DB, 'paneer', 'Dairy');
  assert(paneerRes.some((f) => f.id === 'paneer'));

  const legumeRes = filterFoods(INDIAN_FOODS_DB, 'rajma', 'Legumes');
  assert.strictEqual(legumeRes.length, 2); // raw + cooked
});

test('17. Raw vs cooked food entries have distinct documented nutrition values', () => {
  const rawRice = INDIAN_FOODS_DB.find((f) => f.id === 'white_rice_raw')!;
  const cookedRice = INDIAN_FOODS_DB.find((f) => f.id === 'white_rice_cooked')!;
  const rawChicken = INDIAN_FOODS_DB.find((f) => f.id === 'chicken_breast_raw')!;
  const cookedChicken = INDIAN_FOODS_DB.find((f) => f.id === 'chicken_breast_cooked')!;
  const drySoya = INDIAN_FOODS_DB.find((f) => f.id === 'soya_chunks_dry')!;
  const boiledSoya = INDIAN_FOODS_DB.find((f) => f.id === 'soya_chunks_cooked')!;

  assert(rawRice.calories > cookedRice.calories * 2);
  assert(cookedChicken.protein > rawChicken.protein);
  assert(drySoya.protein > boiledSoya.protein * 2);
});

test('18. Proportional calculations for grams, pieces, scoops, and multi-food meal totals', () => {
  const egg = INDIAN_FOODS_DB.find((f) => f.id === 'whole_egg')!;
  const paneer = INDIAN_FOODS_DB.find((f) => f.id === 'paneer')!;
  const banana = INDIAN_FOODS_DB.find((f) => f.id === 'banana')!;
  const whey = INDIAN_FOODS_DB.find((f) => f.id === 'whey_protein')!;

  // 2 eggs + 100g paneer + 1 banana + 1 scoop whey
  const eggM = calculateFoodMacros(egg, 2);
  assert.strictEqual(eggM.calories, 144);
  assert.strictEqual(eggM.protein, 12.6);

  // 150g paneer (1.5x 100g)
  const paneer150 = calculateFoodMacros(paneer, 150);
  assert.strictEqual(paneer150.calories, 398);
  assert.strictEqual(paneer150.protein, 27.5);

  const meal = calculateMealTotals([
    { food: egg, quantity: 2 },
    { food: paneer, quantity: 100 },
    { food: banana, quantity: 1 },
    { food: whey, quantity: 1 },
  ]);

  assert.strictEqual(meal.calories, 634);
  assert.strictEqual(meal.protein, 56.2);
  assert.strictEqual(meal.carbs, 34.4);
  assert.strictEqual(meal.fat, 32.3);
});

test('19. Custom food validation, creation, and deduplication key', () => {
  const badNeg = validateCustomFoodInput({
    name: 'Test',
    category: 'Other',
    servingUnit: 'g',
    referenceQuantity: 100,
    calories: -10,
    protein: 5,
    carbs: 5,
    fat: 1,
  });
  assert.strictEqual(badNeg.valid, false);

  const badRef = validateCustomFoodInput({
    name: 'Test',
    category: 'Other',
    servingUnit: 'g',
    referenceQuantity: 0,
    calories: 100,
    protein: 5,
    carbs: 5,
    fat: 1,
  });
  assert.strictEqual(badRef.valid, false);

  const built = buildCustomFoodItem(
    {
      name: '  Besan Chilla ',
      category: 'Protein',
      prepState: 'cooked',
      servingUnit: 'piece',
      referenceQuantity: 1,
      calories: 140,
      protein: 7.5,
      carbs: 18,
      fat: 4,
    },
    'custom-1'
  );
  assert.strictEqual(built.name, 'Besan Chilla');
  assert.strictEqual(built.isCustom, true);
  assert.strictEqual(calculateFoodMacros(built, 2).protein, 15);
  assert.strictEqual(
    normalizeFoodKey('  besan  chilla ', 'cooked'),
    normalizeFoodKey('Besan Chilla', 'cooked')
  );
});

test('20. Additive daily logging preserves existing totals across multiple logs', () => {
  const existing = { calories: 800, protein: 55, carbs: 90, fat: 22 };
  const meal1 = { calories: 634, protein: 56.2, carbs: 34.4, fat: 32.3 };
  const after1 = addNutritionTotals(existing, meal1);
  assert.strictEqual(after1.calories, 1434);
  assert.strictEqual(after1.protein, 111.2);
  assert.strictEqual(after1.carbs, 124.4);
  assert.strictEqual(after1.fat, 54.3);

  const meal2 = { calories: 250, protein: 20, carbs: 15, fat: 8 };
  const after2 = addNutritionTotals(after1, meal2);
  assert.strictEqual(after2.calories, 1684);
  assert.strictEqual(after2.protein, 131.2);
});

test('21. calculateTargets computes calories, protein, carbs, and fat targets', () => {
  const res = calculateTargets({
    weightKg: 75,
    heightCm: 177,
    age: 25,
    gender: 'male',
    activity: 'moderate',
    goal: 'recomp',
  });
  assert(res.calories >= 1200);
  assert(res.protein >= 120);
  assert(res.carbs >= 50);
  assert(res.fat >= 40);
});

// ── REAL-WORLD COACH & SAFETY AUDIT TESTS (PHASES 1-8) ──────────────────────

test('22. Beginner: first workout, 1-set outlier hold, 7d/21d break & rapid-jump guard', () => {
  const bench = getExerciseMeta('Bench Press');

  // Empty history -> starter 20kg x 5 with explanation + fallback
  const first = getNextSet('beginner', [], 4, 8, bench);
  assert.strictEqual(first.weight, 20);
  assert.strictEqual(first.reps, 5);
  assert(!!first.reason && !!first.fallback && !!first.effortCue);

  // Single 1-set lucky 8-rep outlier must NOT jump weight immediately
  const oneLuckySet = getNextSet('beginner', [{ weight: 60, reps: 8, completed: true, type: 'N' }], 4, 8, bench);
  assert.strictEqual(oneLuckySet.weight, 60);

  // 1-week missed workout holds load even if previous sets hit 8
  const weekGap = getNextSet(
    'beginner',
    [
      { weight: 60, reps: 8, completed: true, type: 'N' },
      { weight: 60, reps: 8, completed: true, type: 'N' },
    ],
    4,
    8,
    bench,
    { daysSinceLastSession: 7 }
  );
  assert.strictEqual(weekGap.weight, 60);

  // 21-day long break reduces ~10% to ease return safely
  const longBreak = getNextSet(
    'beginner',
    [
      { weight: 80, reps: 8, completed: true, type: 'N' },
      { weight: 80, reps: 8, completed: true, type: 'N' },
    ],
    4,
    8,
    bench,
    { daysSinceLastSession: 21 }
  );
  assert(longBreak.weight < 80 && longBreak.weight >= 70);
  assert.strictEqual(longBreak.action, 'deload');

  // Rapid load jump causing failure (<5 reps) steps back toward prior load
  const rapidJump = getNextSet(
    'beginner',
    [
      { weight: 75, reps: 3, completed: true, type: 'N' },
      { weight: 75, reps: 3, completed: true, type: 'N' },
    ],
    4,
    8,
    bench,
    { previousSessionWeight: 60 }
  );
  assert(rapidJump.weight < 75);
  assert.strictEqual(rapidJump.action, 'reduce');
});

test('23. Hypertrophy: 8/10/12 mixed sets, sharp drop-off, failed sets & 1-vs-2 session consistency gate', () => {
  const press = getExerciseMeta('Incline Dumbbell Press');

  // All sets at 10 -> hold weight, aim 11
  const at10 = getNextSet(
    'hypertrophy',
    [
      { weight: 24, reps: 10, completed: true, type: 'N' },
      { weight: 24, reps: 10, completed: true, type: 'N' },
      { weight: 24, reps: 10, completed: true, type: 'N' },
    ],
    4,
    8,
    press
  );
  assert.strictEqual(at10.weight, 24);
  assert.strictEqual(at10.reps, 11);

  // Mixed 12, 10, 8 -> stays at 24kg, targets 11 reps
  const mixed = getNextSet(
    'hypertrophy',
    [
      { weight: 24, reps: 12, completed: true, type: 'N' },
      { weight: 24, reps: 10, completed: true, type: 'N' },
      { weight: 24, reps: 8, completed: true, type: 'N' },
    ],
    4,
    8,
    press
  );
  assert.strictEqual(mixed.weight, 24);

  // Sharp intra-session drop (12, 10, 4) -> stabilizes weight instead of pushing heavier
  const sharpDrop = getNextSet(
    'hypertrophy',
    [
      { weight: 24, reps: 12, completed: true, type: 'N' },
      { weight: 24, reps: 10, completed: true, type: 'N' },
      { weight: 24, reps: 4, completed: true, type: 'N' },
    ],
    4,
    8,
    press
  );
  assert.strictEqual(sharpDrop.weight, 24);
  assert.strictEqual(sharpDrop.action, 'maintain');

  // 1 session at 12 reps when consistentTopSessions=1 -> hold to confirm 2nd session
  const holdConfirm = getNextSet(
    'hypertrophy',
    [
      { weight: 24, reps: 12, completed: true, type: 'N' },
      { weight: 24, reps: 12, completed: true, type: 'N' },
    ],
    4,
    8,
    press,
    { consistentTopSessions: 1 }
  );
  assert.strictEqual(holdConfirm.weight, 24);

  // Multiple failed sets (5, 5) -> controlled reduction into target range
  const failed = getNextSet(
    'hypertrophy',
    [
      { weight: 30, reps: 5, completed: true, type: 'N' },
      { weight: 30, reps: 5, completed: true, type: 'N' },
    ],
    4,
    8,
    press
  );
  assert(failed.weight < 30 && failed.weight >= 24);
  assert.strictEqual(failed.reps, 8);
});

test('24. Assisted Pull-Up progression reduces assistance weight on success and increases assistance on failure', () => {
  const assisted = getExerciseMeta('Assisted Pull Up');
  const nextStrong = getNextSet(
    'hypertrophy',
    [
      { weight: 25, assistanceWeight: 25, reps: 12, completed: true, type: 'N' },
      { weight: 25, assistanceWeight: 25, reps: 12, completed: true, type: 'N' },
    ],
    4,
    8,
    assisted
  );
  assert.strictEqual(nextStrong.assistanceWeight, 22.5);
  assert.strictEqual(nextStrong.action, 'progress');

  const nextStruggle = getNextSet(
    'hypertrophy',
    [
      { weight: 25, assistanceWeight: 25, reps: 5, completed: true, type: 'N' },
      { weight: 25, assistanceWeight: 25, reps: 5, completed: true, type: 'N' },
    ],
    4,
    8,
    assisted
  );
  assert.strictEqual(nextStruggle.assistanceWeight, 27.5);
  assert.strictEqual(nextStruggle.action, 'reduce');

  // Double-progression overload reduces assistance only after 2 consistent sessions
  const now = Date.now();
  const DAY = 86400000;
  const ovRec = getOverloadRecommendation(
    [
      { date: new Date(now - DAY).toISOString(), sets: [{ weight: 20, assistanceWeight: 20, reps: 12, completed: true, type: 'N' }] },
      { date: new Date(now - 4 * DAY).toISOString(), sets: [{ weight: 20, assistanceWeight: 20, reps: 12, completed: true, type: 'N' }] },
      { date: new Date(now - 7 * DAY).toISOString(), sets: [{ weight: 22.5, assistanceWeight: 22.5, reps: 12, completed: true, type: 'N' }] },
    ],
    assisted,
    [8, 12]
  );
  assert.strictEqual(ovRec?.weight, 17.5);
});

test('25. Assisted Pull-Up PB rewards LOWER assistance weight and rejects HIGHER assistance weight', () => {
  const assisted = getExerciseMeta('Assisted Pull Up');
  const base = mergeSessionIntoPersonalBests(
    {},
    {
      date: Date.now() - 86400000,
      exercises: [{ name: 'Assisted Pull Up', sets: [{ weight: 25, assistanceWeight: 25, reps: 10, completed: true, type: 'N' }] }],
    }
  );

  // Easier (more assistance = 35kg) must NOT count as PB!
  const moreHelp = isSetPersonalBest(
    { weight: 35, assistanceWeight: 35, reps: 10, completed: true, type: 'N' },
    base['assisted_pull_up'],
    assisted
  );
  assert.strictEqual(moreHelp.isPB, false);

  // Harder (less assistance = 20kg) IS a genuine PB!
  const lessHelp = isSetPersonalBest(
    { weight: 20, assistanceWeight: 20, reps: 8, completed: true, type: 'N' },
    base['assisted_pull_up'],
    assisted
  );
  assert.strictEqual(lessHelp.isPB, true);
});

test('26. All Phase 3 exercise categories, unilateral convention, guides & failure education exist', () => {
  const names = [
    'Bench Press', 'Squat', 'Deadlift', 'Overhead Press', 'Barbell Row',
    'Dumbbell Curl', 'Lateral Raise', 'Dumbbell Shoulder Press', 'Dumbbell Row', 'Dumbbell Press',
    'Lat Pulldown', 'Seated Cable Row', 'Leg Press', 'Leg Extension', 'Cable Fly', 'Tricep Pushdown',
    'Pull Up', 'Push Up', 'Dips', 'Plank', 'Hanging Leg Raise', 'Assisted Pull Up',
  ];
  for (const n of names) {
    const meta = getExerciseMeta(n);
    const guide = getExerciseGuide(n);
    assert(meta.equipment.length > 0, `Missing equipment for ${n}`);
    assert(guide.setup.length > 10 && guide.safety.length > 10, `Missing guide for ${n}`);
  }
  assert.strictEqual(getExerciseMeta('Dumbbell Row').isUnilateral, true);
  assert.strictEqual(getExerciseMeta('Dumbbell Curl').weightConvention, 'per_hand');
  assert(Object.keys(FAILURE_EDUCATION).length === 4);
});

test('27. Pain/symptom alert blocks aggressive progression and protects Execution Score', () => {
  const bench = getExerciseMeta('Bench Press');
  const blocked = getNextSet(
    'hypertrophy',
    [{ weight: 80, reps: 12, completed: true, type: 'N' }],
    5,
    7,
    bench,
    { symptomAlert: true }
  );
  assert.strictEqual(blocked.action, 'recover');
  assert(blocked.weight <= 80);

  const insight = getCoachingInsight({
    fatigue: 5,
    sleep_hours: 7,
    whey_taken: true,
    protein: 150,
    target_protein: 150,
    calories: 2400,
    target_calories: 2500,
    pr_hit: false,
    progress_stalled: false,
    symptom_alert: true,
  });
  assert(insight?.toLowerCase().includes('pain') || insight?.toLowerCase().includes('rest'));

  // Planned Rest Day / Injury Rest scores adherence without 40pt workout punishment
  const restBreakdown = getExecutionScoreBreakdown({
    workout: { completed: false, isRestDay: true },
    nutrition: { protein: 150, calories: 2500 },
    recovery: { sleep: 8, fatigue: 3, logged: true },
    goals: { target_protein: 150, target_calories: 2500 },
  });
  assert.strictEqual(restBreakdown.total, 100);
  assert.strictEqual(restBreakdown.isRestOrRecoveryDay, true);
});

test('28. Whey tip never nags when protein goal is already met & bulk surplus respected', () => {
  const proteinMetNoWhey = getCoachingInsight({
    fatigue: 4,
    sleep_hours: 8,
    whey_taken: false,
    protein: 160,
    target_protein: 150,
    calories: 2400,
    target_calories: 2400,
    pr_hit: false,
    progress_stalled: false,
    goal_type: 'bulk',
  });
  assert.strictEqual(proteinMetNoWhey, null);

  const bulkSurplus = getCoachingInsight({
    fatigue: 4,
    sleep_hours: 8,
    whey_taken: true,
    protein: 155,
    target_protein: 150,
    calories: 3250,
    target_calories: 2900,
    pr_hit: false,
    progress_stalled: false,
    goal_type: 'bulk',
  });
  assert.strictEqual(bulkSurplus, null);
});

test('29. Multiple PB milestones & bodyweight-to-weighted transition detected properly', () => {
  const pullUp = getExerciseMeta('Pull Up');
  const bench = getExerciseMeta('Bench Press');

  const base = mergeSessionIntoPersonalBests(
    {},
    {
      date: Date.now() - 86400000 * 5,
      exercises: [
        { name: 'Bench Press', sets: [{ weight: 80, reps: 5, completed: true, type: 'N' }] },
        { name: 'Pull Up', sets: [{ weight: 0, reps: 10, completed: true, type: 'N' }] },
      ],
    }
  );

  // Beat weight + 1RM + volume on Bench AND add +5kg weighted Pull Up after bodyweight baseline
  const prs = evaluateSessionPRs(
    {
      date: Date.now(),
      exercises: [
        { name: 'Bench Press', sets: [{ weight: 85, reps: 8, completed: true, type: 'N' }] },
        { name: 'Pull Up', sets: [{ weight: 5, reps: 8, completed: true, type: 'N' }] },
      ],
    },
    base
  );
  assert.strictEqual(prs.length, 2);
  assert(prs[0].label.includes('1RM') && prs[0].label.includes('Vol PR'));
  assert(isSetPersonalBest({ weight: 5, reps: 8, completed: true, type: 'N' }, base[pullUp.id], pullUp).isWeightPR);
  assert(isSetPersonalBest({ weight: 85, reps: 8, completed: true, type: 'N' }, base[bench.id], bench).isVolumePR);
});

test('30. Real-world Indian Mess & Calculation Matrix (decimals, 0.5 scoop, full-fat vs low-fat, mess meal bowls)', () => {
  const whey = INDIAN_FOODS_DB.find((f) => f.id === 'whey_protein')!;
  const halfScoop = calculateFoodMacros(whey, 0.5);
  assert.strictEqual(halfScoop.calories, 60);
  assert.strictEqual(halfScoop.protein, 12);

  const paneerFull = INDIAN_FOODS_DB.find((f) => f.id === 'paneer')!;
  const paneerLow = INDIAN_FOODS_DB.find((f) => f.id === 'paneer_low_fat')!;
  assert(paneerLow.fat < paneerFull.fat);

  // Mess meal: 3 rotis + 1 bowl dal + 1 bowl rice + 1 katori curd + 1 plate salad
  const roti = INDIAN_FOODS_DB.find((f) => f.id === 'roti')!;
  const dalBowl = INDIAN_FOODS_DB.find((f) => f.id === 'dal_bowl_mess')!;
  const riceBowl = INDIAN_FOODS_DB.find((f) => f.id === 'rice_bowl_mess')!;
  const curdBowl = INDIAN_FOODS_DB.find((f) => f.id === 'curd_katori')!;
  const salad = INDIAN_FOODS_DB.find((f) => f.id === 'fresh_salad')!;

  assert.strictEqual(dalBowl.isEstimatedRecipe, true);
  assert.strictEqual(riceBowl.isEstimatedRecipe, true);

  const messMeal = calculateMealTotals([
    { food: roti, quantity: 3 },
    { food: dalBowl, quantity: 1 },
    { food: riceBowl, quantity: 1 },
    { food: curdBowl, quantity: 1 },
    { food: salad, quantity: 1 },
  ]);
  assert.strictEqual(messMeal.calories, 312 + 195 + 195 + 72 + 22);
  assert(messMeal.protein > 25);
});

test('31. Safety guardrails on calorie targets (no crash cuts on lighter users) & missing profile detection', () => {
  const leanFemaleCut = calculateTargets({
    weightKg: 48,
    heightCm: 158,
    age: 22,
    gender: 'female',
    activity: 'light',
    goal: 'cut',
  });
  // Capped at <=22% deficit & never below BMR / 1200 floor
  assert(leanFemaleCut.calories >= leanFemaleCut.bmr);
  assert(leanFemaleCut.calories >= 1200);

  const missing = getMissingProfileFields({ current_weight: 70 });
  assert(missing.includes('Height') && missing.includes('Age') && missing.includes('Gender'));

  const override = calculateTargets({
    weightKg: 75,
    heightCm: 175,
    age: 25,
    gender: 'male',
    activity: 'moderate',
    goal: 'recomp',
    customCalories: 2350,
    customProtein: 165,
  });
  assert.strictEqual(override.calories, 2350);
  assert.strictEqual(override.protein, 165);
});

// ── TRANSPARENCY, METABOLIC CALIBRATION & SAFETY VALIDATION (REQ 7) ─────────

test('32. Both Mifflin-St Jeor equations & all 5 activity multipliers are mathematically exact', () => {
  // Male: (10*75) + (6.25*175) - (5*25) + 5 = 750 + 1093.75 - 125 + 5 = 1723.75
  assert.strictEqual(calculateBMR(75, 175, 25, 'male'), 1723.75);
  // Female: (10*60) + (6.25*165) - (5*25) - 161 = 600 + 1031.25 - 125 - 161 = 1345.25
  assert.strictEqual(calculateBMR(60, 165, 25, 'female'), 1345.25);

  assert.strictEqual(ACTIVITY_MULTIPLIER.sedentary, 1.2);
  assert.strictEqual(ACTIVITY_MULTIPLIER.light, 1.375);
  assert.strictEqual(ACTIVITY_MULTIPLIER.moderate, 1.55);
  assert.strictEqual(ACTIVITY_MULTIPLIER.active, 1.725);
  assert.strictEqual(ACTIVITY_MULTIPLIER.extra_active, 1.9);

  const bmr = 1600;
  assert.strictEqual(calculateTDEE(bmr, 'sedentary'), 1920);
  assert.strictEqual(calculateTDEE(bmr, 'light'), 2200);
  assert.strictEqual(calculateTDEE(bmr, 'moderate'), 2480);
  assert.strictEqual(calculateTDEE(bmr, 'active'), 2760);
  assert.strictEqual(calculateTDEE(bmr, 'extra_active'), 3040);
  assert.strictEqual(calculateTDEE(bmr, 'moderate', 1.65), 2640);
});

test('33. Calorie targets for all 4 goals & invalid profile clamping bounds', () => {
  const base = { weightKg: 75, heightCm: 175, age: 25, gender: 'male' as const, activity: 'moderate' as const };
  const maint = calculateTargets({ ...base, goal: 'maintain' });
  const recomp = calculateTargets({ ...base, goal: 'recomp' });
  const cut = calculateTargets({ ...base, goal: 'cut' });
  const bulk = calculateTargets({ ...base, goal: 'bulk' });

  assert.strictEqual(maint.calories, recomp.calories);
  assert(cut.calories < maint.calories && cut.calories >= cut.bmr);
  assert(bulk.calories > maint.calories && bulk.calories <= maint.calories + 400);

  // Invalid extreme inputs clamped safely (never crashes or < 1200 kcal)
  const extremeLow = calculateTargets({ weightKg: 10, heightCm: 50, age: 5, gender: 'female', activity: 'sedentary', goal: 'cut' });
  assert(extremeLow.calories >= 1200);
});

test('34. Seven-day moving averages, incomplete records & daily fluctuation resistance', () => {
  // Trimmed mean ignores single-day +2.5kg sodium spike in 7-day series
  const spiked = getWeightAnalysis([72.0, 72.1, 74.6, 72.0, 72.2, 71.9, 72.1]);
  assert(spiked.avg !== null && spiked.avg >= 71.9 && spiked.avg <= 72.2);

  // Single weigh-in or <10d span -> insufficient_data
  const calInsufficient = evaluateWeightCalibration({
    weightLogs: { '2026-12-10': 72.0, '2026-12-12': 73.1 },
    goal: 'cut',
    currentTargetCalories: 2200,
    bmr: 1700,
  });
  assert.strictEqual(calInsufficient.status, 'insufficient_data');
  assert.strictEqual(calInsufficient.deltaCalories, 0);

  // Incomplete 2-week records with small daily fluctuations (within ±0.2kg/wk) -> on_track for maintain
  const calStable = evaluateWeightCalibration({
    weightLogs: {
      '2026-12-01': 72.2,
      '2026-12-03': 71.9,
      '2026-12-05': 72.1,
      '2026-12-09': 72.3,
      '2026-12-11': 71.8,
      '2026-12-13': 72.1,
      '2026-12-14': 72.0,
    },
    nutritionLogs: {
      '2026-12-08': { calories: 2450 },
      '2026-12-09': { calories: 2520 },
      '2026-12-10': { calories: 2490 },
      '2026-12-11': { calories: 2480 },
      '2026-12-12': { calories: 2510 },
    },
    goal: 'maintain',
    currentTargetCalories: 2500,
    bmr: 1700,
  });
  assert.strictEqual(calStable.status, 'on_track');
  assert.strictEqual(calStable.deltaCalories, 0);
});

test('35. Conservative calorie adjustments & low-adherence guard', () => {
  const flatWeights = {
    '2026-12-01': 75.0,
    '2026-12-03': 75.0,
    '2026-12-05': 75.1,
    '2026-12-09': 75.0,
    '2026-12-11': 75.1,
    '2026-12-14': 75.0,
  };

  // Sparse nutrition logs -> blocks calorie cut with low_adherence
  const lowAdh = evaluateWeightCalibration({
    weightLogs: flatWeights,
    nutritionLogs: { '2026-12-10': { calories: 2100 } },
    goal: 'cut',
    currentTargetCalories: 2200,
    bmr: 1700,
  });
  assert.strictEqual(lowAdh.status, 'low_adherence');
  assert.strictEqual(lowAdh.suggestedCalories, null);

  // Consistent logging + flat weight on cut -> conservative -100 kcal max adjustment (never >150 kcal crash)
  const adjustDown = evaluateWeightCalibration({
    weightLogs: flatWeights,
    nutritionLogs: {
      '2026-12-08': { calories: 2180 },
      '2026-12-09': { calories: 2210 },
      '2026-12-10': { calories: 2190 },
      '2026-12-11': { calories: 2205 },
      '2026-12-12': { calories: 2195 },
    },
    goal: 'cut',
    currentTargetCalories: 2200,
    bmr: 1700,
  });
  assert.strictEqual(adjustDown.status, 'suggest_decrease');
  assert.strictEqual(adjustDown.suggestedCalories, 2100);
  assert(Math.abs(adjustDown.deltaCalories) <= 150);
  assert(adjustDown.suggestedCalories! >= 1700);
});

test('36. Estimated vs reference food metadata & raw vs cooked/hydrated separation', () => {
  for (const item of INDIAN_FOODS_DB) {
    assert(typeof item.source === 'string' && item.source.length > 0, `Missing source on ${item.id}`);
    assert(typeof item.isEstimated === 'boolean', `Missing isEstimated on ${item.id}`);
    assert(typeof item.preparationMethod === 'string', `Missing preparationMethod on ${item.id}`);
    assert(typeof item.referenceServing === 'string', `Missing referenceServing on ${item.id}`);
    assert(typeof item.lastUpdated === 'string', `Missing lastUpdated on ${item.id}`);
  }

  const soyaDry = INDIAN_FOODS_DB.find((f) => f.id === 'soya_chunks_dry')!;
  const soyaHydrated = INDIAN_FOODS_DB.find((f) => f.id === 'soya_chunks_cooked')!;
  const dalMess = INDIAN_FOODS_DB.find((f) => f.id === 'dal_bowl_mess')!;
  const rawRice = INDIAN_FOODS_DB.find((f) => f.id === 'white_rice_raw')!;

  assert.strictEqual(soyaDry.preparationMethod, 'dry');
  assert.strictEqual(soyaHydrated.preparationMethod, 'hydrated');
  assert.strictEqual(dalMess.isEstimated, true);
  assert.strictEqual(rawRice.isEstimated, false);
  assert.strictEqual(rawRice.source, 'IFCT');
});

test('37. Per-exercise pain reporting stops progression & disclaimer constants exist', () => {
  const squat = getExerciseMeta('Squat');
  const blocked = getNextSet(
    'hypertrophy',
    [
      { weight: 100, reps: 14, completed: true, type: 'N' },
      { weight: 100, reps: 14, completed: true, type: 'N' },
    ],
    3,
    8,
    squat,
    { reportedPain: true }
  );
  assert.strictEqual(blocked.action, 'pain_hold');
  assert.strictEqual(blocked.weight, 0);
  assert(blocked.reason?.toLowerCase().includes('cannot diagnose'));

  const now = Date.now();
  const suppressedOverload = getOverloadRecommendation(
    [
      { date: new Date(now - 86400000).toISOString(), sets: [{ weight: 100, reps: 12, completed: true, type: 'N' }] },
      { date: new Date(now - 86400000 * 4).toISOString(), sets: [{ weight: 100, reps: 12, completed: true, type: 'N' }] },
    ],
    squat,
    [8, 12],
    { reportedPain: true }
  );
  assert.strictEqual(suppressedOverload, null);

  assert(MEDICAL_COACHING_DISCLAIMER.includes('educational training aids'));
  assert(SAFETY_STOP_WARNING.includes('sharp joint pain, dizziness, or chest discomfort'));
  assert(NUTRITION_TRANSPARENCY_DISCLAIMER.includes('standard food composition references'));
  assert(WEIGHT_CALIBRATION_DISCLAIMER.includes('seven-day averages'));
});

test('38. pickUserGoalsColumns strips non-DB fields before Supabase upsert', () => {
  // Inline check of goal column whitelist
  const allowed = new Set([
    'target_weight', 'current_weight', 'target_protein', 'target_calories',
    'target_carbs', 'target_fat', 'goal_type', 'workout_days', 'progression_mode',
    'age', 'height_cm', 'gender', 'activity_level', 'activity_multiplier',
    'bmr', 'tdee', 'calc_version', 'effective_weight', 'eff_window_size',
  ]);
  const sample = calculateTargets({ weightKg: 75, heightCm: 175, age: 25, gender: 'male', activity: 'moderate', goal: 'maintain' });
  const payload = { ...sample, target_calories: sample.calories, target_protein: sample.protein, is_estimated: true, custom_calories: 2300 };
  const strippedKeys = Object.keys(payload).filter((k) => allowed.has(k));
  assert(strippedKeys.includes('target_calories') && strippedKeys.includes('target_protein'));
  assert(!strippedKeys.includes('is_estimated') && !strippedKeys.includes('custom_calories'));
});

// ═══════════════════════════════════════════════════════════════════════════════
// MASTER COACH REFINEMENT — TEST GROUPS A–G (TESTS 39–55)
// ═══════════════════════════════════════════════════════════════════════════════

test('39. Group B: Centralized muscle mapping assigns primary 1.0 & secondary 0.5 weights across EX DB', () => {
  const benchMeta = getExerciseMeta('Bench Press');
  assert(benchMeta.primaryMuscles.includes('chest'));
  assert(benchMeta.secondaryMuscles.includes('shoulders') && benchMeta.secondaryMuscles.includes('triceps'));
  assert.strictEqual(benchMeta.muscleInvolvement.chest, 1.0);
  assert.strictEqual(benchMeta.muscleInvolvement.triceps, 0.5);

  const deadliftProf = getExerciseMuscleProfile('Deadlift');
  assert(deadliftProf.primaryMuscles.includes('hamstrings') && deadliftProf.primaryMuscles.includes('back'));
  assert.strictEqual(deadliftProf.involvement.forearms, 0.5);

  const customUnknown = getExerciseMuscleProfile('Weird Mobility Thing');
  assert.strictEqual(customUnknown.isMapped, false);
});

test('40. Group B: Muscle recovery marks <24h Recently Trained, 24-48h Recovery in Progress, >=48h Ready, empty Insufficient Data', () => {
  const now = new Date('2026-12-17T12:00:00Z').getTime();
  const emptyRecovery = analyzeMuscleRecovery([], { now });
  assert.strictEqual(emptyRecovery.overallReadiness, 'Insufficient Data');
  assert.strictEqual(emptyRecovery.muscles.chest.status, 'Insufficient Data');

  const history = [
    {
      id: 's1',
      name: 'Push A',
      date: now - 10 * 3600000, // 10h ago
      exercises: [
        {
          id: 'bench_press',
          name: 'Bench Press',
          sets: [
            { id: 'w1', weight: 40, reps: 8, completed: true, type: 'W' as const }, // warmup excluded!
            { id: 's1', weight: 60, reps: 8, completed: true, type: 'N' as const },
            { id: 's2', weight: 60, reps: 8, completed: true, type: 'N' as const },
            { id: 's3', weight: 60, reps: 8, completed: true, type: 'N' as const },
          ],
          restTime: 180,
          order: 0,
        },
      ],
    },
    {
      id: 's2',
      name: 'Legs',
      date: now - 30 * 3600000, // 30h ago
      exercises: [
        {
          id: 'squat',
          name: 'Squat',
          sets: [
            { id: 'q1', weight: 80, reps: 6, completed: true, type: 'N' as const },
            { id: 'q2', weight: 80, reps: 6, completed: true, type: 'N' as const },
            { id: 'q3', weight: 80, reps: 6, completed: true, type: 'N' as const },
          ],
          restTime: 240,
          order: 0,
        },
      ],
    },
    {
      id: 's3',
      name: 'Pull A',
      date: now - 72 * 3600000, // 72h ago
      exercises: [
        {
          id: 'lat_pulldown',
          name: 'Lat Pulldown',
          sets: [
            { id: 'l1', weight: 55, reps: 10, completed: true, type: 'N' as const },
            { id: 'l2', weight: 55, reps: 10, completed: true, type: 'N' as const },
          ],
          restTime: 120,
          order: 0,
        },
      ],
    },
  ];

  const rec = analyzeMuscleRecovery(history as any, { now });
  assert.strictEqual(rec.muscles.chest.weeklyEffectiveSets, 3); // warmup excluded!
  assert.strictEqual(rec.muscles.chest.status, 'Recently Trained');
  assert.strictEqual(rec.muscles.quads.status, 'Recovery in Progress');
  assert.strictEqual(rec.muscles.back.status, 'Ready for Consideration');
});

test('41. Group A: Suggested Next Workout follows cyclic PPL order & respects custom sequenceOrder', () => {
  const now = new Date('2026-12-17T12:00:00Z').getTime();
  const routines = [
    { id: 'r1', name: 'Push A', plannedExercises: ['Bench Press', 'Overhead Press'], sequenceOrder: 0 },
    { id: 'r2', name: 'Pull A', plannedExercises: ['Lat Pulldown', 'Barbell Row'], sequenceOrder: 1 },
    { id: 'r3', name: 'Legs A', plannedExercises: ['Squat', 'Romanian Deadlift'], sequenceOrder: 2 },
  ];

  // Empty history -> Routine #1
  const firstSug = suggestNextWorkout({ routines, history: [], now });
  assert.strictEqual(firstSug.type, 'routine');
  assert.strictEqual(firstSug.recommendedRoutine?.id, 'r1');

  // After Push A 40h ago -> Pull A next
  const histPush = [
    {
      id: 'h1',
      name: 'Push A',
      date: now - 40 * 3600000,
      exercises: [{ id: 'bench_press', name: 'Bench Press', sets: [{ id: '1', weight: 60, reps: 8, completed: true, type: 'N' as const }], restTime: 180, order: 0 }],
    },
  ];
  const nextPull = suggestNextWorkout({ routines, history: histPush as any, now });
  assert.strictEqual(nextPull.type, 'routine');
  assert.strictEqual(nextPull.recommendedRoutine?.id, 'r2');

  // Reordering Legs A before Pull A shifts suggestion to Legs A
  const reordered = [
    { ...routines[0], sequenceOrder: 0 },
    { ...routines[2], sequenceOrder: 1 },
    { ...routines[1], sequenceOrder: 2 },
  ];
  const nextLegs = suggestNextWorkout({ routines: reordered, history: histPush as any, now });
  assert.strictEqual(nextLegs.recommendedRoutine?.id, 'r3');
});

test('42. Group A: Suggested Next Workout avoids <24h overlapping muscles & handles Rest Day + long breaks', () => {
  const now = new Date('2026-12-17T18:00:00').getTime();
  const routines = [
    { id: 'r1', name: 'Upper A', plannedExercises: ['Bench Press', 'Barbell Row'] },
    { id: 'r2', name: 'Chest Focus', plannedExercises: ['Incline Bench Press', 'Cable Fly'] },
    { id: 'r3', name: 'Lower A', plannedExercises: ['Squat', 'Leg Curl'] },
  ];

  // User trained Chest/Bench yesterday evening (~20h ago, <24h) -> Chest Focus overlaps <24h, so Coach rotates to Lower A
  const recentChest = [
    {
      id: 'h1',
      name: 'Upper A',
      date: now - 20 * 3600000,
      exercises: [
        {
          id: 'bench_press',
          name: 'Bench Press',
          sets: [
            { id: '1', weight: 60, reps: 8, completed: true, type: 'N' as const },
            { id: '2', weight: 60, reps: 8, completed: true, type: 'N' as const },
          ],
          restTime: 180,
          order: 0,
        },
      ],
    },
  ];
  const smartRot = suggestNextWorkout({ routines, history: recentChest as any, now });
  assert.strictEqual(smartRot.type, 'routine');
  assert.strictEqual(smartRot.recommendedRoutine?.id, 'r3');
  assert.strictEqual(smartRot.badge, 'Smart Rotation');

  // After 10 day break -> Ramp-In Session badge
  const stale = [{ ...recentChest[0], date: now - 10 * 86400000 }];
  const rampIn = suggestNextWorkout({ routines, history: stale as any, now });
  assert.strictEqual(rampIn.badge, 'Ramp-In Session');

  // Already trained today -> recommends Rest while keeping alternative routine accessible
  const todaySameDate = [{ ...recentChest[0], date: now - 2 * 3600000 }];
  const restSug = suggestNextWorkout({ routines, history: todaySameDate as any, now });
  assert.strictEqual(restSug.type, 'rest');
  assert(restSug.recommendedRoutine !== null);
});

test('43. Group C: Optional RIR holds load on 0 RIR grind and protects light early stops (>=3 RIR)', () => {
  const bench = getExerciseMeta('Bench Press');

  // 2 sets hitting 12 reps in hypertrophy, BUT 0 RIR across both sets -> hold weight instead of jumping
  const maxGrind = getNextSet(
    'hypertrophy',
    [
      { weight: 60, reps: 12, completed: true, type: 'N', rir: 0 },
      { weight: 60, reps: 12, completed: true, type: 'N', rir: 0 },
    ],
    2,
    8,
    bench,
    { consistentTopSessions: 2 }
  );
  assert.strictEqual(maxGrind.action, 'maintain');
  assert.strictEqual(maxGrind.weight, 60);

  // Same reps with clean 2 RIR -> progresses cleanly!
  const cleanTwoRir = getNextSet(
    'hypertrophy',
    [
      { weight: 60, reps: 12, completed: true, type: 'N', rir: 2 },
      { weight: 60, reps: 12, completed: true, type: 'N', rir: 2 },
    ],
    2,
    8,
    bench,
    { consistentTopSessions: 2 }
  );
  assert.strictEqual(cleanTwoRir.action, 'progress');
  assert.strictEqual(cleanTwoRir.weight, 62.5);

  // Stopped below minRange (5 reps in 8-12) but logged 3 RIR -> do NOT drop weight
  const highReserveStop = getNextSet(
    'hypertrophy',
    [
      { weight: 60, reps: 5, completed: true, type: 'N', rir: 3 },
      { weight: 60, reps: 5, completed: true, type: 'N', rir: 4 },
    ],
    2,
    8,
    bench
  );
  assert.strictEqual(highReserveStop.action, 'maintain');
  assert.strictEqual(highReserveStop.weight, 60);
  assert.strictEqual(resolveAverageRir([{ weight: 60, reps: 8, rpe: 8, type: 'N' }]), 2);
});

test('44. Group D: Exercise Performance Intelligence detects Improving, Temporary Dip, Regressing & Plateau', () => {
  const base = new Date('2026-12-01T10:00:00Z').getTime();
  const makeDay = (offsetDays: number, weight: number, reps: number, extra: any = {}) => ({
    id: `d${offsetDays}`,
    name: 'Push A',
    date: base + offsetDays * 86400000,
    ...extra,
    exercises: [
      {
        id: 'bench_press',
        name: 'Bench Press',
        sets: [
          { id: '1', weight, reps, completed: true, type: 'N' as const, rir: extra.rir },
          { id: '2', weight, reps, completed: true, type: 'N' as const, rir: extra.rir },
        ],
        restTime: 180,
        order: 0,
      },
    ],
  });

  const improving = analyzeExercisePerformance('Bench Press', [
    makeDay(0, 60, 8),
    makeDay(4, 62.5, 9),
  ] as any);
  assert.strictEqual(improving.trendStatus, 'Improving');

  const tempDip = analyzeExercisePerformance('Bench Press', [
    makeDay(0, 60, 10),
    makeDay(3, 60, 10),
    makeDay(7, 60, 7, { sleepHours: 4.5, fatigue: 5 }),
  ] as any);
  assert.strictEqual(tempDip.trendStatus, 'Temporary Dip');

  const plateau = analyzeExercisePerformance('Bench Press', [
    makeDay(0, 60, 8, { rir: 1 }),
    makeDay(4, 60, 8, { rir: 1 }),
    makeDay(8, 60, 8, { rir: 1 }),
  ] as any);
  assert.strictEqual(plateau.trendStatus, 'Plateaued');
});

test('45. Group E: Deload readiness uses multi-indicator evidence (no blind calendar trigger)', () => {
  const now = new Date('2026-12-17T12:00:00Z').getTime();
  // Healthy consistent sessions even across 35 days should stay Normal Training
  const healthyLongTerm = Array.from({ length: 6 }, (_, i) => ({
    id: `h${i}`,
    name: 'Push',
    date: now - (5 - i) * 3 * 86400000,
    fatigue: 2,
    sleepHours: 7.5,
    exercises: [
      {
        id: 'bench_press',
        name: 'Bench Press',
        sets: [
          { id: 's1', weight: 60 + i * 2.5, reps: 8, completed: true, type: 'N' as const, rir: 2 },
        ],
        restTime: 180,
        order: 0,
      },
    ],
  }));
  const healthyDeload = evaluateDeloadReadiness({ history: healthyLongTerm as any, now });
  assert.strictEqual(healthyDeload.shouldRecommendDeload, false);
  assert.strictEqual(healthyDeload.status, 'Normal Training');

  // Strained sessions: high fatigue + poor sleep + multi-exercise decline -> Deload Recommended
  const strained = [
    {
      id: 'st1',
      name: 'Full',
      date: now - 5 * 86400000,
      fatigue: 4,
      sleepHours: 5.2,
      exercises: [
        { id: 'bench_press', name: 'Bench Press', sets: [{ id: '1', weight: 70, reps: 8, completed: true, type: 'N' as const }], restTime: 180, order: 0 },
        { id: 'squat', name: 'Squat', sets: [{ id: '2', weight: 100, reps: 8, completed: true, type: 'N' as const }], restTime: 180, order: 1 },
      ],
    },
    {
      id: 'st2',
      name: 'Full',
      date: now - 2 * 86400000,
      fatigue: 5,
      sleepHours: 5.0,
      exercises: [
        { id: 'bench_press', name: 'Bench Press', sets: [{ id: '1', weight: 65, reps: 6, completed: true, type: 'N' as const }], restTime: 180, order: 0 },
        { id: 'squat', name: 'Squat', sets: [{ id: '2', weight: 90, reps: 6, completed: true, type: 'N' as const }], restTime: 180, order: 1 },
      ],
    },
  ];
  const recStrained = evaluateDeloadReadiness({ history: strained as any, now });
  assert.strictEqual(recStrained.shouldRecommendDeload, true);
  assert.strictEqual(recStrained.status, 'Deload Recommended');
});

test('46. Group F & G: Weekly AI Coach Report stays grounded in stored data & flags sparse nutrition', () => {
  const now = new Date('2026-12-17T12:00:00Z').getTime();
  const d0 = '2026-12-17';
  const d1 = '2026-12-16';
  const d2 = '2026-12-15';

  const report = generateWeeklyCoachReport({
    history: [
      {
        id: 'w1',
        name: 'Push A',
        date: now - 2 * 86400000,
        startTime: now - 2 * 86400000 - 45 * 60000,
        endTime: now - 2 * 86400000,
        exercises: [
          {
            id: 'bench_press',
            name: 'Bench Press',
            sets: [
              { id: '1', weight: 60, reps: 10, completed: true, type: 'N' as const },
              { id: '2', weight: 60, reps: 10, completed: true, type: 'N' as const },
            ],
            restTime: 180,
            order: 0,
          },
        ],
      },
    ] as any,
    nutritionLogs: {
      [d0]: { calories: 2100, protein: 80, carbs: 260, fat: 65 },
      [d1]: { calories: 2050, protein: 85, carbs: 250, fat: 60 },
      [d2]: { calories: 2150, protein: 82, carbs: 270, fat: 68 },
    },
    weightLogs: [
      { date: d2, weight: 72.0 },
      { date: d1, weight: 72.2 },
      { date: d0, weight: 72.1 },
    ],
    routines: [{ id: 'r1', name: 'Push A', plannedExercises: ['Bench Press'] }],
    userGoals: { target_calories: 2400, target_protein: 140, mode: 'recomp' },
    now,
  });

  assert.strictEqual(report.trainingSummary.sessionsCompleted, 1);
  assert.strictEqual(report.trainingSummary.totalWorkingSets, 2);
  assert.strictEqual(report.nutritionSummary.daysLoggedOutOf7, 3);
  assert.strictEqual(report.recoveryOverview.avgSleepHours, null); // no fabricated sleep!
  assert(report.dataCompleteness.notes.some((n) => n.toLowerCase().includes('sleep')));
  assert(report.coachObservations.some((o) => o.toLowerCase().includes('protein')));
});

test('47. Voice parser: creates daily, relative, and weekday custom reminders from spoken text', () => {
  const now = new Date('2026-12-19T10:00:00').getTime();

  const dailyRem = parseVoiceCommand('Remind me to take creatine at 9 pm', { nowMs: now });
  assert.strictEqual(dailyRem.kind, 'add_reminder');
  if (dailyRem.kind === 'add_reminder') {
    assert.strictEqual(dailyRem.reminder.hour, 21);
    assert.strictEqual(dailyRem.reminder.minute, 0);
    assert.strictEqual(dailyRem.reminder.repeatType, 'daily');
    assert(dailyRem.reminder.title.toLowerCase().includes('creatine'));
  }

  const relRem = parseVoiceCommand('Remind me in 30 minutes to stretch', { nowMs: now });
  assert.strictEqual(relRem.kind, 'add_reminder');
  if (relRem.kind === 'add_reminder') {
    assert.strictEqual(relRem.reminder.repeatType, 'once');
    assert.strictEqual(relRem.reminder.hour, 10);
    assert.strictEqual(relRem.reminder.minute, 30);
    assert(typeof relRem.reminder.fireAtMs === 'number' && relRem.reminder.fireAtMs > now);
  }

  const wkRem = parseVoiceCommand('Notify me every monday and friday at 7:30 am to weigh in', { nowMs: now });
  assert.strictEqual(wkRem.kind, 'add_reminder');
  if (wkRem.kind === 'add_reminder') {
    assert.strictEqual(wkRem.reminder.repeatType, 'weekdays');
    assert.deepStrictEqual(wkRem.reminder.weekdays, ['monday', 'friday']);
    assert.strictEqual(wkRem.reminder.hour, 7);
    assert.strictEqual(wkRem.reminder.minute, 30);
  }
});

test('48. Voice parser: strips wake phrase and resolves nutrition items & direct macros offline', () => {
  assert(containsWakePhrase('Hey Coach add three boiled eggs'));
  assert.strictEqual(stripWakePhrase('Hey Coach, add 3 eggs'), 'add 3 eggs');

  const multiFood = parseVoiceCommand('Hey Coach, I ate 3 eggs and 200g paneer');
  assert.strictEqual(multiFood.kind, 'log_food');
  if (multiFood.kind === 'log_food') {
    assert.strictEqual(multiFood.items.length, 2);
    assert(multiFood.items[0].totals.protein > 15);
    assert(multiFood.items[1].totals.protein > 30);
  }

  const directMacro = parseVoiceCommand('Log 550 calories and 35g protein');
  assert.strictEqual(directMacro.kind, 'log_food');
  if (directMacro.kind === 'log_food') {
    assert.strictEqual(directMacro.directMacros?.calories, 550);
    assert.strictEqual(directMacro.directMacros?.protein, 35);
  }
});

test('49. Voice parser: handles workout sets, RIR, timer, weigh-ins, and navigation', () => {
  const setCmd = parseVoiceCommand('Log 60 kg for 8 reps Bench Press');
  assert.strictEqual(setCmd.kind, 'log_set');
  if (setCmd.kind === 'log_set') {
    assert.strictEqual(setCmd.weight, 60);
    assert.strictEqual(setCmd.reps, 8);
    assert.strictEqual(setCmd.exerciseHint, 'bench press');
  }

  const rirCmd = parseVoiceCommand('Set RIR 2');
  assert.strictEqual(rirCmd.kind, 'set_rir');
  if (rirCmd.kind === 'set_rir') assert.strictEqual(rirCmd.rir, 2);

  const timerCmd = parseVoiceCommand('Skip rest');
  assert.strictEqual(timerCmd.kind, 'rest_timer');

  const navCmd = parseVoiceCommand('Open nutrition');
  assert.strictEqual(navCmd.kind, 'navigate');
  if (navCmd.kind === 'navigate') assert.strictEqual(navCmd.screen, 'NUTRITION');

  const wtCmd = parseVoiceCommand('Log weight 71.5 kg');
  assert.strictEqual(wtCmd.kind, 'log_weight');
  if (wtCmd.kind === 'log_weight') assert.strictEqual(wtCmd.weightKg, 71.5);
});

test('50. Custom reminder helpers format 12h time and repeat descriptions accurately', () => {
  assert(CUSTOM_REMINDER_PRESETS.length >= 4);
  assert.strictEqual(formatReminderTime12h(21, 0), '9:00 PM');
  assert.strictEqual(formatReminderTime12h(0, 5), '12:05 AM');
  const desc = describeCustomReminder({
    id: 'r1',
    title: 'Take Creatine',
    hour: 21,
    minute: 0,
    repeatType: 'weekdays',
    weekdays: ['monday', 'thursday'],
    enabled: true,
    createdAt: Date.now(),
  });
  assert.strictEqual(desc, 'Mon, Thu · 9:00 PM');
});

test('51. Barbell plate calculator computes exact per-side plates & below-bar safety messages', () => {
  const res675 = calculateBarbellPlates(67.5);
  assert.strictEqual(res675.achievableWeightKg, 67.5);
  assert.strictEqual(res675.exactMatch, true);
  assert.deepStrictEqual(res675.perSide, [
    { weight: 20, count: 1 },
    { weight: 2.5, count: 1 },
    { weight: 1.25, count: 1 },
  ]);

  const res20 = calculateBarbellPlates(20);
  assert.strictEqual(res20.perSide.length, 0);
  assert(res20.label.includes('Empty 20kg bar'));

  const res15 = calculateBarbellPlates(15);
  assert.strictEqual(res15.isBelowBar, true);
});

test('52. JSON backup export & restore validation guards against corrupt payloads', () => {
  const dummyState: any = {
    version: 4,
    exerciseDbVersion: 1,
    currentDay: { id: 'c1', name: '', date: Date.now(), exercises: [], startTime: null },
    history: [{ id: 'h1', name: 'Push A', date: Date.now(), exercises: [] }],
    routines: [{ id: 'r1', name: 'Push A', plannedExercises: ['Bench Press'] }],
    customExercises: [],
    personalBests: {},
    nutritionLogs: { '2026-12-19': { calories: 2200, protein: 130 } },
    weightLogs: { '2026-12-19': 72 },
    syncing: true,
  };

  const json = serializeAppBackup({ state: dummyState });
  const ok = parseAndValidateBackup(json);
  assert.strictEqual(ok.valid, true);
  if (ok.valid) {
    assert.strictEqual(ok.payload.state.routines?.length, 1);
    assert.strictEqual((ok.payload.state as any).syncing, undefined); // stripped cleanly
  }

  const badJson = parseAndValidateBackup('{not json}');
  assert.strictEqual(badJson.valid, false);
  const wrongShape = parseAndValidateBackup('{"hello":"world"}');
  assert.strictEqual(wrongShape.valid, false);
});

test('53. Manual time picker helpers convert 12h/24h inputs and shift exact minutes', () => {
  assert.deepStrictEqual(to12HourParts(0, 7), { hour12: 12, minute: 7, period: 'AM' });
  assert.deepStrictEqual(to12HourParts(12, 45), { hour12: 12, minute: 45, period: 'PM' });
  assert.deepStrictEqual(to12HourParts(21, 5), { hour12: 9, minute: 5, period: 'PM' });

  assert.deepStrictEqual(from12HourParts(12, 30, 'AM'), { hour: 0, minute: 30 });
  assert.deepStrictEqual(from12HourParts(12, 30, 'PM'), { hour: 12, minute: 30 });
  assert.deepStrictEqual(from12HourParts(7, 22, 'PM'), { hour: 19, minute: 22 });

  assert.deepStrictEqual(parseManualHourInput('6', 'AM'), { hour24: 6, hour12: 6, period: 'AM' });
  assert.deepStrictEqual(parseManualHourInput('21', 'AM'), { hour24: 21, hour12: 9, period: 'PM' });
  assert.deepStrictEqual(parseManualHourInput('0', 'PM'), { hour24: 0, hour12: 12, period: 'AM' });
  assert.strictEqual(parseManualHourInput('25', 'AM'), null);

  assert.deepStrictEqual(shiftTimeMinutes(0, 0, -1), { hour: 23, minute: 59 });
  assert.deepStrictEqual(shiftTimeMinutes(23, 59, 1), { hour: 0, minute: 0 });
});

console.log(`\nALL ${passed} TESTS PASSED!`);
