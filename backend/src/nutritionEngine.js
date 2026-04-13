/**
 * NUTRITION ENGINE V2
 * 
 * Implements percentage-based calorie adjustments and 
 * goal-dependent protein scaling for maximum scientific accuracy.
 */

function calculateNutrition(user) {
  const { weight, height, age, gender, activityLevel, goal } = user;

  let BMR;

  // 1. BMR (Mifflin-St Jeor) - Formula depends on Gender
  if (gender === "Male") {
    BMR = 10 * weight + 6.25 * height - 5 * age + 5;
  } else {
    BMR = 10 * weight + 6.25 * height - 5 * age - 161;
  }

  // 2. TDEE (Activity Multiplier)
  const activityMap = {
    sedentary: 1.2,
    light: 1.375,
    moderate: 1.55,
    active: 1.725,
  };

  const TDEE = BMR * (activityMap[activityLevel] || 1.375);

  // 3. Goal Adjustment (Percentage-based)
  let calories;
  if (goal === "Fat Loss") {
    calories = TDEE * 0.85; // 15% deficit
  } else if (goal === "Muscle Gain") {
    calories = TDEE * 1.10; // 10% surplus
  } else {
    calories = TDEE;
  }

  // 4. Protein Calculation (Goal-dependent)
  let protein;
  if (goal === "Muscle Gain") {
    protein = 1.8 * weight;
  } else if (goal === "Fat Loss") {
    protein = 2.0 * weight;
  } else {
    protein = 1.6 * weight;
  }

  return {
    calories: Math.round(calories),
    protein: Math.round(protein),
  };
}

module.exports = { calculateNutrition };
