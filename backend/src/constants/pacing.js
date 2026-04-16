'use strict';

/**
 * pacing.js — Multi-Parameter Stimulus Control
 * Defines intensity waves, scaling multipliers, and strictness limits.
 */

const INTENSITY_MAP = {
  heavy: {
    setMultiplier: 1.0,
    rpe: 9,
    focus: 'compound'
  },
  moderate: {
    setMultiplier: 0.8,
    rpe: 8,
    focus: 'mixed'
  },
  light: {
    setMultiplier: 0.6,
    rpe: 6.5,
    focus: 'isolation_machine'
  }
};

const INTENSITY_WAVE = ["heavy", "moderate", "heavy", "light", "moderate", "light"];

const STRICTNESS_LIMITS = {
  high: 0,
  medium: 1,
  low: 2
};

function getIntensityForDay(dayIndex, is6DayPlan, lastDayType, currentDayType) {
    if (is6DayPlan) return INTENSITY_WAVE[dayIndex % 6];
    
    // Recovery Guard: Same muscle group within 48h forces light
    if (lastDayType === currentDayType) return 'light';

    return 'moderate'; // Default baseline
}

module.exports = { INTENSITY_MAP, INTENSITY_WAVE, STRICTNESS_LIMITS, getIntensityForDay };
