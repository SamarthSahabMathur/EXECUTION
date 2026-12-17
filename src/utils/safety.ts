export const MEDICAL_COACHING_DISCLAIMER =
  'Workout recommendations, progression algorithms, fatigue and sleep adjustments, and exercise technique guides are educational training aids. They do not replace a qualified fitness professional or medical assessment. This application cannot diagnose injuries, visually assess your lifting technique, or guarantee injury-free training.';

export const SAFETY_STOP_WARNING =
  'Stop exercising immediately if you experience sharp joint pain, dizziness, or chest discomfort. Seek appropriate medical evaluation. For severe or persistent symptoms, obtain urgent medical assistance.';

export const NUTRITION_TRANSPARENCY_DISCLAIMER =
  'Nutrition values are estimates based on standard food composition references. Actual values may vary depending on ingredients, preparation methods, oil, ghee, and serving sizes. For greater accuracy, use custom food entries or values from product labels.';

export const WEIGHT_CALIBRATION_DISCLAIMER =
  'Your calorie target is an estimate. Track your bodyweight consistently and compare seven-day averages over time. Adjustments should be based on sustained trends rather than individual weigh-ins.';

export const TRANSPARENCY_FAQ = [
  {
    title: 'How food & mess nutrition values work',
    body: 'Preloaded items reference standard IFCT (Indian Food Composition Tables) and USDA composition baselines. Variable cooked dishes and hostel mess items are marked ~EST because oil, ghee, water absorption, and ladle portions vary. You can customize any packaged item directly from its product label.',
  },
  {
    title: 'How metabolic & calorie targets are estimated',
    body: 'Resting energy expenditure uses the Mifflin-St Jeor predictive equation multiplied by a lifestyle activity factor (1.2 to 1.9). Gym attendance alone does not determine daily expenditure—non-exercise daily movement (steps, standing, walking) matters significantly. These are predictive starting points, not laboratory-measured metabolic rates.',
  },
  {
    title: 'How 7-day bodyweight calibration works',
    body: 'Single-day weight shifts are mostly water, sodium, glycogen, and meal timing. Calibration requires consistent weigh-ins and food logging across consecutive weeks before suggesting small ±100–150 kcal shifts.',
  },
  {
    title: 'How progression & pain safety controls work',
    body: 'Double progression requires repeated top-range execution before suggesting modest increments. High fatigue, short sleep, or 7–14+ day layoffs hold or reduce load. Reporting pain on any exercise immediately pauses progression because software cannot diagnose injury causes.',
  },
];
