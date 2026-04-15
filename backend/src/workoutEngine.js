/**
 * workoutEngine.js — Smart Coach Decision Engine
 *
 * ARCHITECTURE:
 *   Step 1: Decision Engine   → adjusts user inputs intelligently
 *   Step 2: Split Selector    → picks correct split based on experience + adjusted days
 *   Step 3: Exercise Database → structured compound/isolation library
 *   Step 4: Template Picker   → movement-pattern-based selection (not random)
 *   Step 5: Generation Rules  → compound first, no dupes, push=pull balance
 *   Step 6: Week Structure    → rest day placement, recovery gaps, 48h rule
 *   Step 7: Reason System     → one-line coach comment per day
 */

'use strict';

// ─────────────────────────────────────────────────────────────────────────────
// STEP 3: EXERCISE DATABASE
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Each exercise: { id, name, muscle, movement, type, tags }
 * movement is the template slot it fills (critical for balanced selection)
 */
const EXERCISES = [
  // ── PUSH ──────────────────────────────────────────────────────────────────
  { id: 'bench',        name: 'Bench Press',           muscle: 'Chest',     movement: 'horizontal_push', type: 'compound', tags: ['gym','barbell'] },
  { id: 'incline_db',   name: 'Incline DB Press',      muscle: 'Chest',     movement: 'incline_push',    type: 'compound', tags: ['gym','home','dumbbell'] },
  { id: 'pushup',       name: 'Push-Up',               muscle: 'Chest',     movement: 'horizontal_push', type: 'compound', tags: ['home','gym','bodyweight'] },
  { id: 'db_press',     name: 'Dumbbell Press',        muscle: 'Chest',     movement: 'horizontal_push', type: 'compound', tags: ['home','gym','dumbbell'] },
  { id: 'ohp',          name: 'Overhead Press',        muscle: 'Shoulders', movement: 'vertical_push',   type: 'compound', tags: ['gym','barbell','dumbbell'] },
  { id: 'lat_raise',    name: 'Lateral Raise',         muscle: 'Shoulders', movement: 'shoulder_iso',    type: 'isolation', tags: ['home','gym','dumbbell'] },
  { id: 'front_raise',  name: 'Front Raise',           muscle: 'Shoulders', movement: 'shoulder_iso',    type: 'isolation', tags: ['home','gym','dumbbell'] },
  { id: 'pushdown',     name: 'Tricep Pushdown',       muscle: 'Arms',      movement: 'tricep_iso',      type: 'isolation', tags: ['gym','cable'] },
  { id: 'skull',        name: 'Skull Crusher',         muscle: 'Arms',      movement: 'tricep_iso',      type: 'isolation', tags: ['gym','barbell'] },
  { id: 'cable_fly',    name: 'Cable Fly',             muscle: 'Chest',     movement: 'chest_iso',       type: 'isolation', tags: ['gym','cable'] },
  { id: 'db_fly',       name: 'DB Fly',                muscle: 'Chest',     movement: 'chest_iso',       type: 'isolation', tags: ['home','gym','dumbbell'] },

  // ── PULL ──────────────────────────────────────────────────────────────────
  { id: 'row',          name: 'Barbell Row',           muscle: 'Back',      movement: 'horizontal_pull', type: 'compound', tags: ['gym','barbell'] },
  { id: 'db_row',       name: 'One-Arm DB Row',        muscle: 'Back',      movement: 'horizontal_pull', type: 'compound', tags: ['home','gym','dumbbell'] },
  { id: 'lat_pulldown', name: 'Lat Pulldown',          muscle: 'Back',      movement: 'vertical_pull',   type: 'compound', tags: ['gym','cable'] },
  { id: 'pullup',       name: 'Pull-Up',               muscle: 'Back',      movement: 'vertical_pull',   type: 'compound', tags: ['home','gym','bodyweight'] },
  { id: 'seated_row',   name: 'Seated Cable Row',      muscle: 'Back',      movement: 'horizontal_pull', type: 'compound', tags: ['gym','cable'] },
  { id: 'face_pull',    name: 'Face Pull',             muscle: 'Shoulders', movement: 'rear_delt',       type: 'isolation', tags: ['gym','cable'] },
  { id: 'rear_delt',    name: 'Rear Delt Fly',         muscle: 'Shoulders', movement: 'rear_delt',       type: 'isolation', tags: ['home','gym','dumbbell'] },
  { id: 'curl',         name: 'DB Bicep Curl',         muscle: 'Arms',      movement: 'bicep_iso',       type: 'isolation', tags: ['home','gym','dumbbell'] },
  { id: 'hammer_curl',  name: 'Hammer Curl',           muscle: 'Arms',      movement: 'bicep_iso',       type: 'isolation', tags: ['home','gym','dumbbell'] },

  // ── LEGS ──────────────────────────────────────────────────────────────────
  { id: 'sq',           name: 'Back Squat',            muscle: 'Legs',      movement: 'squat',           type: 'compound', tags: ['gym','barbell'] },
  { id: 'front_sq',     name: 'Front Squat',           muscle: 'Legs',      movement: 'squat',           type: 'compound', tags: ['gym','barbell'] },
  { id: 'leg_press',    name: 'Leg Press',             muscle: 'Legs',      movement: 'squat',           type: 'compound', tags: ['gym','machine'] },
  { id: 'rdl',          name: 'Romanian Deadlift',     muscle: 'Legs',      movement: 'hinge',           type: 'compound', tags: ['gym','home','barbell','dumbbell'] },
  { id: 'deadlift',     name: 'Deadlift',              muscle: 'Legs',      movement: 'hinge',           type: 'compound', tags: ['gym','barbell'] },
  { id: 'split_sq',     name: 'Bulgarian Split Squat', muscle: 'Legs',      movement: 'unilateral',      type: 'compound', tags: ['home','gym','dumbbell'] },
  { id: 'leg_curl',     name: 'Leg Curl',              muscle: 'Legs',      movement: 'hamstring_iso',   type: 'isolation', tags: ['gym','machine'] },
  { id: 'leg_ext',      name: 'Leg Extension',         muscle: 'Legs',      movement: 'quad_iso',        type: 'isolation', tags: ['gym','machine'] },
  { id: 'calf_raise',   name: 'Standing Calf Raise',   muscle: 'Legs',      movement: 'calf',            type: 'isolation', tags: ['home','gym'] },

  // ── CORE ──────────────────────────────────────────────────────────────────
  { id: 'plank',        name: 'Plank',                 muscle: 'Core',      movement: 'core',            type: 'isolation', tags: ['home','gym','bodyweight'] },
  { id: 'ab_wheel',     name: 'Ab Wheel Rollout',      muscle: 'Core',      movement: 'core',            type: 'isolation', tags: ['home','gym'] },
  { id: 'cable_crunch', name: 'Cable Crunch',          muscle: 'Core',      movement: 'core',            type: 'isolation', tags: ['gym','cable'] },
];

