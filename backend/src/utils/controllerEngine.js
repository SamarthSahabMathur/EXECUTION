'use strict';

/**
 * controllerEngine.js — Sovereign Policy Controller (MPC-Lite)
 * Layer 3: Responsible for bounded actuation and adaptive policy resolution.
 * Separates "What is the state?" (Analytics) from "What do we do?" (Controller).
 */

const LATENCY_FALLBACK = 2;
const MAX_DELTA = 0.15; // 15% Cap
const SAFE_ZONE = { min: 0.4, max: 0.8 };

/**
 * resolveAction
 * Resolves the prescriptive coaching action based on state, history, and stability.
 */
function resolveAction(estimatorResult, fatigueState, history = []) {
    const { equilibrium, stabilityScore, status } = estimatorResult;
    const currentFatigue = fatigueState.systemicFatigue || 0.5;
    
    // 1. Quarantine Check (Layer 0 Safety)
    if (status === 'UNRELIABLE') {
        return {
            action: 'RECALIBRATE',
            magnitude: 0,
            reason: 'State integrity compromised. Prescriptive coaching paused.',
            evidence: 'DATA_REPAIR_EVENT'
        };
    }

    // 2. Action History & Latency Audit
    const lastAction = fatigueState.lastControlAction || { type: 'HOLD', timestamp: 0 };
    const sessionsSinceAction = fatigueState.sessionsSinceAction || 0;
    
    // Adaptive Latency Window: f(fatigue)
    const requiredLatency = currentFatigue > 0.8 ? 3 : 2;
    const isLatencyActive = sessionsSinceAction < requiredLatency;

    // 3. Safety Overrides (Bypass Damping)
    if (equilibrium === 'OVERREACH' && currentFatigue > 0.9) {
        return {
            action: 'DELOAD',
            magnitude: -0.20,
            reason: 'Critical Overreach detected. Safety override bypassing damping.',
            evidence: `Fatigue (${currentFatigue.toFixed(2)}) > Safety Threshold`
        };
    }

    // 4. Persistence / Damping Lock
    if (isLatencyActive && lastAction.type !== 'HOLD') {
        return {
            action: 'HOLD',
            magnitude: 0,
            reason: 'Latency window active. Awaiting biological response.',
            evidence: `Session ${sessionsSinceAction}/${requiredLatency} of adaptation window.`
        };
    }

    // 5. Safe Operating Zone Constraints
    if (currentFatigue > SAFE_ZONE.max && equilibrium !== 'OVERREACH') {
        return {
            action: 'HOLD',
            magnitude: 0,
            reason: 'Upper SafeZone boundary reached. Preventing overshooting.',
            evidence: `Fatigue (${currentFatigue.toFixed(2)}) > ${SAFE_ZONE.max}`
        };
    }

    // 6. Policy Resolution Logic
    let resolvedAction = 'HOLD';
    let magnitude = 0;
    let reason = 'Maintaining current trajectory.';
    let evidence = 'State stable within optimum parameters.';

    const plateauDuration = fatigueState.plateauCounter || 0;

    if (equilibrium === 'PLATEAU') {
        if (currentFatigue < 0.6) {
            resolvedAction = 'INCREASE_INTENSITY';
            // Dynamic Magnitude: f(plateau_duration)
            magnitude = plateauDuration >= 3 ? 0.12 : 0.05;
            reason = plateauDuration >= 3 ? 'Stalled progression detected.' : 'Plateau onset detected.';
            evidence = `Plateau Duration: ${plateauDuration} sessions. Fatigue floor reached.`;
        } else {
            // Plateau at high fatigue -> Deload instead of increase
            resolvedAction = 'DELOAD';
            magnitude = -0.15;
            reason = 'Stall detected at high fatigue floor.';
            evidence = 'Stimulus saturation reached.';
        }
    } else if (equilibrium === 'OVERREACH') {
        resolvedAction = 'DELOAD';
        magnitude = -0.10;
        reason = 'Accumulated fatigue exceeding recovery capacity.';
        evidence = 'Negative performance slope detected.';
    }

    // 7. Bounding & Damping (MPC)
    // Map instability damping
    const isNoisy = estimatorResult.stabilityCategory === 'NOISY';
    if (isNoisy && resolvedAction !== 'HOLD') {
        magnitude *= 0.7; // 30% Damping
        reason += ' (Damped due to signal noise)';
    }

    // 8. Strategy Pivot Logic
    const actionHistory = fatigueState.actionHistory || [];
    const sameActionFailCount = actionHistory.filter(h => h.type === resolvedAction && h.effectiveness === 'INEFFECTIVE').length;
    
    if (sameActionFailCount >= 3) {
        // Force Strategy Switch
        if (resolvedAction === 'INCREASE_INTENSITY') {
            resolvedAction = 'DELOAD';
            magnitude = -0.20;
            reason = 'Switching Strategy: Previous increases ineffective. Forcing systemic reset.';
            evidence = `Failed ${sameActionFailCount} interventions.`;
        }
    }

    return {
        action: resolvedAction,
        magnitude: Number(magnitude.toFixed(2)),
        reason,
        evidence
    };
}

module.exports = {
    resolveAction,
    SAFE_ZONE,
    MAX_DELTA
};
