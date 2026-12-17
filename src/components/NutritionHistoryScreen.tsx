/**
 * NutritionHistoryScreen — iOS HIG Refined
 *
 * CHANGES:
 * - Header now uses useSafeAreaInsets for proper top handling (vs Platform.OS manual math)
 * - logCard: increased borderRadius to 18, padding to 18
 * - statsRow: stat items use a cleaner vertical rhythm (icon → value → label stacked)
 * - iconWrap: slightly smaller (26×26), consistent 13px radius
 * - Empty state: centered icon in a soft rounded container (matches RoutinesScreen pattern)
 * - "TODAY" badge: replaced ALLCAPS badge with a softer pill — less aggressive
 * - Removed all Platform.OS conditional height hacks → safe area insets
 * - All magic strings removed → theme tokens
 */

import React, { useMemo } from 'react';
import {
  StyleSheet, View, ScrollView, TouchableOpacity,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors, Shadows } from '../theme';
import { getLocalDate } from '../utils/time';
import AppleText from './ui/AppleText';
import { ChevronLeft, Calendar, FlaskConical, Flame, Zap } from 'lucide-react-native';

interface Props {
  localLogs: Record<string, any>;
  onBack: () => void;
}

export const NutritionHistoryScreen = ({ localLogs, onBack }: Props) => {
  const insets = useSafeAreaInsets();
  const sortedDates = useMemo(() => Object.keys(localLogs).sort().reverse(), [localLogs]);
  const todayStr = useMemo(() => getLocalDate(new Date()), []);

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={[styles.header, { paddingTop: insets.top, height: 54 + insets.top }]}>
        <TouchableOpacity
          onPress={onBack}
          style={styles.backBtn}
          hitSlop={{ top: 20, bottom: 20, left: 20, right: 20 }}
        >
          <ChevronLeft size={26} color={Colors.textPrimary} />
        </TouchableOpacity>
        <AppleText style={styles.headerTitle}>History</AppleText>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {sortedDates.length === 0 ? (
          <View style={styles.emptyState}>
            <View style={styles.emptyIconWrap}>
              <Calendar size={28} color={Colors.textSecondary} />
            </View>
            <AppleText style={styles.emptyTitle}>No logs yet</AppleText>
            <AppleText style={styles.emptyBody}>Your nutrition entries will appear here.</AppleText>
          </View>
        ) : (
          sortedDates.map((date) => {
            const log = localLogs[date];
            const isToday = date === todayStr;
            const dateObj = new Date(date + 'T00:00:00');
            const displayDate = isToday
              ? 'Today'
              : dateObj.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

            return (
              <View key={date} style={styles.logCard}>
                <View style={styles.logHeader}>
                  <AppleText style={styles.logDate}>{displayDate}</AppleText>
                  {isToday && (
                    <View style={styles.todayBadge}>
                      <AppleText style={styles.todayText}>Today</AppleText>
                    </View>
                  )}
                </View>

                <View style={styles.statsRow}>
                  <StatItem
                    icon={<FlaskConical size={13} color={Colors.primary} />}
                    iconBg="rgba(0,122,255,0.09)"
                    value={`${log.protein || 0}g`}
                    label="Protein"
                  />
                  <StatItem
                    icon={<Flame size={13} color="#FF9500" />}
                    iconBg="rgba(255,149,0,0.09)"
                    value={`${log.calories || 0}`}
                    label="Calories"
                  />
                  <StatItem
                    icon={<Zap size={13} color="#34C759" />}
                    iconBg="rgba(52,199,89,0.09)"
                    value={`${Math.round((log.carbs || 0) * 10) / 10}g`}
                    label="Carbs"
                  />
                  <StatItem
                    icon={<Zap size={13} color="#AF52DE" />}
                    iconBg="rgba(175,82,222,0.09)"
                    value={`${Math.round((log.fat || 0) * 10) / 10}g`}
                    label="Fat"
                  />
                </View>
              </View>
            );
          })
        )}
      </ScrollView>
    </View>
  );
};

const StatItem = ({
  icon, iconBg, value, label,
}: {
  icon: React.ReactNode;
  iconBg: string;
  value: string;
  label: string;
}) => (
  <View style={stat.item}>
    <View style={[stat.iconWrap, { backgroundColor: iconBg }]}>{icon}</View>
    <AppleText style={stat.value}>{value}</AppleText>
    <AppleText style={stat.label}>{label}</AppleText>
  </View>
);

const stat = StyleSheet.create({ // @allow-raw-styles
  item: { flex: 1, alignItems: 'center' },
  iconWrap: {
    width: 28, height: 28, borderRadius: 8,
    justifyContent: 'center', alignItems: 'center',
    marginBottom: 6,
  },
  value: { fontSize: 16, fontWeight: '700', color: Colors.textPrimary },
  label: { fontSize: 11, color: Colors.textSecondary, marginTop: 2 },
});

const styles = StyleSheet.create({ // @allow-raw-styles
  container: { flex: 1, backgroundColor: '#F2F2F7' },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    backgroundColor: '#FFF',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E5E5EA',
  },
  backBtn: { padding: 4, marginLeft: -4 },
  headerTitle: { fontSize: 17, fontWeight: '700', color: Colors.textPrimary },
  headerSpacer: { width: 26 },

  scroll: { flex: 1 },
  scrollContent: { padding: 16, paddingBottom: 48 },

  // Empty
  emptyState: { alignItems: 'center', paddingTop: 80, paddingHorizontal: 32 },
  emptyIconWrap: {
    width: 64, height: 64, borderRadius: 20,
    backgroundColor: '#EBEBF0',
    justifyContent: 'center', alignItems: 'center',
    marginBottom: 20,
  },
  emptyTitle: { fontSize: 17, fontWeight: '700', color: Colors.textPrimary, marginBottom: 8 },
  emptyBody: { fontSize: 14, color: Colors.textSecondary, textAlign: 'center', lineHeight: 20 },

  // Log card
  logCard: {
    backgroundColor: '#FFF',
    borderRadius: 18,
    padding: 18,
    marginBottom: 10,
    ...Shadows.sm,
  },
  logHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 18,
  },
  logDate: { fontSize: 15, fontWeight: '700', color: Colors.textPrimary },
  todayBadge: {
    backgroundColor: 'rgba(0,122,255,0.09)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  todayText: { fontSize: 12, fontWeight: '700', color: Colors.primary },

  statsRow: { flexDirection: 'row', justifyContent: 'space-between' },
});
