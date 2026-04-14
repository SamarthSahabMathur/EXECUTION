// ─────────────────────────────────────────────────────────────
// FINAL WORKOUT ENGINE (CLEAN + BALANCED + STABLE)
// ─────────────────────────────────────────────────────────────

function ex(id, name, muscleGroup, tags = []) {
  return { id, name, muscleGroup, tags };
}

// ─── EXERCISE LIBRARY ────────────────────────────────────────

const LIBRARY = [
  ex('sq', 'Back Squat', 'Legs', ['gym', 'barbell', 'compound']),
  ex('front_sq', 'Front Squat', 'Legs', ['gym', 'barbell']),
  ex('deadlift', 'Deadlift', 'Legs', ['gym', 'barbell', 'compound']),
  ex('rdl', 'Romanian Deadlift', 'Legs', ['gym', 'barbell', 'dumbbell']),
  ex('leg_press', 'Leg Press', 'Legs', ['gym', 'machine']),
  ex('split_sq', 'Bulgarian Split Squat', 'Legs', ['home', 'gym', 'dumbbell']),
  ex('bench', 'Bench Press', 'Chest', ['gym', 'barbell', 'compound']),
  ex('incline_db', 'Incline DB Press', 'Chest', ['home', 'gym', 'dumbbell']),
  ex('pushup', 'Push-Up', 'Chest', ['home', 'gym', 'bodyweight']),
  ex('db_press', 'Dumbbell Press', 'Chest', ['home', 'gym', 'dumbbell']),
  ex('ohp', 'Overhead Press', 'Shoulders', ['gym', 'barbell', 'dumbbell']),
  ex('lat_raise', 'Lateral Raise', 'Shoulders', ['home', 'gym', 'dumbbell']),
  ex('row', 'Barbell Row', 'Back', ['gym', 'barbell']),
  ex('db_row', 'One-Arm DB Row', 'Back', ['home', 'gym', 'dumbbell']),
  ex('lat_pulldown', 'Lat Pulldown', 'Back', ['gym', 'cable']),
  ex('pullup', 'Pull-Up', 'Back', ['home', 'gym', 'bodyweight']),
  ex('curl', 'DB Curl', 'Arms', ['home', 'gym', 'dumbbell']),
  ex('pushdown', 'Tricep Pushdown', 'Arms', ['gym', 'cable']),
  ex('plank', 'Plank', 'Core', ['home', 'gym']),
];

// ─── GROUP DEFINITIONS ───────────────────────────────────────

const DAY_GROUPS = {
  Push: ['Chest', 'Shoulders', 'Arms'],
  Pull: ['Back', 'Arms'],
  Legs: ['Legs', 'Core'],
  Upper: ['Chest', 'Back', 'Shoulders', 'Arms'],
  Lower: ['Legs', 'Core'],
  'Full Body': ['Legs', 'Chest', 'Back', 'Shoulders', 'Arms', 'Core'],
};

// ─── HELPERS ─────────────────────────────────────────────────

function byEquipment(pool, equipment) {
  const tag = equipment === 'Home' ? 'home' : 'gym';
  return pool.filter((e) => e.tags.includes(tag));
}

function pickRandom(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

// ─── CORE LOGIC ──────────────────────────────────────────────

function buildDayPlan(dayName, pool, maxExercises) {
  const used = new Set();
  const result = [];

  const groups = DAY_GROUPS[dayName] || DAY_GROUPS['Full Body'];

  const muscleCount = {};
  const MAX_PER_GROUP = {
    Chest: 2,
    Shoulders: 2,
    Arms: 2,
    Back: 2,
    Legs: 2,
    Core: 2,
  };

  // PASS 1: one per group (compound priority)
  for (const g of groups) {
    const candidates = pool.filter(
      (e) => e.muscleGroup === g && !used.has(e.id)
    );

    if (candidates.length) {
      const ex = pickRandom(candidates);
      result.push(ex);
      used.add(ex.id);
      muscleCount[g] = 1;
    }
  }

  // PASS 2: fill remaining (balanced)
  const extras = pool.filter(
    (e) => groups.includes(e.muscleGroup) && !used.has(e.id)
  );

  for (const e of extras) {
    if (result.length >= maxExercises) break;

    const g = e.muscleGroup;

    if ((muscleCount[g] || 0) >= MAX_PER_GROUP[g]) continue;

    result.push(e);
    used.add(e.id);
    muscleCount[g] = (muscleCount[g] || 0) + 1;
  }

  return result;
}

// ─── SPLIT LOGIC ─────────────────────────────────────────────

function templateForDays(days) {
  if (days <= 3) return ['Full Body', 'Upper', 'Lower'];
  if (days === 4) return ['Upper', 'Lower', 'Upper', 'Lower'];
  if (days === 5) return ['Push', 'Pull', 'Legs', 'Push', 'Pull'];
  return ['Push', 'Pull', 'Legs', 'Push', 'Pull', 'Legs'];
}

// ─── MAIN FUNCTION ───────────────────────────────────────────

function generateRoutine(user) {
  const {
    equipment = 'Gym',
    daysPerWeek = 3,
    sessionTime = 45,
  } = user;

  let pool = byEquipment(LIBRARY, equipment);

  const maxExercises =
    sessionTime <= 30 ? 4 :
      sessionTime <= 45 ? 5 : 6;

  const split = templateForDays(daysPerWeek);

  return split.map((day, i) => {
    const exercises = buildDayPlan(day, pool, maxExercises).map((e) => ({
      id: e.id,
      name: e.name,
      muscleGroup: e.muscleGroup,
      repRange: [6, 12],
      targetSets: 3,
      targetWeight: 0,
    }));

    return {
      dayName: `${day} ${i + 1}`,
      exercises,
    };
  });
}

// ─── EXPORT ─────────────────────────────────────────────────

module.exports = { generateRoutine };