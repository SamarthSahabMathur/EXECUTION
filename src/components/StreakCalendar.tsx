import React, { useMemo, useState } from 'react';
import { View, StyleSheet, ViewStyle, TouchableOpacity } from 'react-native';
import AppleText from './ui/AppleText';
import { Colors, Shadows } from '../theme';
import { WorkoutDay } from '../utils/storage';
import { getLocalDate } from '../utils/time';
import { Flame, Calendar, Trophy, ChevronDown, ChevronUp } from 'lucide-react-native';

interface Props {
  workoutHistory: WorkoutDay[];
  style?: ViewStyle;
}

const DAYS_HEADER = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

export const StreakCalendar: React.FC<Props> = ({ workoutHistory = [], style }) => {
  const [expanded, setExpanded] = useState(false);
  const { weeks, currentStreak, monthCount } = useMemo(() => {
    // Collect unique set of YYYY-MM-DD local workout dates
    const workoutDates = new Set<string>();
    workoutHistory.forEach((w) => {
      if (w.date) {
        const d = new Date(w.date);
        workoutDates.add(getLocalDate(d));
      }
    });

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // Calculate Streak
    let streak = 0;
    let checkDate = new Date(today);
    const todayIso = getLocalDate(checkDate);

    // If today has a workout, start from today; if not, check from yesterday
    if (!workoutDates.has(todayIso)) {
      checkDate.setDate(checkDate.getDate() - 1);
    }

    while (true) {
      const iso = getLocalDate(checkDate);
      if (workoutDates.has(iso)) {
        streak++;
        checkDate.setDate(checkDate.getDate() - 1);
      } else {
        break;
      }
    }

    // Workouts this month
    const currentMonth = today.getMonth();
    const currentYear = today.getFullYear();
    let thisMonthCount = 0;
    workoutHistory.forEach((w) => {
      if (w.date) {
        const d = new Date(w.date);
        if (d.getMonth() === currentMonth && d.getFullYear() === currentYear) {
          thisMonthCount++;
        }
      }
    });

    // Generate last 10 weeks of days
    // Find previous Monday (or today if Monday)
    const currentDayOfWeek = today.getDay(); // 0 is Sunday, 1 is Monday
    const mondayOffset = currentDayOfWeek === 0 ? -6 : 1 - currentDayOfWeek;
    const thisWeekMonday = new Date(today);
    thisWeekMonday.setDate(today.getDate() + mondayOffset);

    // 10 weeks back
    const startMonday = new Date(thisWeekMonday);
    startMonday.setDate(thisWeekMonday.getDate() - 9 * 7);

    const generatedWeeks: Array<Array<{ dateStr: string; hasWorkout: boolean; isToday: boolean }>> = [];

    for (let w = 0; w < 10; w++) {
      const weekDays = [];
      for (let d = 0; d < 7; d++) {
        const dayDate = new Date(startMonday);
        dayDate.setDate(startMonday.getDate() + w * 7 + d);
        const iso = getLocalDate(dayDate);
        const isToday = iso === todayIso;
        weekDays.push({
          dateStr: iso,
          hasWorkout: workoutDates.has(iso),
          isToday,
        });
      }
      generatedWeeks.push(weekDays);
    }

    return {
      weeks: generatedWeeks,
      currentStreak: streak,
      monthCount: thisMonthCount,
    };
  }, [workoutHistory]);

  return (
    <View style={[styles.card, style]}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <Flame size={20} color="#FF9500" />
          <AppleText style={styles.title}>Consistency Tracker</AppleText>
        </View>
        <View style={styles.streakBadge}>
          <AppleText style={styles.streakNumber}>{currentStreak}</AppleText>
          <AppleText style={styles.streakLabel}>Day Streak</AppleText>
        </View>
      </View>

      {/* Days of week header */}
      <View style={styles.daysHeaderRow}>
        {DAYS_HEADER.map((day, idx) => (
          <AppleText key={idx} style={styles.dayColLabel}>
            {day}
          </AppleText>
        ))}
      </View>

      {/* Keep the current week visible; expand for the full 10-week activity view. */}
      <View style={styles.grid}>
        {(expanded ? weeks : weeks.slice(-1)).map((week, wIdx) => (
          <View key={wIdx} style={styles.weekRow}>
            {week.map((day, dIdx) => (
              <View
                key={dIdx}
                style={[
                  styles.cell,
                  day.hasWorkout && styles.cellActive,
                  day.isToday && styles.cellToday,
                ]}
              />
            ))}
          </View>
        ))}
      </View>

      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={expanded ? 'Hide earlier workout weeks' : 'Show the previous nine workout weeks'}
        style={styles.expandButton}
        onPress={() => setExpanded((value) => !value)}
        activeOpacity={0.7}
      >
        <AppleText style={styles.expandText}>
          {expanded ? 'Hide earlier weeks' : 'Show 9 earlier weeks'}
        </AppleText>
        {expanded ? (
          <ChevronUp size={14} color={Colors.primary} />
        ) : (
          <ChevronDown size={14} color={Colors.primary} />
        )}
      </TouchableOpacity>

      {/* Summary Footer */}
      <View style={styles.footer}>
        <View style={styles.footerItem}>
          <Calendar size={14} color={Colors.textSecondary} />
          <AppleText style={styles.footerText}>
            <AppleText style={styles.boldText}>{monthCount}</AppleText> sessions this month
          </AppleText>
        </View>

        <View style={styles.footerItem}>
          <Trophy size={14} color={Colors.textSecondary} />
          <AppleText style={styles.footerText}>
            <AppleText style={styles.boldText}>{workoutHistory.length}</AppleText> all-time
          </AppleText>
        </View>
      </View>
    </View>
  );
};

export default StreakCalendar;

const styles = StyleSheet.create({ // @allow-raw-styles
  card: {
    backgroundColor: '#FFF',
    borderRadius: 18,
    padding: 18,
    ...Shadows.sm,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  streakBadge: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 4,
    backgroundColor: 'rgba(255,149,0,0.12)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
  },
  streakNumber: {
    fontSize: 16,
    fontWeight: '800',
    color: '#D97706',
  },
  streakLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#D97706',
  },
  daysHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
    marginBottom: 6,
  },
  dayColLabel: {
    width: 28,
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '700',
    color: '#AEAEB2',
  },
  grid: {
    gap: 4,
  },
  expandButton: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 32,
    marginTop: 4,
  },
  expandText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.primary,
  },
  weekRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  cell: {
    width: 28,
    height: 18,
    borderRadius: 4,
    backgroundColor: '#EBEBF0',
  },
  cellActive: {
    backgroundColor: Colors.primary,
  },
  cellToday: {
    borderWidth: 1.5,
    borderColor: '#000',
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#F0F0F0',
  },
  footerItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  footerText: {
    fontSize: 12,
    color: Colors.textSecondary,
  },
  boldText: {
    fontWeight: '700',
    color: Colors.textPrimary,
  },
});
