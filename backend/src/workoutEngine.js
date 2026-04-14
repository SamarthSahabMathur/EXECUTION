// ─────────────────────────────────────────────────────────────────────────────
// WORKOUT ENGINE — FIXED & EXTENDED
//
// FIXES:
//   F1: 3-day split changed to Push/Pull/Legs (was Full Body/Upper/Lower)
//   F2: Rep ranges now depend on trainingFocus (Strength/Hypertrophy/Endurance)
//       and whether exercise is compound or isolation
//   F3: isCompound flag stored per exercise (used by progression + rest timer)
//   F4: Expanded exercise library with compound/isolation classification
//   F5: Rest time guidance driven by isCompound, not rep range alone
// ─────────────────────────────────────────────────────────────────────────────

function ex(id, name, muscleGroup, tags = []) {
  return {
    id,
    name,
    muscleGroup,
    tags,
    isCompound: tags.includes('compound'),
  };
}

// ─── EXERCISE LIBRARY ─────────────────────────────────────────────────────────

const LIBRARY = [
  // LEGS — compound
  ex('sq',        'Back Squat',            'Legs',      ['gym', 'barbell', 'compound']),
  ex('front_sq',  'Front Squat',           'Legs',      ['gym', 'barbell', 'compound']),
  ex('deadlift',  'Deadlift',              'Legs',      ['gym', 'barbell', 'compound']),
  ex('rdl',       'Romanian Deadlift',     'Legs',      ['gym', 'barbell', 'dumbbell', 'compound']),
  ex('leg_press', 'Leg Press',             'Legs',      ['gym', 'machine', 'compound']),
  ex('split_sq',  'Bulgarian Split Squat', 'Legs',      ['home', 'gym', 'dumbbell', 'compound']),
  // LEGS — isolation
  ex('leg_curl',   'Leg Curl',             'Legs',      ['gym', 'machine']),
  ex('leg_ext',    'Leg Extension',        'Legs',      ['gym', 'machine']),
  ex('calf_raise', 'Standing Calf Raise',  'Legs',      ['home', 'gym']),

  // CHEST — compound
  ex('bench',     'Bench Press',           'Chest',     ['gym', 'barbell', 'compound']),
  ex('incline_db','Incline DB Press',      'Chest',     ['home', 'gym', 'dumbbell', 'compound']),
  ex('pushup',    'Push-Up',               'Chest',     ['home', 'gym', 'bodyweight', 'compound']),
  ex('db_press',  'Dumbbell Press',        'Chest',     ['home', 'gym', 'dumbbell', 'compound']),
  // CHEST — isolation
  ex('cable_fly', 'Cable Fly',             'Chest',     ['gym', 'cable']),
  ex('db_fly',    'DB Fly',                'Chest',     ['home', 'gym', 'dumbbell']),

  // SHOULDERS — compound
  ex('ohp',        'Overhead Press',       'Shoulders', ['gym', 'barbell', 'dumbbell', 'compound']),
  // SHOULDERS — isolation
  ex('lat_raise',  'Lateral Raise',        'Shoulders', ['home', 'gym', 'dumbbell']),
  ex('front_raise','Front Raise',          'Shoulders', ['home', 'gym', 'dumbbell']),
  ex('face_pull',  'Face Pull',            'Shoulders', ['gym', 'cable']),
  ex('rear_delt',  'Rear Delt Fly',        'Shoulders', ['home', 'gym', 'dumbbell']),

  // BACK — compound
  ex('row',          'Barbell Row',         'Back',      ['gym', 'barbell', 'compound']),
  ex('db_row',       'One-Arm DB Row',      'Back',      ['home', 'gym', 'dumbbell', 'compound']),
  ex('lat_pulldown', 'Lat Pulldown',        'Back',      ['gym', 'cable', 'compound']),
  ex('pullup',       'Pull-Up',             'Back',      ['home', 'gym', 'bodyweight', 'compound']),
  ex('seated_row',   'Seated Cable Row',    'Back',      ['gym', 'cable', 'compound']),

  // ARMS — isolation
  ex('curl',          'DB Bicep Curl',      'Arms',      ['home', 'gym', 'dumbbell']),
  ex('hammer_curl',   'Hammer Curl',        'Arms',      ['home', 'gym', 'dumbbell']),
  ex('pushdown',      'Tricep Pushdown',    'Arms',      ['gym', 'cable']),
  ex('skull_crusher', 'Skull Crusher',      'Arms',      ['gym', 'barbell']),

  // CORE
  ex('plank',    'Plank',                  'Core',      ['home', 'gym']),
  ex('ab_wheel', 'Ab Wheel Rollout',       'Core',      ['home', 'gym']),
  ex('crunch',   'Cable Crunch',           'Core',      ['gym', 'cable']),
];

// ─── GROUP DEFINITIONS ────────────────────────────────────────────────────────

const DAY_GROUPS = {
  Push:       ['Chest', 'Shoulders', 'Arms'],
  Pull:       ['Back', 'Arms'],
  Legs:       ['Legs', 'Core'],
  Upper:      ['Chest', 'Back', 'Shoulders', 'Arms'],
  Lower:      ['Legs', 'Core'],
  'Full Body':['Legs', 'Chest', 'Back', 'Shoulders', 'Arms', 'Core'],
};

