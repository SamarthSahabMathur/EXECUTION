import React, { useState } from 'react';
import { View, TouchableOpacity, StyleSheet } from 'react-native';
import {
  FileText,
  ChevronDown,
  ChevronUp,
  TrendingUp,
  ShieldCheck,
  Utensils,
  Activity,
} from 'lucide-react-native';
import AppleText from './AppleText';
import { Colors, Shadows } from '../../theme';
import { WeeklyCoachReport } from '../../utils/weeklyReport';

interface Props {
  report: WeeklyCoachReport;
  defaultExpanded?: boolean;
}

const WeeklyCoachReportCard: React.FC<Props> = ({ report, defaultExpanded = false }) => {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const hasWeeklyData =
    report.trainingSummary.sessionsCompleted > 0 ||
    report.nutritionSummary.daysLoggedOutOf7 > 0 ||
    report.nutritionSummary.avgCalories != null ||
    report.nutritionSummary.avgProtein != null ||
    report.recoveryOverview.avgSleepHours != null;

  return (
    <View style={styles.card}>
      {/* Compact Header */}
      <TouchableOpacity
        style={styles.headerRow}
        onPress={() => setExpanded((e) => !e)}
        activeOpacity={0.75}
      >
        <View style={styles.headerLeft}>
          <View style={styles.iconCircle}>
            <FileText size={17} color={Colors.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <AppleText style={styles.title}>Weekly AI Coach Report</AppleText>
            <AppleText style={styles.subtitle}>
              {report.windowLabel} • {report.trainingSummary.sessionsCompleted}/{report.trainingSummary.targetSessionsPerWeek} workouts
              {report.nutritionSummary.avgProtein !== null
                ? ` • ${report.nutritionSummary.avgProtein}g avg protein`
                : ''}
            </AppleText>
          </View>
        </View>
        <View style={styles.togglePill}>
          <AppleText style={styles.toggleTxt}>{expanded ? 'Hide' : 'Open'}</AppleText>
          {expanded ? (
            <ChevronUp size={14} color={Colors.primary} />
          ) : (
            <ChevronDown size={14} color={Colors.primary} />
          )}
        </View>
      </TouchableOpacity>

      {/* Show compact guidance until there is enough logged data for useful metrics. */}
      {!hasWeeklyData ? (
        <AppleText style={styles.emptySummary}>
          No weekly workout, nutrition, or sleep data yet.
        </AppleText>
      ) : (
        <View style={styles.kpiRow}>
          <View style={styles.kpiBox}>
            <AppleText style={styles.kpiVal}>{report.trainingSummary.totalWorkingSets}</AppleText>
            <AppleText style={styles.kpiLbl}>Working Sets</AppleText>
          </View>
          <View style={styles.kpiBox}>
            <AppleText style={styles.kpiVal}>{report.strengthProgress.improved.length}</AppleText>
            <AppleText style={styles.kpiLbl}>Lifts Up</AppleText>
          </View>
          <View style={styles.kpiBox}>
            <AppleText style={styles.kpiVal}>{report.nutritionSummary.daysLoggedOutOf7}/7</AppleText>
            <AppleText style={styles.kpiLbl}>Food Logged</AppleText>
          </View>
          <View style={styles.kpiBox}>
            <AppleText style={styles.kpiVal}>
              {report.recoveryOverview.avgSleepHours !== null ? `${report.recoveryOverview.avgSleepHours}h` : '—'}
            </AppleText>
            <AppleText style={styles.kpiLbl}>Avg Sleep</AppleText>
          </View>
        </View>
      )}

      {expanded && (
        <View style={styles.body}>
          {/* 1. Coach Observations */}
          <View style={styles.section}>
            <View style={styles.secHeader}>
              <Activity size={14} color={Colors.primary} />
              <AppleText style={styles.secTitle}>COACH OBSERVATIONS</AppleText>
            </View>
            {report.coachObservations.map((obs, idx) => (
              <AppleText key={idx} style={styles.bullet}>
                • {obs}
              </AppleText>
            ))}
          </View>

          {/* 2. Strength Progress */}
          <View style={styles.section}>
            <View style={styles.secHeader}>
              <TrendingUp size={14} color="#238A3E" />
              <AppleText style={styles.secTitle}>STRENGTH & PERFORMANCE</AppleText>
            </View>
            {report.strengthProgress.improved.length === 0 &&
            report.strengthProgress.attentionNeeded.length === 0 &&
            report.strengthProgress.steady.length === 0 ? (
              <AppleText style={styles.mutedText}>
                No completed exercises recorded in this 7-day window.
              </AppleText>
            ) : (
              <>
                {report.strengthProgress.improved.slice(0, 4).map((it) => (
                  <AppleText key={it.exerciseName} style={styles.bullet}>
                    • <AppleText style={styles.bold}>{it.exerciseName}</AppleText>: {it.detail}
                  </AppleText>
                ))}
                {report.strengthProgress.steady.slice(0, 3).map((it) => (
                  <AppleText key={it.exerciseName} style={styles.bullet}>
                    • <AppleText style={styles.bold}>{it.exerciseName}</AppleText> ({it.trendStatus}): {it.detail}
                  </AppleText>
                ))}
                {report.strengthProgress.attentionNeeded.slice(0, 3).map((it) => (
                  <AppleText key={it.exerciseName} style={[styles.bullet, { color: '#995500' }]}>
                    • <AppleText style={styles.bold}>{it.exerciseName}</AppleText> ({it.trendStatus}): {it.detail}
                  </AppleText>
                ))}
              </>
            )}
          </View>

          {/* 3. Muscle Workload */}
          <View style={styles.section}>
            <AppleText style={styles.secTitle}>MUSCLE WORKLOAD (7-DAY WEIGHTED SETS)</AppleText>
            {report.muscleWorkload.topWorked.length === 0 ? (
              <AppleText style={styles.mutedText}>No mapped sets logged this week.</AppleText>
            ) : (
              <View style={styles.chipWrap}>
                {report.muscleWorkload.topWorked.map((m) => (
                  <View key={m.label} style={styles.chip}>
                    <AppleText style={styles.chipTxt}>
                      {m.label}: {m.sets} sets
                    </AppleText>
                  </View>
                ))}
              </View>
            )}
            {report.muscleWorkload.highVolumeWarnings.map((w, i) => (
              <AppleText key={i} style={[styles.bullet, { marginTop: 6, color: '#995500' }]}>
                • {w}
              </AppleText>
            ))}
            {report.muscleWorkload.unworkedMajorMuscles.length > 0 && (
              <AppleText style={[styles.mutedText, { marginTop: 4 }]}>
                Not directly logged in 7d: {report.muscleWorkload.unworkedMajorMuscles.join(', ')}.
              </AppleText>
            )}
          </View>

          {/* 4. Recovery & Multi-Indicator Readiness */}
          <View style={styles.section}>
            <View style={styles.secHeader}>
              <ShieldCheck size={14} color="#5856D6" />
              <AppleText style={styles.secTitle}>
                RECOVERY: {report.recoveryOverview.deloadReport.status.toUpperCase()}
              </AppleText>
            </View>
            <AppleText style={styles.bullet}>
              {report.recoveryOverview.deloadReport.explanation}
            </AppleText>
            {report.recoveryOverview.deloadReport.indicators.map((ind) => (
              <AppleText
                key={ind.label}
                style={[
                  styles.subBullet,
                  ind.triggered && { color: '#995500', fontWeight: '600' },
                ]}
              >
                {ind.triggered ? '⚠ ' : '✓ '}
                {ind.label}: {ind.detail}
              </AppleText>
            ))}
          </View>

          {/* 5. Nutrition & 7-Day Trend */}
          <View style={styles.section}>
            <View style={styles.secHeader}>
              <Utensils size={14} color="#FF9500" />
              <AppleText style={styles.secTitle}>NUTRITION & BODYWEIGHT INTEGRATION</AppleText>
            </View>
            <AppleText style={styles.bullet}>{report.nutritionSummary.correlationalNote}</AppleText>
            {report.nutritionSummary.avgCalories !== null && (
              <AppleText style={styles.mutedText}>
                Logged avg: ~{report.nutritionSummary.avgCalories} kcal / {report.nutritionSummary.avgProtein ?? 0}g P / {report.nutritionSummary.avgCarbs ?? 0}g C / {report.nutritionSummary.avgFat ?? 0}g F (Targets: {report.nutritionSummary.targetCalories} kcal, {report.nutritionSummary.targetProtein}g P)
              </AppleText>
            )}
          </View>

          {/* 6. Next Week Plan */}
          <View style={styles.section}>
            <AppleText style={styles.secTitle}>NEXT WEEK FOCUS</AppleText>
            {report.nextWeekRecommendations.map((rec, i) => (
              <AppleText key={i} style={styles.bullet}>
                • {rec}
              </AppleText>
            ))}
          </View>

          {/* 7. Honest Data Completeness Notes */}
          {report.dataCompleteness.notes.length > 0 && (
            <View style={styles.dataNoteBox}>
              <AppleText style={styles.dataNoteTitle}>DATA COMPLETENESS NOTES</AppleText>
              {report.dataCompleteness.notes.map((n, i) => (
                <AppleText key={i} style={styles.dataNoteTxt}>
                  • {n}
                </AppleText>
              ))}
            </View>
          )}
        </View>
      )}
    </View>
  );
};

export default WeeklyCoachReportCard;

const styles = StyleSheet.create({ // @allow-raw-styles
  card: {
    backgroundColor: '#FFF',
    borderRadius: 20,
    padding: 16,
    marginBottom: 16,
    ...Shadows.sm,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  headerLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: 'rgba(0,122,255,0.10)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  subtitle: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  togglePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(0,122,255,0.08)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },
  toggleTxt: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.primary,
  },
  emptySummary: {
    marginTop: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: '#F5F7FB',
    color: Colors.textSecondary,
    fontSize: 12,
    lineHeight: 17,
  },
  kpiRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
  },
  kpiBox: {
    flex: 1,
    backgroundColor: '#F5F6FA',
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 6,
    alignItems: 'center',
  },
  kpiVal: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  kpiLbl: {
    fontSize: 10,
    fontWeight: '600',
    color: Colors.textSecondary,
    marginTop: 2,
  },
  body: {
    marginTop: 14,
    paddingTop: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#E5E5EA',
    gap: 14,
  },
  section: {
    gap: 4,
  },
  secHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 2,
  },
  secTitle: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.7,
    color: Colors.textSecondary,
  },
  bullet: {
    fontSize: 12.5,
    lineHeight: 18,
    color: Colors.textPrimary,
  },
  subBullet: {
    fontSize: 11.5,
    lineHeight: 16,
    color: Colors.textSecondary,
    marginLeft: 4,
  },
  bold: {
    fontWeight: '700',
  },
  mutedText: {
    fontSize: 12,
    lineHeight: 17,
    color: Colors.textSecondary,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 4,
  },
  chip: {
    backgroundColor: '#F2F2F7',
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  chipTxt: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  dataNoteBox: {
    backgroundColor: '#F8F8FA',
    borderRadius: 12,
    padding: 10,
    gap: 3,
  },
  dataNoteTitle: {
    fontSize: 10,
    fontWeight: '800',
    color: Colors.textSecondary,
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  dataNoteTxt: {
    fontSize: 11,
    color: Colors.textSecondary,
    lineHeight: 15,
  },
});
