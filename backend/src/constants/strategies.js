'use strict';

/**
 * STRATEGIES defines the soft-bias weights for different training goals.
 * It is consumed by:
 * - workoutEngine (Rep ranges, sets, rest)
 * - adaptiveScheduler (Score weighting)
 * - weeklyProgression (Weight jump scaling)
 */
const STRATEGIES = {
    strength: {
        id: 'strength',
        repBias: 0.5,             // Targets [4, 6]
        intensityBias: 1.25,      // Weight toward performance/readiness
        volumeBias: 0.8,          // Slightly less volume-tolerant
        restBias: 1.5,            // 90s-120s rest
        progressionBias: 1.3      // Aggressive linear weight jumps
    },
    hypertrophy: {
        id: 'hypertrophy',
        repBias: 1.0,             // Targets [8, 12]
        intensityBias: 1.0, 
        volumeBias: 1.2,          // Volume-first
        restBias: 1.0,            // 60s rest
        progressionBias: 1.0      // Standard liner weight jumps
    },
    endurance: {
        id: 'endurance',
        repBias: 1.75,            // Targets [14, 22]
        intensityBias: 0.8,       // Low intensity focus
        volumeBias: 1.5,          // High volume focus
        restBias: 0.7,            // Short rest
        progressionBias: 0.7      // Conservative weight jumps
    }
};

module.exports = { STRATEGIES };