// Max exercises allowed per muscle group per session
const MAX_PER_GROUP = {
  Chest: 2, Shoulders: 2, Arms: 2,
  Back: 3, Legs: 3, Core: 1,
};

// ─── REP RANGE LOGIC ─────────────────────────────────────────────────────────

/**
 * Returns [lo, hi] rep range based on training focus and whether exercise is compound.
 * Isolation exercises always get endurance-ish ranges regardless of focus —
 * low reps on curls/laterals are injury-prone and poorly tolerated.
 */
function repRangeFor(isCompound, trainingFocus) {
  const focus = String(trainingFocus || '').toLowerCase();

  if (!isCompound) {
    // Isolation — always moderate-to-high rep range
    if (focus.includes('strength')) return [8, 12];
    if (focus.includes('endurance')) return [12, 20];
    return [10, 15]; // hypertrophy default for isolation
  }

  // Compound — follow training focus
  if (focus.includes('strength')) return [4, 6];
  if (focus.includes('endurance')) return [12, 15];
  return [6, 10]; // hypertrophy default
}

/**
 * Rest guidance driven by isCompound (not rep range alone).
 *   Compound → 90-120 s
 *   Isolation → 30-60 s
 *   Core → 30-45 s
 */
function restGuidanceFor(isCompound, muscleGroup) {
  if (String(muscleGroup).toLowerCase() === 'core') {
    return { label: 'Rest 30–45 s', secondsMin: 30, secondsMax: 45 };
  }
  if (isCompound) {
    return { label: 'Rest 90–120 s', secondsMin: 90, secondsMax: 120 };
  }
  return { label: 'Rest 30–60 s', secondsMin: 30, secondsMax: 60 };
}

// ─── SPLIT TEMPLATES ─────────────────────────────────────────────────────────

/**
 * FIX F1: 3-day split → Push/Pull/Legs (was incorrectly Full Body/Upper/Lower)
 */
function templateForDays(days) {
  if (days <= 3) return ['Push', 'Pull', 'Legs'];
  if (days === 4) return ['Upper', 'Lower', 'Upper', 'Lower'];
  if (days === 5) return ['Push', 'Pull', 'Legs', 'Push', 'Pull'];
  return ['Push', 'Pull', 'Legs', 'Push', 'Pull', 'Legs'];
}

// ─── HELPERS ─────────────────────────────────────────────────────────────────

function byEquipment(pool, equipment) {
  const tag = equipment === 'Home' ? 'home' : 'gym';
  return pool.filter((e) => e.tags.includes(tag));
}

function pickRandom(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

// ─── DAY PLAN BUILDER ────────────────────────────────────────────────────────

function buildDayPlan(dayName, pool, maxExercises, trainingFocus) {
  const used = new Set();
  const result = [];
  const muscleCount = {};

  const groups = DAY_GROUPS[dayName] || DAY_GROUPS['Full Body'];

  // PASS 1: one compound exercise per muscle group (quality > quantity)
  for (const g of groups) {
    const compounds = pool.filter(
      (e) => e.muscleGroup === g && e.isCompound && !used.has(e.id)
    );
    if (compounds.length) {
      const picked = pickRandom(compounds);
      result.push(picked);
      used.add(picked.id);
      muscleCount[g] = 1;
    }
  }

  // PASS 2: fill up to maxExercises with balanced isolation/compound extras
  const extras = pool.filter(
    (e) => groups.includes(e.muscleGroup) && !used.has(e.id)
  );

  for (const e of extras) {
    if (result.length >= maxExercises) break;
    const g = e.muscleGroup;
    if ((muscleCount[g] || 0) >= (MAX_PER_GROUP[g] || 2)) continue;
    result.push(e);
    used.add(e.id);
    muscleCount[g] = (muscleCount[g] || 0) + 1;
  }

  return result;
}

// ─── MAIN ─────────────────────────────────────────────────────────────────────

function generateRoutine(user) {
  const {
    equipment    = 'Gym',
    daysPerWeek  = 3,
    sessionTime  = 45,
    trainingFocus = 'Hypertrophy',
  } = user;

  const pool = byEquipment(LIBRARY, equipment);

  const maxExercises =
    sessionTime <= 30 ? 4 :
    sessionTime <= 45 ? 5 : 6;

  const split = templateForDays(Number(daysPerWeek) || 3);

  return split.map((day, i) => {
    const exercises = buildDayPlan(day, pool, maxExercises, trainingFocus).map((e) => {
      const repRange = repRangeFor(e.isCompound, trainingFocus);
      const restGuidance = restGuidanceFor(e.isCompound, e.muscleGroup);
      return {
        id:           e.id,
        name:         e.name,
        muscleGroup:  e.muscleGroup,
        isCompound:   e.isCompound,
        repRange,
        targetSets:   3,
        targetWeight: 0,
        restGuidance,
      };
    });

    return {
      dayName: `${day} ${i + 1}`,
      exercises,
    };
  });
}

// ─── EXPORTS ─────────────────────────────────────────────────────────────────

module.exports = { generateRoutine, repRangeFor, restGuidanceFor };