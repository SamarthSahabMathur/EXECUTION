// @ts-nocheck
import React, { useEffect, useState } from 'react';
import {
  View, Text, ScrollView, StyleSheet, ActivityIndicator, TouchableOpacity, Dimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path, Rect, Circle } from 'react-native-svg';
import { API_URL } from '../api/config';

const GOLD = '#F5C518';
const BG   = '#0A0A0A';
const CARD = '#111';
const { width: SCREEN_WIDTH } = Dimensions.get('window');

type LastDay     = { date: string; completed: boolean };
type StrengthRow = { exercise: string; change: string };

export default function ProgressScreen({ navigation }: any) {
  const insets = useSafeAreaInsets();
  const [summary, setSummary] = useState<any>(null);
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

  // Helper: Render SVG Sparkline
  const renderReadinessSparkline = (data: any[]) => {
    if (!data || data.length < 2) return null;
    const h = 60;
    const w = SCREEN_WIDTH - 64;
    const maxVal = 100;
    const minVal = 0;
    const step = w / (data.length - 1);
    
    let d = `M 0 ${h - (data[0].score / maxVal) * h}`;
    data.forEach((p, i) => {
      const x = i * step;
      const y = h - (p.score / maxVal) * h;
      d += ` L ${x} ${y}`;
    });

    return (
      <View style={s.chartBox}>
        <Svg height={h} width={w}>
          <Path d={d} fill="none" stroke={GOLD} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          {data.map((p, i) => (
             <Circle key={i} cx={i * step} cy={h - (p.score / maxVal) * h} r="3" fill={GOLD} />
          ))}
        </Svg>
      </View>
    );
  };

  // Helper: Render Muscle Heatmap
  const renderMuscleGrid = (map: any[]) => {
    if (!map) return null;
    return (
      <View style={s.grid}>
        {map.map((m, i) => {
          let color = '#222';
          if (m.status === 'prime') color = '#2ECC71';      // Vibrant Green
          if (m.status === 'recovering') color = '#F1C40F'; // Gold
          if (m.status === 'fatigued') color = '#E74C3C';   // Red
          
          return (
            <View key={m.name} style={s.gridCell}>
              <View style={[s.indicator, { backgroundColor: color, opacity: m.score / 100 + 0.2 }]} />
              <Text style={s.cellLabel} numberOfLines={1}>{m.name.toUpperCase()}</Text>
              <Text style={s.cellScore}>{m.score}%</Text>
            </View>
          );
        })}
      </View>
    );
  };

  return (
    <View style={s.bg}>
      <View style={[s.header, { paddingTop: insets.top + 12 }]}>
        <Text style={s.title}>ATHLETE INTELLIGENCE</Text>
      </View>

      <ScrollView
        contentContainerStyle={[s.scroll, { paddingBottom: insets.bottom + 24 }]}
        showsVerticalScrollIndicator={false}
      >
        {!summary ? (
          <View style={s.emptyState}>
             {/* ... empty state ... */}
          </View>
        ) : (
          <>
            {/* NEW: Readiness Analytics Row */}
            <View style={s.analyticsRow}>
               <View style={[s.analyticCard, { flex: 1 }]}>
                  <Text style={s.cardTitle}>Readiness Trend (14d)</Text>
                  {renderReadinessSparkline(summary.analytics?.readinessHistory)}
               </View>
               <View style={[s.analyticCard, { width: 120, marginLeft: 12 }]}>
                  <Text style={s.cardTitle}>Forecast</Text>
                  <Text style={s.forecastScore}>{summary.analytics?.forecast?.tomorrowReadiness}%</Text>
                  <Text style={[s.forecastDelta, { color: summary.analytics?.forecast?.delta >= 0 ? '#2ECC71' : '#E74C3C' }]}>
                    {summary.analytics?.forecast?.delta >= 0 ? '+' : ''}{summary.analytics?.forecast?.delta}% recovery
                  </Text>
                  <Text style={s.forecastSub}>Tomorrow</Text>
               </View>
            </View>

            {/* Muscle Map */}
            <View style={s.card}>
              <Text style={s.cardTitle}>Muscular Fatigue Heatmap</Text>
              {renderMuscleGrid(summary.analytics?.muscleMap)}
            </View>

            {/* Core Stats */}
            <View style={s.topRow}>
              <View style={[s.statCard, { flex: 1 }]}>
                <Text style={s.statNum}>{summary.streak}</Text>
                <Text style={s.statLabel}>Streak 🔥</Text>
              </View>
              <View style={[s.statCard, { flex: 1 }]}>
                <Text style={s.statNum}>{summary.totalWorkouts}</Text>
                <Text style={s.statLabel}>Sessions</Text>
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
                </View>
              </View>
            )}

            {/* Strength Progress */}
            <View style={s.card}>
              <Text style={s.cardTitle}>Strength Gains</Text>
              {summary.strengthProgress && summary.strengthProgress.length ? (
                <View style={s.gainList}>
                  {summary.strengthProgress.map((row) => (
                    <View key={row.exercise} style={s.gainRow}>
                      <Text style={s.gainEx}>{row.exercise}</Text>
                      <Text style={s.gainVal}>{row.change}</Text>
                    </View>
                  ))}
                </View>
              ) : (
                <Text style={s.emptyTxt}>Compiling longitudinal data...</Text>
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
  title:  { color: '#FFF', fontSize: 16, fontWeight: '900', letterSpacing: 2 },
  scroll: { padding: 16, flexGrow: 1 },

  analyticsRow: { flexDirection: 'row', marginBottom: 12 },
  analyticCard: { backgroundColor: CARD, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: '#1C1C1C' },
  chartBox: { marginTop: 12, alignItems: 'center' },
  
  forecastScore: { color: GOLD, fontSize: 28, fontWeight: '900', marginTop: 4 },
  forecastDelta: { fontSize: 12, fontWeight: '800', marginTop: 2 },
  forecastSub:   { color: '#555', fontSize: 10, marginTop: 4, textTransform: 'uppercase' },

  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  gridCell: { width: (SCREEN_WIDTH - 64) / 4, backgroundColor: '#161616', borderRadius: 8, padding: 8, alignItems: 'center', borderWidth: 1, borderColor: '#1C1C1C' },
  indicator: { width: '100%', height: 4, borderRadius: 2, marginBottom: 6 },
  cellLabel: { color: '#666', fontSize: 8, fontWeight: '900' },
  cellScore: { color: '#FFF', fontSize: 12, fontWeight: '700', marginTop: 2 },

  topRow: { flexDirection: 'row', gap: 10, marginBottom: 12 },
  statCard:{ backgroundColor: CARD, borderRadius: 14, padding: 14, alignItems: 'center', borderWidth: 1, borderColor: '#1C1C1C' },
  statNum: { color: GOLD, fontSize: 32, fontWeight: '900' },
  statLabel:{ color: '#FFF', fontSize: 12, fontWeight: '700', marginTop: 2 },

  card:      { backgroundColor: CARD, borderRadius: 16, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: '#1C1C1C' },
  cardTitle: { color: GOLD, fontSize: 10, fontWeight: '900', letterSpacing: 1.5, textTransform: 'uppercase', marginBottom: 12 },

  gainList: { gap: 10 },
  gainRow:  { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#161616', borderRadius: 10, padding: 12 },
  gainEx:   { color: '#DDD', fontSize: 13, fontWeight: '600' },
  gainVal:  { color: GOLD, fontWeight: '900', fontSize: 13 },

  emptyState: { alignItems: 'center', padding: 40 },
  emptyTxt:   { color: '#555', fontSize: 13, textAlign: 'center', fontStyle: 'italic' },
});
