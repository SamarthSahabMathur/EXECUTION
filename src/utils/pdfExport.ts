 import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { AppState, volume, EXERCISES, getExerciseMeta, computeExerciseSessionMetrics } from './storage';

/**
 * generateWorkoutReport
 * Creates a deterministic, deep-snapshotted PDF report of the 7-day workout history.
 */
export const generateWorkoutReport = async (state: AppState, singleDayId?: string) => {
  try {
    // 1. FREEZE SNAPSHOT (Prevents mid-render mutation corruption)
    let historySnapshot = JSON.parse(JSON.stringify(state.history));

    if (singleDayId) {
      historySnapshot = historySnapshot.filter((d: any) => d.id === singleDayId);
    }
    
    // 2. DETERMINISTIC SORTING
    // History: Date ASC
    historySnapshot.sort((a: any, b: any) => a.date - b.date);
    
    // Exercises within history: Alphabetical Name ASC
    historySnapshot.forEach((day: any) => {
      day.exercises.sort((a: any, b: any) => a.name.localeCompare(b.name));
    });

    const pbEntries = Object.entries(state.personalBests).sort(([idA], [idB]) => {
      const nameA = EXERCISES.find(e => e.id === idA)?.name || idA;
      const nameB = EXERCISES.find(e => e.id === idB)?.name || idB;
      return nameA.localeCompare(nameB);
    });

    const html = `
      <html>
        <head>
          <style>
            body { font-family: sans-serif; padding: 40px; background: #fff; color: #1a1a1a; line-height: 1.5; }
            h1 { color: #F39C12; border-bottom: 4px solid #F39C12; padding-bottom: 10px; font-size: 28px; margin-bottom: 5px; }
            .subtitle { color: #888; font-size: 14px; margin-bottom: 40px; text-transform: uppercase; letter-spacing: 1px; }
            .day { margin-bottom: 50px; page-break-inside: avoid; }
            .day-header { background: #f8f8f8; padding: 10px 15px; border-left: 5px solid #F39C12; font-weight: bold; font-size: 20px; display: flex; justify-content: space-between; align-items: center; }
            .session-meta { display: flex; gap: 20px; margin: 15px 0; font-size: 13px; color: #666; font-style: italic; }
            .exercise { margin-top: 25px; }
            .ex-name { font-weight: bold; color: #000; font-size: 16px; margin-bottom: 8px; border-bottom: 1px solid #eee; padding-bottom: 4px; display: flex; justify-content: space-between; }
            .ex-notes { font-size: 12px; color: #555; margin-bottom: 10px; background: #fff9f0; padding: 5px 10px; border-radius: 4px; }
            table { width: 100%; border-collapse: collapse; margin-bottom: 15px; }
            th { text-align: left; font-size: 11px; color: #888; text-transform: uppercase; padding: 8px; border-bottom: 1px solid #eee; }
            td { padding: 8px; border-bottom: 1px solid #fcfcfc; font-size: 14px; }
            .type-pill { font-size: 10px; padding: 2px 6px; border-radius: 4px; font-weight: bold; display: inline-block; }
            .type-N { background: #eee; color: #333; }
            .type-W { background: #E8F6F3; color: #1D8348; }
            .type-D { background: #FDEBD0; color: #AF601A; }
            .type-F { background: #FDEDEC; color: #943126; }
            .pb-section { margin-top: 60px; border-top: 4px double #F39C12; padding-top: 30px; }
            .stat-box { font-weight: bold; color: #F39C12; }
          </style>
        </head>
        <body>
          <h1>TRAINING ANALYTICS</h1>
          <div class="subtitle">Gym Notebook: Elite Strength Report &bull; ${new Date().toLocaleDateString()}</div>

          ${historySnapshot.map((day: any) => `
            <div class="day">
              <div class="day-header">
                <span>${new Date(day.date).toDateString()}</span>
                <span style="font-size: 14px; color: #888;">${day.name.toUpperCase()}</span>
              </div>
              
              <div class="session-meta">
                ${day.fatigue ? `<span>FATIGUE: <span class="stat-box">${day.fatigue}/10</span></span>` : ''}
                ${day.exercises.length ? `<span>VOLUME: <span class="stat-box">${Math.round(day.exercises.reduce((v: number, e: any) => v + computeExerciseSessionMetrics(e.sets || [], getExerciseMeta(e.name), state.userGoals?.current_weight).totalVolume, 0))}kg</span></span>` : ''}
              </div>

              ${day.notes ? `<div class="ex-notes"><b>Session Note:</b> ${day.notes}</div>` : ''}

              ${day.exercises.map((ex: any) => `
                <div class="exercise">
                  <div class="ex-name">
                    <span>${ex.name}</span>
                    <span style="font-size: 11px; color: #999;">Rest: ${ex.restTime}s</span>
                  </div>
                  ${ex.notes ? `<div class="ex-notes">${ex.notes}</div>` : ''}
                  <table>
                    <thead>
                      <tr>
                        <th style="width: 50px;">Set</th>
                        <th style="width: 80px;">Type</th>
                        <th>Weight</th>
                        <th>Reps</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${ex.sets.map((s: any, i: number) => `
                        <tr>
                          <td>${i + 1}</td>
                          <td><span class="type-pill type-${s.type}">${s.type === 'W' ? 'WARM' : s.type === 'D' ? 'DROP' : s.type === 'F' ? 'FAIL' : 'NORM'}</span></td>
                          <td><b>${s.weight}</b> kg</td>
                          <td><b>${s.reps}</b></td>
                          <td style="color: ${s.completed ? '#27AE60' : '#E74C3C'}">${s.completed ? '&#10004;' : '&#10006;'}</td>
                        </tr>
                      `).join('')}
                    </tbody>
                  </table>
                </div>
              `).join('')}
            </div>
          `).join('')}

          ${!singleDayId ? `
          <div class="pb-section">
            <h1 style="font-size: 20px;">ALL-TIME PERSONAL BESTS</h1>
            <table>
              <thead>
                <tr>
                  <th>Exercise</th>
                  <th>Best Weight</th>
                  <th>Best Volume</th>
                  <th>Est. 1RM</th>
                </tr>
              </thead>
              <tbody>
                ${pbEntries.map(([id, pb]) => {
                  const name = EXERCISES.find(e => e.id === id)?.name || id;
                  return `
                    <tr>
                      <td style="font-weight: bold;">${name}</td>
                      <td>${pb.bestWeight ? `${pb.bestWeight.weight}kg × ${pb.bestWeight.reps}` : pb.bestBodyweightReps ? `${pb.bestBodyweightReps.reps} BW reps` : pb.bestDuration ? `${pb.bestDuration.duration}s hold` : '-'}</td>
                      <td>${pb.bestVolume ? Math.round(volume(pb.bestVolume.weight, pb.bestVolume.reps)) : '-'}</td>
                      <td class="stat-box">${pb.bestWeight?.estimated1RM || '-'}kg</td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
          ` : ''}
        </body>
      </html>
    `;

    const { uri } = await Print.printToFileAsync({ html });
    
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(uri, {
        mimeType: 'application/pdf',
        dialogTitle: 'Share Workout Report',
        UTI: 'com.adobe.pdf',
      });
    }
  } catch (err) {
    console.error('PDF Generation Failed:', err);
  }
};
