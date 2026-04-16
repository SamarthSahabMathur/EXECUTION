'use strict';

/**
 * fatigueRepair.js — Data Integrity & Quarantine Layer
 * Layer 1: Responsible for graceful state repair and recovery exit rules.
 */

const QUARANTINE_THRESHOLD = 3;

/**
 * repairAthleteState
 * Audits the fatigueState for NaNs or corruption.
 * Repaired states are tagged as UNRELIABLE.
 */
function repairAthleteState(user) {
    let state = user.fatigueState || {};
    let corruptionDetected = false;
    let diagnostics = state.diagnostics || [];

    // 1. Audit Systemic fatigue
    if (isNaN(state.systemicFatigue) || state.systemicFatigue === null) {
        state.systemicFatigue = 0.5;
        corruptionDetected = true;
    }

    // 2. Audit Muscle States
    if (state.muscles) {
        Object.keys(state.muscles).forEach(m => {
            const ms = state.muscles[m];
            if (isNaN(ms.fitness) || ms.fitness === null) {
                ms.fitness = 0.3;
                corruptionDetected = true;
            }
            if (isNaN(ms.fatigue) || ms.fatigue === null) {
                ms.fatigue = 0.5;
                corruptionDetected = true;
            }
        });
    } else {
        corruptionDetected = true;
        // Re-initialize if missing
        state.muscles = {
            cns: { fitness: 0.3, fatigue: 0.5, lastTrained: 0 }
        };
    }

    if (corruptionDetected) {
        state.status = 'UNRELIABLE';
        state.validSessionCounter = 0; // Reset recovery
        diagnostics.push({
            type: 'DATA_CORRUPTION',
            severity: 'CRITICAL',
            message: 'NaN or corrupted fatigue state detected and repaired.',
            timestamp: Date.now()
        });
        state.diagnostics = diagnostics;
        user.markModified('fatigueState');
    }

    return corruptionDetected;
}

/**
 * handleQuarantineRecovery
 * Increments valid session counter or exits quarantine if stable.
 */
function handleQuarantineRecovery(user, estimatorResult) {
    let state = user.fatigueState || {};
    if (state.status !== 'UNRELIABLE') return;

    // Dual-Condition Recovery: 
    // 1. Valid data for N sessions
    // 2. Stability Category is STABLE
    const isActuallyValid = !repairAthleteState(user); // Re-audit
    if (isActuallyValid && estimatorResult.stability.category === 'STABLE') {
        state.validSessionCounter = (state.validSessionCounter || 0) + 1;
        
        if (state.validSessionCounter >= QUARANTINE_THRESHOLD) {
            state.status = 'STABLE';
            state.validSessionCounter = 0;
            state.diagnostics.push({
                type: 'QUARANTINE_EXIT',
                severity: 'INFO',
                message: 'System regained stability. prescriptive coaching re-enabled.',
                timestamp: Date.now()
            });
        }
    } else {
        state.validSessionCounter = 0; // Reset if stability lost
    }
    
    user.markModified('fatigueState');
}

module.exports = {
    repairAthleteState,
    handleQuarantineRecovery
};
