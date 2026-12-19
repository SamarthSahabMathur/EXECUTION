import AsyncStorage from '@react-native-async-storage/async-storage';
import { CalculatorEntry, MacroTotals } from './nutritionCalculator';
import { generateUUID } from './storage';
import { getCachedUserId, fireAndForget } from './backgroundSync';
import { supabase } from './supabase';

const MEAL_ENTRIES_KEY = '@execution_meal_entries_v1';
const MEAL_PRESETS_KEY = '@execution_meal_presets_v1';

const mealEntryListeners = new Set<(date: string) => void>();
const localNutritionMutations: Record<string, number> = {};

export function subscribeMealEntriesChanged(listener: (date: string) => void): () => void {
  mealEntryListeners.add(listener);
  return () => {
    mealEntryListeners.delete(listener);
  };
}

function notifyMealEntriesChanged(date: string) {
  mealEntryListeners.forEach((cb) => {
    try {
      cb(date);
    } catch {
      // Ignore subscriber errors
    }
  });
}

export function markLocalNutritionMutation(date: string) {
  localNutritionMutations[date] = Date.now();
}

export function hasRecentLocalNutritionMutation(date: string, windowMs = 20000): boolean {
  const ts = localNutritionMutations[date];
  return typeof ts === 'number' && Date.now() - ts < windowMs;
}

export interface LoggedMealEntry {
  id: string;
  date: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  itemsSummary: string;
  eggsDelta?: number;
  createdAt: number;
}

export interface MealPresetItem {
  foodId: string;
  quantity: number;
}

export interface MealPreset {
  id: string;
  name: string;
  items: MealPresetItem[];
  createdAt: number;
}

export async function loadMealEntriesForDate(date: string): Promise<LoggedMealEntry[]> {
  let localEntries: LoggedMealEntry[] = [];
  try {
    const raw = await AsyncStorage.getItem(`${MEAL_ENTRIES_KEY}:${date}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) localEntries = parsed;
    }
  } catch (e) {
    console.warn('[MealEntries] Local load failed:', e);
  }

  try {
    const uid = await getCachedUserId();
    if (uid) {
      const { data, error } = await supabase
        .from('nutrition_meal_entries')
        .select('*')
        .eq('user_id', uid)
        .eq('date', date)
        .order('created_at', { ascending: false });

      if (!error && Array.isArray(data) && data.length > 0) {
        const merged = [...localEntries];
        for (const row of data) {
          if (!merged.some((m) => m.id === row.id)) {
            merged.push({
              id: row.id,
              date: row.date,
              calories: Number(row.calories) || 0,
              protein: Number(row.protein) || 0,
              carbs: Number(row.carbs) || 0,
              fat: Number(row.fat) || 0,
              itemsSummary: row.items_summary || 'Logged meal',
              createdAt: row.created_at ? new Date(row.created_at).getTime() : Date.now(),
            });
          }
        }
        merged.sort((a, b) => b.createdAt - a.createdAt);
        await AsyncStorage.setItem(`${MEAL_ENTRIES_KEY}:${date}`, JSON.stringify(merged));
        return merged;
      }
    }
  } catch {
    // Offline or table not yet migrated
  }

  return localEntries;
}

export async function addMealEntryRecord(
  date: string,
  totals: MacroTotals,
  itemsSummary: string,
  eggsDelta = 0
): Promise<{ entry: LoggedMealEntry; entries: LoggedMealEntry[] }> {
  const entry: LoggedMealEntry = {
    id: generateUUID(),
    date,
    calories: Math.round(totals.calories),
    protein: Math.round(totals.protein * 10) / 10,
    carbs: Math.round(totals.carbs * 10) / 10,
    fat: Math.round(totals.fat * 10) / 10,
    itemsSummary: itemsSummary || 'Meal log',
    eggsDelta,
    createdAt: Date.now(),
  };

  const current = await loadMealEntriesForDate(date);
  const next = [entry, ...current];
  await AsyncStorage.setItem(`${MEAL_ENTRIES_KEY}:${date}`, JSON.stringify(next));
  markLocalNutritionMutation(date);
  notifyMealEntriesChanged(date);

  fireAndForget(async () => {
    const uid = await getCachedUserId();
    if (!uid) return;
    await supabase.from('nutrition_meal_entries').insert({
      id: entry.id,
      user_id: uid,
      date,
      calories: entry.calories,
      protein: entry.protein,
      carbs: entry.carbs,
      fat: entry.fat,
      items_summary: entry.itemsSummary,
    });
  });

  return { entry, entries: next };
}

export async function deleteMealEntryRecord(
  date: string,
  entryId: string,
  currentList: LoggedMealEntry[]
): Promise<LoggedMealEntry[]> {
  const next = currentList.filter((e) => e.id !== entryId);
  await AsyncStorage.setItem(`${MEAL_ENTRIES_KEY}:${date}`, JSON.stringify(next));
  markLocalNutritionMutation(date);
  notifyMealEntriesChanged(date);

  fireAndForget(async () => {
    const uid = await getCachedUserId();
    if (!uid) return;
    await supabase
      .from('nutrition_meal_entries')
      .delete()
      .eq('id', entryId)
      .eq('user_id', uid);
  });

  return next;
}

export async function loadMealPresets(): Promise<MealPreset[]> {
  try {
    const raw = await AsyncStorage.getItem(MEAL_PRESETS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function saveMealPreset(
  name: string,
  entries: CalculatorEntry[],
  existing: MealPreset[]
): Promise<{ presets: MealPreset[]; error?: string }> {
  const trimmed = name.trim();
  if (!trimmed) return { presets: existing, error: 'Preset name is required.' };
  const validItems = entries
    .filter((e) => e.quantity > 0)
    .map((e) => ({ foodId: e.food.id, quantity: e.quantity }));
  if (validItems.length === 0) {
    return { presets: existing, error: 'Add at least one food first.' };
  }

  const preset: MealPreset = {
    id: generateUUID(),
    name: trimmed,
    items: validItems,
    createdAt: Date.now(),
  };

  const next = [preset, ...existing.filter((p) => p.name.toLowerCase() !== trimmed.toLowerCase())];
  await AsyncStorage.setItem(MEAL_PRESETS_KEY, JSON.stringify(next));
  return { presets: next };
}

export async function deleteMealPreset(
  id: string,
  existing: MealPreset[]
): Promise<MealPreset[]> {
  const next = existing.filter((p) => p.id !== id);
  await AsyncStorage.setItem(MEAL_PRESETS_KEY, JSON.stringify(next));
  return next;
}
