'use strict';

/**
 * analyticsEngine.js — Biological Analytics Synthesis (The Estimator)
 * Layer 2: Responsible for state estimation, confidence arbitration, 
 * and epistemic uncertainty modeling.
 */

const { getReadiness } = require('../fatigueEngine');
const { getEquilibriumState } = require('../coachLogic');

const EMA_ALPHA = 0.2; // Health smoothing factor
const EPSILON = 1e-3;  // Effectiveness stability guard

/**
 * Calculate Standard Deviation for disagreement penalty
 */
function calculateStdDev(values) {
    if (!values || values.length === 0) return 0;
    const mean = values.reduce((s, v) => s + v, 0) / values.length;
    const sqDiffs = values.map(v => Math.pow((v || 0) - mean, 2));
    const variance = sqDiffs.reduce((s, v) => s + v, 0) / values.length;
    return Math.sqrt(variance);
}

function generateAthleteAnalytics(user) {
    try {
        const logs = user.workoutLogs || [];
        const state = user.fatigueState || {};
        const prevHealth = Number(state.healthScore !== undefined ? state.healthScore : 1.0);
        
        // --- 1. Module Estimates ---
        
        // A. Historical Trends (Weight: 0.5)
        const readinessHistory = (logs || []).slice(-14).map(log => ({
            date: log.date,
            score: Math.round((Number(log.readiness) || 0.5) * 100)
        }));
        const trendsConfidence = logs.length >= 10 ? 0.9 : logs.length >= 5 ? 0.6 : 0.3;

        // B. Muscular Heatmap (Weight: 0.2)
        const { muscleMap, heatmapConfidence } = buildHeatmap(state);

        // C. Forecast Engine (Weight: 0.3)
        const { forecast, forecastConfidence } = buildForecast(state);

        // --- 2. Epistemic Arbitration (Weighted Average + Floor) ---
        
        const weights = { trends: 0.5, forecast: 0.3, heatmap: 0.2 };
        let overallConfidence = (
            trendsConfidence * weights.trends + 
            forecastConfidence * weights.forecast + 
            heatmapConfidence * weights.heatmap
        );

        // Failure Floor
        if (trendsConfidence < 0.4) {
            overallConfidence = Math.min(overallConfidence, 0.4);
        }

        // Clamped Disagreement Penalty
        const disagreement = calculateStdDev([trendsConfidence, forecastConfidence, heatmapConfidence]);
        const penalty = Math.min(disagreement, 0.3);
        overallConfidence = Math.max(0.1, overallConfidence - penalty);

        // --- 3. Stability, Health & Equilibrium Metrics ---
        
        const equilibrium = getEquilibriumState(user, state, logs) || 'STABLE_OPTIMUM';

        const recentReadiness = readinessHistory.map(r => r.score);
        const longTermDrift = recentReadiness.length >= 10 ? 
            (recentReadiness[recentReadiness.length-1] - recentReadiness[0]) / recentReadiness.length : 0;

        const stabilityScore = 1 - Math.min(1, disagreement * 2); 
        const stabilityCategory = stabilityScore > 0.8 ? 'STABLE' : stabilityScore > 0.5 ? 'NOISY' : 'UNSTABLE';

        const currentHealthBase = (overallConfidence + stabilityScore) / 2;
        const smoothedHealth = EMA_ALPHA * currentHealthBase + (1 - EMA_ALPHA) * prevHealth;

        // --- 4. Effectiveness Synthesis ---
        const lastAction = state.lastControlAction || {};
        const observedDelta = Number(state.recentFatigueDelta || 0);
        const expectedDelta = Number(lastAction.expectedDelta || 0);
        const effectivenessScore = observedDelta / (expectedDelta + (observedDelta >= 0 ? EPSILON : -EPSILON));
        
        const effectiveness = {
            direction: (Math.sign(observedDelta) === Math.sign(expectedDelta)) ? 'CORRECT' : 'WRONG',
            magnitude: Math.abs(effectivenessScore) > 0.8 ? 'STRONG' : Math.abs(effectivenessScore) > 0.3 ? 'MODERATE' : 'WEAK'
        };

        const currentReadiness = getReadiness(state) || 0.8;

        return {
            ok: true,
            score: Math.round(Number(currentReadiness) * 100) || 80,
            confidence: Number(Number(overallConfidence).toFixed(2)) || 0.5,
            healthScore: Number(Number(smoothedHealth).toFixed(2)) || 1.0,
            equilibrium,
            stability: {
                score: Number(Number(stabilityScore).toFixed(2)) || 0.7,
                category: stabilityCategory,
                duration: Number(state.stableSessionCount || 0)
            },
            diagnostics: state.diagnostics || [],
            data: {
                readinessHistory,
                muscleMap,
                forecast,
                longTermDrift: Number(Number(longTermDrift).toFixed(1)) || 0,
                effectiveness
            }
        };
    } catch (err) {
        console.error("Estimator Synthesis Severe Failure:", err);
        return {
            ok: false,
            errorType: 'SYNTHESIS_CRASH',
            score: 75,
            confidence: 0.1,
            healthScore: 0.5,
            equilibrium: 'STABLE_OPTIMUM',
            stability: { score: 0, category: 'UNSTABLE', duration: 0 },
            diagnostics: [{ type: 'ESTIMATOR_FAILURE', severity: 'CRITICAL', timestamp: Date.now() }],
            data: null
        };
    }
}

function buildHeatmap(state) {
    const muscleMap = [];
    const muscles = state.muscles || {};
    const regions = {
        'CNS Performance': ['cns'],
        'Upper Body': ['chest', 'back', 'shoulders'],
        'Arm Logic': ['biceps', 'triceps'],
        'Lower Body': ['legs'],
        'Stability': ['core']
    };

    let totalPoints = 0;
    for (const [region, mNames] of Object.entries(regions)) {
        mNames.forEach(name => {
            const m = muscles[name];
            if (m) {
                totalPoints++;
                const score = Math.max(0, Math.min(100, (Number(m.fitness || 0) - Number(m.fatigue || 0) + 0.5) * 100));
                muscleMap.push({
                    name, region,
                    score: Math.round(score),
                    status: (m.fatigue > 0.6) ? 'fatigued' : (m.fatigue > 0.2) ? 'recovering' : 'prime'
                });
            }
        });
    }

    return { 
        muscleMap, 
        heatmapConfidence: totalPoints >= 8 ? 1.0 : totalPoints / 8 
    };
}

function buildForecast(state) {
    const predictTomorrow = (currentState) => {
        try {
            const s = JSON.parse(JSON.stringify(currentState));
            Object.keys(s.muscles || {}).forEach(k => { if(s.muscles[k]) s.muscles[k].fatigue *= 0.75; });
            s.systemicFatigue *= 0.7;
            return getReadiness(s);
        } catch(e) { return 0.8; }
    };
    
    const currentReadiness = getReadiness(state) || 0.8;
    const tomorrowReadiness = predictTomorrow(state) || 0.85;
    const predictedDelta = Math.round((tomorrowReadiness - currentReadiness) * 100);

    return {
        forecast: {
            tomorrowReadiness: Math.round(Number(tomorrowReadiness) * 100),
            delta: Number(predictedDelta) || 5,
            advice: predictedDelta > 5 ? 'Rebound phase active.' : 'Recovery plateau detected.'
        },
        forecastConfidence: Number(state.sessionCount || 0) > 3 ? 0.8 : 0.4
    };
}

module.exports = { generateAthleteAnalytics };
