/**
 * ProgressScreen — Shows per-exercise progress (weight over sessions).
 */
import React, { useEffect, useState } from 'react';
import {
  View, Text, ScrollView, StyleSheet,
  ActivityIndicator, TouchableOpacity,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { API_URL } from '../api/config';

type DataPoint = { date: string; avgWeight: number; avgReps: number };
type Summary   = { [exerciseName: string]: DataPoint[] };

export default function ProgressScreen({ navigation }: any) {
  const insets = useSafeAreaInsets();
  const [data,    setData]    = useState<Summary>({});
  const [total,   setTotal]   = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    console.log(`[SYS] Fetching progress at: ${API_URL}/progress`);
    fetch(`${API_URL}/progress`)
      .then(r => r.json())
      .then(json => {
        console.log('[SYS] FetchProgress response success:', json.success);
        if (json.success) {
          setData(json.data);
          setTotal(json.totalSessions);
        }
      })
      .catch(err => console.error('[SYS] FetchProgress error:', err))
      .finally(() => setLoading(false));
  }, []);

  const exercises = Object.keys(data);

  const renderMiniChart = (points: DataPoint[]) => {
    // Simple text-based weight progress bar
    if (points.length < 2) return null;
    const first = points[0].avgWeight;
    const last  = points[points.length - 1].avgWeight;
    const delta = Math.round((last - first) * 10) / 10;
    const sign  = delta >= 0 ? '+' : '';
    return (
      <Text style={[styles.delta, { color: delta >= 0 ? '#00C853' : '#FF5252' }]}>
        {sign}{delta} kg since start
      </Text>
    );
  };

  if (loading) {
    return (
      <View style={[styles.center, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        <ActivityIndicator size="large" color="#00E5FF" />
      </View>
    );
  }

  return (
    <View style={styles.bg}>
      <View style={[styles.header, { paddingTop: insets.top + 8, paddingLeft: 8 + insets.left, paddingRight: 8 + insets.right }]}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.backBtn}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          activeOpacity={0.7}
        >
          <Text style={styles.backText}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.title}>PROGRESS</Text>
        <View style={{ width: 60 }} />
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          { paddingBottom: insets.bottom + 24, paddingLeft: 16 + insets.left, paddingRight: 16 + insets.right },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Summary Banner */}
        <View style={styles.summaryCard}>
          <Text style={styles.summaryNum}>{total}</Text>
          <Text style={styles.summaryLabel}>Total Sessions</Text>
        </View>

        {exercises.length === 0 ? (
          <View style={styles.emptyState}>
            <Text style={styles.emptyIcon}>🏋️</Text>
            <Text style={styles.emptyTitle}>No data yet</Text>
            <Text style={styles.emptyText}>Complete your first workout to see progress here.</Text>
          </View>
        ) : (
          exercises.map(exName => {
            const points = data[exName];
            const latest = points[points.length - 1];
            return (
              <View key={exName} style={styles.exCard}>
                <Text style={styles.exName}>{exName}</Text>
                <View style={styles.exStats}>
                  <View style={styles.statBox}>
                    <Text style={styles.statVal}>{latest.avgWeight} kg</Text>
                    <Text style={styles.statLabel}>Latest</Text>
                  </View>
                  <View style={styles.statBox}>
                    <Text style={styles.statVal}>{Math.round(latest.avgReps)}</Text>
                    <Text style={styles.statLabel}>Avg Reps</Text>
                  </View>
                  <View style={styles.statBox}>
                    <Text style={styles.statVal}>{points.length}</Text>
                    <Text style={styles.statLabel}>Sessions</Text>
                  </View>
                </View>
                {renderMiniChart(points)}

                {/* Inline history */}
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.historyScroll}>
                  {[...points].reverse().slice(0, 8).map((p, i) => (
                    <View key={i} style={styles.historyDot}>
                      <Text style={styles.historyWeight}>{p.avgWeight}</Text>
                      <Text style={styles.historyDate}>{new Date(p.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</Text>
                    </View>
                  ))}
                </ScrollView>
              </View>
            );
          })
        )}

        <View style={{ height: 40 }} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  bg:            { flex: 1, backgroundColor: '#0A0A0A' },
  center:        { flex: 1, backgroundColor: '#0A0A0A', justifyContent: 'center', alignItems: 'center' },
  header:        { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingBottom: 14, borderBottomWidth: 1, borderColor: '#1A1A1A' },
  backBtn:       { paddingVertical: 10, paddingHorizontal: 8, minWidth: 88, minHeight: 44, justifyContent: 'center' },
  backText:      { color: '#00E5FF', fontWeight: '700', fontSize: 14 },
  title:         { color: '#FFF', fontSize: 16, fontWeight: '900', letterSpacing: 3 },
  scroll:        { paddingTop: 12, flexGrow: 1 },
  summaryCard:   { backgroundColor: '#111', borderRadius: 14, padding: 20, alignItems: 'center', marginBottom: 20, borderWidth: 1, borderColor: '#1E1E1E' },
  summaryNum:    { color: '#00E5FF', fontSize: 42, fontWeight: '900' },
  summaryLabel:  { color: '#444', fontSize: 13, marginTop: 4 },
  emptyState:    { alignItems: 'center', marginTop: 60 },
  emptyIcon:     { fontSize: 48, marginBottom: 16 },
  emptyTitle:    { color: '#FFF', fontSize: 20, fontWeight: '700', marginBottom: 8 },
  emptyText:     { color: '#555', fontSize: 14, textAlign: 'center' },
  exCard:        { backgroundColor: '#111', borderRadius: 14, padding: 16, marginBottom: 16, borderWidth: 1, borderColor: '#1E1E1E' },
  exName:        { color: '#00E5FF', fontSize: 16, fontWeight: '800', marginBottom: 12 },
  exStats:       { flexDirection: 'row', marginBottom: 8 },
  statBox:       { flex: 1, alignItems: 'center' },
  statVal:       { color: '#FFF', fontSize: 18, fontWeight: '800' },
  statLabel:     { color: '#444', fontSize: 11, marginTop: 2 },
  delta:         { fontSize: 13, fontWeight: '700', marginBottom: 12 },
  historyScroll: { marginTop: 8 },
  historyDot:    { backgroundColor: '#161616', borderRadius: 8, padding: 10, marginRight: 8, alignItems: 'center', minWidth: 60, borderWidth: 1, borderColor: '#2A2A2A' },
  historyWeight: { color: '#FFF', fontWeight: '800', fontSize: 14 },
  historyDate:   { color: '#444', fontSize: 10, marginTop: 4 },
});
