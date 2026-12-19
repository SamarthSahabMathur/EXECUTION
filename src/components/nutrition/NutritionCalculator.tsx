import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  View,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Platform,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import AppleText from '../ui/AppleText';
import AppleButton from '../ui/AppleButton';
import { Colors, Shadows } from '../../theme';
import {
  CalculatorEntry,
  CustomFoodInput,
  FOOD_CATEGORIES,
  FoodCategory,
  FoodItem,
  INDIAN_FOODS_DB,
  MacroTotals,
  calculateFoodMacros,
  calculateMealTotals,
  filterFoods,
  getDefaultQuantityForFood,
  getQuantityStepForFood,
} from '../../utils/nutritionCalculator';
import {
  deleteCustomFood,
  loadCustomFoods,
  saveCustomFood,
} from '../../utils/customFoodsStorage';
import {
  MealPreset,
  deleteMealPreset,
  loadMealPresets,
  saveMealPreset,
} from '../../utils/mealEntriesStorage';
import { CustomFoodModal } from './CustomFoodModal';
import { confirmAlert } from '../../utils/alerts';
import { NUTRITION_TRANSPARENCY_DISCLAIMER } from '../../utils/safety';
import {
  Search,
  Plus,
  Minus,
  Trash2,
  X,
  CheckCircle2,
  Pencil,
  Calculator,
  Bookmark,
} from 'lucide-react-native';
import { MealLogEntryMeta } from '../../hooks/useNutritionLog';

interface Props {
  onLogTotalToToday: (
    totals: MacroTotals,
    meta?: MealLogEntryMeta
  ) => Promise<{ ok: boolean; synced: boolean; error?: string }>;
}

const PREP_BADGE_COLORS: Record<string, { bg: string; text: string }> = {
  raw: { bg: 'rgba(255,149,0,0.12)', text: '#D97706' },
  cooked: { bg: 'rgba(52,199,89,0.12)', text: '#248A3D' },
  dry: { bg: 'rgba(88,86,214,0.12)', text: '#5856D6' },
  ready: { bg: 'rgba(0,122,255,0.08)', text: Colors.primary },
};