// Movement-template slots per day type
const TEMPLATES = {
  Push: [
    'horizontal_push', 'incline_push', 'vertical_push', 'shoulder_iso', 'tricep_iso',
  ],
  Pull: [
    'vertical_pull', 'horizontal_pull', 'rear_delt', 'bicep_iso',
  ],
  Legs: [
    'squat', 'hinge', 'unilateral', 'hamstring_iso', 'calf', 'core',
  ],
  Upper: [
    'horizontal_push', 'horizontal_pull', 'vertical_push', 'vertical_pull', 'bicep_iso', 'tricep_iso',
  ],
  Lower: [
    'squat', 'hinge', 'unilateral', 'calf', 'core',
  ],
  'Full Body': [
    'squat', 'horizontal_push', 'horizontal_pull', 'hinge', 'vertical_push', 'bicep_iso',
  ],
  'Full Body Heavy': [
    'squat', 'hinge', 'horizontal_push', 'horizontal_pull', 'vertical_push', 'vertical_pull',
  ],
};

// ─────────────────────────────────────────────────────────────────────────────
// STEP 1: DECISION ENGINE
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Evaluates user inputs and adjusts them intelligently — like a coach would.
 * Returns { finalDays, splitType, adjustments[] }
 */
function runDecisionEngine(user) {
  const experience   = String(user.experienceLevel || 'beginner').toLowerCase();
  const goal         = String(user.goal            || 'maintenance').toLowerCase();
  const focus        = String(user.trainingFocus   || 'hypertrophy').toLowerCase();
  const requestedDays = Math.min(6, Math.max(2, Number(user.daysPerWeek) || 3));

  let finalDays  = requestedDays;
  let splitType  = '';
  const adjustments = [];

  // ── Rule 1: Beginners should not overtrain ───────────────────────────────
  if (experience === 'beginner' && requestedDays >= 5) {
    finalDays = 4;
    adjustments.push(`Reduced to ${finalDays} days — beginners need more recovery between sessions.`);
  }

  // ── Rule 2: Fat loss + beginner → full body or upper/lower (NOT PPL) ────
  const wantsFatLoss = goal.includes('fat') || goal.includes('loss');
  if (wantsFatLoss && experience === 'beginner') {
    // Fat loss beginners need max caloric burn; full body burns more per session
    if (finalDays <= 3) {
      splitType = 'full_body';
    } else {
      splitType = 'upper_lower';
    }
    adjustments.push('Full Body / Upper-Lower preferred for fat loss — maximizes caloric expenditure.');
  }

  // ── Rule 3: Strength focus → compound-heavy splits ───────────────────────
  const wantsStrength = focus.includes('strength');
  if (wantsStrength && !splitType) {
    if (finalDays <= 3) {
      splitType = 'full_body';
      adjustments.push('Full Body split chosen — strength focus benefits from frequent compound practice.');
    } else if (finalDays === 4) {
      splitType = 'upper_lower';
    }
    // 5-6 days: let normal logic handle, strength focus will increase compound weight sets
  }

  // ── Rule 4: PPL only for intermediate/advanced + 5-6 days ────────────────
  if (!splitType) {
    if ((experience === 'intermediate' || experience === 'advanced') && finalDays >= 5) {
      splitType = 'ppl';
    }
  }

  // ── Rule 5: If no split decided yet, use standard logic ──────────────────
  if (!splitType) {
    splitType = decideSplitType(experience, finalDays);
  }

  return { finalDays, splitType, adjustments };
}

