'use strict';

const { generateRoutine, applyWorkout, recover, getSubstitute } = require('./workoutEngine');
const { getReadinessLabel, applyBioFeedback } = require('./fatigueEngine');

async function runSimulation() {
  console.log("\n🚀 STARTING ELITE Tier (v1.0) FULL-STACK COACH VERIFICATION");
  console.log("---------------------------------------------------------");

  let user = {
    id: 'sim_user_full_stack',
    goal: 'hypertrophy',
    experienceLevel: 'Intermediate', 
    daysPerWeek: 4,
    equipment: 'Gym',
    current_weight: 90,
    target_weight: 85,
    fatigueState: null
  };

  // 1. TEST MACRO-CYCLE WAVE (Week 1 vs Week 2)
  console.log("\n[TEST] 4-Week Block Periodization Check:");
  
  // Week 1 (Acclimation - 0.85x volume)
  let routineW1 = generateRoutine(user);
  let volW1 = routineW1.days.find(d => !d.isRest).exercises[0].targetSets;
  console.log(`- Week 1 (Acclimation) Volume: ${volW1} sets`);

  // Force Week 2 Transition (Manual state bump for sim)
  user.fatigueState = user.fatigueState || {};
  user.fatigueState.blockWeek = 2; 
  let routineW2 = generateRoutine(user);
  let volW2 = routineW2.days.find(d => !d.isRest).exercises[0].targetSets;
  console.log(`- Week 2 (Base) Volume: ${volW2} sets`);

  // 2. TEST BIO-FEEDBACK OVERRIDE
  console.log("\n[TEST] Bio-Feedback Readiness Override:");
  
  // Standard session
  let standardRoutine = generateRoutine(user);
  let standardInt = standardRoutine.days.find(d => !d.isRest).reason;
  
  // Apply "Terrible Night's Sleep"
  user.fatigueState = applyBioFeedback(user.fatigueState, { sleep: 1, stress: 5, soreness: 4 });
  let penalizedRoutine = generateRoutine(user);
  let penalizedReason = penalizedRoutine.days.find(d => !d.isRest).reason;
  
  console.log(`- Standard Session: ${standardInt}`);
  console.log(`- Bio-Penalty Session: ${penalizedReason}`);

  // 3. TEST LIVE SUBSTITUTION
  console.log("\n[TEST] Live Substitution Logic:");
  const sub = getSubstitute('bench_bb', 'Gym', user.fatigueState, 'Intermediate');
  if (sub) {
      console.log(`- Substitute for Barbell Bench: ${sub.name} (Tier ${sub.tier})`);
  }

  console.log("\n---------------------------------------------------------");
  console.log("Elite Full-Stack Coach v1.0 Verification Complete.\n");
}

runSimulation();
