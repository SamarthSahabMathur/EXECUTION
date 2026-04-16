'use strict';

/**
 * templates.js — The Elite Skeleton Registry
 * T1-T20 Master Templates defining split identity, frequency, and rigidness.
 */

const TEMPLATES = [
  {
    id: "T1",
    name: "Full Body A/B",
    days_per_week: 2,
    level: ["beginner"],
    goals: ["fat_loss", "general"],
    strictness: "medium",
    schedule: ["full", "rest", "rest", "full", "rest", "rest", "rest"]
  },
  {
    id: "T2",
    name: "Upper/Lower Lite",
    days_per_week: 2,
    level: ["beginner", "intermediate"],
    goals: ["strength", "recomp"],
    strictness: "medium",
    schedule: ["upper", "rest", "rest", "lower", "rest", "rest", "rest"]
  },
  {
    id: "T3",
    name: "Full Body x3",
    days_per_week: 3,
    level: ["beginner"],
    goals: ["fat_loss"],
    strictness: "low",
    schedule: ["full", "rest", "full", "rest", "full", "rest", "rest"]
  },
  {
    id: "T4",
    name: "UL + Full",
    days_per_week: 3,
    level: ["beginner", "intermediate"],
    goals: ["balanced"],
    strictness: "medium",
    schedule: ["upper", "rest", "lower", "rest", "full", "rest", "rest"]
  },
  {
    id: "T5",
    name: "PPL Lite",
    days_per_week: 3,
    level: ["intermediate"],
    goals: ["hypertrophy"],
    strictness: "high",
    schedule: ["push", "rest", "pull", "rest", "legs", "rest", "rest"]
  },
  {
    id: "T6",
    name: "Upper/Lower x2",
    days_per_week: 4,
    level: ["beginner", "intermediate"],
    goals: ["fat_loss", "recomp"],
    strictness: "medium",
    schedule: ["upper", "lower", "rest", "upper", "lower", "rest", "rest"]
  },
  {
    id: "T7",
    name: "PPL + Upper",
    days_per_week: 4,
    level: ["intermediate"],
    goals: ["hypertrophy"],
    strictness: "high",
    schedule: ["push", "pull", "rest", "legs", "upper", "rest", "rest"]
  },
  {
    id: "T8",
    name: "Full / UL Mix",
    days_per_week: 4,
    goals: ["fat_loss"],
    strictness: "low",
    schedule: ["full", "upper", "rest", "lower", "full", "rest", "rest"]
  },
  {
    id: "T9",
    name: "Body Part Lite",
    days_per_week: 4,
    level: ["intermediate"],
    goals: ["adherence"],
    strictness: "medium",
    schedule: ["chest", "back", "rest", "legs", "shoulders", "rest", "rest"]
  },
  {
    id: "T10",
    name: "PPL + UL (Default 5D)",
    days_per_week: 5,
    level: ["intermediate"],
    goals: ["hypertrophy", "fat_loss"],
    strictness: "high",
    schedule: ["push", "pull", "rest", "legs", "upper", "rest", "lower"]
  },
  {
    id: "T11",
    name: "UL + PPL",
    days_per_week: 5,
    goals: ["hypertrophy", "general"],
    strictness: "medium",
    schedule: ["upper", "lower", "rest", "push", "pull", "rest", "legs"]
  },
  {
    id: "T12",
    name: "Advanced Body Part",
    days_per_week: 5,
    level: ["advanced"],
    goals: ["hypertrophy"],
    strictness: "high",
    schedule: ["chest", "back", "rest", "legs", "shoulders", "rest", "triceps"]
  },
  {
    id: "T13",
    name: "Full + PPL",
    days_per_week: 5,
    goals: ["fat_loss"],
    strictness: "low",
    schedule: ["full", "push", "rest", "pull", "legs", "rest", "full"]
  },
  {
    id: "T14",
    name: "Upper Strength Bias",
    days_per_week: 5,
    goals: ["strength"],
    strictness: "high",
    schedule: ["upper", "lower", "rest", "upper", "pull", "rest", "legs"]
  },
  {
    id: "T15",
    name: "PPL x2",
    days_per_week: 6,
    level: ["intermediate", "advanced"],
    goals: ["hypertrophy"],
    strictness: "high",
    schedule: ["push", "pull", "legs", "push", "pull", "legs", "rest"]
  },
  {
    id: "T16",
    name: "Arnold Split",
    days_per_week: 6,
    level: ["advanced"],
    goals: ["hypertrophy"],
    strictness: "high",
    schedule: ["upper", "shoulders", "legs", "upper", "shoulders", "legs", "rest"]
  },
  {
    id: "T17",
    name: "Upper/Lower x3",
    days_per_week: 6,
    goals: ["strength"],
    strictness: "high",
    schedule: ["upper", "lower", "upper", "lower", "upper", "lower", "rest"]
  },
  {
    id: "T18",
    name: "Advanced Body Part x6",
    goals: ["hypertrophy"],
    days_per_week: 6,
    level: ["advanced"],
    strictness: "medium",
    schedule: ["chest", "back", "legs", "shoulders", "biceps", "full", "rest"]
  },
  {
    id: "T19",
    name: "Athletic",
    days_per_week: 4,
    goals: ["conditioning"],
    strictness: "low",
    schedule: ["full", "full", "rest", "full", "full", "rest", "rest"]
  },
  {
    id: "T20",
    name: "Recovery / Deload",
    days_per_week: 3,
    goals: ["recovery"],
    strictness: "high",
    schedule: ["upper", "rest", "lower", "rest", "full", "rest", "rest"]
  }
];

function findBestTemplate(daysCount, goal, level) {
    const d = Number(daysCount) || 3;
    const g = String(goal || '').toLowerCase();
    const l = String(level || '').toLowerCase();

    // 1. Strict Match (Days + Goal + Level)
    const strict = TEMPLATES.find(t => 
        t.days_per_week === d && 
        t.goals && (t.goals.some(tg => g.includes(tg)) || g.includes(t.goals[0])) &&
        (t.level ? t.level.some(tl => l.includes(tl)) : true)
    );
    if (strict) return strict;

    // 2. Day + Goal Match
    const dayGoal = TEMPLATES.find(t => 
        t.days_per_week === d && 
        t.goals && t.goals.some(tg => g.includes(tg))
    );
    if (dayGoal) return dayGoal;

    // 3. Simple Day Match (Default Picker)
    return TEMPLATES.find(t => t.days_per_week === d) || TEMPLATES[4]; // Default to T5/3-day
}

module.exports = { TEMPLATES, findBestTemplate };

module.exports = { TEMPLATES, findBestTemplate };
