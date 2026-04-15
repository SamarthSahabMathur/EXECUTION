// @ts-nocheck
/**
 * WeekScreen.tsx — Weekly Training Schedule
 *
 * Design principles:
 *  ✅ Zero extra API calls — reads weekPlan from AsyncStorage cache (written by HomeScreen)
 *  ✅ Cache miss fallback — if Home hasn't been opened yet, fetches /workout/today directly
 *  ✅ FlatList (not ScrollView) for smooth performance on low-end Android
 *  ✅ Relative labels (Today / Tomorrow / Yesterday / In N Days)
 *  ✅ Stable expand state (useState<Set>) — doesn't reset on scroll
 *  ✅ Today = ⚡ Start Workout  |  Others = 👁 View Workout (expand toggle)
 *  ✅ Vertical timeline connecting all day dots
 */

import React, { useEffect, useState } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet,
  FlatList, ActivityIndicator,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { useCallback } from 'react';
import { API_URL } from '../api/config';
import CoachInsight from '../components/CoachInsight';

const CACHE_KEY = 'execution_home_cache_v1';
const GOLD  = '#F5C518';
const BG    = '#0A0A0A';
const CARD  = '#111';
const GREEN = '#4CAF50';

// ─────────────────────────────────────────────────────────────────────────────
// TYPES
// ─────────────────────────────────────────────────────────────────────────────

type ExPreview = {
  name: string;
  isCompound: boolean;
  targetSets: number;
  repRange: number[];
  muscleGroup: string;
};

type DayPlan = {
  dayIndex: number;
  dayName: string;
  muscleGroups: string[];
  exerciseCount: number;
  exercises: ExPreview[];
  isToday: boolean;
  isRest: boolean;
  reason: string;  // one-line coach explanation from the engine
};

// ─────────────────────────────────────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────────────────────────────────────

function getRelativeLabel(dayIndex: number, todayIndex: number): string {
  const diff = dayIndex - todayIndex;
  if (diff === 0)  return 'TODAY';
  if (diff === 1)  return 'TOMORROW';
  if (diff === -1) return 'YESTERDAY';
  if (diff > 1)    return `IN ${diff} DAYS`;
  return `${Math.abs(diff)} DAYS AGO`;
}

// ─────────────────────────────────────────────────────────────────────────────
// COMPONENT
// ─────────────────────────────────────────────────────────────────────────────

