function ex(id, name, muscleGroup, tags = []) {
  return { id, name, muscleGroup, tags };
}

const LIBRARY = [
  ex('sq', 'Back Squat', 'Legs', ['gym', 'barbell', 'compound']),
  ex('front_sq', 'Front Squat', 'Legs', ['gym', 'barbell', 'compound']),
  ex('deadlift', 'Deadlift', 'Legs', ['gym', 'barbell', 'compound']),
  ex('rdl', 'Romanian Deadlift', 'Legs', ['gym', 'barbell', 'dumbbell']),
  ex('leg_press', 'Leg Press', 'Legs', ['gym', 'machine']),
  ex('split_sq', 'Bulgarian Split Squat', 'Legs', ['home', 'gym', 'dumbbell']),
  ex('db_lunge', 'Dumbbell Reverse Lunge', 'Legs', ['home', 'gym', 'dumbbell']),
  ex('calf_raise', 'Standing Calf Raise', 'Legs', ['home', 'gym']),
  ex('bench', 'Bench Press', 'Chest', ['gym', 'barbell', 'compound']),
  ex('incline_db', 'Incline DB Press', 'Chest', ['home', 'gym', 'dumbbell']),
  ex('pushup', 'Push-Up', 'Chest', ['home', 'gym', 'bodyweight']),
  ex('db_press', 'Dumbbell Press', 'Chest', ['home', 'gym', 'dumbbell']),
  ex('ohp', 'Overhead Press', 'Shoulders', ['gym', 'barbell', 'dumbbell']),
  ex('lat_raise', 'Lateral Raise', 'Shoulders', ['home', 'gym', 'dumbbell']),
  ex('face_pull', 'Face Pull', 'Shoulders', ['gym', 'cable']),
  ex('row', 'Barbell Row', 'Back', ['gym', 'barbell', 'compound']),
  ex('db_row', 'One-Arm DB Row', 'Back', ['home', 'gym', 'dumbbell']),
  ex('lat_pulldown', 'Lat Pulldown', 'Back', ['gym', 'cable']),
  ex('pullup', 'Pull-Up', 'Back', ['home', 'gym', 'bodyweight']),
  ex('curl', 'DB Curl', 'Arms', ['home', 'gym', 'dumbbell']),
  ex('tricep_ext', 'Overhead Tricep Extension', 'Arms', ['home', 'gym', 'dumbbell']),
  ex('pushdown', 'Tricep Pushdown', 'Arms', ['gym', 'cable']),
  ex('plank', 'Plank', 'Core', ['home', 'gym', 'bodyweight']),
  ex('crunch', 'Cable Crunch', 'Core', ['gym', 'cable']),
  ex('leg_raise', 'Leg Raise', 'Core', ['home', 'gym', 'bodyweight']),
];

function roundTo2p5(x) {
  return Math.round(x / 2.5) * 2.5;
}

function baseWeight(userWeight, factor, level) {
  const levelMul = level === 'Advanced' ? 1.1 : level === 'Intermediate' ? 1 : 0.9;
  return Math.max(5, Math.min(160, roundTo2p5(userWeight * factor * levelMul)));
}

function focusRepRange(focus) {
  if (focus === 'Strength') return [3, 6];
  if (focus === 'Fat Loss') return [10, 15];
  return [6, 12];
}

function focusSetBase(focus) {
  if (focus === 'Strength') return 4;
  if (focus === 'Fat Loss') return 3;
  return 3;
}

function levelSetAdj(level) {
  if (level === 'Advanced') return 1;
  if (level === 'Beginner') return -1;
  return 0;
}

function sessionExerciseCount(sessionTime) {
  if (sessionTime <= 30) return 4;
  if (sessionTime <= 45) return 5;
  return 6;
}

function sessionSetAdj(sessionTime) {
  if (sessionTime < 45) return -1;
  return 0;
}

function injuryFiltered(exercises, injuryFlags) {
  const flags = new Set((injuryFlags || []).map((x) => String(x).toLowerCase()));
  return exercises.filter((e) => {
    if (flags.has('knee') && ['Back Squat', 'Front Squat', 'Leg Press'].includes(e.name)) return false;
    if (flags.has('shoulder') && ['Bench Press', 'Overhead Press', 'Incline DB Press'].includes(e.name)) return false;
    if (flags.has('back') && ['Deadlift', 'Barbell Row', 'Romanian Deadlift'].includes(e.name)) return false;
    return true;
  });
}

