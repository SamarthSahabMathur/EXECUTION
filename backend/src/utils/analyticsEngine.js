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
    const mean = values.reduce((s, v) => s + v, 0) / values.length;
    const sqDiffs = values.map(v => Math.pow(v - mean, 2));
    return Math.sqrt(sqDiffs.reduce((s, v) => s + v, 0) / values.length);
}

function generateAthleteAnalytics(user) {
    try {
        const logs = user.workoutLogs || [];
        const state = user.fatigueState || {};
        const prevHealth = state.healthScore !== undefined ? state.healthScore : 1.0;
        
        // --- 1. Module Estimates ---
        
        // A. Historical Trends (Weight: 0.5)
        const readinessHistory = logs.slice(-14).map(log => ({
            date: log.date,
            score: Math.round((log.readiness || 0.5) * 100)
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

        // Failure Floor: If core logic (Trends) fails, cap global confidence
        if (trendsConfidence < 0.4) {
            overallConfidence = Math.min(overallConfidence, 0.4);
        }

        // Clamped Disagreement Penalty
        const disagreement = calculateStdDev([trendsConfidence, forecastConfidence, heatmapConfidence]);
        const penalty = Math.min(disagreement, 0.3);
        overallConfidence = Math.max(0.1, overallConfidence - penalty);

        // --- 3. Stability, Health & Equilibrium Metrics ---
        
        // Equilibrium Classification (MPC Requirement)
        const equilibrium = getEquilibriumState(user, state, logs);

        // Macro-Drift Detection (Last 15 sessions)
        const recentReadiness = readinessHistory.map(r => r.score);
        const longTermDrift = recentReadiness.length >= 10 ? 
            (recentReadiness[recentReadiness.length-1] - recentReadiness[0]) / recentReadiness.length : 0;

        // Stability Score (Windowed Variance)
        const stabilityScore = 1 - Math.min(1, disagreement * 2); 
        const stabilityCategory = stabilityScore > 0.8 ? 'STABLE' : stabilityScore > 0.5 ? 'NOISY' : 'UNSTABLE';

        // EMA Health Smoothing
        const currentHealthBase = (overallConfidence + stabilityScore) / 2;
        const smoothedHealth = EMA_ALPHA * currentHealthBase + (1 - EMA_ALPHA) * prevHealth;

        // --- 4. Effectiveness Synthesis (Stabilized) ---
        // observedΔ / (expectedΔ + EPSILON)
        const lastAction = state.lastControlAction || {};
        const observedDelta = state.recentFatigueDelta || 0;
        const expectedDelta = lastAction.expectedDelta || 0;
        const effectivenessScore = observedDelta / (expectedDelta + (observedDelta >= 0 ? EPSILON : -EPSILON));
        
        const effectiveness = {
            direction: (Math.sign(observedDelta) === Math.sign(expectedDelta)) ? 'CORRECT' : 'WRONG',
            magnitude: Math.abs(effectivenessScore) > 0.8 ? 'STRONG' : Math.abs(effectivenessScore) > 0.3 ? 'MODERATE' : 'WEAK'
        };

        const currentReadiness = getReadiness(state);

        return {
            ok: true,
            score: Math.round(currentReadiness * 100), // Top-level score for Actuator UI
            confidence: Number(overallConfidence.toFixed(2)),
            healthScore: Number(smoothedHealth.toFixed(2)),
            equilibrium, // Mandatory for Controller
            stability: {
                score: Number(stabilityScore.toFixed(2)),
                category: stabilityCategory,
                duration: state.stableSessionCount || 0
            },
            diagnostics: state.diagnostics || [],
            data: {
                readinessHistory,
                muscleMap,
                forecast,
                longTermDrift: Number(longTermDrift.toFixed(1)),
                effectiveness
            }
        };
    } catch (err) {
        console.error("Estimator Synthesis Failed:", err);
        return {
            ok: false,
            errorType: 'SYNTHESIS_CRASH',
            confidence: 0,
            healthScore: 0,
            equilibrium: 'STABLE_OPTIMUM',
            stability: { score: 0, category: 'UNSTABLE', duration: 0 },
            diagnostics: [{ type: 'ESTIMATOR_FAILURE', severity: 'CRITICAL', timestamp: Date.now() }],
            data: null
        };
    }
}

/** 
 * Internal Helper: Build Heatmap Estimation 
 */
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
                const score = Math.max(0, Math.min(100, (m.fitness - m.fatigue + 0.5) * 100));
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

/**
 * Internal Helper: Build Forecast Estimation
 */
function buildForecast(state) {
    const predictTomorrow = (currentState) => {
        const s = JSON.parse(JSON.stringify(currentState));
        Object.keys(s.muscles || {}).forEach(k => { s.muscles[k].fatigue *= 0.75; });
        s.systemicFatigue *= 0.7;
        return getReadiness(s);
    };
    
    const currentReadiness = getReadiness(state);
    const tomorrowReadiness = predictTomorrow(state);
    const predictedDelta = Math.round((tomorrowReadiness - currentReadiness) * 100);

    return {
        forecast: {
            tomorrowReadiness: Math.round(tomorrowReadiness * 100),
            delta: predictedDelta,
            advice: predictedDelta > 5 ? 'Rebound phase active.' : 'Recovery plateau detected.'
        },
        forecastConfidence: state.sessionCount > 3 ? 0.8 : 0.4
    };
}

module.exports = { generateAthleteAnalytics };
