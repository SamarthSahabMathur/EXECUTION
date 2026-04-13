/**
 * 🧪 SCIENTIFIC ENGINE VERIFICATION
 */

const { generateRoutine } = require('../src/workoutEngine');

console.log('--- 🧪 TEST 1: BEGINNER (3 DAYS) ---');
const beginnerFB = generateRoutine('Beginner', 3);
beginnerFB.forEach(d => {
  console.log(`Day: ${d.dayName} | Ex Count: ${d.exercises.length}`);
  d.exercises.forEach(e => console.log(` - ${e.name} [${e.repRange[0]}-${e.repRange[1]}]`));
});

console.log('\n--- 🧪 TEST 2: INTERMEDIATE (5 DAYS) ---');
const interPPL = generateRoutine('Intermediate', 5);
console.log(`Routine Sequence: ${interPPL.map(d => d.dayName).join(', ')}`);
console.log(`First Day (${interPPL[0].dayName}) Exercises: ${interPPL[0].exercises.length}`);

console.log('\n--- 🧪 TEST 3: ADVANCED (4 DAYS) ---');
const advUL = generateRoutine('Advanced', 4);
console.log(`Routine Sequence: ${advUL.map(d => d.dayName).join(', ')}`);

console.log('\n--- ✅ VERIFICATION COMPLETE ---');