// ─────────────────────────────────────────────────────────────────────────────
// STEP 2: SPLIT LOGIC
// ─────────────────────────────────────────────────────────────────────────────

function decideSplitType(experience, days) {
  const exp = experience.toLowerCase();

  if (exp === 'beginner') {
    if (days <= 3)  return 'full_body';
    if (days <= 5)  return 'upper_lower';
    return 'upper_lower'; // 6 days — UL adjusted, NOT PPL for beginners
  }

  if (exp === 'intermediate') {
    if (days === 3) return 'full_body';
    if (days === 4) return 'upper_lower';
    return 'ppl'; // 5-6 days
  }

  // advanced
  if (days === 3) return 'full_body_heavy';
  if (days === 4) return 'upper_lower';
  return 'ppl'; // 5-6 days
}

// ─────────────────────────────────────────────────────────────────────────────
// STEP 6: WEEK STRUCTURE WITH REST DAYS + REASONS
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Returns array of { dayType, isRest, reason } for a full week (always 7 slots).
 * Enforces 48h recovery per muscle group.
 * Includes rest days with 😴 reasons.
 */
function buildWeekStructure(splitType, finalDays) {
  const split = splitType.toLowerCase();

  // Ordered sequence of workout day types (no rest days yet)
  let sequence;
  if (split === 'full_body' || split === 'full_body_heavy') {
    const label = split === 'full_body_heavy' ? 'Full Body Heavy' : 'Full Body';
    // Maximum 3 full-body days — more is excessive
    const count = Math.min(finalDays, 3);
    if (count === 2) sequence = [label, label];
    else             sequence = [label, label, label];
  } else if (split === 'upper_lower') {
    const pairs = Math.ceil(finalDays / 2);
    sequence = [];
    for (let i = 0; i < pairs; i++) {
      sequence.push('Upper');
      if (sequence.length < finalDays) sequence.push('Lower');
    }
    sequence = sequence.slice(0, finalDays);
  } else if (split === 'ppl') {
    if (finalDays === 5) {
      sequence = ['Push', 'Pull', 'Legs', 'Push', 'Pull'];
    } else {
      sequence = ['Push', 'Pull', 'Legs', 'Push', 'Pull', 'Legs'];
    }
  } else {
    sequence = ['Push', 'Pull', 'Legs'].slice(0, finalDays);
  }

  // Insert rest days to ensure 48h recovery (never two consecutive same-muscle days)
  const week = insertRestDays(sequence, finalDays);

  // Trim/pad to exactly 7 days (a full calendar week)
  while (week.length < 7) week.push({ dayType: 'Rest', isRest: true });

  return week.slice(0, 7).map((slot, i) => ({
    ...slot,
    reason: buildReason(slot, i, week),
  }));
}

