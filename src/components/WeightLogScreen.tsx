import React, { useState, useMemo } from 'react';
import {
  View,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  FlatList,
  Platform,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import AppleText from './ui/AppleText';
import AppleButton from './ui/AppleButton';
import { Colors, Shadows } from '../theme';
import {
  getWeightAnalysis,
  getLocalISODate,
  evaluateWeightCalibration,
  GoalMode,
  UserGoals,
} from '../utils/nutrition';
import { WEIGHT_CALIBRATION_DISCLAIMER } from '../utils/safety';
import { showAlert } from '../utils/alerts';
import { ChevronLeft, Scale, TrendingUp, TrendingDown, Minus, Calendar, Plus } from 'lucide-react-native';

interface Props {
  weightLogs?: Record<string, number>;
  userGoals?: UserGoals;
  nutritionLogs?: Record<string, { calories: number; protein?: number }>;
  onApplyCalibratedCalories?: (nextCal: number) => void;
  onBack: () => void;
  onLogWeight: (date: string, kg: number) => void;
}

export const WeightLogScreen: React.FC<Props> = ({
  weightLogs = {},
  userGoals,
  nutritionLogs,
  onApplyCalibratedCalories,
  onBack,
  onLogWeight,
}) => {
  const insets = useSafeAreaInsets();
  const todayStr = useMemo(() => getLocalISODate(new Date()), []);
  const [weightInput, setWeightInput] = useState<string>(
    weightLogs[todayStr] ? String(weightLogs[todayStr]) : ''
  );
  const [showCalDisclaimer, setShowCalDisclaimer] = useState(false);

  // Sorted list of logged dates (ascending for analysis, descending for UI)
  const { sortedDesc, analysis, latestWeight, calibration } = useMemo(() => {
    const datesAsc = Object.keys(weightLogs).sort();
    const weightsAsc = datesAsc.map((d) => weightLogs[d]).filter(Boolean);
    const weightAnalysis = getWeightAnalysis(weightsAsc);

    const cal = evaluateWeightCalibration({
      weightLogs,
      goal: (userGoals?.goal_type as GoalMode) || 'recomp',
      currentTargetCalories: userGoals?.target_calories || 2200,
      bmr: userGoals?.bmr,
      nutritionLogs,
    });

    const desc = [...datesAsc].reverse().map((date) => ({
      date,
      weight: weightLogs[date],
    }));

    const latest = desc.length > 0 ? desc[0].weight : null;

    return {
      sortedDesc: desc,
      analysis: weightAnalysis,
      latestWeight: latest,
      calibration: cal,
    };
  }, [weightLogs, userGoals, nutritionLogs]);

  const handleSaveWeight = () => {
    const val = parseFloat(weightInput.replace(',', '.'));
    if (isNaN(val) || val <= 20 || val >= 300) {
      showAlert('Invalid Weight', 'Please enter a valid weight in kg (e.g. 74.5).');
      return;
    }

    if (Platform.OS !== 'web') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    }

    onLogWeight(todayStr, Math.round(val * 10) / 10);
  };

  const trendIcon = useMemo(() => {
    if (!analysis.trend) return <Minus size={16} color="#8E8E93" />;
    if (analysis.trend.direction === 'up') {
      return <TrendingUp size={16} color="#FF9500" />;
    }
    if (analysis.trend.direction === 'down') {
      return <TrendingDown size={16} color="#34C759" />;
    }
    return <Minus size={16} color="#8E8E93" />;
  }, [analysis.trend]);

  const trendColor = useMemo(() => {
    if (!analysis.trend) return '#8E8E93';
    return analysis.trend.direction === 'down' ? '#34C759' : '#FF9500';
  }, [analysis.trend]);

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={onBack}
          style={styles.backBtn}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        >
          <ChevronLeft size={24} color={Colors.textPrimary} />
        </TouchableOpacity>
        <AppleText style={styles.headerTitle}>Body Weight</AppleText>
        <View style={styles.headerSpacer} />
      </View>

      <FlatList
        data={sortedDesc}
        keyExtractor={(item) => item.date}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.listContent,
          { paddingBottom: Math.max(24, insets.bottom + 20) },
        ]}
        ListHeaderComponent={
          <>
            {/* Overview / Trend Card */}
            <View style={styles.trendCard}>
              <View style={styles.trendHeader}>
                <View style={styles.scaleIconWrap}>
                  <Scale size={20} color={Colors.primary} />
                </View>
                <View>
                  <AppleText style={styles.trendTitle}>Effective Weight</AppleText>
                  <AppleText style={styles.trendSubtitle}>7-Day Smoothed Trend</AppleText>
                </View>
              </View>

              <View style={styles.weightDisplayRow}>
                <AppleText style={styles.weightNumber}>
                  {analysis.avg ?? latestWeight ?? '—'}
                </AppleText>
                <AppleText style={styles.weightUnit}> kg</AppleText>
              </View>

              {analysis.trend ? (
                <View style={styles.trendPill}>
                  {trendIcon}
                  <AppleText style={[styles.trendPillText, { color: trendColor }]}>
                    {analysis.trend.change > 0 ? `+${analysis.trend.change}` : analysis.trend.change} kg this week ({analysis.trend.direction})
                  </AppleText>
                </View>
              ) : (
                <AppleText style={styles.trendHint}>
                  Log 4+ days to unlock trajectory & metabolic trend
                </AppleText>
              )}

              <View style={styles.calBox}>
                <AppleText style={styles.calTitle}>7-Day Metabolic Calibration</AppleText>
                <AppleText style={styles.calMeta}>
                  7-day avg: {calibration.movingAvg7d ?? '—'} kg
                  {calibration.previous7dAvg ? ` · Prior week: ${calibration.previous7dAvg} kg` : ''}
                  {calibration.estimatedWeeklyChangeKg !== null
                    ? ` · Rate: ${calibration.estimatedWeeklyChangeKg > 0 ? '+' : ''}${calibration.estimatedWeeklyChangeKg} kg/wk`
                    : ''}
                </AppleText>
                <AppleText style={styles.calBody}>{calibration.explanation}</AppleText>
                {calibration.suggestedCalories && onApplyCalibratedCalories ? (
                  <AppleButton
                    title={`Apply Optional ${calibration.deltaCalories > 0 ? '+' : ''}${calibration.deltaCalories} kcal → ${calibration.suggestedCalories} kcal`}
                    onPress={() => onApplyCalibratedCalories(calibration.suggestedCalories!)}
                    style={{ marginTop: 10 }}
                  />
                ) : null}
                <TouchableOpacity onPress={() => setShowCalDisclaimer((v) => !v)} style={{ marginTop: 6 }}>
                  <AppleText style={{ fontSize: 11, fontWeight: '600', color: Colors.primary }}>
                    {showCalDisclaimer ? 'Hide calibration note ▴' : 'About calorie estimates ▾'}
                  </AppleText>
                </TouchableOpacity>
                {showCalDisclaimer ? (
                  <AppleText style={styles.calDisclaimer}>{WEIGHT_CALIBRATION_DISCLAIMER}</AppleText>
                ) : null}
              </View>
            </View>

            {/* Log Today Box */}
            <View style={styles.logCard}>
              <View style={styles.logCardHeader}>
                <Calendar size={16} color={Colors.primary} />
                <AppleText style={styles.logCardTitle}>Log Today ({todayStr})</AppleText>
              </View>

              <View style={styles.inputRow}>
                <TextInput
                  style={styles.input}
                  placeholder="e.g. 74.5"
                  placeholderTextColor="#AEAEB2"
                  value={weightInput}
                  onChangeText={setWeightInput}
                  keyboardType="decimal-pad"
                  returnKeyType="done"
                />
                <AppleText style={styles.inputUnit}>kg</AppleText>
                <AppleButton
                  title={weightLogs[todayStr] ? 'Update' : 'Log'}
                  onPress={handleSaveWeight}
                  style={styles.logBtn}
                />
              </View>
            </View>

            <AppleText style={styles.sectionHeader}>LOG HISTORY</AppleText>
          </>
        }
        renderItem={({ item, index }) => {
          const isToday = item.date === todayStr;
          const prevItem = sortedDesc[index + 1];
          const diff = prevItem ? Math.round((item.weight - prevItem.weight) * 10) / 10 : null;

          const dateObj = new Date(item.date + 'T00:00:00');
          const formatted = dateObj.toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            weekday: 'short',
          });

          return (
            <View style={styles.historyRow}>
              <View>
                <AppleText style={styles.historyDate}>{isToday ? 'Today' : formatted}</AppleText>
                <AppleText style={styles.historySub}>{item.date}</AppleText>
              </View>

              <View style={styles.historyRight}>
                <AppleText style={styles.historyWeight}>{item.weight.toFixed(1)} kg</AppleText>
                {diff !== null && diff !== 0 ? (
                  <View style={styles.diffRow}>
                    {diff > 0 ? (
                      <TrendingUp size={12} color="#FF9500" />
                    ) : (
                      <TrendingDown size={12} color="#34C759" />
                    )}
                    <AppleText
                      style={[
                        styles.diffText,
                        { color: diff > 0 ? '#FF9500' : '#34C759' },
                      ]}
                    >
                      {diff > 0 ? `+${diff}` : diff}
                    </AppleText>
                  </View>
                ) : null}
              </View>
            </View>
          );
        }}
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <AppleText style={styles.emptyTitle}>No weight logs yet</AppleText>
            <AppleText style={styles.emptySub}>
              Enter your weight above to start tracking progress.
            </AppleText>
          </View>
        }
      />
    </SafeAreaView>
  );
};

