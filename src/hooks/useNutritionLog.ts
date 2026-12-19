import { useState, useEffect, useRef, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../utils/supabase';
import { getCachedUserId } from '../utils/backgroundSync';
import { createAbort } from '../theme';
import { getLocalDate } from '../utils/time';
import { MacroTotals, addNutritionTotals } from '../utils/nutritionCalculator';
import {
  LoggedMealEntry,
  addMealEntryRecord,
  deleteMealEntryRecord,
  hasRecentLocalNutritionMutation,
  loadMealEntriesForDate,
  markLocalNutritionMutation,
  subscribeMealEntriesChanged,
} from '../utils/mealEntriesStorage';

export interface NutritionLogState {
  protein: number;
  calories: number;
  carbs: number;
  fat: number;
  wheyTaken: boolean;
  eggsCount: number;
}

export interface MealLogEntryMeta {
  itemsSummary: string;
  wheyTaken?: boolean;
  eggsDelta?: number;
}

export const useNutritionLog = (
  initialData: any,
  onUpdateLocalLog: (date: string, log: any) => void
) => {
  const todayStrDate = getLocalDate(new Date());

  const [logState, setLogState] = useState<NutritionLogState>({
    protein: initialData.protein || 0,
    calories: initialData.calories || 0,
    carbs: initialData.carbs || 0,
    fat: initialData.fat || 0,
    wheyTaken: !!initialData.whey_taken,
    eggsCount: initialData.eggs_count || 0,
  });

  const [todayMeals, setTodayMeals] = useState<LoggedMealEntry[]>([]);
  const [loading, setLoading] = useState(
    !initialData.protein && !initialData.calories && !initialData.carbs && !initialData.fat
  );
  const [isHydrated, setIsHydrated] = useState(false);
  const [dateStr, setDateStr] = useState(todayStrDate);

  const versionRef = useRef<number>(0);
  const pendingVersionRef = useRef<number>(0);
  const isMountedRef = useRef<boolean>(true);
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);
  const logStateRef = useRef<NutritionLogState>(logState);
  logStateRef.current = logState;
  const todayMealsRef = useRef<LoggedMealEntry[]>(todayMeals);
  todayMealsRef.current = todayMeals;

  const syncToSupabase = useCallback(
    async (date: string, stateToSync: NutritionLogState) => {
      const uid = await getCachedUserId();
      if (!uid) return { synced: false, offline: true };

      const fullPayload = {
        user_id: uid,
        date,
        protein: Math.round(stateToSync.protein),
        calories: Math.round(stateToSync.calories),
        carbs: Math.round(stateToSync.carbs * 10) / 10,
        fat: Math.round(stateToSync.fat * 10) / 10,
        whey_taken: stateToSync.wheyTaken,
        eggs_count: stateToSync.eggsCount,
      };

      const { error: upsertErr } = await supabase
        .from('nutrition_logs')
        .upsert(fullPayload, { onConflict: 'user_id,date' });

      if (upsertErr) {
        if (
          upsertErr.code === 'PGRST204' ||
          upsertErr.message?.includes('carbs') ||
          upsertErr.message?.includes('fat')
        ) {
          const { error: fallbackErr } = await supabase
            .from('nutrition_logs')
            .upsert(
              {
                user_id: uid,
                date,
                protein: Math.round(stateToSync.protein),
                calories: Math.round(stateToSync.calories),
                whey_taken: stateToSync.wheyTaken,
                eggs_count: stateToSync.eggsCount,
              },
              { onConflict: 'user_id,date' }
            );
          if (fallbackErr) throw fallbackErr;
        } else {
          throw upsertErr;
        }
      }

      return { synced: true, offline: false };
    },
    []
  );

  const fetchLog = async (date: string, _abort: any = null) => {
    try {
      if (initialData && (initialData.protein || initialData.calories || initialData.carbs || initialData.fat)) {
        setLogState({
          protein: initialData.protein || 0,
          calories: initialData.calories || 0,
          carbs: initialData.carbs || 0,
          fat: initialData.fat || 0,
          wheyTaken: !!initialData.whey_taken,
          eggsCount: initialData.eggs_count || 0,
        });
        setLoading(false);
      }

      const entries = await loadMealEntriesForDate(date);
      if (isMountedRef.current) setTodayMeals(entries);

      const { data: userAuth } = await supabase.auth.getUser();
      if (!userAuth.user) return;
      const { data, error } = await supabase
        .from('nutrition_logs')
        .select('*')
        .eq('user_id', userAuth.user.id)
        .eq('date', date)
        .maybeSingle();
      if (error) throw error;
      if (data && isMountedRef.current) {
        if (hasRecentLocalNutritionMutation(date)) {
          return;
        }
        const merged: NutritionLogState = {
          protein: data.protein || 0,
          calories: data.calories || 0,
          carbs: data.carbs ?? initialData?.carbs ?? 0,
          fat: data.fat ?? initialData?.fat ?? 0,
          wheyTaken: !!data.whey_taken,
          eggsCount: data.eggs_count || 0,
        };
        setLogState(merged);
        onUpdateLocalLog?.(date, {
          protein: merged.protein,
          calories: merged.calories,
          carbs: merged.carbs,
          fat: merged.fat,
          whey_taken: merged.wheyTaken,
          eggs_count: merged.eggsCount,
        });
      }
    } catch (err) {
      console.warn('Fetch missing:', err);
    } finally {
      if (isMountedRef.current) setLoading(false);
    }
  };

  useEffect(() => {
    isMountedRef.current = true;
    const abort = createAbort();

    const hydrate = async () => {
      const localDate = getLocalDate(new Date());
      setDateStr(localDate);
      try {
        await Promise.race([
          (async () => {
            const v = await AsyncStorage.getItem('nutrition_version');
            versionRef.current = Number(v) || 0;
            pendingVersionRef.current = versionRef.current;
            await fetchLog(localDate, abort);
          })(),
          new Promise((res) => setTimeout(res, 1500)),
        ]);
      } catch (e) {
        console.warn('Hydration failed:', e);
      } finally {
        if (isMountedRef.current) setIsHydrated(true);
      }
    };

    hydrate();
    return () => {
      isMountedRef.current = false;
      abort?.abort();
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Keep hook state synchronized when nutritionLogs changes externally (e.g. Voice Assistant or cloud sync)
  useEffect(() => {
    const extProtein = initialData?.protein || 0;
    const extCalories = initialData?.calories || 0;
    const extCarbs = initialData?.carbs || 0;
    const extFat = initialData?.fat || 0;
    const extWhey = !!initialData?.whey_taken;
    const extEggs = initialData?.eggs_count || 0;
    const cur = logStateRef.current;

    if (
      extProtein !== cur.protein ||
      extCalories !== cur.calories ||
      extCarbs !== cur.carbs ||
      extFat !== cur.fat ||
      extWhey !== cur.wheyTaken ||
      extEggs !== cur.eggsCount
    ) {
      setLogState({
        protein: extProtein,
        calories: extCalories,
        carbs: extCarbs,
        fat: extFat,
        wheyTaken: extWhey,
        eggsCount: extEggs,
      });
      setLoading(false);
    }
  }, [
    initialData?.protein,
    initialData?.calories,
    initialData?.carbs,
    initialData?.fat,
    initialData?.whey_taken,
    initialData?.eggs_count,
  ]);

  // Reload today's logged meal entries when changed from outside this hook (e.g. Voice logging)
  useEffect(() => {
    const unsub = subscribeMealEntriesChanged((changedDate) => {
      if (changedDate !== dateStr || !isMountedRef.current) return;
      loadMealEntriesForDate(dateStr)
        .then((entries) => {
          if (isMountedRef.current) setTodayMeals(entries);
        })
        .catch(() => {});
    });
    return unsub;
  }, [dateStr]);

  const saveLogOptimistic = (newState: NutritionLogState) => {
    markLocalNutritionMutation(dateStr);
    setLogState(newState);
    if (onUpdateLocalLog) {
      onUpdateLocalLog(dateStr, {
        protein: newState.protein,
        calories: newState.calories,
        carbs: newState.carbs,
        fat: newState.fat,
        whey_taken: newState.wheyTaken,
        eggs_count: newState.eggsCount,
      });
    }
    const nextVersion = versionRef.current + 1;
    versionRef.current = nextVersion;
    pendingVersionRef.current = nextVersion;
    if (timeoutRef.current) clearTimeout(timeoutRef.current);

    timeoutRef.current = setTimeout(async () => {
      if (!isMountedRef.current || pendingVersionRef.current !== nextVersion) return;
      try {
        await syncToSupabase(dateStr, newState);
        await AsyncStorage.setItem('nutrition_version', String(nextVersion));
      } catch (err) {
        console.warn('Sync failed:', err);
      } finally {
        timeoutRef.current = null;
      }
    }, 600);
  };

  const addMealToToday = useCallback(
    async (
      addition: MacroTotals,
      meta?: MealLogEntryMeta
    ): Promise<{ ok: boolean; synced: boolean; error?: string }> => {
      markLocalNutritionMutation(dateStr);
      const prev = logStateRef.current;
      const summed = addNutritionTotals(
        {
          calories: prev.calories,
          protein: prev.protein,
          carbs: prev.carbs,
          fat: prev.fat,
        },
        addition
      );

      const nextState: NutritionLogState = {
        calories: summed.calories,
        protein: summed.protein,
        carbs: summed.carbs,
        fat: summed.fat,
        wheyTaken: prev.wheyTaken || !!meta?.wheyTaken,
        eggsCount: prev.eggsCount + (meta?.eggsDelta || 0),
      };

      setLogState(nextState);
      if (onUpdateLocalLog) {
        onUpdateLocalLog(dateStr, {
          protein: nextState.protein,
          calories: nextState.calories,
          carbs: nextState.carbs,
          fat: nextState.fat,
          whey_taken: nextState.wheyTaken,
          eggs_count: nextState.eggsCount,
        });
      }

      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }

      const { entries } = await addMealEntryRecord(
        dateStr,
        addition,
        meta?.itemsSummary || 'Logged meal',
        meta?.eggsDelta || 0
      );
      if (isMountedRef.current) setTodayMeals(entries);

      try {
        const res = await syncToSupabase(dateStr, nextState);
        return { ok: true, synced: res.synced };
      } catch (err: any) {
        return {
          ok: true,
          synced: false,
          error: err?.message || 'Saved locally; cloud sync pending',
        };
      }
    },
    [dateStr, onUpdateLocalLog, syncToSupabase]
  );

  const removeMealEntry = useCallback(
    async (entry: LoggedMealEntry) => {
      markLocalNutritionMutation(dateStr);
      const prev = logStateRef.current;
      const nextState: NutritionLogState = {
        calories: Math.max(0, Math.round(prev.calories - entry.calories)),
        protein: Math.max(0, Math.round((prev.protein - entry.protein) * 10) / 10),
        carbs: Math.max(0, Math.round((prev.carbs - entry.carbs) * 10) / 10),
        fat: Math.max(0, Math.round((prev.fat - entry.fat) * 10) / 10),
        wheyTaken: prev.wheyTaken,
        eggsCount: Math.max(0, prev.eggsCount - (entry.eggsDelta || 0)),
      };

      setLogState(nextState);
      if (onUpdateLocalLog) {
        onUpdateLocalLog(dateStr, {
          protein: nextState.protein,
          calories: nextState.calories,
          carbs: nextState.carbs,
          fat: nextState.fat,
          whey_taken: nextState.wheyTaken,
          eggs_count: nextState.eggsCount,
        });
      }

      const nextList = await deleteMealEntryRecord(dateStr, entry.id, todayMealsRef.current);
      if (isMountedRef.current) setTodayMeals(nextList);
      await syncToSupabase(dateStr, nextState).catch(() => {});
    },
    [dateStr, onUpdateLocalLog, syncToSupabase]
  );

  return {
    logState,
    setLogState,
    todayMeals,
    loading,
    isHydrated,
    saveLogOptimistic,
    addMealToToday,
    removeMealEntry,
  };
};
