import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  CustomFoodInput,
  FoodItem,
  buildCustomFoodItem,
  normalizeFoodKey,
  validateCustomFoodInput,
} from './nutritionCalculator';
import { generateUUID } from './storage';
import { getCachedUserId, fireAndForget } from './backgroundSync';
import { supabase } from './supabase';

const CUSTOM_FOODS_KEY = '@execution_custom_foods_v1';

export async function loadCustomFoods(): Promise<FoodItem[]> {
  let localFoods: FoodItem[] = [];
  try {
    const raw = await AsyncStorage.getItem(CUSTOM_FOODS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) localFoods = parsed;
    }
  } catch (e) {
    console.warn('[CustomFoods] Local load failed:', e);
  }

  // Try merging cloud custom foods silently when authenticated
  try {
    const uid = await getCachedUserId();
    if (uid) {
      const { data, error } = await supabase
        .from('custom_foods')
        .select('*')
        .eq('user_id', uid);
      if (!error && Array.isArray(data)) {
        const merged = [...localFoods];
        const existingKeys = new Set(merged.map((f) => normalizeFoodKey(f.name, f.prepState)));
        for (const row of data) {
          const refQty = Number(row.reference_quantity) || 100;
          const prepState = row.prep_state || 'ready';
          const refLabel = `${refQty} ${row.serving_unit}`;
          const item: FoodItem = {
            id: row.id,
            name: row.name,
            category: row.category,
            prepState,
            servingUnit: row.serving_unit,
            referenceQuantity: refQty,
            servingLabel: refLabel,
            calories: Number(row.calories) || 0,
            protein: Number(row.protein) || 0,
            carbs: Number(row.carbs) || 0,
            fat: Number(row.fat) || 0,
            source: 'Custom Label',
            isEstimated: false,
            preparationMethod: prepState,
            referenceServing: refLabel,
            lastUpdated: row.updated_at ? String(row.updated_at).slice(0, 10) : new Date().toISOString().slice(0, 10),
            isCustom: true,
          };
          const key = normalizeFoodKey(item.name, item.prepState);
          const idx = merged.findIndex((f) => f.id === item.id || normalizeFoodKey(f.name, f.prepState) === key);
          if (idx >= 0) {
            merged[idx] = item;
          } else if (!existingKeys.has(key)) {
            merged.push(item);
            existingKeys.add(key);
          }
        }
        await AsyncStorage.setItem(CUSTOM_FOODS_KEY, JSON.stringify(merged));
        return merged;
      }
    }
  } catch {
    // Offline or custom_foods table not migrated yet — return local foods
  }

  return localFoods;
}

export async function saveCustomFood(
  input: CustomFoodInput,
  existingFoods: FoodItem[]
): Promise<{ foods: FoodItem[]; saved?: FoodItem; error?: string }> {
  const validation = validateCustomFoodInput(input);
  if (!validation.valid) {
    return { foods: existingFoods, error: validation.error };
  }

  const prepState = input.prepState ?? 'ready';
  const targetKey = normalizeFoodKey(input.name, prepState);
  const duplicate = existingFoods.find(
    (f) => f.id !== input.id && normalizeFoodKey(f.name, f.prepState) === targetKey
  );

  // Deduplicate cleanly by updating existing matching custom food or rejecting duplicate
  const id = input.id || duplicate?.id || generateUUID();
  const item = buildCustomFoodItem(input, id);

  const nextFoods = existingFoods.some((f) => f.id === id)
    ? existingFoods.map((f) => (f.id === id ? item : f))
    : [item, ...existingFoods];

  await AsyncStorage.setItem(CUSTOM_FOODS_KEY, JSON.stringify(nextFoods));

  fireAndForget(async () => {
    const uid = await getCachedUserId();
    if (!uid) return;
    await supabase.from('custom_foods').upsert({
      id: item.id,
      user_id: uid,
      name: item.name,
      category: item.category,
      prep_state: item.prepState,
      serving_unit: item.servingUnit,
      reference_quantity: item.referenceQuantity,
      calories: item.calories,
      protein: item.protein,
      carbs: item.carbs,
      fat: item.fat,
      updated_at: new Date().toISOString(),
    });
  });

  return { foods: nextFoods, saved: item };
}

export async function deleteCustomFood(
  foodId: string,
  existingFoods: FoodItem[]
): Promise<FoodItem[]> {
  const nextFoods = existingFoods.filter((f) => f.id !== foodId);
  await AsyncStorage.setItem(CUSTOM_FOODS_KEY, JSON.stringify(nextFoods));

  fireAndForget(async () => {
    const uid = await getCachedUserId();
    if (!uid) return;
    await supabase.from('custom_foods').delete().eq('id', foodId).eq('user_id', uid);
  });

  return nextFoods;
}
