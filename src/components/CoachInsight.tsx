import React from 'react';
import { View, Text, StyleSheet } from 'react-native';

const GOLD = '#F5C518';

type CoachInsightProps = {
  narrative?: {
    title: string;
    briefing: string;
    nutritional: string;
    insights: string[];
    readinessLabel: string;
  };
  // Fallback for old calls if needed
  status?: string;
  reason?: string;
  readiness?: number;
};

export default function CoachInsight({ narrative, status, reason }: CoachInsightProps) {
  // If we have the new narrative format, use it. Otherwise, fallback to the minimal info.
  const displayTitle = narrative?.title || (status ? `STATUS: ${status.toUpperCase()}` : 'COACH INSIGHT');
  const briefing = narrative?.briefing || reason || '';
  const nutritional = narrative?.nutritional || '';
  const insights = narrative?.insights || [];

  if (!briefing && !nutritional && insights.length === 0) return null;

  return (
    <View style={s.card}>
      <View style={s.header}>
        <View style={s.aiIcon}>
          <Text style={{ fontSize: 12 }}>🧠</Text>
        </View>
        <Text style={s.title}>ELITE COMMAND CENTER</Text>
        <View style={s.confBadge}>
          <Text style={s.confTxt}>Bio-Logic Active</Text>
        </View>
      </View>

      <Text style={s.subTitle}>{displayTitle}</Text>

      <View style={s.briefingContainer}>
        <Text style={s.briefingText}>{briefing}</Text>
      </View>

      {nutritional ? (
        <View style={s.nutritionBox}>
          <Text style={s.nutriLabel}>NUTRITIONAL STRATEGY</Text>
          <Text style={s.nutriText}>{nutritional}</Text>
        </View>
      ) : null}

      <View style={s.reasonBox}>
        {insights.map((r, i) => (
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
    padding: 18,
    borderWidth: 1,
    borderColor: '#222',
    borderLeftWidth: 4,
    borderLeftColor: GOLD,
    marginBottom: 16,
    marginHorizontal: 16,
    // Floating shadow for premium feel
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 5,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    gap: 10,
  },
  aiIcon: {
    width: 26,
    height: 26,
    borderRadius: 13,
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
    letterSpacing: 2,
  },
  confBadge: {
    marginLeft: 'auto',
    backgroundColor: '#0A1A2F',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#1A334A',
  },
  confTxt: {
    color: '#3498DB',
    fontSize: 9,
    fontWeight: '800',
  },
  subTitle: {
    color: '#FFF',
    fontSize: 18,
    fontWeight: '900',
    marginBottom: 8,
    letterSpacing: -0.5,
  },
  briefingContainer: {
    marginBottom: 12,
    paddingRight: 8,
  },
  briefingText: {
    color: '#CCC',
    fontSize: 14,
    lineHeight: 22,
    fontWeight: '500',
  },
  nutritionBox: {
    backgroundColor: '#161616',
    borderRadius: 10,
    padding: 12,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#222',
  },
  nutriLabel: {
    color: '#555',
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 1,
    marginBottom: 4,
  },
  nutriText: {
    color: '#FFF',
    fontSize: 12,
    lineHeight: 18,
    fontWeight: '600',
  },
  reasonBox: {
    gap: 10,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  dot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: GOLD,
    marginTop: 7,
  },
  reasonText: {
    color: '#888',
    fontSize: 13,
    lineHeight: 19,
    flex: 1,
    fontWeight: '500',
  },
});
