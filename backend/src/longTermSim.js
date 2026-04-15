'use strict';

const { generateRoutine, applyWorkout, recover, initState, getSafeState } = require('./workoutEngine');

function runLongTermPlacementTest(days = 60, daysPerWeek = 5) {
    let mockUser = {
        name: 'Simulated User',
        goal: 'hypertrophy',
        experienceLevel: 'Intermediate',
        daysPerWeek: daysPerWeek,
        trainingFocus: 'Hypertrophy',
        equipment: 'Gym',
        sessionTime: 60,
        fatigueState: initState(), 
        workoutLogs: []
    };

    console.log(`\n🚀 STARTING ${days}-DAY PLACEMENT SIMULATION (Goal: ${daysPerWeek} days/week)`);
    console.log('------------------------------------------------------------');

    let history = []; 

    for (let day = 0; day < days; day++) {
        const routine = generateRoutine(mockUser);
        const today = routine.days[0]; 

        const dayChar = today.isRest ? 'R' : 'W';
        history.push(dayChar);

        if (!today.isRest) {
            // Corrected call signature: state, exercises, rpeMap
            mockUser.fatigueState = applyWorkout(mockUser.fatigueState, today.exercises);
            mockUser.workoutLogs.push({
                date: new Date(Date.now() + day * 24 * 60 * 60 * 1000).toISOString(),
                dayName: today.dayName,
                exercises: today.exercises
            });
        }

        mockUser.fatigueState = recover(mockUser.fatigueState);

        // Log weekly chunk every 7 days for readability
        if ((day + 1) % 7 === 0) {
            const weekStr = history.slice(-7).join(' ');
            const totalWork = history.slice(-7).filter(c => c === 'W').length;
            console.log(`Day ${(day + 1).toString().padStart(2, ' ')} | [${weekStr}] | Week Volume: ${totalWork} sessions`);
        }
    }

    console.log('------------------------------------------------------------');
    const totalW = history.filter(c => c === 'W').length;
    console.log(`TOTALS: Workouts=${totalW}, Rests=${history.length - totalW}`);
    console.log(`AVG FREQUENCY: ${(totalW / (days / 7)).toFixed(1)} days/week`);
    
    // Check for clumping (consecutive rests)
    let maxConsecutiveRest = 0;
    let currentConsecutiveRest = 0;
    history.forEach(d => {
        if (d === 'R') {
            currentConsecutiveRest++;
            if (currentConsecutiveRest > maxConsecutiveRest) maxConsecutiveRest = currentConsecutiveRest;
        } else {
            currentConsecutiveRest = 0;
        }
    });
    console.log(`MAX CONSECUTIVE RESTS: ${maxConsecutiveRest}`);
}

// Check if running directly
if (require.main === module) {
    runLongTermPlacementTest(60, 5);
}

module.exports = { runLongTermPlacementTest };
