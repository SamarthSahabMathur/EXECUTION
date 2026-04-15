'use strict';

const { runSimulation, generateBaseUser } = require('../simulationTest');
const { analyzePlateau } = require('../coachEngine');

/**
 * GET /api/debug/simulate/:mode
 * Deterministic simulation for Coach Layer debugging.
 */
const simulateCoach = async (req, res) => {
    try {
        const { mode } = req.params;
        const { seed = 42, days = 60 } = req.query;

        console.log(`[DEBUG] Simulating Coach: Mode=${mode}, Seed=${seed}, Days=${days}`);

        // Run the deterministic simulation
        const result = runSimulation(parseInt(days), mode, { seed: parseInt(seed) });

        // Calculate precision metrics
        const history = result.history;
        const coachHistory = result.coachHistory;
        
        // Final Analytical Validation
        const finalCheck = result.finalCoach;

        // Extract raw sensory data for the 'Threshold Inspector'
        const debugData = history.map(h => {
            // Re-run analysis for each slice to get timeline metrics
            const slice = history.slice(0, h.day + 1);
            if (slice.length < 7) return { day: h.day, metrics: null };
            
            // Mock state for slice analysis
            const mockState = { 
                plateauStreak: 0, 
                sessionCount: h.day, 
                confidence: h.confidence 
            };
            return {
                day: h.day,
                analysis: analyzePlateau(mockState, slice)
            };
        });

        res.json({
            success: true,
            seed: parseInt(seed),
            mode,
            history: result.history,
            coachHistory: result.coachHistory,
            debug: debugData,
            finalCheck,
            metrics: {
                trainingDays: result.stats.trainingDays,
                r: 0, // Placeholder
                plateauStreak: result.state.plateauStreak
            }
        });

    } catch (error) {
        console.error('[DEBUG] Simulation Error:', error);
        res.status(500).json({ success: false, error: error.message });
    }
};

module.exports = {
    simulateCoach
};
