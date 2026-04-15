'use strict';

/**
 * scheduler.js — Deterministic Constraint Scheduler
 * Orchestrates week structure, mandatory rest, and heavy loading constraints.
 */

const HEAVY_MOVES = new Set(['squat', 'hinge', 'horizontal_push', 'vertical_push']);

const DAY_MUSCLES = {
  Push:      ['chest', 'shoulders', 'triceps'],
  Pull:      ['back', 'biceps'],
  Legs:      ['quads', 'hamstrings', 'glutes', 'calves'],
  Upper:     ['chest', 'back', 'shoulders', 'biceps', 'triceps'],
  Lower:     ['quads', 'hamstrings', 'glutes', 'calves'],
  'Full Body': ['chest', 'back', 'quads', 'hamstrings', 'glutes'],
};

/**
 * Checks if an exercise is 'Heavy' (High systemic demand)
 */
function isHeavyExercise(ex) {
  return HEAVY_MOVES.has(ex.movement);
}

/**
 * Checks if a day contains any heavy exercises
 */
function isHeavyDay(day) {
  if (!day.exercises || day.isRest) return false;
  return day.exercises.some(isHeavyExercise);
}

/**
 * Enforces exactly one mid-week rest day for the Target Permutation
 */
function enforceMandatoryRest(week, ruleSet) {
  if (!ruleSet.enforceRest) return week;

  const hasRest = week.some(d => d.isRest);
  if (hasRest) return week;

  // Insert mid-week (after 2nd workout) for optimal recovery
  const newWeek = [...week];
  newWeek.splice(2, 0, { 
    dayType: 'Rest', 
    isRest: true, 
    reason: 'Mandatory Rest · Fat Loss High Frequency' 
  });
  
  return newWeek.slice(0, 7);
}

/**
 * Master Scheduling Orchestrator
 */
function scheduleWeek(splitType, finalDays, ruleSet, trainingFocus, equipment, sessionTime, buildDayExercises) {
  // 1. Build base structure (PP/L or U/L sequence)
  let week = buildWeekStructure(splitType, finalDays);

  // 2. Enforce Mandatory Rest if required by RuleSet
  week = enforceMandatoryRest(week, ruleSet);

  // 3. Build exercises per day (Ingesting RuleSet constraints)
  week = week.map(slot => {
    if (slot.isRest) return { ...slot, exercises: [] };
    
    const exercises = buildDayExercises(
      slot.dayType, trainingFocus, equipment, sessionTime, ruleSet
    );
    
    return {
      dayName: `${slot.dayType} Day`,
      exercises,
      isRest: false,
      reason: slot.reason
    };
  });

  // 4. Heavy Sequencing (Active User Rule: separates CNS-heavy days)
  for (let i = 1; i < week.length; i++) {
    const prev = week[i - 1];
    const curr = week[i];

    if (!prev.isRest && !curr.isRest && ruleSet.avoidHeavySequence && isHeavyDay(prev) && isHeavyDay(curr)) {
      // Try to insert a rest or swap (simplest: insert rest and slide window)
      week.splice(i, 0, { 
        dayName: 'Rest Day', 
        isRest: true, 
        exercises: [], 
        reason: 'Active Recovery · Sequential heavy loading avoided' 
      });
      week = week.slice(0, 7);
      break; 
    }
  }

  // Ensure reasons are descriptive
  week.forEach((d, idx) => {
    if (!d.reason) d.reason = buildReason(d, idx, week);
  });

  return week;
}

// ─────────────────────────────────────────────────────────────────────────────
// CORE SCHEDULING HELPERS (Moved from workoutEngine for architectural sanity)
// ─────────────────────────────────────────────────────────────────────────────

function buildWeekStructure(splitType, finalDays) {
  const split = splitType.toLowerCase();
  let sequence;

  if (split.includes('full_body')) {
    const label = split.includes('heavy') ? 'Full Body Heavy' : 'Full Body';
    const count = Math.min(finalDays, 3);
    sequence = Array(count).fill(label);
  } else if (split === 'upper_lower') {
    const pairs = Math.ceil(finalDays / 2);
    sequence = [];
    for (let i = 0; i < pairs; i++) {
      sequence.push('Upper');
      if (sequence.length < finalDays) sequence.push('Lower');
    }
    sequence = sequence.slice(0, finalDays);
  } else {
    // Default PPL
    sequence = [];
    const pattern = ['Push', 'Pull', 'Legs'];
    for (let i = 0; i < finalDays; i++) {
      sequence.push(pattern[i % 3]);
    }
  }

  const result = insertRestDays(sequence, finalDays);
  while (result.length < 7) {
    result.push({ dayType: 'Rest', dayName: 'Rest Day', isRest: true });
  }
  return result.slice(0, 7);
}

function insertRestDays(sequence, finalDays) {
  const result = [];
  for (let i = 0; i < sequence.length; i++) {
    const cur = sequence[i];
    const prev = sequence[i - 1] || null;

    if (prev && needsRestBetween(prev, cur) && !result[result.length - 1]?.isRest) {
      result.push({ dayType: 'Rest', isRest: true });
    }
    result.push({ dayType: cur, isRest: false });
  }
  return result;
}

function needsRestBetween(a, b) {
  const legsA = (a === 'Legs' || a === 'Lower' || a.includes('Full'));
  const legsB = (b === 'Legs' || b === 'Lower' || b.includes('Full'));
  if (legsA && legsB) return true;
  if (a === b && (a === 'Upper' || a === 'Push' || a === 'Pull')) return true;
  return false;
}

function buildReason(slot, index, week) {
  if (slot.isRest) return slot.reason || 'Recovery · Muscles grow during rest';
  if (isHeavyDay(slot)) return `Heavy Focus · Compound-priority strength maintenance`;
  return `Steady Progress · Volume-optimized session`;
}

module.exports = {
  scheduleWeek,
  isHeavyDay,
  isHeavyExercise
};