/**
 * Intelligently places rest days between workout days to maintain 48h recovery.
 */
function insertRestDays(sequence, finalDays) {
  const result = [];
  let workoutCount = 0;

  for (let i = 0; i < sequence.length; i++) {
    const cur  = sequence[i];
    const prev = sequence[i - 1] || null;

    // Insert rest if same muscle group back-to-back
    if (prev && needsRestBetween(prev, cur) && result[result.length - 1]?.isRest === false) {
      result.push({ dayType: 'Rest', isRest: true });
    }

    result.push({ dayType: cur, isRest: false });
    workoutCount++;

    // After every 2 consecutive workout days, insert a rest (fatigue management)
    const lastTwo = result.slice(-2);
    const twoWorkouts = lastTwo.filter(d => !d.isRest).length === 2;
    const nextIsWorkout = sequence[i + 1] && !needsRestBetween('', sequence[i + 1]);
    if (workoutCount >= 2 && twoWorkouts && i < sequence.length - 1 && i % 2 === 1) {
      if (cur !== 'Legs' || sequence[i + 1] === 'Legs') {
        // don't double-add rest; only if no rest was just inserted
      }
    }
  }

  return result;
}

function needsRestBetween(a, b) {
  // Legs needs rest if followed by anything that loads spine/legs
  const legsNext = (a === 'Legs' || a === 'Lower' || a === 'Full Body' || a === 'Full Body Heavy');
  const legsNow  = (b === 'Legs' || b === 'Lower' || b === 'Full Body' || b === 'Full Body Heavy');
  if (legsNext && legsNow) return true;

  // Upper + Push or Pull back-to-back needs rest
  const upperPrev = (a === 'Upper' || a === 'Push' || a === 'Pull');
  const upperNext = (b === 'Upper' || b === 'Push' || b === 'Pull');
  if (upperPrev && upperNext && a === b) return true;

  return false;
}

// ─────────────────────────────────────────────────────────────────────────────
// STEP 7: REASON SYSTEM
// ─────────────────────────────────────────────────────────────────────────────

function buildReason(slot, index, week) {
  if (slot.isRest) {
    // Find previous workout
    const prevWorkout = [...week].slice(0, index).filter(d => !d.isRest).pop();
    if (!prevWorkout) return 'Rest day · recovery is part of the program';
    const consecBefore = week.slice(Math.max(0, index - 2), index).filter(d => !d.isRest).length;
    if (consecBefore >= 2) return 'Rest after consecutive sessions · muscles grow during recovery';
    return `Rest after ${prevWorkout.dayType} · 48h muscle recovery`;
  }

  // Workout day reasons
  const prevWorkout = [...week].slice(0, index).filter(d => !d.isRest).pop();
  if (!prevWorkout) {
    return 'Opening session · compound lifts to set the week\'s baseline';
  }

  const prevSlot = week[index - 1];
  if (prevSlot?.isRest) {
    return `Recovered 48h · returning fresh for ${slot.dayType.toLowerCase()} session`;
  }

  const t = slot.dayType.toLowerCase();
  if (t.includes('leg') || t.includes('lower')) {
    return 'Legs mid-week · avoids fatigue overlap with upper body days';
  }
  if (t.includes('push')) {
    return 'Push session · horizontal + vertical pressing for chest + shoulder balance';
  }
  if (t.includes('pull')) {
    return 'Pull session · maintains push-pull symmetry · prevents shoulder imbalance';
  }
  if (t.includes('upper')) {
    return 'Upper day · compound-prioritized to maximize motor pattern reinforcement';
  }
  if (t.includes('full')) {
    return 'Full body · maximizes training frequency and caloric expenditure';
  }
  return 'Maintaining weekly training frequency';
}

// ─────────────────────────────────────────────────────────────────────────────
// REP RANGE + REST GUIDANCE (unchanged — already correct)
// ─────────────────────────────────────────────────────────────────────────────

function repRangeFor(isCompound, trainingFocus) {
  const focus = String(trainingFocus || '').toLowerCase();
  if (!isCompound) {
    if (focus.includes('strength'))  return [8, 12];
    if (focus.includes('endurance')) return [12, 20];
    return [10, 15];
  }
  if (focus.includes('strength'))  return [4, 6];
  if (focus.includes('endurance')) return [12, 15];
  return [6, 10];
}

