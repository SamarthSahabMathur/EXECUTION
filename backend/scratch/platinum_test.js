/**
 * 🧪 PLATINUM STABILITY VERIFICATION
 */

const { applyProgression } = require('../src/workoutEngine');

console.log('--- 🧪 TEST 1: 60% COMPLETION THRESHOLD ---');

const initialRoutine = [
  {
    dayName: 'Full Body 1',
    exercises: [
      {
        id: 'squat',
        name: 'Squat',
        muscleGroup: 'Legs',
        type: 'compound',
        targetSets: 3,
        targetWeight: 40,
        repRange: [6, 10],
        noProgressWeeks: 0,
      },
    ],
  },
];

// USER LOGS: Only 1 set done out of 3 (33% completion)
const weekLogs = [
  {
    dayName: 'Full Body 1',
    exercises: [
      {
        id: 'squat',
        name: 'Squat',
        sets: [
          { weight: 40, reps: 10, completed: true },
          { weight: 40, reps: 10, completed: false },
          { weight: 40, reps: 10, completed: false }
        ]
      }
    ]
  }
];

const updated = applyProgression(JSON.parse(JSON.stringify(initialRoutine)), weekLogs, 'Intermediate');

if (updated[0].exercises[0].targetWeight === 40) {
  console.log('✅ SUCCESS: Progression skipped due to low volume (33% < 60%)');
} else {
  console.log('❌ FAILURE: Weight increased despite low completion!');
}

console.log('\n--- 🧪 TEST 2: FULL COMPLETION PROGRESSION ---');
const weekLogsFull = [
  {
    dayName: 'Full Body 1',
    exercises: [
      {
        id: 'squat',
        name: 'Squat',
        sets: [
          { weight: 40, reps: 10, completed: true },
          { weight: 40, reps: 10, completed: true },
          { weight: 40, reps: 10, completed: true }
        ]
      }
    ]
  }
];

const updatedFull = applyProgression(JSON.parse(JSON.stringify(initialRoutine)), weekLogsFull, 'Intermediate');

if (updatedFull[0].exercises[0].targetWeight === 42.5) {
  console.log('✅ SUCCESS: Weight increased with 100% completion');
} else {
  console.log('❌ FAILURE: Weight did not increase');
}

console.log('\n--- ✅ VERIFICATION COMPLETE ---');
