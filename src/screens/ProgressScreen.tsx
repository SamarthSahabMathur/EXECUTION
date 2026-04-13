/**
 * ProgressScreen — Shows per-exercise progress (weight over sessions).
 */
import React, { useEffect, useState } from 'react';
import {
  View, Text, ScrollView, StyleSheet, ActivityIndicator, TouchableOpacity,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { API_URL } from '../api/config';

type LastDay = { date: string; completed: boolean };
type StrengthRow = { exercise: string; change: string };

export default function ProgressScreen({ navigation }: any) {
  const insets = useSafeAreaInsets();
  const [summary, setSummary] = useState<{
    streak: number;
    bestStreak: number;
    totalWorkouts: number;
    weeklyCompletionRate: number;
    last7Days: LastDay[];
    strengthProgress: StrengthRow[];
  } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`${API_URL}/progress/summary`)
      .then(r => r.json())
      .then(json => {
        if (json.needsSetup) {
          navigation.replace('Setup');
          return;
        }
        if (json.success) {
          setSummary(json);
        } else {
          setSummary(null);
        }
      })
      .catch(() => setSummary(null))
      .finally(() => setLoading(false));
  }, []);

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
        {!summary ? (
          <View style={styles.emptyState}>
            <Text style={styles.emptyIcon}>🏋️</Text>
            <Text style={styles.emptyTitle}>No progress yet</Text>
            <Text style={styles.emptyText}>Complete your first workout to unlock progress.</Text>
          </View>
        ) : (
          <>
            <View style={styles.summaryCard}>
              <Text style={styles.summaryNum}>{summary.streak}</Text>
              <Text style={styles.summaryLabel}>Current Streak</Text>
              <Text style={styles.best}>Best: {summary.bestStreak} days</Text>
            </View>

            <View style={styles.exCard}>
              <Text style={styles.exName}>Consistency</Text>
              <Text style={styles.statVal}>{summary.weeklyCompletionRate}% this week</Text>
              <Text style={styles.statLabel}>{summary.totalWorkouts} total workouts</Text>
              <View style={styles.daysRow}>
                {summary.last7Days.map((d) => (
                  <View key={d.date} style={[styles.dayDot, d.completed ? styles.dayOn : styles.dayOff]} />
                ))}
              </View>
            </View>

            <View style={styles.exCard}>
              <Text style={styles.exName}>Strength Progress</Text>
              {summary.strengthProgress.length ? (
                summary.strengthProgress.map((row) => (
                  <Text key={row.exercise} style={styles.gainLine}>
                    {row.exercise}: {row.change}
                  </Text>
                ))
              ) : (
                <Text style={styles.emptyText}>No measurable gains yet.</Text>
              )}
            </View>
          </>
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
  best:          { color: '#888', fontSize: 13, marginTop: 6 },
  emptyState:    { alignItems: 'center', marginTop: 60 },
  emptyIcon:     { fontSize: 48, marginBottom: 16 },
  emptyTitle:    { color: '#FFF', fontSize: 20, fontWeight: '700', marginBottom: 8 },
  emptyText:     { color: '#555', fontSize: 14, textAlign: 'center' },
  exCard:        { backgroundColor: '#111', borderRadius: 14, padding: 16, marginBottom: 16, borderWidth: 1, borderColor: '#1E1E1E' },
  exName:        { color: '#00E5FF', fontSize: 16, fontWeight: '800', marginBottom: 12 },
  statVal:       { color: '#FFF', fontSize: 18, fontWeight: '800' },
  statLabel:     { color: '#666', fontSize: 12, marginTop: 4 },
  daysRow:       { flexDirection: 'row', gap: 8, marginTop: 12 },
  dayDot:        { width: 12, height: 12, borderRadius: 6 },
  dayOn:         { backgroundColor: '#00C853' },
  dayOff:        { backgroundColor: '#2A2A2A' },
  gainLine:      { color: '#DDD', fontSize: 14, lineHeight: 24 },
});
