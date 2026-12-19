import type { AppState } from './storage';
import type { FoodItem } from './nutritionCalculator';

export interface AppBackupPayload {
  schemaVersion: 1;
  app: 'Execution';
  exportedAt: string;
  state: Partial<AppState>;
  customFoods?: FoodItem[];
}

export const buildAppBackupPayload = (params: {
  state: AppState;
  customFoods?: FoodItem[];
  exportedAt?: string;
}): AppBackupPayload => {
  const { syncing: _syncing, pendingWorkoutSync: _pending, ...cleanState } = params.state as any;
  return {
    schemaVersion: 1,
    app: 'Execution',
    exportedAt: params.exportedAt ?? new Date().toISOString(),
    state: cleanState,
    ...(params.customFoods && params.customFoods.length > 0
      ? { customFoods: params.customFoods }
      : {}),
  };
};

export const serializeAppBackup = (params: {
  state: AppState;
  customFoods?: FoodItem[];
}): string => JSON.stringify(buildAppBackupPayload(params), null, 2);

export type BackupParseResult =
  | { valid: true; payload: AppBackupPayload }
  | { valid: false; error: string };

/**
 * Validates pasted or uploaded JSON backup data before overwriting local storage.
 */
export const parseAndValidateBackup = (rawText: string): BackupParseResult => {
  const trimmed = (rawText || '').trim();
  if (!trimmed) {
    return { valid: false, error: 'Backup JSON is empty.' };
  }

  let parsed: any;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return { valid: false, error: 'Invalid JSON syntax. Make sure the full backup text was copied.' };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { valid: false, error: 'Backup must be a JSON object.' };
  }

  // Allow either wrapped { schemaVersion, state } or raw exported AppState
  const candidateState = parsed.state && typeof parsed.state === 'object' ? parsed.state : parsed;

  if (!candidateState || typeof candidateState !== 'object') {
    return { valid: false, error: 'Missing workout/profile state object in backup.' };
  }

  if (candidateState.history !== undefined && !Array.isArray(candidateState.history)) {
    return { valid: false, error: 'Invalid backup: history must be an array.' };
  }
  if (candidateState.routines !== undefined && !Array.isArray(candidateState.routines)) {
    return { valid: false, error: 'Invalid backup: routines must be an array.' };
  }
  if (
    candidateState.nutritionLogs !== undefined &&
    (typeof candidateState.nutritionLogs !== 'object' || Array.isArray(candidateState.nutritionLogs))
  ) {
    return { valid: false, error: 'Invalid backup: nutritionLogs must be a date map.' };
  }
  if (
    candidateState.weightLogs !== undefined &&
    (typeof candidateState.weightLogs !== 'object' || Array.isArray(candidateState.weightLogs))
  ) {
    return { valid: false, error: 'Invalid backup: weightLogs must be a date map.' };
  }

  const hasKnownKey =
    'history' in candidateState ||
    'routines' in candidateState ||
    'nutritionLogs' in candidateState ||
    'userGoals' in candidateState ||
    'weightLogs' in candidateState ||
    'customReminders' in candidateState;

  if (!hasKnownKey) {
    return { valid: false, error: 'This JSON does not look like an Execution app backup.' };
  }

  return {
    valid: true,
    payload: {
      schemaVersion: 1,
      app: 'Execution',
      exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : new Date().toISOString(),
      state: candidateState,
      customFoods: Array.isArray(parsed.customFoods) ? parsed.customFoods : undefined,
    },
  };
};