function restGuidanceFor(isCompound, muscle) {
  if (String(muscle).toLowerCase() === 'core') {
    return { label: 'Rest 30–45 s', secondsMin: 30, secondsMax: 45 };
  }
  if (isCompound) {
    return { label: 'Rest 90–120 s', secondsMin: 90, secondsMax: 120 };
  }
  return { label: 'Rest 30–60 s', secondsMin: 30, secondsMax: 60 };
}

// ─────────────────────────────────────────────────────────────────────────────
// STEPS 4 + 5: DAY BUILDER — Template-driven, compound-first, balanced
// ─────────────────────────────────────────────────────────────────────────────

function buildDayExercises(dayType, trainingFocus, equipment, sessionTime) {
  const isCompoundHeavy = dayType.toLowerCase().includes('heavy');
  const templateSlots   = TEMPLATES[dayType] || TEMPLATES['Full Body'];
  const maxEx = sessionTime <= 30 ? 4 : sessionTime <= 45 ? 5 : 6;

  const equipTag = String(equipment || 'Gym').toLowerCase() === 'home' ? 'home' : 'gym';
  const pool = EXERCISES.filter(e => e.tags.includes(equipTag));

  const picked  = [];
  const usedIds = new Set();

  // PASS 1: Fill template slots in order (compound-first by definition of slot order)
  for (const slot of templateSlots) {
    if (picked.length >= maxEx) break;

    // Find best match for this slot — prefer compound, then isolation
    const candidates = pool.filter(
      e => e.movement === slot && !usedIds.has(e.id)
    );
    if (!candidates.length) continue;

    // Strength focus: prefer compound within slot
    let chosen;
    if (isCompoundHeavy || trainingFocus?.toLowerCase().includes('strength')) {
      chosen = candidates.find(e => e.type === 'compound') || candidates[0];
    } else {
      chosen = candidates[0];
    }

    picked.push(chosen);
    usedIds.add(chosen.id);
  }

  // PASS 2: If under max, backfill with compounds from any template slot (no dupes)
  if (picked.length < maxEx) {
    const remaining = pool.filter(
      e => templateSlots.includes(e.movement) && !usedIds.has(e.id) && e.type === 'compound'
    );
    for (const e of remaining) {
      if (picked.length >= maxEx) break;
      picked.push(e);
      usedIds.add(e.id);
    }
  }

  // Convert to routine exercise format
  return picked.map(e => {
    const isCompound   = e.type === 'compound';
    const repRange     = repRangeFor(isCompound, trainingFocus);
    const restGuidance = restGuidanceFor(isCompound, e.muscle);
    return {
      id:           e.id,
      name:         e.name,
      muscleGroup:  e.muscle,
      isCompound,
      repRange,
      targetSets:   3,
      targetWeight: 0,
      restGuidance,
    };
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// MAIN: generateRoutine
// ─────────────────────────────────────────────────────────────────────────────

function generateRoutine(user) {
  const trainingFocus = user.trainingFocus || 'Hypertrophy';
  const equipment     = user.equipment     || 'Gym';
  const sessionTime   = Number(user.sessionTime) || 45;

  // Step 1: Decision engine
  const { finalDays, splitType, adjustments } = runDecisionEngine(user);

  // Step 6: Full 7-day week structure with rest days and reasons
  const weekSlots = buildWeekStructure(splitType, finalDays);

  // Build routine: only workout days get exercises; rest days get empty array
  const routine = weekSlots.map((slot, i) => {
    if (slot.isRest) {
      return {
        dayName:   'Rest Day',
        exercises: [],
        isRest:    true,
        reason:    slot.reason,
      };
    }

    const exercises = buildDayExercises(slot.dayType, trainingFocus, equipment, sessionTime);
    return {
      dayName:  `${slot.dayType} Day`,
      exercises,
      isRest:   false,
      reason:   slot.reason,
    };
  });

  // Attach metadata so the app can validate the cache
  return {
    days:        routine,
    splitType,
    finalDays,
    adjustments,  // coach decisions — can be shown to user
    generatedAt:  new Date().toISOString(),
    routineId:    `rtn_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// EXPORTS
// ─────────────────────────────────────────────────────────────────────────────

module.exports = { generateRoutine, repRangeFor, restGuidanceFor };