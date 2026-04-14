// @ts-nocheck
import React, { useEffect, useState, useCallback } from 'react';
import {
  View, Text, ScrollView, StyleSheet, TouchableOpacity,
  ActivityIndicator, Alert, Modal, Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { API_URL } from '../api/config';

const GOLD = '#F5C518';
const BG   = '#0A0A0A';
const CARD = '#111';

const TROPHY_META: Record<string, { icon: string; desc: string }> = {
  first_blood:   { icon: '🩸', desc: 'Completed your very first workout' },
  iron_willed:   { icon: '🔥', desc: 'Maintained a 7-day training streak' },
  pr_crusher:    { icon: '💪', desc: 'Hit a new personal record' },
  flawless_week: { icon: '🏆', desc: 'Completed every planned workout this week' },
  the_grind:     { icon: '⚙️', desc: 'Pushed through a tough, ugly session' },
};

const ALL_TROPHY_IDS = ['first_blood', 'iron_willed', 'pr_crusher', 'flawless_week', 'the_grind'];

export default function ProfileScreen({ navigation }: any) {
  const insets = useSafeAreaInsets();

  const [profile,       setProfile]       = useState<any>(null);
  const [nutrition,     setNutrition]     = useState<any>(null);
  const [bodyWeightLog, setBodyWeightLog] = useState<{ date: string; weight: number }[]>([]);
  const [trophies,      setTrophies]      = useState<any[]>([]);
  const [totalStars,    setTotalStars]    = useState(0);
  const [totalWorkouts, setTotalWorkouts] = useState(0);
  const [streak,        setStreak]        = useState(0);
  const [bestStreak,    setBestStreak]    = useState(0);

  const [trend,         setTrend]         = useState<any>(null);
  const [adaptedCal,    setAdaptedCal]    = useState<number | null>(null);

  const [loading,       setLoading]       = useState(true);
  const [resetting,     setResetting]     = useState(false);

  const fetchProfile = async () => {
    setLoading(true);
    try {
      const [profRes, trendRes] = await Promise.all([
        fetch(`${API_URL}/user/profile`).then((r) => r.json()).catch(() => null),
        fetch(`${API_URL}/body-weight/trend`).then((r) => r.json()).catch(() => null),
      ]);

      if (profRes?.needsSetup) { navigation.replace('Setup'); return; }
      if (profRes?.success) {
        setProfile(profRes.profile);
        setNutrition(profRes.nutrition);
        setBodyWeightLog(profRes.bodyWeightLog || []);
        setTrophies(profRes.trophies || []);
        setTotalStars(profRes.totalStars || 0);
        setTotalWorkouts(profRes.totalWorkouts || 0);
        setStreak(profRes.streak || 0);
        setBestStreak(profRes.bestStreak || 0);
      }

      if (trendRes?.success) {
        setTrend(trendRes.trend);
        setAdaptedCal(trendRes.targetCalories || null);
      }
    } catch { /* silent */ } finally {
      setLoading(false);
    }
  };

  useFocusEffect(useCallback(() => { fetchProfile(); }, []));

  const doReset = async () => {
    setResetting(true);
    try {
      await fetch(`${API_URL}/user/reset`, { method: 'DELETE' });
      navigation.reset({ index: 0, routes: [{ name: 'Setup' }] });
    } catch {
      Alert.alert('Reset failed', 'Could not reset. Please try again.');
    } finally { setResetting(false); }
  };

  if (loading) {
    return (
      <View style={[s.center, { paddingTop: insets.top }]}>
        <ActivityIndicator size="large" color={GOLD} />
      </View>
    );
  }

  const earnedIds = new Set((trophies || []).map((t: any) => t.id));

  // Tiny body weight sparkline — text based (no chart lib needed)
  const bwSlice = bodyWeightLog.slice(-6);
  const bwMin   = bwSlice.length ? Math.min(...bwSlice.map((e) => e.weight)) : 0;
  const bwMax   = bwSlice.length ? Math.max(...bwSlice.map((e) => e.weight)) : 0;

  return (
    <View style={s.bg}>
      {/* Header */}
      <View style={[s.header, { paddingTop: insets.top + 12 }]}>
        <Text style={s.title}>PROFILE</Text>
        <Text style={s.starBadge}>⭐ {totalStars} stars</Text>
      </View>

      <ScrollView
        contentContainerStyle={[s.scroll, { paddingBottom: insets.bottom + 40 }]}
        showsVerticalScrollIndicator={false}
      >
        {/* ── BIO CARD ── */}
        {profile && (
          <View style={s.card}>
            <Text style={s.name}>{profile.name || 'Athlete'}</Text>
            <Text style={s.goalBadge}>{profile.goal} · {profile.experienceLevel}</Text>
            <View style={s.bioGrid}>
              <BioItem label="Weight"  value={`${profile.weight} kg`} />
              <BioItem label="Target"  value={`${profile.targetWeight} kg`} />
              <BioItem label="Height"  value={`${profile.height} cm`} />
              <BioItem label="Age"     value={`${profile.age} yrs`} />
              <BioItem label="Days/Wk" value={`${profile.daysPerWeek}`} />
              <BioItem label="Focus"   value={profile.trainingFocus || '-'} />
            </View>
          </View>
        )}

        {/* ── STREAK STATS ── */}
        <View style={s.statsRow}>
          <View style={[s.statCard, { flex: 1 }]}>
            <Text style={s.statNum}>{streak}</Text>
            <Text style={s.statLabel}>Streak 🔥</Text>
          </View>
          <View style={[s.statCard, { flex: 1 }]}>
            <Text style={s.statNum}>{bestStreak}</Text>
            <Text style={s.statLabel}>Best 🏅</Text>
          </View>
          <View style={[s.statCard, { flex: 1 }]}>
            <Text style={s.statNum}>{totalWorkouts}</Text>
            <Text style={s.statLabel}>Sessions</Text>
          </View>
        </View>

        {/* ── NUTRITION TARGETS ── */}
        {nutrition && (
          <View style={s.card}>
            <Text style={s.cardTitle}>Nutrition Targets</Text>
            <View style={s.nutriRow}>
              <NutriItem
                label="Protein"
                val={`${nutrition.proteinLoggedGrams} / ${nutrition.proteinTargetGrams} g`}
                pct={nutrition.proteinTargetGrams > 0
                  ? (nutrition.proteinLoggedGrams / nutrition.proteinTargetGrams)
                  : 0}
                color={GOLD}
              />
              {nutrition.calorieTarget > 0 && (
                <NutriItem
                  label="Calories"
                  val={`${nutrition.caloriesLogged} / ${nutrition.calorieTarget} kcal`}
                  pct={nutrition.caloriesLogged / nutrition.calorieTarget}
                  color="#FF9F43"
                />
              )}
            </View>
            {adaptedCal && adaptedCal !== nutrition.calorieTarget && (
              <Text style={s.adaptNote}>
                ⚙️ Adapted to {adaptedCal} kcal based on weight trend
              </Text>
            )}
          </View>
        )}

        {/* ── BODY WEIGHT TREND ── */}
        <View style={s.card}>
          <Text style={s.cardTitle}>Body Weight Log</Text>
          {bwSlice.length < 2 ? (
            <Text style={s.emptyTxt}>Log at least 2 weeks of weight for trend analysis.</Text>
          ) : (
            <>
              <View style={s.bwSparkline}>
                {bwSlice.map((entry) => {
                  const pct = bwMax > bwMin
                    ? ((entry.weight - bwMin) / (bwMax - bwMin))
                    : 0.5;
                  const barH = Math.max(12, Math.round(pct * 60));
                  return (
                    <View key={entry.date} style={s.bwBar}>
                      <Text style={s.bwWeight}>{entry.weight}</Text>
                      <View style={[s.bwFill, { height: barH }]} />
                      <Text style={s.bwDate}>{entry.date.slice(5)}</Text>
                    </View>
                  );
                })}
              </View>
              {trend && (
                <View style={[s.trendMsg, trend.status === 'on_track' && s.trendGood]}>
                  <Text style={s.trendTxt}>{trend.message}</Text>
                </View>
              )}
            </>
          )}
        </View>

        {/* ── TROPHIES ── */}
        <View style={s.card}>
          <Text style={s.cardTitle}>Trophies ({earnedIds.size}/{ALL_TROPHY_IDS.length})</Text>
          <View style={s.trophyGrid}>
            {ALL_TROPHY_IDS.map((id) => {
              const meta    = TROPHY_META[id] || { icon: '🎖️', desc: '' };
              const earned  = earnedIds.has(id);
              const trophy  = (trophies || []).find((t: any) => t.id === id);
              return (
                <View key={id} style={[s.trophyCard, !earned && s.trophyLocked]}>
                  <Text style={s.trophyIcon}>{earned ? meta.icon : '🔒'}</Text>
                  <Text style={[s.trophyName, !earned && { color: '#333' }]}>
                    {id.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())}
                  </Text>
                  <Text style={[s.trophyDesc, !earned && { color: '#2A2A2A' }]}>
                    {earned ? meta.desc : 'Locked'}
                  </Text>
                  {earned && trophy?.earnedAt && (
                    <Text style={s.trophyDate}>
                      {new Date(trophy.earnedAt).toLocaleDateString()}
                    </Text>
                  )}
                </View>
              );
            })}
          </View>
        </View>

        {/* ── RESET ── */}
        <TouchableOpacity
          style={[s.resetBtn, resetting && { opacity: 0.7 }]}
          onPress={() =>
            Alert.alert('Reset App?', 'This will delete your profile and all history.', [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Reset', style: 'destructive', onPress: () => void doReset() },
            ])
          }
          disabled={resetting}
          activeOpacity={0.75}
        >
          {resetting
            ? <ActivityIndicator color="#000" />
            : <Text style={s.resetTxt}>⚠️ Reset App</Text>}
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

// ── Sub-components ─────────────────────────────────────────────────────────────

function BioItem({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ alignItems: 'center', flex: 1, minWidth: '30%' }}>
      <Text style={{ color: '#555', fontSize: 10, fontWeight: '700', textTransform: 'uppercase' }}>{label}</Text>
      <Text style={{ color: '#FFF', fontSize: 15, fontWeight: '800', marginTop: 2 }}>{value}</Text>
    </View>
  );
}

