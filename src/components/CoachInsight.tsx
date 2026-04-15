import React from 'react';
import { View, Text, StyleSheet } from 'react-native';

const GOLD = '#F5C518';

type CoachInsightProps = {
  title: string;
  reasons: string[];
  confidence?: number | string;
  style?: any;
};

export default function CoachInsight({ title, reasons, confidence, style }: CoachInsightProps) {
  if (!reasons || reasons.length === 0) return null;

  return (
    <View style={[s.card, style]}>
      <View style={s.header}>
        <View style={s.aiIcon}>
          <Text style={{ fontSize: 12 }}>🧠</Text>
        </View>
        <Text style={s.title}>COACH INSIGHT</Text>
        {confidence !== undefined && (
          <View style={s.confBadge}>
            <Text style={s.confTxt}>
              Confidence: {typeof confidence === 'number' ? `${Math.round(confidence * 100)}%` : confidence}
            </Text>
          </View>
        )}
      </View>

      <Text style={s.subTitle}>{title}</Text>

      <View style={s.reasonBox}>
        {reasons.slice(0, 3).map((r, i) => (
          <View key={i} style={s.row}>
            <View style={s.dot} />
            <Text style={s.reasonText}>{r}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  card: {
    backgroundColor: '#111',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#222',
    borderLeftWidth: 3,
    borderLeftColor: GOLD,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
    gap: 8,
  },
  aiIcon: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#000',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#333',
  },
  title: {
    color: GOLD,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1.5,
  },
  confBadge: {
    marginLeft: 'auto',
    backgroundColor: '#0F1A0F',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#1A331A',
  },
  confTxt: {
    color: '#4CAF50',
    fontSize: 9,
    fontWeight: '800',
  },
  subTitle: {
    color: '#FFF',
    fontSize: 15,
    fontWeight: '800',
    marginBottom: 12,
  },
  reasonBox: {
    gap: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  dot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: GOLD,
    marginTop: 6,
  },
  reasonText: {
    color: '#999',
    fontSize: 12,
    lineHeight: 18,
    flex: 1,
  },
});
