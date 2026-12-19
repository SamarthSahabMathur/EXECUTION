import React, { useState, useMemo } from 'react';
import {
  StyleSheet,
  View,
  TouchableOpacity,
  Platform,
  ActivityIndicator,
  ScrollView,
} from 'react-native';
import { Colors, Shadows } from '../theme';
import AppleText from './ui/AppleText';
import {
  ChefHat,
  CalendarDays,
  FlaskConical,
  Flame,
  Egg,
  Leaf,
  Utensils,
  Soup,
  Trash2,
} from 'lucide-react-native';
import { getLocalDate } from '../utils/time';
import { useNutritionLog } from '../hooks/useNutritionLog';
import { useBottomNavHeight } from './ui/BottomNav';
import { GoalsStatus, UserGoals, getMissingProfileFields } from '../utils/nutrition';
import { WEIGHT_CALIBRATION_DISCLAIMER } from '../utils/safety';
import { confirmAlert } from '../utils/alerts';
import QuickInputModal from './ui/QuickInputModal';
import * as Haptics from 'expo-haptics';
import {
  MacroRow,
  MacroMiniPill,
  QuickCard,
  TrendCard,
} from './nutrition/NutritionComponents';
import { NutritionCalculator } from './nutrition/NutritionCalculator';

export const NutritionScreen = ({
  goals,
  goalsStatus: _goalsStatus,
  onSetupProfile: _onSetupProfile,
  onRetry: _onRetry,
  isUpdating: _isUpdating,
  localLogs = {},
  onUpdateLocalLog,
  onShowRecipe,
  onShowHistory,
}: {
  goals?: UserGoals;
  goalsStatus: GoalsStatus;
  onSetupProfile: () => void;
  onRetry: () => void;
  isUpdating?: boolean;
  localLogs: Record<string, any>;
  onUpdateLocalLog: (date: string, log: any) => void;
  onShowRecipe: () => void;
  onShowHistory: () => void;
}) => {
  const todayStrDate = getLocalDate(new Date());
  const initialData = localLogs[todayStrDate] || {};

  const {
    logState,
    setLogState,
    todayMeals,
    loading,
    saveLogOptimistic,
    addMealToToday,
    removeMealEntry,
  } = useNutritionLog(initialData, onUpdateLocalLog);

  const [activeInput, setActiveInput] = useState<{
    key: string;
    title: string;
    initial: number;
    suffix: string;
  } | null>(null);
  const [showMoreQuickAdds, setShowMoreQuickAdds] = useState(false);
  const [showTargetInfo, setShowTargetInfo] = useState(false);
  const safeNavHeight = useBottomNavHeight() || 80;

  const { avgProtein, avgCals } = useMemo(() => {
    const sortedKeys = Object.keys(localLogs).sort();
    const last7Keys = sortedKeys.slice(-7);
    const count = Math.max(1, last7Keys.length);
    return {
      avgProtein: Math.round(
        last7Keys.reduce((acc, k) => acc + (localLogs[k]?.protein || 0), 0) / count
      ),
      avgCals: Math.round(
        last7Keys.reduce((acc, k) => acc + (localLogs[k]?.calories || 0), 0) / count
      ),
    };
  }, [localLogs]);

  const missingFields = useMemo(() => getMissingProfileFields(goals), [goals]);
  const hasRealGoals = !!goals && goals.target_calories > 0 && goals.target_protein > 0;
  const targetProtein = goals?.target_protein || 0;
  const targetCalories = goals?.target_calories || 0;
  const targetFat =
    goals?.target_fat || (targetCalories > 0 ? Math.max(40, Math.round((targetCalories * 0.25) / 9)) : 0);
  const targetCarbs =
    goals?.target_carbs ||
    (targetCalories > 0 ? Math.max(50, Math.round((targetCalories - targetProtein * 4 - targetFat * 9) / 4)) : 0);

  const remainingCalories = hasRealGoals ? Math.round(targetCalories - logState.calories) : 0;
  const remainingProtein = hasRealGoals ? Math.round((targetProtein - logState.protein) * 10) / 10 : 0;

  const handleInputSubmit = (val: number | string) => {
    if (!activeInput) return;
    const num = Math.round(
      typeof val === 'number' ? val : parseFloat(val as string) || 0
    );
    const newState = { ...logState };
    if (activeInput.key === 'protein') newState.protein = num;
    else if (activeInput.key === 'calories') newState.calories = num;
    else if (activeInput.key === 'eggs') newState.eggsCount = num;

    setLogState(newState);
    saveLogOptimistic(newState);
    setActiveInput(null);
  };

  if (loading && !logState.protein && !logState.calories) {
    return (
      <View style={n.center}>
        <ActivityIndicator color={Colors.primary} />
      </View>
    );
  }

  return (
    <>
      <ScrollView
        style={n.screen}
        contentContainerStyle={{ paddingBottom: safeNavHeight + 32 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* ── HEADER ── */}
        <View style={n.header}>
          <AppleText style={n.titleTxt}>Today's Fuel</AppleText>
          <View style={n.headerActions}>
            <TouchableOpacity
              style={n.iconBtn}
              onPress={() => {
                if (Platform.OS !== 'web') {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                }
                onShowRecipe();
              }}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <ChefHat size={20} color={Colors.primary} />
            </TouchableOpacity>
            <TouchableOpacity
              style={n.iconBtn}
              onPress={onShowHistory}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <CalendarDays size={20} color={Colors.textSecondary} />
            </TouchableOpacity>
          </View>
        </View>

        {/* ── PROFILE CALIBRATION PROMPT IF MISSING ── */}
        {!hasRealGoals || missingFields.length > 0 ? (
          <TouchableOpacity
            style={n.setupBanner}
            onPress={_onSetupProfile}
            activeOpacity={0.8}
          >
            <View style={{ flex: 1 }}>
              <AppleText style={n.setupTitle}>
                {hasRealGoals ? 'Estimate Notice' : 'Complete Body Profile'}
              </AppleText>
              <AppleText style={n.setupSub}>
                {hasRealGoals
                  ? `Missing ${missingFields.join(', ')} — targets are approximate defaults. Tap to update in Settings.`
                  : 'Set weight, height, age, activity & goal in Settings to calculate your personalized macro targets.'}
              </AppleText>
            </View>
            <AppleText style={n.setupAction}>Setup</AppleText>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            onPress={() => setShowTargetInfo((v) => !v)}
            style={{ marginHorizontal: 20, marginBottom: 8 }}
            activeOpacity={0.75}
          >
            <AppleText style={n.estCaption}>
              Estimated daily targets ·{' '}
              <AppleText style={[n.estCaption, { color: Colors.primary, fontWeight: '600' }]}>
                {showTargetInfo ? 'Hide note ▴' : 'How targets work ▾'}
              </AppleText>
            </AppleText>
            {showTargetInfo ? (
              <AppleText style={[n.estCaption, { marginTop: 4, lineHeight: 15 }]}>
                {WEIGHT_CALIBRATION_DISCLAIMER}
              </AppleText>
            ) : null}
          </TouchableOpacity>
        )}

        {/* ── MACRO DASHBOARD CARD ── */}
        <View style={n.macroCard}>
          <MacroRow
            iconEl={<FlaskConical size={18} color={Colors.primary} />}
            iconBg="rgba(0,122,255,0.09)"
            label="Protein"
            value={logState.protein}
            target={targetProtein}
            unit="g"
            accentColor={Colors.primary}
            remainingLabel={
              hasRealGoals
                ? remainingProtein > 0
                  ? `${remainingProtein}g left`
                  : 'Target reached'
                : 'Set profile target'
            }
            onPress={() =>
              setActiveInput({
                key: 'protein',
                title: 'Log Protein',
                initial: logState.protein,
                suffix: 'g',
              })
            }
          />
          <View style={n.divider} />
          <MacroRow
            iconEl={<Flame size={18} color="#FF9500" />}
            iconBg="rgba(255,149,0,0.09)"
            label="Calories"
            value={logState.calories}
            target={targetCalories}
            unit="kcal"
            accentColor="#FF9500"
            remainingLabel={
              hasRealGoals
                ? remainingCalories >= 0
                  ? `${remainingCalories} kcal left`
                  : `${Math.abs(remainingCalories)} kcal over`
                : 'Set profile target'
            }
            onPress={() =>
              setActiveInput({
                key: 'calories',
                title: 'Log Calories',
                initial: logState.calories,
                suffix: 'kcal',
              })
            }
          />
          <View style={n.divider} />
          <View style={n.miniRow}>
            <MacroMiniPill
              label="Carbohydrates"
              value={`${Math.round(logState.carbs * 10) / 10}g`}
              target={targetCarbs}
              color="#FF9500"
            />
            <MacroMiniPill
              label="Fats"
              value={`${Math.round(logState.fat * 10) / 10}g`}
              target={targetFat}
              color="#AF52DE"
            />
          </View>
        </View>

        {/* ── NUTRITION CALCULATOR (INDIAN FOOD DB + CUSTOM FOODS) ── */}
        {/* ── TODAY'S LOGGED MEALS ── */}
        {todayMeals.length > 0 ? (
          <View style={n.section}>
            <View style={n.sectionHeadRow}>
              <AppleText style={n.sectionTitle}>Today's Logged Meals</AppleText>
            </View>
            <View style={n.mealsCard}>
              {todayMeals.map((meal, idx) => (
                <View
                  key={meal.id}
                  style={[n.mealEntryRow, idx < todayMeals.length - 1 && n.mealEntryBorder]}
                >
                  <View style={{ flex: 1, marginRight: 10 }}>
                    <AppleText style={n.mealSummary} numberOfLines={2}>
                      {meal.itemsSummary}
                    </AppleText>
                    <AppleText style={n.mealMacros}>
                      {meal.calories} kcal · P {meal.protein}g · C {meal.carbs}g · F {meal.fat}g
                    </AppleText>
                  </View>
                  <TouchableOpacity
                    onPress={() =>
                      confirmAlert(
                        'Remove Logged Meal',
                        `Subtract ${meal.calories} kcal & ${meal.protein}g protein from today?`,
                        () => removeMealEntry(meal),
                        'Remove'
                      )
                    }
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  >
                    <Trash2 size={16} color={Colors.error} />
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          </View>
        ) : null}

        {/* ── QUICK ADD ── */}
        <View style={n.section}>
          <View style={n.sectionHeadRow}>
            <AppleText style={n.sectionTitle}>Quick Add</AppleText>
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={() => setShowMoreQuickAdds((v) => !v)}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <AppleText style={n.seeAll}>
                {showMoreQuickAdds ? 'Show less' : 'See all'}
              </AppleText>
            </TouchableOpacity>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={n.quickGrid}
          >
            <QuickCard
              icon={<Egg size={18} color={Colors.primary} />}
              iconBg="rgba(0,122,255,0.08)"
              label="+ Egg"
              sub="6g protein"
              onPress={() => {
                const newState = {
                  ...logState,
                  protein: logState.protein + 6,
                  calories: logState.calories + 72,
                  fat: Math.round((logState.fat + 4.8) * 10) / 10,
                  eggsCount: logState.eggsCount + 1,
                };
                setLogState(newState);
                saveLogOptimistic(newState);
              }}
            />
            <QuickCard
              icon={<FlaskConical size={18} color={Colors.primary} />}
              iconBg="rgba(0,122,255,0.08)"
              label="+ Whey"
              sub="24g protein"
              onPress={() => {
                const newState = {
                  ...logState,
                  protein: logState.protein + 24,
                  calories: logState.calories + 120,
                  carbs: Math.round((logState.carbs + 3) * 10) / 10,
                  fat: Math.round((logState.fat + 1.5) * 10) / 10,
                  wheyTaken: true,
                };
                setLogState(newState);
                saveLogOptimistic(newState);
              }}
            />
            <QuickCard
              icon={<Flame size={18} color="#FF9500" />}
              iconBg="rgba(255,149,0,0.08)"
              label="+ 100 kcal"
              sub="calories"
              onPress={() => {
                const newState = { ...logState, calories: logState.calories + 100 };
                setLogState(newState);
                saveLogOptimistic(newState);
              }}
            />
            <QuickCard
              icon={<Leaf size={18} color="#34C759" />}
              iconBg="rgba(52,199,89,0.08)"
              label="+ 10g"
              sub="protein"
              onPress={() => {
                const newState = { ...logState, protein: logState.protein + 10 };
                setLogState(newState);
                saveLogOptimistic(newState);
              }}
            />
            {showMoreQuickAdds && (
              <>
                <QuickCard
                  icon={<Utensils size={18} color="#AF52DE" />}
                  iconBg="rgba(175,82,222,0.08)"
                  label="+ Bar"
                  sub="20g protein"
                  onPress={() => {
                    const newState = {
                      ...logState,
                      protein: logState.protein + 20,
                      calories: logState.calories + 200,
                    };
                    setLogState(newState);
                    saveLogOptimistic(newState);
                  }}
                />
                <QuickCard
                  icon={<Soup size={18} color="#FF2D55" />}
                  iconBg="rgba(255,45,85,0.08)"
                  label="+ PB"
                  sub="8g protein"
                  onPress={() => {
                    const newState = {
                      ...logState,
                      protein: logState.protein + 8,
                      calories: logState.calories + 188,
                      carbs: Math.round((logState.carbs + 6.4) * 10) / 10,
                      fat: Math.round((logState.fat + 16.1) * 10) / 10,
                    };
                    setLogState(newState);
                    saveLogOptimistic(newState);
                  }}
                />
              </>
            )}
          </ScrollView>
        </View>

        <NutritionCalculator onLogTotalToToday={addMealToToday} />

        {/* ── 7-DAY TREND ── */}
        <View style={n.trendRow}>
          <TrendCard label="7-day avg protein" value={`${avgProtein}g`} />
          <TrendCard label="7-day avg cals" value={`${avgCals} kcal`} />
        </View>
      </ScrollView>

      <QuickInputModal
        visible={!!activeInput}
        title={activeInput?.title || ''}
        initialValue={activeInput?.initial || 0}
        suffix={activeInput?.suffix || ''}
        max={activeInput?.key === 'calories' ? 10000 : 1000}
        onClose={() => setActiveInput(null)}
        onSubmit={handleInputSubmit}
      />
    </>
  );
};

const n = StyleSheet.create({ // @allow-raw-styles
  screen: { flex: 1, backgroundColor: '#F2F2F7' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },

  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 16,
  },
  titleTxt: { fontSize: 28, fontWeight: '800', color: '#000' },
  headerActions: { flexDirection: 'row', gap: 10 },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FFF',
    justifyContent: 'center',
    alignItems: 'center',
    ...Platform.select({
      ios: { shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 8, shadowOffset: { width: 0, height: 2 } },
      android: { elevation: 2 },
      default: { boxShadow: '0 2px 8px rgba(0,0,0,0.05)' },
    }),
  },

  macroCard: {
    backgroundColor: '#FFF',
    borderRadius: 20,
    marginHorizontal: 16,
    marginBottom: 20,
    overflow: 'hidden',
    ...Platform.select({
      ios: { shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 12, shadowOffset: { width: 0, height: 3 } },
      android: { elevation: 3 },
      default: { boxShadow: '0 3px 12px rgba(0,0,0,0.05)' },
    }),
  },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: '#F0F0F5', marginHorizontal: 18 },
  miniRow: { flexDirection: 'row', gap: 10, paddingHorizontal: 18, paddingVertical: 14 },

  section: { marginBottom: 20 },
  sectionHeadRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    marginBottom: 12,
  },
  sectionTitle: { fontSize: 17, fontWeight: '700', color: '#000' },
  seeAll: { fontSize: 14, color: Colors.primary, fontWeight: '500' },

  quickGrid: {
    flexDirection: 'row',
    paddingHorizontal: 16,
  },

  trendRow: { flexDirection: 'row', gap: 12, marginHorizontal: 16, marginBottom: 20 },

  mealsCard: {
    backgroundColor: '#FFF',
    borderRadius: 20,
    marginHorizontal: 16,
    paddingHorizontal: 16,
    ...Shadows.sm,
  },
  mealEntryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
  },
  mealEntryBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#F0F0F5',
  },
  mealSummary: { fontSize: 13, fontWeight: '600', color: Colors.textPrimary },
  mealMacros: { fontSize: 12, color: Colors.textSecondary, marginTop: 2 },
  setupBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: 'rgba(0,122,255,0.09)',
    borderRadius: 16,
    marginHorizontal: 16,
    marginBottom: 14,
    padding: 14,
  },
  setupTitle: { fontSize: 14, fontWeight: '700', color: Colors.primary },
  setupSub: { fontSize: 12, color: Colors.textSecondary, marginTop: 2, lineHeight: 17 },
  setupAction: { fontSize: 13, fontWeight: '700', color: Colors.primary },
  estCaption: {
    fontSize: 11,
    color: Colors.textSecondary,
    marginHorizontal: 20,
    marginBottom: 8,
  },
});
