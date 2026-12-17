import React, { useState } from 'react';
import { View, TouchableOpacity, StyleSheet } from 'react-native';
import { Sparkles, ChevronDown, ChevronUp, Play, Moon, ShieldAlert, RefreshCw } from 'lucide-react-native';
import AppleText from './AppleText';
import { Colors, Shadows } from '../../theme';
import { Routine } from '../../utils/storage';
import { NextWorkoutSuggestion } from '../../utils/routineCoach';

interface Props {
  suggestion: NextWorkoutSuggestion;
  onStartRoutine: (routine: Routine) => void;
  onToggleRestDay?: () => void;
  onOpenRoutines?: () => void;
  isRestDayToday?: boolean;
}

const SuggestedWorkoutCard: React.FC<Props> = ({
  suggestion,
  onStartRoutine,
  onToggleRestDay,
  onOpenRoutines,
  isRestDayToday = false,
}) => {
  const [showWhy, setShowWhy] = useState(false);
  const [showRecovery, setShowRecovery] = useState(false);

  const isRest = suggestion.type === 'rest';
  const isSetup = suggestion.type === 'create_routine';
  const hasDeloadNote =
    suggestion.deloadReport.status === 'Pain Safety Pause' ||
    suggestion.deloadReport.status === 'Deload Recommended' ||
    suggestion.deloadReport.status === 'Consider Volume Trim';

  const badgeBg = isRest
    ? 'rgba(88,86,214,0.10)'
    : hasDeloadNote
    ? 'rgba(255,149,0,0.12)'
    : 'rgba(0,122,255,0.10)';

  const badgeColor = isRest
    ? '#5856D6'
    : hasDeloadNote
    ? '#CC7700'
    : Colors.primary;

  const activeMuscles = suggestion.muscleRecovery.list.filter(
    (m) => m.status !== 'Insufficient Data' || suggestion.muscleRecovery.sessionsAnalyzedLast14Days === 0
  );

  return (
    <View style={styles.card}>
      {/* Header Row */}
      <View style={styles.topRow}>
        <View style={styles.titleWrap}>
          {isRest ? (
            <Moon size={16} color="#5856D6" />
          ) : (
            <Sparkles size={16} color={Colors.primary} />
          )}
          <AppleText style={styles.eyebrow}>SUGGESTED NEXT WORKOUT</AppleText>
        </View>
        <View style={[styles.badge, { backgroundColor: badgeBg }]}>
          <AppleText style={[styles.badgeTxt, { color: badgeColor }]}>{suggestion.badge}</AppleText>
        </View>
      </View>

      {/* Main Headline */}
      <AppleText style={styles.headline}>{suggestion.headline}</AppleText>

      {suggestion.muscleFocus.length > 0 && (
        <View style={styles.chipRow}>
          {suggestion.muscleFocus.map((m) => (
            <View key={m} style={styles.muscleChip}>
              <AppleText style={styles.muscleChipTxt}>{m}</AppleText>
            </View>
          ))}
          {suggestion.daysSinceLastWorkout !== null && (
            <AppleText style={styles.metaText}>
              Last session: {suggestion.daysSinceLastWorkout === 0 ? 'today' : `${suggestion.daysSinceLastWorkout}d ago`}
            </AppleText>
          )}
        </View>
      )}

      {/* Concise 1-sentence reason */}
      <AppleText style={styles.reasonSummary}>{suggestion.reasonSummary}</AppleText>

      {/* Optional Deload / Pain Safety banner */}
      {hasDeloadNote && (
        <View
          style={[
            styles.alertStrip,
            suggestion.deloadReport.status === 'Pain Safety Pause'
              ? styles.alertRed
              : styles.alertAmber,
          ]}
        >
          <ShieldAlert
            size={14}
            color={suggestion.deloadReport.status === 'Pain Safety Pause' ? '#D93025' : '#CC7700'}
          />
          <AppleText style={styles.alertTxt}>{suggestion.deloadReport.headline}</AppleText>
        </View>
      )}

      {/* Primary Action Row */}
      <View style={styles.actionRow}>
        {isSetup ? (
          <TouchableOpacity
            style={[styles.primaryBtn, { backgroundColor: Colors.primary }]}
            onPress={onOpenRoutines}
            activeOpacity={0.8}
          >
            <AppleText style={styles.primaryBtnTxt}>Create Routine</AppleText>
          </TouchableOpacity>
        ) : isRest ? (
          <>
            {!isRestDayToday && onToggleRestDay && (
              <TouchableOpacity
                style={[styles.primaryBtn, { backgroundColor: '#5856D6' }]}
                onPress={onToggleRestDay}
                activeOpacity={0.8}
              >
                <Moon size={14} color="#FFF" />
                <AppleText style={styles.primaryBtnTxt}>Take Rest Day</AppleText>
              </TouchableOpacity>
            )}
            {suggestion.recommendedRoutine && (
              <TouchableOpacity
                style={styles.secondaryBtn}
                onPress={() => onStartRoutine(suggestion.recommendedRoutine!)}
                activeOpacity={0.8}
              >
                <Play size={13} color={Colors.primary} />
                <AppleText style={styles.secondaryBtnTxt}>
                  Train Anyway: {suggestion.recommendedRoutine.name}
                </AppleText>
              </TouchableOpacity>
            )}
          </>
        ) : (
          suggestion.recommendedRoutine && (
            <TouchableOpacity
              style={[styles.primaryBtn, { backgroundColor: Colors.primary }]}
              onPress={() => onStartRoutine(suggestion.recommendedRoutine!)}
              activeOpacity={0.8}
            >
              <Play size={14} color="#FFF" />
              <AppleText style={styles.primaryBtnTxt}>
                Start {suggestion.recommendedRoutine.name}
              </AppleText>
            </TouchableOpacity>
          )
        )}

        <TouchableOpacity
          style={styles.linkToggle}
          onPress={() => setShowWhy((v) => !v)}
          activeOpacity={0.7}
        >
          <AppleText style={styles.linkToggleTxt}>Why & Switch</AppleText>
          {showWhy ? (
            <ChevronUp size={14} color={Colors.primary} />
          ) : (
            <ChevronDown size={14} color={Colors.primary} />
          )}
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.linkToggle}
          onPress={() => setShowRecovery((v) => !v)}
          activeOpacity={0.7}
        >
          <AppleText style={styles.linkToggleTxt}>Muscle Readiness</AppleText>
          {showRecovery ? (
            <ChevronUp size={14} color={Colors.primary} />
          ) : (
            <ChevronDown size={14} color={Colors.primary} />
          )}
        </TouchableOpacity>
      </View>

      {/* Expandable "Why & Switch" section */}
      {showWhy && (
        <View style={styles.expandBox}>
          {suggestion.details.map((line, i) => (
            <AppleText key={i} style={styles.detailBullet}>
              • {line}
            </AppleText>
          ))}

          {hasDeloadNote && (
            <AppleText style={[styles.detailBullet, { marginTop: 4, color: '#8A5A00' }]}>
              Coach note: {suggestion.deloadReport.optionalGuidance}
            </AppleText>
          )}

          {suggestion.alternativeRoutines.length > 0 && (
            <View style={{ marginTop: 10 }}>
              <AppleText style={styles.subLabel}>OR PICK ANOTHER ROUTINE IN YOUR PLAN</AppleText>
              <View style={styles.altWrap}>
                {suggestion.alternativeRoutines.map((alt) => (
                  <TouchableOpacity
                    key={alt.routine.id}
                    style={[styles.altPill, !alt.isReady && styles.altPillWarn]}
                    onPress={() => onStartRoutine(alt.routine)}
                    activeOpacity={0.75}
                  >
                    <RefreshCw size={11} color={alt.isReady ? Colors.primary : '#CC7700'} />
                    <View>
                      <AppleText style={styles.altTitle}>{alt.routine.name}</AppleText>
                      <AppleText style={styles.altNote}>{alt.note}</AppleText>
                    </View>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          )}
        </View>
      )}

      {/* Expandable Muscle Recovery & Workload Strip */}
      {showRecovery && (
        <View style={styles.expandBox}>
          <AppleText style={styles.subLabel}>
            ESTIMATED MUSCLE STATUS (CONSERVATIVE TIMING GUIDE)
          </AppleText>
          {suggestion.muscleRecovery.sessionsAnalyzedLast14Days === 0 ? (
            <AppleText style={styles.detailBullet}>
              Insufficient data: complete workouts so Coach can estimate which muscle groups were recently loaded.
            </AppleText>
          ) : (
            <View style={styles.recoveryGrid}>
              {activeMuscles.slice(0, 10).map((m) => {
                const statusColor =
                  m.status === 'Recently Trained'
                    ? '#D93025'
                    : m.status === 'Recovery in Progress'
                    ? '#CC7700'
                    : m.status === 'Ready for Consideration'
                    ? '#238A3E'
                    : Colors.textSecondary;
                const statusBg =
                  m.status === 'Recently Trained'
                    ? 'rgba(217,48,37,0.08)'
                    : m.status === 'Recovery in Progress'
                    ? 'rgba(255,149,0,0.10)'
                    : m.status === 'Ready for Consideration'
                    ? 'rgba(52,199,89,0.10)'
                    : '#F2F2F7';
                return (
                  <View key={m.muscle} style={[styles.recoveryItem, { backgroundColor: statusBg }]}>
                    <View style={styles.recoveryHead}>
                      <AppleText style={styles.recoveryMuscle}>{m.label}</AppleText>
                      <AppleText style={[styles.recoverySets, { color: statusColor }]}>
                        {m.weeklyEffectiveSets} sets/7d
                      </AppleText>
                    </View>
                    <AppleText style={[styles.recoveryState, { color: statusColor }]}>
                      {m.status}
                    </AppleText>
                  </View>
                );
              })}
            </View>
          )}
          <AppleText style={styles.disclaimerText}>
            Recovery statuses reflect spacing since logged working sets and self-reported sleep/fatigue — listen to soreness and joint feedback before lifting heavy.
          </AppleText>
        </View>
      )}
    </View>
  );
};

export default SuggestedWorkoutCard;

const styles = StyleSheet.create({ // @allow-raw-styles
  card: {
    backgroundColor: '#FFF',
    borderRadius: 20,
    padding: 16,
    marginBottom: 16,
    ...Shadows.sm,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 8,
  },
  titleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  eyebrow: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.7,
    color: Colors.textSecondary,
  },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
  },
  badgeTxt: {
    fontSize: 11,
    fontWeight: '700',
  },
  headline: {
    fontSize: 20,
    fontWeight: '800',
    color: Colors.textPrimary,
    marginBottom: 6,
  },
  chipRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 8,
  },
  muscleChip: {
    backgroundColor: '#F2F2F7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  muscleChipTxt: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  metaText: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginLeft: 2,
  },
  reasonSummary: {
    fontSize: 13,
    lineHeight: 18,
    color: Colors.textSecondary,
    marginBottom: 12,
  },
  alertStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 12,
    marginBottom: 12,
  },
  alertAmber: {
    backgroundColor: 'rgba(255,149,0,0.10)',
  },
  alertRed: {
    backgroundColor: 'rgba(255,59,48,0.10)',
  },
  alertTxt: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14,
  },
  primaryBtnTxt: {
    color: '#FFF',
    fontSize: 13,
    fontWeight: '700',
  },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 14,
    backgroundColor: 'rgba(0,122,255,0.08)',
  },
  secondaryBtnTxt: {
    color: Colors.primary,
    fontSize: 12,
    fontWeight: '700',
  },
  linkToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  linkToggleTxt: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.primary,
  },
  expandBox: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#E5E5EA',
  },
  detailBullet: {
    fontSize: 12,
    lineHeight: 17,
    color: Colors.textPrimary,
    marginBottom: 4,
  },
  subLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
    color: Colors.textSecondary,
    marginBottom: 8,
  },
  altWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  altPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: '#F4F7FC',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  altPillWarn: {
    backgroundColor: 'rgba(255,149,0,0.08)',
  },
  altTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  altNote: {
    fontSize: 10,
    color: Colors.textSecondary,
  },
  recoveryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  recoveryItem: {
    minWidth: '47%',
    flexGrow: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 12,
  },
  recoveryHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 2,
  },
  recoveryMuscle: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  recoverySets: {
    fontSize: 11,
    fontWeight: '700',
  },
  recoveryState: {
    fontSize: 11,
    fontWeight: '600',
  },
  disclaimerText: {
    marginTop: 8,
    fontSize: 11,
    lineHeight: 15,
    color: Colors.textSecondary,
  },
});
