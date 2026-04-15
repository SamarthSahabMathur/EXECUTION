// @ts-nocheck
import React, { useEffect, useState } from 'react';
import {
  View, Text, ScrollView, StyleSheet, ActivityIndicator, TouchableOpacity,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { API_URL } from '../api/config';

const GOLD = '#F5C518';
const BG   = '#0A0A0A';
const CARD = '#111';

type LastDay     = { date: string; completed: boolean };
type StrengthRow = { exercise: string; change: string };

export default function ProgressScreen({ navigation }: any) {
  const insets = useSafeAreaInsets();
  const [summary, setSummary] = useState<{
    streak: number; bestStreak: number; totalWorkouts: number;
    weeklyCompletionRate: number; last7Days: LastDay[];
    strengthProgress: StrengthRow[];
    totalStars: number; trophyCount: number;
    totalVolumeTons: number;
  } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`${API_URL}/progress/summary`)
      .then((r) => r.json())
      .then((json) => {
        if (json.needsSetup) { navigation.replace('Setup'); return; }
        if (json.success) setSummary(json);
        else setSummary(null);
      })
      .catch(() => setSummary(null))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <View style={[s.center, { paddingTop: insets.top }]}>
        <ActivityIndicator size="large" color={GOLD} />
      </View>
    );
  }

  return (
    <View style={s.bg}>
      {/* Header */}
      <View style={[s.header, { paddingTop: insets.top + 12 }]}>
        <Text style={s.title}>PROGRESS</Text>
      </View>

      <ScrollView
        contentContainerStyle={[s.scroll, { paddingBottom: insets.bottom + 24 }]}
        showsVerticalScrollIndicator={false}
      >
        {!summary ? (
          <View style={s.emptyState}>
            <View style={s.baselineIconWrap}>
               <Text style={s.emptyIcon}>🏗️</Text>
            </View>
            <Text style={s.emptyTitle}>Building your baseline</Text>
            <Text style={s.emptyTxt}>
              Complete 3 sessions to unlock deep{`\n`}performance and recovery trends.
            </Text>
            <View style={s.progressProgress}>
              <View style={[s.pBar, { width: '33%' }]} />
              <Text style={s.pTxt}>Learning session 1/3...</Text>
            </View>
          </View>
        ) : (
          <>
            {/* Streak + Stars + Workouts row */}
            <View style={s.topRow}>
              <View style={[s.statCard, { flex: 1 }]}>
                <Text style={s.statNum}>{summary.streak}</Text>
                <Text style={s.statLabel}>Streak 🔥</Text>
                <Text style={s.statSub}>Best: {summary.bestStreak}</Text>
              </View>
              <View style={[s.statCard, { flex: 1 }]}>
                <Text style={s.statNum}>{summary.totalWorkouts}</Text>
                <Text style={s.statLabel}>Sessions</Text>
                <Text style={s.statSub}>{summary.weeklyCompletionRate}% this week</Text>
              </View>
              <View style={[s.statCard, { flex: 1 }]}>
                <Text style={s.statNum}>{summary.totalStars ?? 0}</Text>
                <Text style={s.statLabel}>Stars ⭐</Text>
                <Text style={s.statSub}>🏆 {summary.trophyCount ?? 0} trophies</Text>
              </View>
            </View>

            {/* Volume card */}
            {(summary.totalVolumeTons || 0) > 0 && (
              <View style={[s.card, { flexDirection: 'row', alignItems: 'center', gap: 12 }]}>
                <Text style={{ fontSize: 28 }}>🏗️</Text>
                <View>
                  <Text style={s.cardTitle}>Total Volume Lifted</Text>
                  <Text style={{ color: GOLD, fontSize: 22, fontWeight: '900' }}>
                    {summary.totalVolumeTons.toFixed(1)} tonnes
                  </Text>
                  <Text style={{ color: '#555', fontSize: 11, marginTop: 2 }}>cumulative kg × reps ÷ 1000</Text>
                </View>
              </View>
            )}


            {/* 7-day dot strip */}
            <View style={s.card}>
              <Text style={s.cardTitle}>Last 7 Days</Text>
              <View style={s.dotRow}>
                {summary.last7Days.map((d) => (
                  <View key={d.date} style={{ alignItems: 'center', gap: 4 }}>
                    <View style={[s.dot, d.completed ? s.dotOn : s.dotOff]} />
                    <Text style={s.dotLabel}>{d.date.slice(5)}</Text>
                  </View>
                ))}
              </View>
            </View>

            {/* Strength Progress */}
            <View style={s.card}>
              <Text style={s.cardTitle}>Strength Gains</Text>
              {summary.strengthProgress.length ? (
                <View style={s.gainList}>
                  {summary.strengthProgress.map((row) => (
                    <View key={row.exercise} style={s.gainRow}>
                      <Text style={s.gainEx}>{row.exercise}</Text>
                      <Text style={s.gainVal}>{row.change}</Text>
                    </View>
                  ))}
                </View>
              ) : (
                <Text style={s.emptyTxt}>No measurable gains yet — keep training.</Text>
              )}
            </View>
          </>
        )}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  bg:     { flex: 1, backgroundColor: BG },
  center: { flex: 1, backgroundColor: BG, justifyContent: 'center', alignItems: 'center' },
  header: { paddingHorizontal: 16, paddingBottom: 12, borderBottomWidth: 1, borderColor: '#1A1A1A' },
  title:  { color: '#FFF', fontSize: 18, fontWeight: '900', letterSpacing: 3 },
  scroll: { padding: 16, flexGrow: 1 },

  topRow: { flexDirection: 'row', gap: 10, marginBottom: 12 },
  statCard:{ backgroundColor: CARD, borderRadius: 14, padding: 14, alignItems: 'center',
              borderWidth: 1, borderColor: '#1C1C1C' },
  statNum: { color: GOLD, fontSize: 32, fontWeight: '900' },
  statLabel:{ color: '#FFF', fontSize: 12, fontWeight: '700', marginTop: 2 },
  statSub: { color: '#555', fontSize: 11, marginTop: 4, textAlign: 'center' },

  card:      { backgroundColor: CARD, borderRadius: 14, padding: 16, marginBottom: 12,
                borderWidth: 1, borderColor: '#1C1C1C' },
  cardTitle: { color: GOLD, fontSize: 13, fontWeight: '800', letterSpacing: 1.5,
                textTransform: 'uppercase', marginBottom: 14 },

  dotRow:  { flexDirection: 'row', gap: 10, justifyContent: 'center', flexWrap: 'wrap' },
  dot:     { width: 12, height: 12, borderRadius: 6 },
  dotOn:   { backgroundColor: GOLD },
  dotOff:  { backgroundColor: '#2A2A2A' },
  dotLabel:{ color: '#444', fontSize: 9 },

  gainList: { gap: 10 },
  gainRow:  { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
               backgroundColor: '#161616', borderRadius: 10, padding: 12 },
  gainEx:   { color: '#DDD', fontSize: 14 },
  gainVal:  { color: GOLD, fontWeight: '800', fontSize: 14 },

  emptyState: { alignItems: 'center', marginTop: 60 },
  emptyIcon:  { fontSize: 48, marginBottom: 16 },
  emptyTitle: { color: '#FFF', fontSize: 20, fontWeight: '700', marginBottom: 8 },
  emptyTxt:   { color: '#555', fontSize: 14, textAlign: 'center', lineHeight: 20 },

  baselineIconWrap: { width: 80, height: 80, borderRadius: 40, backgroundColor: '#111', justifyContent: 'center', alignItems: 'center', marginBottom: 16, borderWidth: 1, borderColor: '#222' },
  progressProgress: { marginTop: 30, width: '100%', alignItems: 'center' },
  pBar: { height: 4, backgroundColor: GOLD, borderRadius: 2, marginBottom: 8 },
  pTxt: { color: GOLD, fontSize: 11, fontWeight: '800', letterSpacing: 1 },
});
