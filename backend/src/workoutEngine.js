/**
 * Builds a simple weekly routine (no auth — single-user style app).
 */

function ex(id, name, muscleGroup, repRange, targetWeight, targetSets) {
  return { id, name, muscleGroup, repRange, targetWeight, targetSets };
}

function day(dayName, exercises) {
  return { dayName, exercises };
}

function baseWeight(userWeight, factor) {
  const w = Math.round((userWeight * factor) / 2.5) * 2.5;
  return Math.max(20, Math.min(w, 140));
}

function generateRoutine(body) {
  const bw = body.weight || 70;
  const level = body.experienceLevel || 'Beginner';
  const n = Math.min(6, Math.max(2, body.daysPerWeek || 3));

  const pushW = baseWeight(bw, level === 'Advanced' ? 0.55 : level === 'Intermediate' ? 0.45 : 0.35);
  const pullW = baseWeight(bw, level === 'Advanced' ? 0.5 : 0.4);
  const legW = baseWeight(bw, level === 'Advanced' ? 0.9 : 0.75);

  const upper1 = day('Upper A', [
    ex('ua-bp', 'Barbell Bench', 'Chest', [6, 10], pushW, 3),
    ex('ua-row', 'Barbell Row', 'Back', [6, 10], pullW, 3),
    ex('ua-ohp', 'Overhead Press', 'Shoulders', [6, 10], pushW * 0.55, 3),
    ex('ua-lat', 'Lat Pulldown', 'Back', [8, 12], pullW * 0.9, 3),
    ex('ua-tri', 'Tricep Pushdown', 'Arms', [10, 14], 15, 3),
    ex('ua-curl', 'Barbell Curl', 'Arms', [8, 12], 20, 3),
  ]);

  const lower1 = day('Lower A', [
    ex('la-sq', 'Back Squat', 'Legs', [5, 8], legW, 4),
    ex('la-rdl', 'Romanian Deadlift', 'Legs', [6, 10], legW * 0.85, 3),
    ex('la-lp', 'Leg Press', 'Legs', [10, 15], legW * 1.4, 3),
    ex('la-legc', 'Leg Curl', 'Legs', [10, 14], 25, 3),
    ex('la-calf', 'Calf Raise', 'Legs', [12, 18], 40, 3),
    ex('la-plank', 'Plank', 'Core', [30, 60], 0, 3),
  ]);

  const upper2 = day('Upper B', [
    ex('ub-inc', 'Incline DB Press', 'Chest', [8, 12], pushW * 0.85, 3),
    ex('ub-cg', 'Close-Grip Pulldown', 'Back', [8, 12], pullW * 0.85, 3),
    ex('ub-lat', 'One-Arm Row', 'Back', [8, 12], pullW * 0.75, 3),
    ex('ub-face', 'Face Pull', 'Shoulders', [12, 16], 15, 3),
    ex('ub-hammer', 'Hammer Curl', 'Arms', [8, 12], 18, 3),
    ex('ub-skull', 'Skull Crusher', 'Arms', [8, 12], 20, 3),
  ]);

  const lower2 = day('Lower B', [
    ex('lb-dead', 'Deadlift', 'Legs', [3, 6], legW * 1.05, 3),
    ex('lb-front', 'Front Squat', 'Legs', [6, 10], legW * 0.75, 3),
    ex('lb-lunge', 'Walking Lunge', 'Legs', [10, 14], 20, 3),
    ex('lb-legext', 'Leg Extension', 'Legs', [12, 16], 30, 3),
    ex('lb-hang', 'Hanging Knee Raise', 'Core', [8, 15], 0, 3),
    ex('lb-calf', 'Seated Calf', 'Legs', [12, 18], 35, 3),
  ]);

  const push = day('Push', [
    ex('p-bp', 'Bench Press', 'Chest', [6, 10], pushW, 4),
    ex('p-ohp', 'OHP', 'Shoulders', [6, 10], pushW * 0.55, 3),
    ex('p-inc', 'Incline Press', 'Chest', [8, 12], pushW * 0.85, 3),
    ex('p-lat', 'Lateral Raise', 'Shoulders', [12, 16], 10, 3),
    ex('p-tri', 'Tricep Dip', 'Arms', [8, 12], 0, 3),
    ex('p-press', 'Machine Chest Press', 'Chest', [8, 12], pushW * 0.8, 3),
  ]);

  const pull = day('Pull', [
    ex('pl-pull', 'Pull-Up', 'Back', [5, 10], 0, 4),
    ex('pl-row', 'Cable Row', 'Back', [8, 12], pullW, 3),
    ex('pl-shrug', 'DB Shrug', 'Back', [10, 14], 24, 3),
    ex('pl-curl', 'EZ Curl', 'Arms', [8, 12], 22, 3),
    ex('pl-hammer', 'Hammer Curl', 'Arms', [8, 12], 18, 3),
    ex('pl-rear', 'Rear Delt Fly', 'Shoulders', [12, 16], 8, 3),
  ]);

  const legs = day('Legs', [
    ex('lg-sq', 'Squat', 'Legs', [5, 8], legW, 4),
    ex('lg-legp', 'Leg Press', 'Legs', [10, 15], legW * 1.35, 3),
    ex('lg-rdl', 'RDL', 'Legs', [6, 10], legW * 0.85, 3),
    ex('lg-legc', 'Leg Curl', 'Legs', [10, 14], 25, 3),
    ex('lg-calf', 'Standing Calf', 'Legs', [12, 18], 40, 3),
    ex('lg-crunch', 'Cable Crunch', 'Core', [10, 15], 25, 3),
  ]);

  const fullA = day('Full Body A', [
    ex('fa-sq', 'Goblet Squat', 'Legs', [8, 12], Math.min(40, legW * 0.45), 3),
    ex('fa-push', 'Push-Up', 'Chest', [8, 15], 0, 3),
    ex('fa-row', 'DB Row', 'Back', [8, 12], pullW * 0.45, 3),
    ex('fa-rdl', 'RDL', 'Legs', [8, 12], legW * 0.55, 3),
    ex('fa-plank', 'Plank', 'Core', [30, 60], 0, 3),
    ex('fa-curl', 'DB Curl', 'Arms', [10, 14], 12, 3),
  ]);

  const fullB = day('Full Body B', [
    ex('fb-lunge', 'Reverse Lunge', 'Legs', [10, 14], 16, 3),
    ex('fb-dbpress', 'DB Bench', 'Chest', [8, 12], pushW * 0.35, 3),
    ex('fb-pulld', 'Lat Pulldown', 'Back', [8, 12], pullW * 0.75, 3),
    ex('fb-legc', 'Leg Curl', 'Legs', [10, 14], 22, 3),
    ex('fb-tri', 'Overhead Extension', 'Arms', [10, 14], 14, 3),
    ex('fb-dead', 'Trap Bar Deadlift', 'Legs', [5, 8], legW * 0.65, 3),
  ]);

  const templatesByLevel = {
    Beginner: [fullA, fullB, upper1],
    Intermediate: [upper1, lower1, upper2, lower2],
    Advanced: [push, pull, legs, upper1, lower1, lower2],
  };

  const pool = templatesByLevel[level] || templatesByLevel.Beginner;
  const routine = [];
  for (let i = 0; i < n; i++) {
    routine.push(pool[i % pool.length]);
  }
  return routine;
}

module.exports = { generateRoutine };
