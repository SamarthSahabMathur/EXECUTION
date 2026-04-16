'use strict';

/**
 * narrativeEngine.js — Biological Narrative Synthesis
 * Scientific Elite Tone: Synthesizes physiological metrics, training blocks, 
 * and nutrition trends into personalized daily briefings.
 */

const { getReadinessLabel } = require('../fatigueEngine');

function generateDailyBriefing(user, fatigueState, readinessScore) {
    const goal = (user.goal || 'Hypertrophy').toLowerCase();
    const blockWeek = fatigueState.blockWeek || 1;
    const readinessLabel = getReadinessLabel(fatigueState);
    
    // 1. Biological Logic (CNS & Fatigue)
    let biologicalNarrative = '';
    const systemic = fatigueState.systemicFatigue || 0;
    
    if (readinessLabel === 'Recovery Mode') {
        biologicalNarrative = "Physiological markers indicate critical accumulation of systemic fatigue. Adaptive response is Currently compromised.";
    } else if (fatigueState.pendingSpikePenalty) {
        biologicalNarrative = "Neurological spikes detected in previous session. Peripheral nervous system (PNS) repair protocols initiated.";
    } else if (systemic > 0.8) {
        biologicalNarrative = "Systemic workload is elevated. Hypertrophic adaptation is occurring, but CNS headroom is narrowing.";
    } else {
        biologicalNarrative = "Biological readiness is optimal. Minimal neurological friction detected; cleared for high-threshold recruitment.";
    }

    // 2. Periodization Context (Block Week)
    let blockNarrative = '';
    const blockStages = {
        1: "Acclimation Phase: Focus on movement integrity and establishing a Work Capacity baseline.",
        2: "Push Phase: Progressive overload targets are active. Aim for incremental volume accrual.",
        3: "Peak Phase: Optimal neurological drive. High-intensity protocols active — target strength peaks.",
        4: "Deload Phase: Systemic flush in progress. Maintaining stimulus while facilitating physiological super-compensation."
    };
    blockNarrative = blockStages[blockWeek] || "Standard Block Progression active.";

    // 3. Nutrition Narrative (Scientific Elite)
    let nutritionalNarrative = '';
    const bwLog = user.bodyWeightLog || [];
    const proteinTarget = require('../coachLogic').proteinTargetGrams(user);
    
    if (bwLog.length >= 2) {
        const analyzeWeightTrend = (u) => {
            const log = u.bodyWeightLog.slice(-2);
            const delta = log[1].weight - log[0].weight;
            return delta;
        };
        const delta = analyzeWeightTrend(user);
        
        if (goal.includes('fat') || goal.includes('loss')) {
            if (delta > 0) nutritionalNarrative = `Anabolic surplus detected (ΔW: +${delta}kg). Adjusting target calories to preserve metabolic deficit.`;
            else nutritionalNarrative = `Fat loss trend established (ΔW: ${delta}kg). Biological tissue turnover is stable.`;
        } else if (goal.includes('bulk') || goal.includes('muscle') || goal.includes('gain')) {
            if (delta < 0.1) nutritionalNarrative = `Stimulus-Ratio mismatch. Surplus is insufficient for optimal hypertrophy (ΔW: ${delta}kg).`;
            else nutritionalNarrative = `Hypertrophic surplus optimized (ΔW: +${delta}kg).`;
        }
    } else {
        nutritionalNarrative = "Establishing weight baseline. Standard nutritional protocols active.";
    }
    
    const proteinAdvice = `Daily goal: ${proteinTarget}g Protein for positive nitrogen balance.`;

    // 4. Synthesis
    const title = `${readinessLabel} | Block Week ${blockWeek}`;
    const briefing = `${biologicalNarrative} ${blockNarrative}`;
    const nutritional = `${nutritionalNarrative} ${proteinAdvice}`;

    // Bullet Points (Insight Logic)
    const insights = [];
    if (readinessScore > 0.85 && blockWeek === 3) insights.push("Neurological Green Zone: High PR probability on compounds.");
    if (systemic > 1.0) insights.push("Systemic Load Warning: Ensure 8hr+ sleep for CNS repair.");
    if (fatigueState.coldStartSessionsRemaining > 0) insights.push(`Cold Start Ramp-Up: ${fatigueState.coldStartSessionsRemaining} sessions until 100% volume capacity.`);
    
    // Check for stimulus decay
    const usage = fatigueState.usageHistory || {};
    let decayFound = false;
    for (const id in usage) {
        if (usage[id] >= 3) {
            insights.push("Stimulus Decay Detected: Consider Exercise Rotation (🔄) for fresh neural drive.");
            decayFound = true;
            break;
        }
    }
    if (insights.length < 2) insights.push("Maintain current loading parameters.");

    return {
        title,
        briefing,
        nutritional,
        insights,
        readinessLabel,
        blockWeek
    };
}

module.exports = { generateDailyBriefing };
