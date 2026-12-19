import React, { useMemo } from 'react';
import {
  View,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Platform,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import AppleText from './ui/AppleText';
import AppleButton from './ui/AppleButton';
import { Colors, Shadows } from '../theme';
import {
  WorkoutDay,
  computeExerciseSessionMetrics,
  getExerciseMeta,
} from '../utils/storage';
import { evaluateSessionPRs, PersonalBestsMap } from '../utils/personalBests';
import { getRoutineMuscleFocus, MUSCLE_DISPLAY_NAMES } from '../utils/muscleRecovery';
import { resolveAverageRir } from '../utils/coach';
import { Trophy, Clock, Dumbbell, Flame, CheckCircle2, Award, Sparkles } from 'lucide-react-native';

interface Props {
  session: WorkoutDay;
  personalBests?: PersonalBestsMap;
  userBodyweightKg?: number;
  onClose: () => void;
  onSave: () => void;
}

export const WorkoutSummaryScreen: React.FC<Props> = ({
  session,
  personalBests = {},
  userBodyweightKg,
  onClose,
  onSave,
}) => {
  const insets = useSafeAreaInsets();

  // Metrics calculation
  const { totalVolume, completedSetsCount, durationStr, prList, muscleFocusLabels, sessionAvgRir } = useMemo(() => {
    let vol = 0;
    let setsCount = 0;

    session.exercises.forEach((ex) => {
      const meta = getExerciseMeta(ex.name);
      const m = computeExerciseSessionMetrics(ex.sets, meta, userBodyweightKg);
      vol += m.totalVolume;
      setsCount += m.workingSetsCount;
    });

    const prs = evaluateSessionPRs(session, personalBests);
    const activeExNames = session.exercises
      .filter((e) => e.sets.some((s) => s.completed))
      .map((e) => e.name);
    const muscleFocusLabels = getRoutineMuscleFocus(activeExNames).map(
      (m) => MUSCLE_DISPLAY_NAMES[m]
    );
    const allWorkingSets = session.exercises.flatMap((e) =>
      e.sets.filter((s) => s.completed && s.type !== 'W')
    );
    const avgRirVal = resolveAverageRir(allWorkingSets);
    const sessionAvgRir = avgRirVal !== undefined ? Math.round(avgRirVal * 10) / 10 : null;

    // Duration formatting
    let dur = '—';
    if (session.startTime) {
      const end = session.endTime || Date.now();
      const mins = Math.max(1, Math.round((end - session.startTime) / 60000));
      if (mins >= 60) {
        const hrs = Math.floor(mins / 60);
        const remMins = mins % 60;
        dur = remMins > 0 ? `${hrs}h ${remMins}m` : `${hrs}h`;
      } else {
        dur = `${mins} min`;
      }
    }

    return {
      totalVolume: Math.round(vol),
      completedSetsCount: setsCount,
      durationStr: dur,
      prList: prs,
      muscleFocusLabels,
      sessionAvgRir,
    };
  }, [session, personalBests, userBodyweightKg]);

  const handleSave = () => {
    if (Platform.OS !== 'web') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    }
    onSave();
  };

  const formattedDate = useMemo(() => {
    return new Date(session.date || Date.now()).toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    });
  }, [session.date]);

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[styles.content, { paddingBottom: Math.max(24, insets.bottom + 16) }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Celebration Header */}
        <View style={styles.heroSection}>
          <View style={styles.trophyWrap}>
            <Trophy size={42} color="#FF9500" strokeWidth={2.2} />
          </View>
          <AppleText style={styles.heroTitle}>Workout Completed!</AppleText>
          <AppleText style={styles.heroSub}>{session.name || 'Workout Session'} · {formattedDate}</AppleText>
        </View>

        {/* 2x2 Stats Grid */}
        <View style={styles.grid}>
          <View style={styles.statCard}>
            <View style={[styles.statIconWrap, { backgroundColor: 'rgba(0,122,255,0.08)' }]}>
              <Flame size={20} color={Colors.primary} />
            </View>
            <AppleText style={styles.statValue}>
              {totalVolume >= 1000 ? `${(totalVolume / 1000).toFixed(1)}k` : totalVolume}
              <AppleText style={styles.statUnit}> kg</AppleText>
            </AppleText>
            <AppleText style={styles.statLabel}>Total Volume</AppleText>
          </View>

          <View style={styles.statCard}>
            <View style={[styles.statIconWrap, { backgroundColor: 'rgba(52,199,89,0.08)' }]}>
              <CheckCircle2 size={20} color="#34C759" />
            </View>
            <AppleText style={styles.statValue}>{completedSetsCount}</AppleText>
            <AppleText style={styles.statLabel}>Sets Completed</AppleText>
          </View>

          <View style={styles.statCard}>
            <View style={[styles.statIconWrap, { backgroundColor: 'rgba(255,149,0,0.08)' }]}>
              <Clock size={20} color="#FF9500" />
            </View>
            <AppleText style={styles.statValue}>{durationStr}</AppleText>
            <AppleText style={styles.statLabel}>Session Duration</AppleText>
          </View>

          <View style={styles.statCard}>
            <View style={[styles.statIconWrap, { backgroundColor: 'rgba(175,82,222,0.08)' }]}>
              <Dumbbell size={20} color="#AF52DE" />
            </View>
            <AppleText style={styles.statValue}>{session.exercises.length}</AppleText>
            <AppleText style={styles.statLabel}>Exercises</AppleText>
          </View>
        </View>

        {/* PRs Section */}
        <View style={styles.prCard}>
          <View style={styles.prHeader}>
            <Award size={20} color="#FF9500" />
            <AppleText style={styles.prTitle}>Personal Bests</AppleText>
          </View>
          {prList.length > 0 ? (
            <View style={styles.prList}>
              {prList.map((pr, idx) => (
                <View key={idx} style={styles.prRow}>
                  <Sparkles size={16} color="#FF9500" />
                  <AppleText style={styles.prExName}>{pr.exerciseName}</AppleText>
                  <View style={styles.prPill}>
                    <AppleText style={styles.prPillText}>{pr.label}</AppleText>
                  </View>
                </View>
              ))}
            </View>
          ) : (
            <AppleText style={styles.prEmptyText}>
              Keep showing up! Consistency builds PRs.
            </AppleText>
          )}
        </View>

        {/* Exercise Breakdown */}
        <View style={styles.breakdownCard}>
          <AppleText style={styles.breakdownTitle}>Exercise Summary</AppleText>
          {(muscleFocusLabels.length > 0 || sessionAvgRir !== null) && (
            <AppleText style={{ fontSize: 12, color: Colors.textSecondary, marginBottom: 10 }}>
              {muscleFocusLabels.length > 0 ? `Primary muscles loaded: ${muscleFocusLabels.join(', ')}` : ''}
              {muscleFocusLabels.length > 0 && sessionAvgRir !== null ? ' · ' : ''}
              {sessionAvgRir !== null ? `Avg effort: ~${sessionAvgRir} RIR` : ''}
            </AppleText>
          )}
          {session.exercises.map((ex, idx) => {
            const meta = getExerciseMeta(ex.name);
            const completedSets = ex.sets.filter((s) => s.completed && s.type !== 'W');
            const m = computeExerciseSessionMetrics(ex.sets, meta, userBodyweightKg);
            const maxWeight = Math.max(0, ...completedSets.map((s) => s.weight));
            const summaryLabel = meta.trackingType === 'duration'
              ? `${completedSets.length} sets · ${m.totalDurationSec}s total`
              : maxWeight > 0
              ? `${completedSets.length} sets · Peak ${maxWeight}kg`
              : `${completedSets.length} sets · ${m.totalReps} reps`;
            return (
              <View
                key={ex.id || idx}
                style={[
                  styles.exerciseRow,
                  idx < session.exercises.length - 1 && styles.exerciseRowBorder,
                ]}
              >
                <AppleText style={styles.exerciseName} numberOfLines={1}>
                  {ex.name}
                </AppleText>
                <AppleText style={styles.exerciseStats}>
                  {summaryLabel}
                </AppleText>
              </View>
            );
          })}
        </View>

        {/* Actions */}
        <View style={styles.actions}>
          <AppleButton
            title="Save & Finish Workout"
            onPress={handleSave}
            style={styles.saveBtn}
          />
          <TouchableOpacity onPress={onClose} style={styles.discardBtn}>
            <AppleText style={styles.discardText}>Discard Session</AppleText>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

