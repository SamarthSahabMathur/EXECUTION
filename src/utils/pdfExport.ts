import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { AppState, volume, EXERCISES } from './storage';

/**
 * generateWorkoutReport
 * Creates a deterministic, deep-snapshotted PDF report of the 7-day workout history.
 */
export const generateWorkoutReport = async (state: AppState) => {
  try {
    // 1. FREEZE SNAPSHOT (Prevents mid-render mutation corruption)
    const historySnapshot = JSON.parse(JSON.stringify(state.history));
    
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
            body { font-family: sans-serif; padding: 20px; background: #fff; color: #333; }
            h1 { color: #F39C12; border-bottom: 2px solid #F39C12; padding-bottom: 10px; }
            .day { margin-bottom: 30px; border: 1px solid #eee; padding: 15px; border-radius: 8px; }
            .day-header { font-weight: bold; font-size: 18px; margin-bottom: 10px; color: #000; }
            .exercise { margin-left: 15px; margin-bottom: 15px; }
            .ex-name { font-weight: bold; color: #555; }
            .set { margin-left: 20px; font-size: 14px; color: #777; }
            .pb-section { margin-top: 40px; border-top: 3px double #F39C12; padding-top: 20px; }
            .pb-item { margin-bottom: 8px; }
            .pb-label { font-weight: bold; color: #F39C12; font-size: 12px; }
          </style>
        </head>
        <body>
          <h1>GYM NOTEBOOK: Training Report</h1>
          <p>Generated on ${new Date().toLocaleDateString()}</p>

          ${historySnapshot.map((day: any) => `
            <div class="day">
              <div class="day-header">${new Date(day.date).toDateString()}</div>
              ${day.exercises.map((ex: any) => `
                <div class="exercise">
                  <div class="ex-name">${ex.name}</div>
                  ${ex.sets.map((s: any, i: number) => `
                    <div class="set">Set ${i+1}: ${s.weight}kg &times; ${s.reps} ${s.completed ? '[DONE]' : ''}</div>
                  `).join('')}
                </div>
              `).join('')}
            </div>
          `).join('')}

          <div class="pb-section">
            <h2>Personal Bests (Sovereign Records)</h2>
            ${pbEntries.map(([id, pb]: [string, any]) => {
              const name = EXERCISES.find(e => e.id === id)?.name || id.replace(/_/g, ' ');
              return `
                <div class="pb-item">
                  <div class="ex-name" style="text-transform: capitalize;">${name}</div>
                  <div class="set">
                    ${pb.bestWeight ? `<span><span class="pb-label">Weight:</span> ${pb.bestWeight.weight}kg × ${pb.bestWeight.reps}</span>` : ''}
                    ${pb.bestVolume ? `<span> | <span class="pb-label">Volume:</span> ${volume(pb.bestVolume.weight, pb.bestVolume.reps)}</span>` : ''}
                  </div>
                </div>
              `;
            }).join('')}
          </div>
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
