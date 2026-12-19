import React from 'react';
import { View, TouchableOpacity, Pressable, Platform, StyleSheet } from 'react-native';
import AppleText from '../ui/AppleText';
import { Colors, Shadows } from '../../theme';

export const MacroRow = ({
  iconEl,
  iconBg,
  label,
  value,
  target,
  unit,
  accentColor,
  remainingLabel,
  onPress,
}: {
  iconEl: React.ReactNode;
  iconBg: string;
  label: string;
  value: number;
  target: number;
  unit: string;
  accentColor: string;
  remainingLabel?: string;
  onPress: () => void;
}) => {
  const pct = target > 0 ? Math.min(value / target, 1) : 0;
  return (
    <TouchableOpacity style={n.macroRow} onPress={onPress} activeOpacity={0.7}>
      <View style={[n.macroIcon, { backgroundColor: iconBg }]}>{iconEl}</View>
      <View style={n.macroInfo}>
        <View style={n.macroTopRow}>
          <AppleText style={n.macroLabel}>{label}</AppleText>
          {remainingLabel ? (
            <AppleText style={n.remainingText}>{remainingLabel}</AppleText>
          ) : null}
        </View>
        <View style={n.macroValueRow}>
          <AppleText style={n.macroValue}>{Math.round(value * 10) / 10}</AppleText>
          <AppleText style={n.macroTarget}> / {target} {unit}</AppleText>
          <View style={n.flex1} />
          <AppleText style={[n.macroPct, { color: accentColor }]}>{Math.round(pct * 100)}%</AppleText>
        </View>
        <View style={n.trackBg}>
          <View style={[n.trackFill, { width: `${pct * 100}%` as any, backgroundColor: accentColor }]} />
        </View>
      </View>
    </TouchableOpacity>
  );
};

export const MacroMiniPill = ({
  label,
  value,
  target,
  color,
}: {
  label: string;
  value: string;
  target?: number;
  color: string;
}) => {
  const numVal = parseFloat(value) || 0;
  const pct = target && target > 0 ? Math.min(numVal / target, 1) : 0;
  return (
    <View style={n.miniPill}>
      <View style={n.miniTop}>
        <View style={[n.miniDot, { backgroundColor: color }]} />
        <AppleText style={n.miniLabel}>{label}</AppleText>
      </View>
      <AppleText style={n.miniValue}>
        {value}{target ? <AppleText style={n.miniTarget}> / {target}g</AppleText> : null}
      </AppleText>
      {target ? (
        <View style={n.miniTrack}>
          <View style={[n.miniFill, { width: `${pct * 100}%` as any, backgroundColor: color }]} />
        </View>
      ) : null}
    </View>
  );
};

export const QuickCard = ({ icon, iconBg, label, sub, onPress }: {
  icon: React.ReactNode; iconBg: string; label: string; sub: string; onPress: () => void;
}) => (
  <Pressable style={({ pressed }) => [n.quickCard, pressed && { opacity: 0.65 }]} onPress={onPress}>
    <View style={[n.quickIcon, { backgroundColor: iconBg }]}>{icon}</View>
    <View style={n.quickTextWrap}>
      <AppleText style={n.quickLabel}>{label}</AppleText>
      <AppleText style={n.quickSub}>{sub}</AppleText>
    </View>
  </Pressable>
);

export const TrendCard = ({ label, value }: { label: string; value: string }) => (
  <View style={n.trendCard}>
    <AppleText style={n.trendLabel}>{label}</AppleText>
    <AppleText style={n.trendVal}>{value}</AppleText>
  </View>
);

const n = StyleSheet.create({ // @allow-raw-styles
  flex1: { flex: 1 },
  macroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 12,
    gap: 12,
  },
  macroIcon: {
    width: 34,
    height: 34,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    flexShrink: 0,
  },
  macroInfo: { flex: 1, minWidth: 0 },
  macroTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  macroLabel: { fontSize: 13, color: '#8E8E93', fontWeight: '600' },
  remainingText: { fontSize: 12, color: Colors.textSecondary, fontWeight: '600' },
  macroValueRow: { flexDirection: 'row', alignItems: 'baseline', marginBottom: 8 },
  macroValue: { fontSize: 20, fontWeight: '700', color: '#000' },
  macroTarget: { fontSize: 14, color: '#8E8E93' },
  macroPct: { fontSize: 13, fontWeight: '700' },
  trackBg: { height: 5, backgroundColor: '#F0F0F5', borderRadius: 3, overflow: 'hidden' },
  trackFill: { height: 5, borderRadius: 3 },

  miniPill: {
    flex: 1,
    backgroundColor: '#F8F9FB',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  miniTop: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 },
  miniDot: { width: 8, height: 8, borderRadius: 4 },
  miniLabel: { fontSize: 11, color: Colors.textSecondary, fontWeight: '600' },
  miniValue: { fontSize: 15, color: Colors.textPrimary, fontWeight: '700' },
  miniTarget: { fontSize: 12, color: Colors.textSecondary, fontWeight: '500' },
  miniTrack: { height: 4, backgroundColor: '#E5E5EA', borderRadius: 2, overflow: 'hidden', marginTop: 6 },
  miniFill: { height: 4, borderRadius: 2 },

  quickCard: {
    width: 148,
    minWidth: 140,
    backgroundColor: '#FFF',
    borderRadius: 13,
    paddingHorizontal: 10,
    paddingVertical: 9,
    marginRight: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    ...Platform.select({
      ios: { shadowColor: '#000', shadowOpacity: 0.04, shadowRadius: 6, shadowOffset: { width: 0, height: 2 } },
      android: { elevation: 1 },
      default: { boxShadow: '0 2px 6px rgba(0,0,0,0.04)' },
    }),
  },
  quickIcon: {
    width: 32,
    height: 32,
    borderRadius: 9,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 0,
  },
  quickTextWrap: { flex: 1, minWidth: 0 },
  quickLabel: { fontSize: 12, fontWeight: '700', color: '#000', marginBottom: 2 },
  quickSub: { fontSize: 10, color: '#8E8E93' },

  trendCard: {
    flex: 1,
    backgroundColor: '#FFF',
    borderRadius: 16,
    padding: 16,
    ...Shadows.sm,
  },
  trendLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.textSecondary,
    letterSpacing: 0.3,
    marginBottom: 6,
    textTransform: 'uppercase',
  },
  trendVal: { fontSize: 18, fontWeight: '700', color: '#000' },
});