function byEquipment(exercises, equipment) {
  const tag = equipment === 'Home' ? 'home' : 'gym';
  return exercises.filter((e) => e.tags.includes(tag));
}

function pickByGroup(pool, group, used) {
  const c = pool.filter((e) => e.muscleGroup === group && !used.has(e.id));
  if (!c.length) return null;
  const x = c[0];
  used.add(x.id);
  return x;
}

function templateForDays(daysPerWeek) {
  const d = Math.max(2, Math.min(6, daysPerWeek || 3));
  if (d <= 3) return ['Full Body', 'Upper', 'Lower'];
  if (d === 4) return ['Upper', 'Lower', 'Upper', 'Lower'];
  if (d === 5) return ['Push', 'Pull', 'Legs', 'Upper', 'Lower'];
  return ['Push', 'Pull', 'Legs', 'Push', 'Pull', 'Legs'];
}

function buildDayPlan(dayName, pool) {
  const used = new Set();
  const list = [];
  const pushGroups = ['Chest', 'Shoulders', 'Arms'];
  const pullGroups = ['Back', 'Arms', 'Core'];
  const legGroups = ['Legs', 'Core'];

  if (dayName === 'Push') pushGroups.forEach((g) => { const p = pickByGroup(pool, g, used); if (p) list.push(p); });
  else if (dayName === 'Pull') pullGroups.forEach((g) => { const p = pickByGroup(pool, g, used); if (p) list.push(p); });
  else if (dayName === 'Legs' || dayName === 'Lower') legGroups.forEach((g) => { const p = pickByGroup(pool, g, used); if (p) list.push(p); });
  else if (dayName === 'Upper') ['Chest', 'Back', 'Shoulders', 'Arms'].forEach((g) => { const p = pickByGroup(pool, g, used); if (p) list.push(p); });
  else ['Legs', 'Chest', 'Back', 'Shoulders', 'Core', 'Arms'].forEach((g) => { const p = pickByGroup(pool, g, used); if (p) list.push(p); });

  for (const e of pool) {
    if (list.length >= 8) break;
    if (!used.has(e.id)) list.push(e);
  }
  return list;
}

function enrichExercise(raw, body, repRange, setCount) {
  const bw = Number(body.weight) || 70;
  const factorByGroup = {
    Legs: 0.9,
    Chest: 0.45,
    Back: 0.5,
    Shoulders: 0.3,
    Arms: 0.22,
    Core: 0,
  };
  const factor = factorByGroup[raw.muscleGroup] ?? 0.3;
  const tw = raw.tags.includes('bodyweight') || raw.muscleGroup === 'Core'
    ? 0
    : baseWeight(bw, factor, body.experienceLevel);
  return {
    id: `${raw.id}_${body.trainingFocus || 'focus'}`,
    name: raw.name,
    muscleGroup: raw.muscleGroup,
    repRange,
    targetWeight: tw,
    targetSets: Math.max(1, setCount),
  };
}

function generateRoutine(body) {
  const equipment = body.equipment || 'Gym';
  const sessionTime = Number(body.sessionTime) || 45;
  const focus = body.trainingFocus || 'Hypertrophy';
  const level = body.experienceLevel || 'Beginner';
  const days = Number(body.daysPerWeek) || 3;
  const repRange = focusRepRange(focus);
  const setCount = focusSetBase(focus) + levelSetAdj(level) + sessionSetAdj(sessionTime);
  const maxExercises = sessionExerciseCount(sessionTime);

  let pool = byEquipment(LIBRARY, equipment);
  pool = injuryFiltered(pool, body.injuryFlags || []);
  if (!pool.length) {
    pool = byEquipment(LIBRARY, equipment === 'Home' ? 'Gym' : 'Home');
  }

  const split = templateForDays(days);
  return split.map((name, i) => {
    const plan = buildDayPlan(name, pool)
      .slice(0, maxExercises)
      .map((e) => enrichExercise(e, body, repRange, setCount));
    return { dayName: `${name} ${i + 1}`, exercises: plan };
  });
}

module.exports = { generateRoutine };