export default WeightLogScreen;

const styles = StyleSheet.create({ // @allow-raw-styles
  container: {
    flex: 1,
    backgroundColor: '#F2F2F7',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#FFF',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E5E5EA',
  },
  backBtn: {
    padding: 4,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  headerSpacer: {
    width: 32,
  },
  listContent: {
    padding: 16,
  },
  trendCard: {
    backgroundColor: '#FFF',
    borderRadius: 20,
    padding: 20,
    marginBottom: 16,
    ...Shadows.sm,
  },
  trendHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 14,
  },
  scaleIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: 'rgba(0,122,255,0.08)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  trendTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  trendSubtitle: {
    fontSize: 12,
    color: Colors.textSecondary,
  },
  weightDisplayRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    marginBottom: 12,
  },
  weightNumber: {
    fontSize: 38,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  weightUnit: {
    fontSize: 18,
    fontWeight: '600',
    color: Colors.textSecondary,
    marginLeft: 4,
  },
  trendPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F2F2F7',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    alignSelf: 'flex-start',
  },
  trendPillText: {
    fontSize: 13,
    fontWeight: '600',
  },
  trendHint: {
    fontSize: 12,
    color: Colors.textSecondary,
    fontStyle: 'italic',
  },
  calBox: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#E5E5EA',
  },
  calTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginBottom: 4,
  },
  calMeta: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.primary,
    marginBottom: 4,
  },
  calBody: {
    fontSize: 12,
    color: Colors.textSecondary,
    lineHeight: 17,
  },
  calDisclaimer: {
    fontSize: 11,
    color: '#8E8E93',
    lineHeight: 15,
    marginTop: 8,
    fontStyle: 'italic',
  },
  logCard: {
    backgroundColor: '#FFF',
    borderRadius: 18,
    padding: 16,
    marginBottom: 20,
    ...Shadows.sm,
  },
  logCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 10,
  },
  logCardTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  input: {
    flex: 1,
    height: 48,
    backgroundColor: '#F2F2F7',
    borderRadius: 12,
    paddingHorizontal: 14,
    fontSize: 18,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  inputUnit: {
    fontSize: 15,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  logBtn: {
    minWidth: 80,
    paddingHorizontal: 16,
    height: 48,
  },
  sectionHeader: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.textSecondary,
    letterSpacing: 1.1,
    marginBottom: 10,
    marginLeft: 4,
  },
  historyRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#FFF',
    padding: 14,
    borderRadius: 14,
    marginBottom: 8,
    ...Shadows.sm,
  },
  historyDate: {
    fontSize: 15,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  historySub: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  historyRight: {
    alignItems: 'flex-end',
  },
  historyWeight: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  diffRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    marginTop: 2,
  },
  diffText: {
    fontSize: 11,
    fontWeight: '600',
  },
  emptyState: {
    paddingVertical: 40,
    alignItems: 'center',
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: Colors.textSecondary,
    marginBottom: 4,
  },
  emptySub: {
    fontSize: 13,
    color: '#AEAEB2',
  },
});