function NutriItem({ label, val, pct, color }: { label: string; val: string; pct: number; color: string }) {
  return (
    <View style={{ marginBottom: 14 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}>
        <Text style={{ color: '#888', fontSize: 12, fontWeight: '700' }}>{label}</Text>
        <Text style={{ color: '#DDD', fontSize: 12 }}>{val}</Text>
      </View>
      <View style={{ height: 5, backgroundColor: '#1C1C1C', borderRadius: 3 }}>
        <View style={{ height: '100%', borderRadius: 3, backgroundColor: color,
          width: `${Math.min(100, Math.round(pct * 100))}%` }} />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  bg:      { flex: 1, backgroundColor: BG },
  center:  { flex: 1, backgroundColor: BG, justifyContent: 'center', alignItems: 'center' },
  header:  { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
              paddingHorizontal: 16, paddingBottom: 12, borderBottomWidth: 1, borderColor: '#1A1A1A' },
  title:   { color: '#FFF', fontSize: 18, fontWeight: '900', letterSpacing: 3 },
  starBadge:{ color: GOLD, fontWeight: '800', fontSize: 14 },
  scroll:  { padding: 16 },

  card:     { backgroundColor: CARD, borderRadius: 16, padding: 16, marginBottom: 12,
               borderWidth: 1, borderColor: '#1C1C1C' },
  cardTitle:{ color: GOLD, fontSize: 12, fontWeight: '800', letterSpacing: 1.5,
               textTransform: 'uppercase', marginBottom: 14 },

  name:     { color: '#FFF', fontSize: 24, fontWeight: '900', marginBottom: 4 },
  goalBadge:{ color: GOLD, fontSize: 13, fontWeight: '700', marginBottom: 16 },
  bioGrid:  { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },

  statsRow: { flexDirection: 'row', gap: 10, marginBottom: 12 },
  statCard: { backgroundColor: CARD, borderRadius: 14, padding: 14, alignItems: 'center',
               borderWidth: 1, borderColor: '#1C1C1C' },
  statNum:  { color: GOLD, fontSize: 28, fontWeight: '900' },
  statLabel:{ color: '#888', fontSize: 11, fontWeight: '700', marginTop: 4 },

  nutriRow: {},
  adaptNote:{ color: '#888', fontSize: 12, marginTop: 8, fontStyle: 'italic' },

  // Body weight sparkline
  bwSparkline: { flexDirection: 'row', gap: 8, alignItems: 'flex-end', marginBottom: 12, height: 90 },
  bwBar:    { flex: 1, alignItems: 'center', gap: 4 },
  bwWeight: { color: '#888', fontSize: 9 },
  bwFill:   { width: '100%', backgroundColor: GOLD, borderRadius: 4 },
  bwDate:   { color: '#444', fontSize: 8 },
  trendMsg: { backgroundColor: '#1A1000', borderRadius: 10, padding: 10,
               borderWidth: 1, borderColor: '#3D2B00' },
  trendGood:{ backgroundColor: '#0D1A0D', borderColor: '#1A3C1A' },
  trendTxt: { color: '#FFB74D', fontSize: 13, lineHeight: 18 },

  // Trophies
  trophyGrid: { gap: 10 },
  trophyCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#161616',
                 borderRadius: 12, padding: 12, gap: 12, borderWidth: 1, borderColor: '#2A2A2A' },
  trophyLocked:{ opacity: 0.4 },
  trophyIcon: { fontSize: 26 },
  trophyName: { color: '#FFF', fontWeight: '700', fontSize: 14 },
  trophyDesc: { color: '#666', fontSize: 12, flex: 1 },
  trophyDate: { color: '#444', fontSize: 10 },

  resetBtn:{ minHeight: 52, borderRadius: 12, backgroundColor: '#2A0000',
              alignItems: 'center', justifyContent: 'center',
              borderWidth: 1, borderColor: '#5A0000', marginTop: 8 },
  resetTxt:{ color: '#FF6B6B', fontWeight: '800', fontSize: 15 },

  emptyTxt: { color: '#444', fontSize: 13, lineHeight: 20 },
});