export const NutritionCalculator: React.FC<Props> = ({ onLogTotalToToday }) => {
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<FoodCategory | 'All'>('All');
  const [showCategories, setShowCategories] = useState(false);
  const [customFoods, setCustomFoods] = useState<FoodItem[]>([]);
  const [mealPresets, setMealPresets] = useState<MealPreset[]>([]);
  const [entries, setEntries] = useState<CalculatorEntry[]>([]);
  const [qtyDrafts, setQtyDrafts] = useState<Record<string, string>>({});
  const [presetNameInput, setPresetNameInput] = useState('');
  const [showSavePreset, setShowSavePreset] = useState(false);

  const [customModalVisible, setCustomModalVisible] = useState(false);
  const [editingCustomFood, setEditingCustomFood] = useState<FoodItem | null>(null);

  const [isLogging, setIsLogging] = useState(false);
  const [showFullNotice, setShowFullNotice] = useState(false);
  const loggingLockRef = useRef(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([loadCustomFoods(), loadMealPresets()]).then(([foods, presets]) => {
      if (active) {
        setCustomFoods(foods);
        setMealPresets(presets);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const allFoods = useMemo(() => [...customFoods, ...INDIAN_FOODS_DB], [customFoods]);

  const visibleFoods = useMemo(() => {
    if (!search.trim() && selectedCategory === 'All') return [];
    return filterFoods(allFoods, search, selectedCategory);
  }, [allFoods, search, selectedCategory]);

  const totals = useMemo(() => calculateMealTotals(entries), [entries]);

  const handleAddFood = useCallback((food: FoodItem) => {
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    }
    setFeedback(null);
    const stepQty = getDefaultQuantityForFood(food);
    setEntries((prev) => {
      const idx = prev.findIndex((e) => e.food.id === food.id);
      if (idx >= 0) {
        const nextVal = Math.round((prev[idx].quantity + stepQty) * 10) / 10;
        setQtyDrafts((d) => ({ ...d, [food.id]: String(nextVal) }));
        return prev.map((e, i) => (i === idx ? { ...e, quantity: nextVal } : e));
      }
      setQtyDrafts((d) => ({ ...d, [food.id]: String(stepQty) }));
      return [...prev, { food, quantity: stepQty }];
    });
  }, []);

  const handleAdjustQuantity = useCallback((foodId: string, delta: number) => {
    setFeedback(null);
    setEntries((prev) =>
      prev.map((e) => {
        if (e.food.id !== foodId) return e;
        const next = Math.max(0, Math.round((e.quantity + delta) * 10) / 10);
        setQtyDrafts((d) => ({ ...d, [foodId]: next === 0 ? '' : String(next) }));
        return { ...e, quantity: next };
      })
    );
  }, []);

  const handleSetQuantityText = useCallback((foodId: string, text: string) => {
    setFeedback(null);
    const cleaned = text.replace(/[^\d.]/g, '');
    setQtyDrafts((d) => ({ ...d, [foodId]: cleaned }));
    const parsed = parseFloat(cleaned);
    setEntries((prev) =>
      prev.map((e) =>
        e.food.id === foodId
          ? { ...e, quantity: Number.isFinite(parsed) && parsed >= 0 ? parsed : 0 }
          : e
      )
    );
  }, []);

  const handleRemoveEntry = useCallback((foodId: string) => {
    setEntries((prev) => prev.filter((e) => e.food.id !== foodId));
    setQtyDrafts((d) => {
      const copy = { ...d };
      delete copy[foodId];
      return copy;
    });
  }, []);

  const handleClear = useCallback(() => {
    setEntries([]);
    setQtyDrafts({});
    setShowSavePreset(false);
    setPresetNameInput('');
    setFeedback(null);
  }, []);

  const handleLoadPreset = (preset: MealPreset) => {
    const resolved: CalculatorEntry[] = [];
    const drafts: Record<string, string> = {};
    for (const item of preset.items) {
      const food = allFoods.find((f) => f.id === item.foodId);
      if (food) {
        resolved.push({ food, quantity: item.quantity });
        drafts[food.id] = String(item.quantity);
      }
    }
    if (resolved.length > 0) {
      setEntries(resolved);
      setQtyDrafts(drafts);
      setFeedback({ type: 'success', msg: `Loaded preset "${preset.name}".` });
    }
  };

  const handleSaveCurrentPreset = async () => {
    const res = await saveMealPreset(presetNameInput, entries, mealPresets);
    if (res.error) {
      setFeedback({ type: 'error', msg: res.error });
      return;
    }
    setMealPresets(res.presets);
    setPresetNameInput('');
    setShowSavePreset(false);
    setFeedback({ type: 'success', msg: 'Meal preset saved!' });
  };

  const handleDeletePreset = (preset: MealPreset) => {
    confirmAlert('Delete Preset', `Remove preset "${preset.name}"?`, async () => {
      const next = await deleteMealPreset(preset.id, mealPresets);
      setMealPresets(next);
    }, 'Delete');
  };

  const handleSaveCustomFood = async (input: CustomFoodInput) => {
    const res = await saveCustomFood(input, customFoods);
    if (!res.error) {
      setCustomFoods(res.foods);
      if (res.saved) {
        setEntries((prev) =>
          prev.map((e) => (e.food.id === res.saved!.id ? { ...e, food: res.saved! } : e))
        );
      }
    }
    return { error: res.error };
  };

  const handleDeleteCustomFood = (food: FoodItem) => {
    confirmAlert('Delete Custom Food', `Remove "${food.name}"?`, async () => {
      const updated = await deleteCustomFood(food.id, customFoods);
      setCustomFoods(updated);
      setEntries((prev) => prev.filter((e) => e.food.id !== food.id));
    }, 'Delete');
  };

  const handleLogTotal = async () => {
    if (loggingLockRef.current || entries.length === 0 || totals.calories <= 0 && totals.protein <= 0) {
      return;
    }

    loggingLockRef.current = true;
    setIsLogging(true);
    setFeedback(null);

    try {
      const wheyTaken = entries.some(
        (e) => e.quantity > 0 && e.food.name.toLowerCase().includes('whey')
      );
      const eggsDelta = Math.round(
        entries.reduce((sum, e) => {
          if (e.food.id === 'whole_egg' && e.quantity > 0) return sum + e.quantity;
          return sum;
        }, 0)
      );
      const itemsSummary = entries
        .filter((e) => e.quantity > 0)
        .map((e) => `${e.food.name} (${e.quantity}${e.food.servingUnit})`)
        .join(', ');

      const result = await onLogTotalToToday(totals, {
        itemsSummary,
        wheyTaken,
        eggsDelta,
      });

      if (Platform.OS !== 'web') {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      }

      if (result.ok) {
        setFeedback({
          type: 'success',
          msg: result.synced
            ? `Logged +${totals.calories} kcal & +${totals.protein}g protein to today!`
            : `Logged +${totals.calories} kcal & +${totals.protein}g protein locally.`,
        });
        setEntries([]);
      } else {
        setFeedback({ type: 'error', msg: result.error || 'Failed to log meal.' });
      }
    } catch (e: any) {
      setFeedback({ type: 'error', msg: e?.message || 'Could not log meal.' });
    } finally {
      setIsLogging(false);
      loggingLockRef.current = false;
    }
  };

  return (
    <View style={c.wrapper}>
      {/* Section Header */}
      <View style={c.headerRow}>
        <View style={c.titleWrap}>
          <Calculator size={18} color={Colors.primary} />
          <AppleText style={c.sectionTitle}>Nutrition Calculator</AppleText>
        </View>
        <TouchableOpacity
          style={c.customBtn}
          onPress={() => {
            setEditingCustomFood(null);
            setCustomModalVisible(true);
          }}
          activeOpacity={0.7}
        >
          <Plus size={14} color={Colors.primary} />
          <AppleText style={c.customBtnTxt}>Custom Food</AppleText>
        </TouchableOpacity>
      </View>

      {/* Feedback Banner */}
      {feedback ? (
        <View style={[c.feedbackBanner, feedback.type === 'error' && c.feedbackError]}>
          <CheckCircle2
            size={16}
            color={feedback.type === 'error' ? Colors.error : Colors.success}
          />
          <AppleText
            style={[
              c.feedbackTxt,
              feedback.type === 'error' && { color: Colors.error },
            ]}
          >
            {feedback.msg}
          </AppleText>
        </View>
      ) : null}

      {/* Saved Meal Presets */}
      {mealPresets.length > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={c.presetsRow}
        >
          {mealPresets.map((preset) => (
            <View key={preset.id} style={c.presetChip}>
              <TouchableOpacity
                style={c.presetTap}
                onPress={() => handleLoadPreset(preset)}
              >
                <Bookmark size={12} color={Colors.primary} />
                <AppleText style={c.presetTxt}>{preset.name}</AppleText>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => handleDeletePreset(preset)}
                hitSlop={{ top: 8, bottom: 8, left: 6, right: 8 }}
              >
                <X size={12} color={Colors.textSecondary} />
              </TouchableOpacity>
            </View>
          ))}
        </ScrollView>
      ) : null}

      {/* Active Meal Builder */}
      {entries.length > 0 ? <View style={c.card}>
        <View style={c.mealHead}>
          <AppleText style={c.cardTitle}>
            Current Meal ({entries.length} {entries.length === 1 ? 'item' : 'items'})
          </AppleText>
          {entries.length > 0 ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <TouchableOpacity onPress={() => setShowSavePreset((v) => !v)}>
                <AppleText style={c.savePresetLink}>
                  {showSavePreset ? 'Cancel' : '+ Save Preset'}
                </AppleText>
              </TouchableOpacity>
              <TouchableOpacity onPress={handleClear}>
                <AppleText style={c.clearTxt}>Clear</AppleText>
              </TouchableOpacity>
            </View>
          ) : null}
        </View>

        {showSavePreset && entries.length > 0 ? (
          <View style={c.presetInputRow}>
            <TextInput
              style={c.presetInput}
              placeholder="Preset name (e.g. Post-Workout Shake)"
              placeholderTextColor="#8E8E93"
              value={presetNameInput}
              onChangeText={setPresetNameInput}
            />
            <TouchableOpacity style={c.presetSaveBtn} onPress={handleSaveCurrentPreset}>
              <AppleText style={c.presetSaveTxt}>Save</AppleText>
            </TouchableOpacity>
          </View>
        ) : null}

        {(
          <>
            {entries.map((entry, idx) => {
              const itemMacros = calculateFoodMacros(entry.food, entry.quantity);
              const step = getQuantityStepForFood(entry.food);
              return (
                <View
                  key={entry.food.id}
                  style={[c.entryRow, idx < entries.length - 1 && c.entryBorder]}
                >
                  <View style={c.entryTop}>
                    <View style={{ flex: 1, marginRight: 8 }}>
                      <AppleText style={c.entryName} numberOfLines={1}>
                        {entry.food.name}
                      </AppleText>
                      <AppleText style={c.entryMacros}>
                        {itemMacros.calories} kcal · P {itemMacros.protein}g · C {itemMacros.carbs}g · F {itemMacros.fat}g
                      </AppleText>
                    </View>
                    <TouchableOpacity
                      onPress={() => handleRemoveEntry(entry.food.id)}
                      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                    >
                      <Trash2 size={16} color={Colors.error} />
                    </TouchableOpacity>
                  </View>

                  <View style={c.qtyRow}>
                    <TouchableOpacity
                      style={c.stepBtn}
                      onPress={() => handleAdjustQuantity(entry.food.id, -step)}
                    >
                      <Minus size={14} color={Colors.textPrimary} />
                    </TouchableOpacity>
                    <TextInput
                      style={c.qtyInput}
                      keyboardType="decimal-pad"
                      value={qtyDrafts[entry.food.id] ?? (entry.quantity === 0 ? '' : String(entry.quantity))}
                      placeholder="0"
                      onChangeText={(t) => handleSetQuantityText(entry.food.id, t)}
                    />
                    <AppleText style={c.unitLabel}>{entry.food.servingUnit}</AppleText>
                    <TouchableOpacity
                      style={c.stepBtn}
                      onPress={() => handleAdjustQuantity(entry.food.id, step)}
                    >
                      <Plus size={14} color={Colors.textPrimary} />
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })}

            {/* Combined Summary */}
            <View style={c.summaryBox}>
              <View style={c.summaryGrid}>
                <View style={c.summaryCol}>
                  <AppleText style={c.sumVal}>{totals.calories}</AppleText>
                  <AppleText style={c.sumLbl}>kcal</AppleText>
                </View>
                <View style={c.summaryCol}>
                  <AppleText style={[c.sumVal, { color: Colors.primary }]}>{totals.protein}g</AppleText>
                  <AppleText style={c.sumLbl}>Protein</AppleText>
                </View>
                <View style={c.summaryCol}>
                  <AppleText style={[c.sumVal, { color: '#FF9500' }]}>{totals.carbs}g</AppleText>
                  <AppleText style={c.sumLbl}>Carbs</AppleText>
                </View>
                <View style={c.summaryCol}>
                  <AppleText style={[c.sumVal, { color: '#AF52DE' }]}>{totals.fat}g</AppleText>
                  <AppleText style={c.sumLbl}>Fat</AppleText>
                </View>
              </View>

              <AppleButton
                title={isLogging ? 'Logging...' : 'Log Total to Today'}
                onPress={handleLogTotal}
                disabled={isLogging || (totals.calories <= 0 && totals.protein <= 0)}
                style={{ marginTop: 12 }}
              />
            </View>
          </>
        )}
      </View> : null}

      {/* Food Search & Catalog */}
      <View style={c.card}>
        <View style={c.searchBar}>
          <Search size={16} color="#8E8E93" />
          <TextInput
            style={c.searchInput}
            placeholder="Search Indian foods (paneer, dal, rice, eggs...)"
            placeholderTextColor="#8E8E93"
            value={search}
            onChangeText={setSearch}
          />
          {search.length > 0 ? (
            <TouchableOpacity onPress={() => setSearch('')}>
              <X size={16} color="#8E8E93" />
            </TouchableOpacity>
          ) : null}
          <TouchableOpacity
            style={c.categoryToggle}
            onPress={() => setShowCategories((value) => !value)}
            accessibilityRole="button"
            accessibilityLabel={showCategories ? 'Hide food categories' : 'Browse food categories'}
          >
            <AppleText style={c.categoryToggleText}>
              {selectedCategory === 'All' ? 'Categories' : selectedCategory} {showCategories ? '⌃' : '⌄'}
            </AppleText>
          </TouchableOpacity>
        </View>

        {showCategories ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={c.catRow}
          >
            {(['All', ...FOOD_CATEGORIES] as const).map((cat) => {
              const active = selectedCategory === cat;
              return (
                <TouchableOpacity
                  key={cat}
                  style={[c.catPill, active && c.catPillActive]}
                  onPress={() => setSelectedCategory(cat)}
                >
                  <AppleText style={[c.catTxt, active && c.catTxtActive]}>{cat}</AppleText>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        ) : null}

        {(search.trim().length > 0 || selectedCategory !== 'All') ? <TouchableOpacity
          style={c.disclaimerBox}
          onPress={() => setShowFullNotice((v) => !v)}
          activeOpacity={0.75}
        >
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <AppleText style={c.refNote}>
              {showFullNotice ? 'Source & Estimate Notice' : 'IFCT / USDA references · ~EST varies by oil'}
            </AppleText>
            <AppleText style={c.noticeToggle}>
              {showFullNotice ? 'Hide ▴' : 'Read ▾'}
            </AppleText>
          </View>
          {showFullNotice ? (
            <AppleText style={[c.refNote, { marginTop: 4 }]}>
              {NUTRITION_TRANSPARENCY_DISCLAIMER}
            </AppleText>
          ) : null}
        </TouchableOpacity> : null}

        <View style={c.catalogList}>
          {visibleFoods.length === 0 ? (
            <View style={c.emptySearch}>
              <AppleText style={c.emptyHint}>
                {search.trim() || selectedCategory !== 'All'
                  ? 'No matching foods found.'
                  : 'Search for a food or choose a category to browse.'}
              </AppleText>
              {search.trim().length > 0 ? (
                <TouchableOpacity
                  onPress={() => {
                    setEditingCustomFood(null);
                    setCustomModalVisible(true);
                  }}
                  style={{ marginTop: 8 }}
                >
                  <AppleText style={{ color: Colors.primary, fontWeight: '600', fontSize: 13 }}>
                    + Add Custom Food
                  </AppleText>
                </TouchableOpacity>
              ) : null}
            </View>
          ) : (
            visibleFoods.map((food, idx) => {
              const badge = PREP_BADGE_COLORS[food.prepState] || PREP_BADGE_COLORS.ready;
              return (
                <View
                  key={food.id}
                  style={[c.foodRow, idx < visibleFoods.length - 1 && c.entryBorder]}
                >
                  <View style={{ flex: 1, marginRight: 10 }}>
                    <View style={c.foodNameRow}>
                      <AppleText style={c.foodName} numberOfLines={1}>
                        {food.name}
                      </AppleText>
                      {food.prepState !== 'ready' ? (
                        <View style={[c.prepBadge, { backgroundColor: badge.bg }]}>
                          <AppleText style={[c.prepTxt, { color: badge.text }]}>
                            {food.prepState.toUpperCase()}
                          </AppleText>
                        </View>
                      ) : null}
                      {food.isEstimated || food.isEstimatedRecipe ? (
                        <View style={[c.prepBadge, { backgroundColor: 'rgba(142,142,147,0.14)' }]}>
                          <AppleText style={[c.prepTxt, { color: '#636366' }]}>~EST</AppleText>
                        </View>
                      ) : (
                        <View style={[c.prepBadge, { backgroundColor: 'rgba(52,199,89,0.12)' }]}>
                          <AppleText style={[c.prepTxt, { color: '#248A3D' }]}>REF</AppleText>
                        </View>
                      )}
                      {food.isCustom ? (
                        <View style={c.customTag}>
                          <AppleText style={c.customTagTxt}>CUSTOM</AppleText>
                        </View>
                      ) : null}
                    </View>
                    <AppleText style={c.foodMeta}>
                      {food.referenceServing} · {food.calories} kcal · P {food.protein}g · C {food.carbs}g · F {food.fat}g
                    </AppleText>
                    <AppleText style={c.sourceMeta}>
                      {food.source} · {food.preparationMethod} · Updated {food.lastUpdated}
                    </AppleText>
                  </View>

                  <View style={c.foodActions}>
                    <TouchableOpacity
                      style={c.iconAction}
                      onPress={() => {
                        setEditingCustomFood(food);
                        setCustomModalVisible(true);
                      }}
                    >
                      <Pencil size={14} color={Colors.textSecondary} />
                    </TouchableOpacity>
                    {food.isCustom ? (
                      <TouchableOpacity
                        style={c.iconAction}
                        onPress={() => handleDeleteCustomFood(food)}
                      >
                        <Trash2 size={14} color={Colors.error} />
                      </TouchableOpacity>
                    ) : null}
                    <TouchableOpacity
                      style={c.addFoodBtn}
                      onPress={() => handleAddFood(food)}
                      activeOpacity={0.7}
                    >
                      <Plus size={14} color="#FFF" />
                      <AppleText style={c.addFoodTxt}>Add</AppleText>
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })
          )}
        </View>
      </View>

      <CustomFoodModal
        visible={customModalVisible}
        editingFood={editingCustomFood}
        onClose={() => setCustomModalVisible(false)}
        onSave={handleSaveCustomFood}
      />
    </View>
  );
};

const c = StyleSheet.create({ // @allow-raw-styles
  wrapper: { marginBottom: 24 },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    marginBottom: 12,
  },
  titleWrap: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sectionTitle: { fontSize: 17, fontWeight: '700', color: '#000' },
  customBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(0,122,255,0.09)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },
  customBtnTxt: { fontSize: 12, fontWeight: '700', color: Colors.primary },

  feedbackBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 16,
    marginBottom: 12,
    padding: 12,
    borderRadius: 12,
    backgroundColor: 'rgba(52,199,89,0.12)',
  },
  feedbackError: { backgroundColor: 'rgba(255,59,48,0.12)' },
  feedbackTxt: { flex: 1, fontSize: 13, fontWeight: '600', color: '#248A3D' },

  card: {
    backgroundColor: '#FFF',
    borderRadius: 20,
    marginHorizontal: 16,
    marginBottom: 14,
    padding: 16,
    ...Shadows.sm,
  },
  mealHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  cardTitle: { fontSize: 15, fontWeight: '700', color: Colors.textPrimary },
  clearTxt: { fontSize: 13, fontWeight: '600', color: Colors.error },
  savePresetLink: { fontSize: 13, fontWeight: '600', color: Colors.primary },
  presetsRow: { paddingHorizontal: 16, gap: 8, marginBottom: 10 },
  presetChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFF',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 14,
    ...Shadows.sm,
  },
  presetTap: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  presetTxt: { fontSize: 12, fontWeight: '600', color: Colors.textPrimary },
  presetInputRow: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  presetInput: {
    flex: 1,
    height: 38,
    backgroundColor: '#F2F2F7',
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 13,
    color: Colors.textPrimary,
  },
  presetSaveBtn: {
    backgroundColor: Colors.primary,
    paddingHorizontal: 14,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  presetSaveTxt: { color: '#FFF', fontSize: 13, fontWeight: '700' },
  emptyHint: { fontSize: 13, color: Colors.textSecondary, lineHeight: 18 },

  entryRow: { paddingVertical: 12 },
  entryBorder: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#F0F0F5' },
  entryTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  entryName: { fontSize: 14, fontWeight: '700', color: Colors.textPrimary },
  entryMacros: { fontSize: 12, color: Colors.textSecondary, marginTop: 2 },
  qtyRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 },
  stepBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: '#F2F2F7',
    justifyContent: 'center',
    alignItems: 'center',
  },
  qtyInput: {
    width: 64,
    height: 30,
    backgroundColor: '#F2F2F7',
    borderRadius: 8,
    textAlign: 'center',
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textPrimary,
    paddingVertical: 0,
  },
  unitLabel: { fontSize: 12, fontWeight: '600', color: Colors.textSecondary, minWidth: 36 },

  summaryBox: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#E5E5EA',
  },
  summaryGrid: { flexDirection: 'row', justifyContent: 'space-around' },
  summaryCol: { alignItems: 'center' },
  sumVal: { fontSize: 17, fontWeight: '800', color: Colors.textPrimary },
  sumLbl: { fontSize: 11, color: Colors.textSecondary, fontWeight: '600' },

  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F2F2F7',
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 40,
    marginBottom: 10,
  },
  searchInput: { flex: 1, fontSize: 14, color: Colors.textPrimary, paddingVertical: 0 },
  categoryToggle: {
    minHeight: 30,
    justifyContent: 'center',
    paddingHorizontal: 8,
    borderRadius: 10,
    backgroundColor: '#E7E8EE',
  },
  categoryToggleText: { color: Colors.textSecondary, fontSize: 11, fontWeight: '600' },
  catRow: { gap: 8, paddingBottom: 10 },
  catPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
    backgroundColor: '#F2F2F7',
  },
  catPillActive: { backgroundColor: Colors.primary },
  catTxt: { fontSize: 12, fontWeight: '600', color: Colors.textSecondary },
  catTxtActive: { color: '#FFF' },

  catalogList: { marginTop: 4 },
  emptySearch: { alignItems: 'center', paddingVertical: 12 },
  foodRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
  },
  foodNameRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  foodName: { fontSize: 14, fontWeight: '600', color: Colors.textPrimary, flexShrink: 1 },
  prepBadge: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 },
  prepTxt: { fontSize: 10, fontWeight: '700' },
  customTag: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: 'rgba(52,199,89,0.12)',
  },
  customTagTxt: { fontSize: 10, fontWeight: '700', color: '#248A3D' },
  foodMeta: { fontSize: 12, color: Colors.textSecondary, marginTop: 3 },
  sourceMeta: { fontSize: 10, color: '#8E8E93', marginTop: 2 },
  disclaimerBox: {
    backgroundColor: '#F2F2F7',
    borderRadius: 10,
    padding: 10,
    marginBottom: 8,
  },
  refNote: { fontSize: 11, color: Colors.textSecondary, lineHeight: 15 },
  noticeToggle: { fontSize: 11, fontWeight: '700', color: Colors.primary, marginTop: 4 },
  foodActions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  iconAction: { padding: 6 },
  addFoodBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.primary,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
  },
  addFoodTxt: { fontSize: 12, fontWeight: '700', color: '#FFF' },
});
