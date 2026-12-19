import React, { useState, useMemo } from 'react';
import {
  View,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Dimensions,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import AppleText from './ui/AppleText';
import { Colors, Shadows } from '../theme';
import {
  WorkoutDay,
  resolveId,
  volume,
  getExerciseMeta,
  computeExerciseSessionMetrics,
} from '../utils/storage';
import { analyzeExercisePerformance } from '../utils/performanceIntelligence';
import { ChevronLeft, TrendingUp, Trophy, Dumbbell, Calendar, Flame } from 'lucide-react-native';

interface Props {
  history: WorkoutDay[];
  initialExerciseId?: string;
  onBack: () => void;
}

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const CHART_HEIGHT = 160;

export const ProgressChartScreen: React.FC<Props> = ({
  history = [],
  initialExerciseId,
  onBack,
}) => {
  const insets = useSafeAreaInsets();

  // Extract all unique exercises from history
  const uniqueExercises = useMemo(() => {
    const map = new Map<string, string>(); // canonicalId -> displayName
    history.forEach((day) => {
      day.exercises?.forEach((ex) => {
        const cId = resolveId(ex.name);
        if (!map.has(cId)) {
          map.set(cId, ex.name);
        }
      });
    });
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [history]);

  const [selectedExId, setSelectedExId] = useState<string>(
    initialExerciseId || (uniqueExercises.length > 0 ? uniqueExercises[0].id : '')
  );

  // Extract session history for selected exercise
  const exerciseData = useMemo(() => {
    if (!selectedExId) return { sessions: [], maxWeightEver: 0, bestVolumeEver: 0 };

    const matchingSessions: Array<{
      date: number;
      dateStr: string;
      maxWeight: number;
      bestSetReps: number;
      totalVol: number;
      setsDone: number;
    }> = [];

    let maxWeightEver = 0;
    let bestVolumeEver = 0;

    history.forEach((day) => {
      const match = day.exercises?.find(
        (e) => resolveId(e.name) === selectedExId || e.id === selectedExId
      );

      if (match) {
        const meta = getExerciseMeta(match.name);
        const isDur = meta.trackingType === 'duration';
        const metrics = computeExerciseSessionMetrics(match.sets || [], meta);
        let sessionMax = 0;
        let sessionReps = 0;

        match.sets?.forEach((s) => {
          if (!s.completed || s.type === 'W') return;
          if (isDur) {
            const d = Number(s.duration ?? s.reps) || 0;
            if (d > sessionMax) {
              sessionMax = d;
              sessionReps = d;
            }
          } else if (s.reps > 0) {
            const metricVal = s.weight > 0 ? s.weight : s.reps;
            if (metricVal > sessionMax) {
              sessionMax = metricVal;
              sessionReps = s.reps;
            }
          }
        });

        if (metrics.workingSetsCount > 0) {
          if (sessionMax > maxWeightEver) maxWeightEver = sessionMax;
          const volOrReps = isDur
            ? metrics.totalDurationSec
            : metrics.totalVolume > 0
            ? metrics.totalVolume
            : metrics.totalReps;
          if (volOrReps > bestVolumeEver) bestVolumeEver = volOrReps;

          const d = new Date(day.date);
          const shortDate = d.toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
          });

          matchingSessions.push({
            date: day.date,
            dateStr: shortDate,
            maxWeight: sessionMax,
            bestSetReps: sessionReps,
            totalVol: volOrReps,
            setsDone: metrics.workingSetsCount,
          });
        }
      }
    });

    // Sort chronological for chart
    matchingSessions.sort((a, b) => a.date - b.date);

    return {
      sessions: matchingSessions,
      maxWeightEver,
      bestVolumeEver,
    };
  }, [history, selectedExId]);

  // Chart data (last 10 sessions)
  const chartSessions = useMemo(() => {
    return exerciseData.sessions.slice(-10);
  }, [exerciseData.sessions]);

  // Calculate highest weight in chart for proportional scaling
  const chartMax = useMemo(() => {
    const weights = chartSessions.map((s) => s.maxWeight);
    return Math.max(10, ...weights);
  }, [chartSessions]);

  const perfReport = useMemo(() => {
    const activeName = uniqueExercises.find((e) => e.id === selectedExId)?.name;
    if (!activeName) return null;
    return analyzeExercisePerformance(activeName, history);
  }, [uniqueExercises, selectedExId, history]);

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
        <AppleText style={styles.headerTitle}>Progress & 1RM</AppleText>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(24, insets.bottom + 24) },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Exercise Selector Carousel */}
        {uniqueExercises.length > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.exercisePills}
          >
            {uniqueExercises.map((ex) => {
              const isSelected = ex.id === selectedExId;
              return (
                <TouchableOpacity
                  key={ex.id}
                  onPress={() => setSelectedExId(ex.id)}
                  style={[styles.pill, isSelected && styles.pillSelected]}
                  activeOpacity={0.7}
                >
                  <AppleText
                    style={[styles.pillText, isSelected && styles.pillTextSelected]}
                  >
                    {ex.name}
                  </AppleText>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        ) : null}

        {chartSessions.length > 0 ? (
          <>
            {/* Chart Card */}
            <View style={styles.chartCard}>
              <View style={styles.chartHeader}>
                <TrendingUp size={18} color={Colors.primary} />
                <AppleText style={styles.chartTitle}>Max Weight Progression</AppleText>
              </View>

              <View style={styles.chartArea}>
                {chartSessions.map((s, idx) => {
                  const barHeight = Math.max(16, (s.maxWeight / chartMax) * (CHART_HEIGHT - 38));
                  const isPeak = s.maxWeight === exerciseData.maxWeightEver;
                  return (
                    <View key={idx} style={styles.barCol}>
                      <AppleText style={[styles.barVal, isPeak && styles.peakVal]}>
                        {s.maxWeight}
                      </AppleText>
                      <View style={styles.barTrack}>
                        <View
                          style={[
                            styles.barFill,
                            { height: barHeight },
                            isPeak && styles.peakBarFill,
                          ]}
                        />
                      </View>
                      <AppleText style={styles.barDate} numberOfLines={1}>
                        {s.dateStr}
                      </AppleText>
                    </View>
                  );
                })}
              </View>
            </View>

            {/* Quick Stats Strip */}
            <View style={styles.statsRow}>
              <View style={styles.statBox}>
                <Trophy size={18} color="#FF9500" />
                <AppleText style={styles.statValue}>
                  {exerciseData.maxWeightEver} <AppleText style={styles.statUnit}>kg</AppleText>
                </AppleText>
                <AppleText style={styles.statLabel}>Peak Weight</AppleText>
              </View>

              <View style={styles.statBox}>
                <Flame size={18} color={Colors.primary} />
                <AppleText style={styles.statValue}>
                  {exerciseData.bestVolumeEver >= 1000
                    ? `${(exerciseData.bestVolumeEver / 1000).toFixed(1)}k`
                    : exerciseData.bestVolumeEver}{' '}
                  <AppleText style={styles.statUnit}>kg</AppleText>
                </AppleText>
                <AppleText style={styles.statLabel}>Best Volume</AppleText>
              </View>

              <View style={styles.statBox}>
                <Calendar size={18} color="#34C759" />
                <AppleText style={styles.statValue}>{exerciseData.sessions.length}</AppleText>
                <AppleText style={styles.statLabel}>Sessions</AppleText>
              </View>
            </View>

            {perfReport && (
              <View style={styles.intelCard}>
                <View style={styles.intelHeader}>
                  <AppleText style={styles.intelTitle}>Coach Performance Analysis</AppleText>
                  <View
                    style={[
                      styles.intelBadge,
                      perfReport.trendStatus === 'Improving'
                        ? { backgroundColor: 'rgba(52,199,89,0.12)' }
                        : perfReport.trendStatus === 'Plateaued' || perfReport.trendStatus === 'Regressing'
                        ? { backgroundColor: 'rgba(255,149,0,0.14)' }
                        : { backgroundColor: '#F2F2F7' },
                    ]}
                  >
                    <AppleText style={styles.intelBadgeTxt}>{perfReport.trendStatus}</AppleText>
                  </View>
                </View>
                <AppleText style={styles.intelSummary}>{perfReport.summary}</AppleText>
                <AppleText style={styles.intelHint}>{perfReport.actionHint}</AppleText>
              </View>
            )}

            {/* History Table */}
            <AppleText style={styles.sectionTitle}>SESSION LOGS</AppleText>
            <View style={styles.tableCard}>
              {[...exerciseData.sessions].reverse().map((item, index) => (
                <View
                  key={index}
                  style={[
                    styles.tableRow,
                    index < exerciseData.sessions.length - 1 && styles.tableRowBorder,
                  ]}
                >
                  <View>
                    <AppleText style={styles.tableDate}>{item.dateStr}</AppleText>
                    <AppleText style={styles.tableSub}>
                      {item.setsDone} completed sets
                    </AppleText>
                  </View>
                  <View style={styles.tableRight}>
                    <AppleText style={styles.tableWeight}>
                      Peak {item.maxWeight}kg × {item.bestSetReps}
                    </AppleText>
                    <AppleText style={styles.tableVol}>
                      {Math.round(item.totalVol)} kg vol
                    </AppleText>
                  </View>
                </View>
              ))}
            </View>
          </>
        ) : (
          <View style={styles.emptyState}>
            <Dumbbell size={36} color="#AEAEB2" />
            <AppleText style={styles.emptyTitle}>No progress data yet</AppleText>
            <AppleText style={styles.emptyBody}>
              Complete workouts with this exercise to track your strength curves.
            </AppleText>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
};

export default ProgressChartScreen;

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
  scroll: {
    flex: 1,
  },
  content: {
    padding: 16,
  },
  exercisePills: {
    gap: 8,
    paddingBottom: 14,
  },
  pill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 14,
    backgroundColor: '#FFF',
    ...Shadows.sm,
  },
  pillSelected: {
    backgroundColor: Colors.primary,
  },
  pillText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  pillTextSelected: {
    color: '#FFF',
  },
  chartCard: {
    backgroundColor: '#FFF',
    borderRadius: 20,
    padding: 18,
    marginBottom: 16,
    ...Shadows.sm,
  },
  chartHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 18,
  },
  chartTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  chartArea: {
    height: CHART_HEIGHT,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-around',
    paddingBottom: 6,
  },
  barCol: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-end',
    height: '100%',
    paddingHorizontal: 2,
  },
  barVal: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.textSecondary,
    marginBottom: 4,
  },
  peakVal: {
    color: '#FF9500',
  },
  barTrack: {
    width: '70%',
    maxWidth: 24,
    height: CHART_HEIGHT - 44,
    backgroundColor: '#F2F2F7',
    borderRadius: 6,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  barFill: {
    width: '100%',
    backgroundColor: Colors.primary,
    borderRadius: 6,
  },
  peakBarFill: {
    backgroundColor: '#FF9500',
  },
  barDate: {
    fontSize: 10,
    color: '#AEAEB2',
    marginTop: 6,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 20,
  },
  statBox: {
    flex: 1,
    backgroundColor: '#FFF',
    borderRadius: 16,
    padding: 14,
    alignItems: 'center',
    ...Shadows.sm,
  },
  statValue: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.textPrimary,
    marginTop: 6,
    marginBottom: 2,
  },
  statUnit: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  statLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  sectionTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.textSecondary,
    letterSpacing: 1.1,
    marginBottom: 10,
    marginLeft: 4,
  },
  tableCard: {
    backgroundColor: '#FFF',
    borderRadius: 18,
    paddingHorizontal: 16,
    ...Shadows.sm,
  },
  tableRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
  },
  tableRowBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#F0F0F0',
  },
  tableDate: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  tableSub: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  tableRight: {
    alignItems: 'flex-end',
  },
  tableWeight: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  tableVol: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  emptyState: {
    paddingVertical: 60,
    alignItems: 'center',
    paddingHorizontal: 32,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginTop: 14,
    marginBottom: 6,
  },
  emptyBody: {
    fontSize: 14,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
  },
  intelCard: {
    backgroundColor: '#FFF',
    borderRadius: 18,
    padding: 16,
    marginBottom: 20,
    ...Shadows.sm,
  },
  intelHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    marginBottom: 6,
  },
  intelTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  intelBadge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
  },
  intelBadgeTxt: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  intelSummary: {
    fontSize: 12.5,
    lineHeight: 18,
    color: Colors.textPrimary,
    marginBottom: 4,
  },
  intelHint: {
    fontSize: 12,
    lineHeight: 17,
    color: Colors.textSecondary,
  },
});