export default WorkoutSummaryScreen;

const styles = StyleSheet.create({ // @allow-raw-styles
  container: {
    flex: 1,
    backgroundColor: '#F2F2F7',
  },
  scroll: {
    flex: 1,
  },
  content: {
    padding: 20,
  },
  heroSection: {
    alignItems: 'center',
    marginVertical: 18,
  },
  trophyWrap: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: 'rgba(255,149,0,0.12)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 14,
  },
  heroTitle: {
    fontSize: 26,
    fontWeight: '800',
    color: Colors.textPrimary,
    marginBottom: 4,
  },
  heroSub: {
    fontSize: 14,
    color: Colors.textSecondary,
    fontWeight: '500',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 16,
  },
  statCard: {
    width: '48%',
    flexGrow: 1,
    backgroundColor: '#FFF',
    borderRadius: 18,
    padding: 16,
    ...Shadows.sm,
  },
  statIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 10,
  },
  statValue: {
    fontSize: 22,
    fontWeight: '800',
    color: Colors.textPrimary,
    marginBottom: 2,
  },
  statUnit: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  statLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  prCard: {
    backgroundColor: '#FFF',
    borderRadius: 18,
    padding: 18,
    marginBottom: 16,
    ...Shadows.sm,
  },
  prHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  prTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  prList: {
    gap: 10,
  },
  prRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  prExName: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  prPill: {
    backgroundColor: 'rgba(255,149,0,0.14)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  prPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#D97706',
  },
  prEmptyText: {
    fontSize: 13,
    color: Colors.textSecondary,
    lineHeight: 18,
  },
  breakdownCard: {
    backgroundColor: '#FFF',
    borderRadius: 18,
    padding: 18,
    marginBottom: 24,
    ...Shadows.sm,
  },
  breakdownTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginBottom: 12,
  },
  exerciseRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
  },
  exerciseRowBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#F0F0F0',
  },
  exerciseName: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.textPrimary,
    flex: 1,
    marginRight: 8,
  },
  exerciseStats: {
    fontSize: 13,
    color: Colors.textSecondary,
    fontWeight: '500',
  },
  actions: {
    gap: 12,
  },
  saveBtn: {
    width: '100%',
  },
  discardBtn: {
    alignItems: 'center',
    paddingVertical: 12,
  },
  discardText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FF3B30',
  },
});
