/**
 * 🧪 LOGIC AUDIT SCRIPT
 *
 * Simulates several weeks of training (exerciseId-based progression).
 */

const { applyProgression } = require('../src/workoutEngine');
const { calculateNutrition } = require('../src/nutritionEngine');

const initialRoutine = [
  {
    dayName: 'Full Body 1',
    exercises: [
      {
        id: 'bench_press',
        name: 'Bench Press',
        muscleGroup: 'Chest',
        type: 'compound',
        targetSets: 3,
        repRange: [6, 10],
        targetWeight: 60,
        noProgressWeeks: 0,
      },
    ],
  },
];

// TEST 1: SUCCESSFUL PROGRESSION (+2.5kg)
console.log('\n--- 🧪 TEST 1: SUCCESSFUL PROGRESSION ---');
const week1Logs = [
  {
    dayName: 'Full Body 1',
    exercises: [
      {
        id: 'bench_press',
        name: 'Bench Press',
        sets: [
          { weight: 60, reps: 10, completed: true },
          { weight: 60, reps: 10, completed: true },
          { weight: 60, reps: 10, completed: true },
        ],
      },
    ],
  },
];

const routineAfterW1 = applyProgression(
  JSON.parse(JSON.stringify(initialRoutine)),
  week1Logs,
  'Intermediate'
);
const exW1 = routineAfterW1[0].exercises[0];
console.log(`Result: ${exW1.name} | Weight: ${exW1.targetWeight}kg (Expected: 62.5kg)`);

// TEST 2: FAILURE / PLATEAU DETECTION (-2.5kg)
console.log('\n--- 🧪 TEST 2: FAILURE / PLATEAU ---');
const week2Logs = [
  {
    dayName: 'Full Body 1',
    exercises: [
      {
        id: 'bench_press',
        name: 'Bench Press',
        sets: [
          { weight: 62.5, reps: 4, completed: true },
          { weight: 62.5, reps: 5, completed: true },
          { weight: 62.5, reps: 4, completed: true },
        ],
      },
    ],
  },
];

const routineAfterW2 = applyProgression(
  JSON.parse(JSON.stringify(routineAfterW1)),
  week2Logs,
  'Intermediate'
);
const exW2 = routineAfterW2[0].exercises[0];
console.log(
  `Result: ${exW2.name} | Weight: ${exW2.targetWeight}kg (Expected: 60kg) | NoProgress: ${exW2.noProgressWeeks}`
);

// TEST 3: ROTATION (3 Week Plateau) — isolation exercise (not a primary anchor)
console.log('\n--- 🧪 TEST 3: SMART ROTATION (3 Week Plateau) ---');
let currentRoutine = JSON.parse(JSON.stringify(initialRoutine));
currentRoutine[0].exercises[0] = {
  id: 'bicep_curl',
  name: 'Bicep Curl',
  muscleGroup: 'Biceps',
  type: 'isolation',
  targetSets: 3,
  repRange: [10, 15],
  targetWeight: 10,
  noProgressWeeks: 2,
};

const week3Logs = [
  {
    dayName: 'Full Body 1',
    exercises: [
      {
        id: 'bicep_curl',
        name: 'Bicep Curl',
        sets: [
          { weight: 10, reps: 12, completed: true },
          { weight: 10, reps: 12, completed: true },
          { weight: 10, reps: 12, completed: false },
        ],
      },
    ],
  },
];

const routineAfterW3 = applyProgression(
  currentRoutine,
  week3Logs,
  'Intermediate'
);
const exW3 = routineAfterW3[0].exercises[0];
console.log(
  `Result: ${exW3.name} (id: ${exW3.id}) — expected rotated isolation, not bicep_curl`
);

// TEST 4: NUTRITION
console.log('\n--- 🧪 TEST 4: SCIENTIFIC NUTRITION V2 ---');
const testUser = {
  weight: 80,
  height: 180,
  age: 25,
  gender: 'Male',
  activityLevel: 'moderate',
  goal: 'Muscle Gain',
};
const n = calculateNutrition(testUser);
console.log(`Calories: ${n.calories}, Protein: ${n.protein}g`);

console.log('\n--- ✅ LOGIC AUDIT COMPLETE ---');
