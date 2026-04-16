'use strict';

/**
 * weekValidator.js — The Logic Referee
 * Ensures a generated week adheres to the Hard Skeleton constraints.
 */

function validateWeek(week, template, user) {
    const results = {
        valid: true,
        errors: [],
        warnings: []
    };

    const targetDays = Number(user.daysPerWeek) || 3;
    const workDays = week.filter(d => !d.isRest).length;

    // 1. Weekly Frequency Check (Hard)
    if (workDays !== targetDays) {
        results.valid = false;
        results.errors.push(`Frequency Mismatch: Expected ${targetDays}, got ${workDays}`);
    }

    // 2. Consecutive Rest Check (Hard for 4+ day plans)
    if (targetDays >= 4) {
        let restStreak = 0;
        for (const day of week) {
            if (day.isRest) restStreak++;
            else restStreak = 0;

            if (restStreak >= 2) {
                results.valid = false;
                results.errors.push(`Calendar Error: Consecutive rests forbidden for ${targetDays}-day plans.`);
                break;
            }
        }
    }

    // 3. Strictness / Deviation Check
    const strictness = template.strictness || 'medium';
    const limits = { high: 0, medium: 1, low: 2 };
    const maxDev = limits[strictness];

    let deviations = 0;
    template.schedule.forEach((type, i) => {
        if (type !== 'rest' && week[i].dayType !== type && !week[i].isRest) {
            deviations++;
        }
    });

    if (deviations > maxDev) {
        results.valid = false;
        results.errors.push(`Strictness Violation: ${deviations} deviations found, limit is ${maxDev} for ${template.id}.`);
    }

    // 4. Distribution Guard (Warning)
    const midWeekRest = week[2].isRest || week[3].isRest;
    if (targetDays >= 5 && !midWeekRest) {
        results.warnings.push("Optimization Warning: Missing mid-week recovery anchor.");
    }

    return results;
}

module.exports = { validateWeek };