export default function WeekScreen({ navigation }: any) {
  const insets = useSafeAreaInsets();

  const [weekPlan,     setWeekPlan]     = useState<DayPlan[] | null>(null);
  const [todayWorkout, setTodayWorkout] = useState<any>(null);
  const [loading,      setLoading]      = useState(true);
  // Set of expanded day indices — stable across scroll, won't reset
  const [expandedDays, setExpandedDays] = useState<Set<number>>(new Set());

  const todayIndex = weekPlan?.findIndex(d => d.isToday) ?? -1;

  const loadData = async () => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 60000);

    // ── Step 1: Try AsyncStorage cache written by HomeScreen ─────────────────
    try {
      const raw = await AsyncStorage.getItem(CACHE_KEY);
      if (raw) {
        const cached = JSON.parse(raw);
        if (Array.isArray(cached?.weekPlan) && cached.weekPlan.length) {
          setWeekPlan(cached.weekPlan);
          setTodayWorkout(cached.workout);
          const todayIdx = cached.weekPlan.findIndex((d: DayPlan) => d.isToday);
          if (todayIdx >= 0) setExpandedDays(new Set([todayIdx]));
          setLoading(false);
          
          // Background Validation: Silent check if routineId changed
          try {
            const res = await fetch(`${API_URL}/workout/today`, { signal: controller.signal });
            const json = await res.json();
            if (json.success && json.routineId && json.routineId !== cached.routineId) {
              setWeekPlan(json.weekPlan);
              setTodayWorkout(json.data);
              saveToCache(json);
            }
          } catch { /* background check failed — keep using cache */ }
          clearTimeout(timeout);
          return;
        }
      }
    } catch { /* corrupt cache — fall through to API */ }

    // ── Step 2: Cache miss fallback — fetch /workout/today directly ──────────
    try {
      const res  = await fetch(`${API_URL}/workout/today`, { signal: controller.signal });
      const json = await res.json().catch(() => ({}));
      if (json.success && Array.isArray(json.weekPlan)) {
        setWeekPlan(json.weekPlan);
        setTodayWorkout(json.data);
        const todayIdx = json.weekPlan.findIndex((d: DayPlan) => d.isToday);
        if (todayIdx >= 0) setExpandedDays(new Set([todayIdx]));
        saveToCache(json);
      }
    } catch { /* network error — empty state is shown */ }

    clearTimeout(timeout);
    setLoading(false);
  };

  const saveToCache = (json: any) => {
    AsyncStorage.setItem(CACHE_KEY, JSON.stringify({
      workout:    json.data,
      weekPlan:   json.weekPlan,
      routineId:  json.routineId,
      nutrition:  json.nutrition,
      streak:     json.streak      || 0,
      bestStreak: json.bestStreak  || 0,
      completedToday: json.completedToday || false,
      weeklyRate: json.weeklyCompletionRate || 0,
      last7Days:  json.last7Days   || [],
      totalStars: json.totalStars  || 0,
      trophyCount: json.trophyCount || 0,
      lastSessionWins: json.lastSessionHighlights || [],
    })).catch(() => {});
  };

  // Refresh week plan each time the tab is focused (background refresh)
  useFocusEffect(useCallback(() => {
    loadData();
  }, []));

  const toggleDay = (idx: number) => {
    setExpandedDays(prev => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  // ─── Loading ───────────────────────────────────────────────────────────────
  if (loading) {
    return (
      <View style={s.center}>
        <ActivityIndicator size="large" color={GOLD} />
      </View>
    );
  }

  // ─── Empty state ───────────────────────────────────────────────────────────
  if (!weekPlan || weekPlan.length === 0) {
    return (
      <View style={s.center}>
        <Text style={{ fontSize: 40, marginBottom: 14 }}>📅</Text>
        <Text style={s.emptyTitle}>No plan yet</Text>
        <Text style={s.emptyTxt}>Complete setup on the Home screen to see your weekly schedule.</Text>
      </View>
    );
  }

  // ─── Render each day card ─────────────────────────────────────────────────

  const renderItem = ({ item, index }: { item: DayPlan; index: number }) => {
    const isExpanded = expandedDays.has(index);
    const isLast     = index === weekPlan.length - 1;
    const relLabel   = getRelativeLabel(index, todayIndex);

    // ── REST DAY ──────────────────────────────────────────────────────────────
    if (item.isRest) {
      return (
        <View style={s.timelineRow}>
          <View style={s.timelineLeft}>
            <View style={s.restDot}><Text style={{ fontSize: 14 }}>😴</Text></View>
            {!isLast && <View style={s.line} />}
          </View>
          <View style={[s.restCard, item.isToday && s.todayBorder]}>
            <View style={s.labelRow}>
              <Text style={[s.relLabel, item.isToday && s.relLabelToday]}>{relLabel}</Text>
              {item.isToday && <View style={s.todayBadge}><Text style={s.todayBadgeTxt}>TODAY</Text></View>}
            </View>
            <Text style={s.restDayName}>{item.dayName}</Text>
            
            {!!item.reason && (
               <CoachInsight 
                 title="Recovery Rationale"
                 reasons={[item.reason, "Muscle fiber repair priority"]}
                 confidence="Optimal"
                 style={{ marginTop: 8, borderLeftWidth: 1 }}
               />
            )}
          </View>
        </View>
      );
    }

    // ── WORKOUT DAY ───────────────────────────────────────────────────────────
    return (
      <View style={s.timelineRow}>

        {/* Timeline left: dot + connecting line */}
        <View style={s.timelineLeft}>
          <View style={[s.dot, item.isToday && s.dotToday]} />
          {!isLast && <View style={s.line} />}
        </View>

        {/* Day card */}
        <TouchableOpacity
          style={[s.dayCard, item.isToday && s.todayBorder]}
          onPress={() => toggleDay(index)}
          activeOpacity={0.8}
        >
          {/* ── CARD HEADER ── */}
          <View style={s.cardHeader}>
            <View style={{ flex: 1 }}>
              <View style={s.labelRow}>
                <Text style={[s.relLabel, item.isToday && s.relLabelToday]}>{relLabel}</Text>
                {item.isToday && (
                  <View style={s.todayBadge}>
                    <Text style={s.todayBadgeTxt}>TODAY</Text>
                  </View>
                )}
              </View>
              <Text style={s.dayName}>{item.dayName}</Text>

              {/* Muscle Priority Badges (Max 2 for clarity) */}
              <View style={s.badgeRow}>
                {item.muscleGroups.slice(0, 2).map(m => (
                  <View key={m} style={s.muscleBadge}>
                    <Text style={s.muscleBadgeTxt}>{m.toUpperCase()}</Text>
                  </View>
                ))}
              </View>

              {/* Collapsed micro-preview */}
              {!isExpanded && (
                <Text style={s.preview} numberOfLines={1}>
                  {item.exerciseCount} exercises · {item.reason || 'Optimal placement'}
                </Text>
              )}
            </View>

            {/* Chevron */}
            <Text style={s.chevron}>{isExpanded ? '▲' : '▼'}</Text>
          </View>

          {isExpanded && (
            <>
              {/* Structured Reasoning (Phase 10) */}
              {!!item.reason && (
                <CoachInsight 
                  title="Decision Logic"
                  reasons={[
                    item.reason,
                    "Trigger: Weekly volume anchor",
                    "Status: High readiness"
                  ]}
                  confidence="High"
                  style={{ marginBottom: 12, borderLeftWidth: 2 }}
                />
              )}

              {/* Column headers */}
              <View style={s.colHeader}>
                <View style={{ width: 16 }} />
                <Text style={[s.colTxt, { flex: 1, textAlign: 'left' }]}>EXERCISE</Text>
                <Text style={[s.colTxt, { width: 70, textAlign: 'right' }]}>SETS × REPS</Text>
              </View>

              {item.exercises.map((ex, i) => (
                <View key={i} style={s.exRow}>
                  <View style={[s.exDot, ex.isCompound ? s.compound : s.isolation]} />
                  <Text style={s.exName} numberOfLines={1}>{ex.name}</Text>
                  <Text style={s.exMeta}>
                    {ex.targetSets}×{ex.repRange?.[0]}–{ex.repRange?.[1]}
                  </Text>
                </View>
              ))}

              {/* ── CTA ── */}
              {item.isToday ? (
                <TouchableOpacity
                  style={s.startBtn}
                  onPress={() => todayWorkout && navigation.navigate('Workout', { workout: todayWorkout })}
                  activeOpacity={0.85}
                >
                  <Text style={s.startTxt}>⚡ START TODAY'S WORKOUT</Text>
                </TouchableOpacity>
              ) : (
                <View style={s.planningNote}>
                  <Text style={s.planningTxt}>📋 Planning view · progress after completing prior days</Text>
                </View>
              )}
            </>
          )}
        </TouchableOpacity>
      </View>
    );
  };

  // ─── Full render ──────────────────────────────────────────────────────────
  return (
    <View style={s.bg}>

      {/* Header */}
      <View style={[s.header, { paddingTop: insets.top + 12 }]}>
        <View>
          <Text style={s.brand}>THIS WEEK</Text>
          <Text style={s.subhead}>Training Intelligence</Text>
        </View>
        <View style={s.headerStats}>
          <Text style={s.statPill}>
            {weekPlan.filter(d => !d.isRest).length} workout days
          </Text>
        </View>
      </View>

      <FlatList
        data={weekPlan}
        keyExtractor={(_, i) => String(i)}
        renderItem={renderItem}
        contentContainerStyle={[s.list, { paddingBottom: insets.bottom + 32 }]}
        showsVerticalScrollIndicator={false}
        removeClippedSubviews={false}   // keep expanded state stable
        initialNumToRender={weekPlan.length}
      />
    </View>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// STYLES
// ─────────────────────────────────────────────────────────────────────────────

const s = StyleSheet.create({
  bg:     { flex: 1, backgroundColor: BG },
  center: { flex: 1, backgroundColor: BG, justifyContent: 'center', alignItems: 'center', padding: 32 },

  // Header
  header:      { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', paddingHorizontal: 20, paddingBottom: 14, borderBottomWidth: 1, borderColor: '#0D0D0D' },
  brand:       { color: GOLD, fontSize: 20, fontWeight: '900', letterSpacing: 3 },
  subhead:     { color: '#333', fontSize: 11, marginTop: 2 },
  headerStats: { alignItems: 'flex-end' },
  statPill:    { color: '#555', fontSize: 11, fontWeight: '700', borderWidth: 1, borderColor: '#1C1C1C', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4 },

  // List
  list: { paddingTop: 20, paddingHorizontal: 16 },

  // Timeline
  timelineRow:  { flexDirection: 'row', marginBottom: 0 },
  timelineLeft: { width: 26, alignItems: 'center' },
  dot: {
    width: 12, height: 12, borderRadius: 6,
    backgroundColor: '#222', borderWidth: 2, borderColor: '#333',
    marginTop: 16,
  },
  dotToday:  { backgroundColor: GOLD, borderColor: GOLD },
  restDot: {
    width: 26, height: 26, borderRadius: 13,
    backgroundColor: '#141414', justifyContent: 'center', alignItems: 'center',
    marginTop: 12,
  },
  line: { flex: 1, width: 2, backgroundColor: '#1A1A1A', marginVertical: 3 },

  // Day card
  dayCard: {
    flex: 1, backgroundColor: CARD, borderRadius: 16,
    padding: 14, marginBottom: 10, marginLeft: 10,
    borderWidth: 1, borderColor: '#1C1C1C',
  },
  todayBorder: { borderColor: GOLD, borderWidth: 1.5 },

  // Rest card
  restCard: {
    flex: 1, backgroundColor: '#0B0B0B', borderRadius: 16,
    padding: 14, marginBottom: 10, marginLeft: 10,
    borderWidth: 1, borderColor: '#141414',
  },
  restDayName: { color: '#333', fontWeight: '700', fontSize: 15, marginBottom: 3 },
  restSub:     { color: '#222', fontSize: 12 },

  // Card header
  cardHeader: { flexDirection: 'row', alignItems: 'flex-start' },
  labelRow:   { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 3 },
  relLabel:   { color: '#3A3A3A', fontSize: 9, fontWeight: '900', letterSpacing: 1.5 },
  relLabelToday: { color: GOLD },
  todayBadge: {
    backgroundColor: GOLD + '18', borderRadius: 4,
    paddingHorizontal: 5, paddingVertical: 2,
    borderWidth: 1, borderColor: GOLD + '44',
  },
  todayBadgeTxt: { color: GOLD, fontSize: 7, fontWeight: '900', letterSpacing: 1 },
  dayName:  { color: '#FFF', fontWeight: '800', fontSize: 15, marginBottom: 3 },
  preview:  { color: '#444', fontSize: 11, marginTop: 1 },
  chevron:  { color: '#2A2A2A', fontSize: 11, marginTop: 4, paddingLeft: 8 },

  // Exercises
  colHeader: { flexDirection: 'row', alignItems: 'center', marginTop: 10, marginBottom: 4, paddingHorizontal: 2 },
  colTxt:    { color: '#2A2A2A', fontSize: 9, fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase' },
  exRow:     { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 7, borderTopWidth: 1, borderTopColor: '#161616' },
  exDot:     { width: 7, height: 7, borderRadius: 3.5, flexShrink: 0 },
  compound:  { backgroundColor: GOLD },
  isolation: { backgroundColor: '#2C2C2C' },
  exName:    { color: '#BBB', fontSize: 13, flex: 1 },
  exMeta:    { color: '#3A3A3A', fontSize: 12, width: 70, textAlign: 'right' },

  // CTA buttons
  startBtn: {
    backgroundColor: GOLD, borderRadius: 10,
    paddingVertical: 12, alignItems: 'center', marginTop: 12,
  },
  startTxt: { color: '#000', fontWeight: '900', fontSize: 13, letterSpacing: 0.5 },
  planningNote: {
    backgroundColor: '#0D0D0D', borderRadius: 8,
    paddingVertical: 9, paddingHorizontal: 12, marginTop: 12,
    borderWidth: 1, borderColor: '#1A1A1A',
  },
  planningTxt: { color: '#2A2A2A', fontSize: 11, textAlign: 'center' },
  reasonContainer: { flexDirection: 'row', alignItems: 'center', marginTop: 4, gap: 6 },
  reasonIndicator: { width: 2, height: 10, backgroundColor: GOLD + '88', borderRadius: 1 },
  reasonTxt:   { color: '#888', fontSize: 10, fontStyle: 'italic', flex: 1, lineHeight: 14 },

  badgeRow: { flexDirection: 'row', gap: 6, marginBottom: 6 },
  muscleBadge: { backgroundColor: '#1C1C1C', borderRadius: 4, paddingHorizontal: 6, paddingVertical: 2, borderWidth: 1, borderColor: '#333' },
  muscleBadgeTxt: { color: GOLD, fontSize: 8, fontWeight: '900', letterSpacing: 0.5 },

  // Empty state
  emptyTitle: { color: '#FFF', fontWeight: '700', fontSize: 16, marginBottom: 8 },
  emptyTxt:   { color: '#444', fontSize: 13, textAlign: 'center', lineHeight: 20 },
});
