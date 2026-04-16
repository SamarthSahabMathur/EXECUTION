'use strict';

/**
 * analyticsEngine.js — Biological Analytics Synthesis
 * Elite Tier v1.0: Generates historical trends, muscular heatmaps, 
 * and predictive recovery forecasts.
 */

const { getReadiness } = require('../fatigueEngine');

function generateAthleteAnalytics(user) {
    try {
        const logs = user.workoutLogs || [];
        const state = user.fatigueState || {};
        
        // 1. Historical Readiness (Last 14 days)
        // We map logs to dates and extract the readiness recorded at that time
        const readinessHistory = logs.slice(-14).map(log => ({
            date: log.date,
            score: Math.round((log.readiness || 0.5) * 100)
        }));
        
        if (readinessHistory.length === 0) {
            // Fallback for new users
            readinessHistory.push({ date: new Date().toISOString(), score: 50 });
        }

        // 2. Muscular Heatmap Data
        // We filter the 8 muscles into a structured array for the Grid UI
        const muscleMap = [];
        const muscles = state.muscles || {};
        
        // Group muscles by core engine model (8-muscle Banister)
        const regions = {
            'CNS Performance': ['cns'],
            'Upper Body': ['chest', 'back', 'shoulders'],
            'Arm Logic': ['biceps', 'triceps'],
            'Lower Body': ['legs'],
            'Stability': ['core']
        };

        for (const [region, mNames] of Object.entries(regions)) {
            mNames.forEach(name => {
                const m = muscles[name];
                if (m) {
                    // Efficiency score (Fitness - Fatigue) normalized to 0-100
                    const score = Math.max(0, Math.min(100, (m.fitness - m.fatigue + 0.5) * 100));
                    muscleMap.push({
                        name,
                        region,
                        score: Math.round(score),
                        status: (m.fatigue > 0.6) ? 'fatigued' : (m.fatigue > 0.2) ? 'recovering' : 'prime'
                    });
                }
            });
        }

        // 3. Predictive Forecast (Tomorrow)
        // We run a virtual 24h decay to see where the user will be tomorrow
        const predictTomorrow = (currentState) => {
            const s = JSON.parse(JSON.stringify(currentState));
            // Simple decay logic matching fatigueEngine.js decay
            Object.keys(s.muscles || {}).forEach(k => {
                const m = s.muscles[k];
                m.fatigue *= 0.75; // 24h decay approx
            });
            s.systemicFatigue *= 0.7;
            return getReadiness(s);
        };
        
        const currentReadiness = getReadiness(state);
        const tomorrowReadiness = predictTomorrow(state);
        const predictedDelta = Math.round((tomorrowReadiness - currentReadiness) * 100);

        return {
            readinessHistory,
            muscleMap,
            forecast: {
                tomorrowReadiness: Math.round(tomorrowReadiness * 100),
                delta: predictedDelta,
                advice: predictedDelta > 5 ? 'Rebound phase active.' : 'Recovery plateau detected.'
            }
        };
    } catch (err) {
        console.error("Analytics Synthesis Failed:", err);
        return {
            readinessHistory: [{ date: new Date().toISOString(), score: 50 }],
            muscleMap: [],
            forecast: { tomorrowReadiness: 50, delta: 0, advice: 'Synthesizing historical data...' }
        };
    }
}

module.exports = { generateAthleteAnalytics };
