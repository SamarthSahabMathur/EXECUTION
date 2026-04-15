// @ts-nocheck
import React, { useEffect, useState, useCallback } from 'react';
import {
  View, Text, ScrollView, StyleSheet, TouchableOpacity,
  ActivityIndicator, Alert, Modal, TextInput, Platform,
  KeyboardAvoidingView,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { API_URL } from '../api/config';

const GOLD = '#F5C518';
const BG   = '#0A0A0A';
const CARD = '#111';
const AMBER = '#FFB74D';

// ── Trophy metadata ───────────────────────────────────────────────────────────

const TROPHY_META: Record<string, { icon: string; desc: string }> = {
  first_blood:   { icon: '🩸', desc: 'Completed your very first workout' },
  iron_willed:   { icon: '🔥', desc: 'Maintained a 7-day training streak'  },
  pr_crusher:    { icon: '💪', desc: 'Hit a new personal record'            },
  flawless_week: { icon: '🏆', desc: 'Completed every planned workout this week' },
  the_grind:     { icon: '⚙️', desc: 'Pushed through a tough, ugly session' },
};

const ALL_TROPHY_IDS = ['first_blood', 'iron_willed', 'pr_crusher', 'flawless_week', 'the_grind'];

// ── Rule-based AI Coach ───────────────────────────────────────────────────────

function buildCoachTips(profile: any, trend: any, streak: number): string[] {
  if (!profile) return [];
  const tips: string[] = [];
  const goal = String(profile.goal || '').toLowerCase();
  const level = String(profile.experienceLevel || '').toLowerCase();

  if (streak >= 7) tips.push('🔥 7-day streak — your habit is forming. Protect your consistency at all costs.');
  else if (streak <= 2) tips.push('📅 Log 3+ sessions this week to lock in the habit. Small steps compound.');

  if (trend?.status === 'too_slow' && goal.includes('fat')) tips.push('📉 Weight loss stalling. Check your calorie intake or add 10–15 min cardio post-session.');
  if (trend?.status === 'too_fast' && goal.includes('fat')) tips.push('⚠️ Losing too fast — increase protein to preserve muscle. Aim for 1.8–2g/kg.');
  if (trend?.status === 'too_slow' && (goal.includes('bulk') || goal.includes('gain'))) tips.push('📈 Bulk stalling. Add a calorie-dense snack (rice + chicken) post-workout.');

  if (level.includes('beginner')) tips.push('💡 As a beginner, technique beats weight. Focus on form — strength will follow naturally.');
  if (level.includes('advanced')) tips.push('⚡ Advanced lifters: ensure your deload weeks are planned every 4–6 weeks for recovery.');

  return tips.slice(0, 3);
}

// ── Editable fields config ────────────────────────────────────────────────────

const GOALS      = ['Fat Loss', 'Maintenance', 'Muscle Gain'];
const LEVELS     = ['Beginner', 'Intermediate', 'Advanced'];
const DAYS       = ['2', '3', '4', '5', '6'];
const ACTIVITY   = ['sedentary', 'light', 'moderate', 'active'];
const FOCUS      = ['Strength', 'Hypertrophy', 'Endurance'];

// ── Component ─────────────────────────────────────────────────────────────────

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

  // Edit modal state
  const [editOpen,   setEditOpen]   = useState(false);
  const [editSaving, setEditSaving] = useState(false);
  const [editForm,   setEditForm]   = useState<Record<string, any>>({});

  const fetchProfile = async () => {
    setLoading(true);
    try {
      const [profRes, trendRes] = await Promise.all([
        fetch(`${API_URL}/user/profile`).then(r => r.json()).catch(() => null),
        fetch(`${API_URL}/body-weight/trend`).then(r => r.json()).catch(() => null),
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
    } catch { /* silent */ } finally { setLoading(false); }
  };

  useFocusEffect(useCallback(() => { fetchProfile(); }, []));

  // Open edit modal with current values
  const openEdit = () => {
    setEditForm({
      name:            profile?.name           || '',
      weight:          String(profile?.weight  || ''),
      targetWeight:    String(profile?.targetWeight || ''),
      height:          String(profile?.height  || ''),
      age:             String(profile?.age     || ''),
      goal:            profile?.goal           || GOALS[0],
      experienceLevel: profile?.experienceLevel|| LEVELS[0],
      daysPerWeek:     String(profile?.daysPerWeek || '3'),
      activityLevel:   profile?.activityLevel  || 'light',
      trainingFocus:   profile?.trainingFocus  || 'Hypertrophy',
    });
    setEditOpen(true);
  };

  const saveEdit = async () => {
    setEditSaving(true);
    try {
      const payload: any = { ...editForm };
      if (payload.weight)       payload.weight       = parseFloat(payload.weight);
      if (payload.targetWeight) payload.targetWeight = parseFloat(payload.targetWeight);
      if (payload.height)       payload.height       = parseFloat(payload.height);
      if (payload.age)          payload.age          = parseInt(payload.age, 10);
      if (payload.daysPerWeek)  payload.daysPerWeek  = parseInt(payload.daysPerWeek, 10);

      const res  = await fetch(`${API_URL}/user/profile`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (json.success) {
        setEditOpen(false);
        await fetchProfile();
      } else {
        Alert.alert('Save failed', json.error || 'Could not update profile.');
      }
    } catch {
      Alert.alert('Error', 'Network error.');
    } finally { setEditSaving(false); }
  };

  const doReset = async () => {
    setResetting(true);
    try {
      await fetch(`${API_URL}/user/reset`, { method: 'DELETE' });
      // Clear local cache so next user doesn't see stale data
      await AsyncStorage.removeItem('execution_home_cache_v1').catch(() => {});
      navigation.reset({ index: 0, routes: [{ name: 'Setup' }] });
    } catch {
      Alert.alert('Reset failed', 'Try again.');
    } finally { setResetting(false); }
  };

  if (loading) {
    return (
      <View style={[s.center, { paddingTop: insets.top }]}>
        <ActivityIndicator size="large" color={GOLD} />
      </View>
    );
  }

  const earnedIds  = new Set((trophies || []).map((t: any) => t.id));
  const coachTips  = buildCoachTips(profile, trend, streak);
  const bwSlice    = bodyWeightLog.slice(-6);
  const bwMin      = bwSlice.length ? Math.min(...bwSlice.map(e => e.weight)) : 0;
  const bwMax      = bwSlice.length ? Math.max(...bwSlice.map(e => e.weight)) : 0;

  const Chip = ({ label, active, onPress, sub, full }: { label: string; active: boolean; onPress: () => void; sub?: string; full?: boolean }) => (
    <TouchableOpacity key={label} style={[s.chip, active && s.chipOn, full ? { width: '100%' } : { flex: 1, minWidth: '45%' }]} onPress={onPress} activeOpacity={0.75}>
      <Text style={[s.chipTxt, active && s.chipTxtOn]}>{label.slice(0,1).toUpperCase() + label.slice(1)}</Text>
      {sub && <Text style={[s.chipSub, active && s.chipSubOn]}>{sub}</Text>}
    </TouchableOpacity>
  );

  return (
    <View style={s.bg}>
      {/* Header */}
      <View style={[s.header, { paddingTop: insets.top + 12 }]}>
        <Text style={s.title}>PROFILE</Text>
        <View style={s.headerRight}>
          <Text style={s.starBadge}>⭐ {totalStars}</Text>
          <TouchableOpacity style={s.editBtn} onPress={openEdit}>
            <Text style={s.editBtnTxt}>✏️ Edit</Text>
          </TouchableOpacity>
        </View>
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
              <BioItem label="Weight"   value={`${profile.weight} kg`} />
              <BioItem label="Target"   value={`${profile.targetWeight} kg`} />
              <BioItem label="Height"   value={`${profile.height} cm`} />
              <BioItem label="Age"      value={`${profile.age} yrs`} />
              <BioItem label="Days/Wk"  value={`${profile.daysPerWeek}`} />
              <BioItem label="Focus"    value={profile.trainingFocus || '–'} />
            </View>
          </View>
        )}

        {/* ── STATS ── */}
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

        {/* ── NUTRITION ── */}
        {nutrition && (
          <View style={s.card}>
            <Text style={s.cardTitle}>Nutrition Targets</Text>
            <NutriBar label="Protein" val={`${nutrition.proteinLoggedGrams} / ${nutrition.proteinTargetGrams} g`}
              pct={nutrition.proteinTargetGrams > 0 ? nutrition.proteinLoggedGrams / nutrition.proteinTargetGrams : 0} color={GOLD} />
            {nutrition.calorieTarget > 0 && (
              <NutriBar label="Calories" val={`${nutrition.caloriesLogged} / ${nutrition.calorieTarget} kcal`}
                pct={nutrition.caloriesLogged / nutrition.calorieTarget} color="#FF9F43" />
            )}
            {adaptedCal && adaptedCal !== nutrition.calorieTarget && (
              <Text style={s.adaptNote}>⚙️ Adapted target: {adaptedCal} kcal</Text>
            )}
          </View>
        )}

        {/* ── AI COACH TIPS ── */}
        {coachTips.length > 0 && (
          <View style={s.card}>
            <Text style={s.cardTitle}>Coach Tips</Text>
            {coachTips.map((tip, i) => (
              <View key={i} style={s.tipRow}>
                <Text style={s.tipTxt}>{tip}</Text>
              </View>
            ))}
          </View>
        )}

        {/* ── BODY WEIGHT SPARKLINE ── */}
        <View style={s.card}>
          <Text style={s.cardTitle}>Body Weight Log</Text>
          {bwSlice.length < 2 ? (
            <Text style={s.emptyTxt}>Log weight from the Home screen each week for trend analysis.</Text>
          ) : (
            <>
              <View style={s.bwSparkline}>
                {bwSlice.map((entry) => {
                  const pct = bwMax > bwMin ? (entry.weight - bwMin) / (bwMax - bwMin) : 0.5;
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
          {ALL_TROPHY_IDS.map((id) => {
            const meta    = TROPHY_META[id] || { icon: '🎖️', desc: '' };
            const earned  = earnedIds.has(id);
            const trophy  = (trophies || []).find((t: any) => t.id === id);
            return (
              <View key={id} style={[s.trophyCard, !earned && s.trophyLocked]}>
                <Text style={s.trophyIcon}>{earned ? meta.icon : '🔒'}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={[s.trophyName,  !earned && { color: '#333' }]}>
                    {id.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())}
                  </Text>
                  <Text style={[s.trophyDesc, !earned && { color: '#222' }]}>
                    {earned ? meta.desc : 'Locked'}
                  </Text>
                </View>
                {earned && trophy?.earnedAt && (
                  <Text style={s.trophyDate}>{new Date(trophy.earnedAt).toLocaleDateString()}</Text>
                )}
              </View>
            );
          })}
        </View>

        {/* ── RESET ── */}
        <TouchableOpacity
          style={[s.resetBtn, resetting && { opacity: 0.7 }]}
          onPress={() => Alert.alert('Reset App?', 'This will delete your profile and all history.', [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Reset', style: 'destructive', onPress: () => void doReset() },
          ])}
          disabled={resetting} activeOpacity={0.75}
        >
          {resetting
            ? <ActivityIndicator color="#000" />
            : <Text style={s.resetTxt}>⚠️ Reset App</Text>}
        </TouchableOpacity>
      </ScrollView>

      {/* ── EDIT PROFILE MODAL ────────────────────────────────────────────── */}
      <Modal visible={editOpen} transparent animationType="slide" onRequestClose={() => setEditOpen(false)}>
        <KeyboardAvoidingView style={s.modalBg} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={[s.modal, { paddingTop: insets.top + 16 }]}>
            <View style={s.modalHeader}>
              <Text style={s.modalTitle}>Edit Profile</Text>
              <TouchableOpacity onPress={() => setEditOpen(false)}>
                <Text style={{ color: '#666', fontSize: 20 }}>✕</Text>
              </TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              <EditLabel>Name</EditLabel>
              <TextInput style={s.editInput} value={editForm.name}
                onChangeText={v => setEditForm((f: any) => ({ ...f, name: v }))}
                placeholder="Your name" placeholderTextColor="#333" />

              <View style={s.row2}>
                <View style={{ flex: 1 }}>
                  <EditLabel>Weight (kg)</EditLabel>
                  <TextInput style={s.editInput} value={editForm.weight}
                    onChangeText={v => setEditForm((f: any) => ({ ...f, weight: v }))}
                    keyboardType="numeric" placeholder="75" placeholderTextColor="#333" />
                </View>
                <View style={{ flex: 1 }}>
                  <EditLabel>Target (kg)</EditLabel>
                  <TextInput style={s.editInput} value={editForm.targetWeight}
                    onChangeText={v => setEditForm((f: any) => ({ ...f, targetWeight: v }))}
                    keyboardType="numeric" placeholder="70" placeholderTextColor="#333" />
                </View>
              </View>

              <EditLabel>Goal</EditLabel>
              <View style={s.chipCol}>
                <Chip label="Fat Loss" sub="Weight management & toning" full active={editForm.goal === 'Fat Loss'} onPress={() => setEditForm((f: any) => ({ ...f, goal: 'Fat Loss' }))} />
                <Chip label="Maintenance" sub="Preserve muscle & energy" full active={editForm.goal === 'Maintenance'} onPress={() => setEditForm((f: any) => ({ ...f, goal: 'Maintenance' }))} />
                <Chip label="Muscle Gain" sub="Muscle growth focus" full active={editForm.goal === 'Muscle Gain'} onPress={() => setEditForm((f: any) => ({ ...f, goal: 'Muscle Gain' }))} />
              </View>

              <EditLabel>Experience</EditLabel>
              <View style={s.chipRow}>
                {LEVELS.map(l => <Chip key={l} label={l} active={editForm.experienceLevel === l} onPress={() => setEditForm((f: any) => ({ ...f, experienceLevel: l }))} />)}
              </View>

              <EditLabel>Days / Week</EditLabel>
              <View style={s.chipRow}>
                {DAYS.map(d => <Chip key={d} label={d} active={editForm.daysPerWeek === d} onPress={() => setEditForm((f: any) => ({ ...f, daysPerWeek: d }))} />)}
              </View>

              <EditLabel>Activity Level</EditLabel>
              <View style={s.chipRow}>
                {ACTIVITY.map(a => <Chip key={a} label={a} active={editForm.activityLevel === a} onPress={() => setEditForm((f: any) => ({ ...f, activityLevel: a }))} />)}
              </View>

              <EditLabel>Training Focus</EditLabel>
              <View style={s.chipCol}>
                <Chip label="Strength" sub="Max strength (3–6 reps)" full active={editForm.trainingFocus === 'Strength'} onPress={() => setEditForm((f: any) => ({ ...f, trainingFocus: 'Strength' }))} />
                <Chip label="Hypertrophy" sub="Muscle growth (8–12 reps)" full active={editForm.trainingFocus === 'Hypertrophy'} onPress={() => setEditForm((f: any) => ({ ...f, trainingFocus: 'Hypertrophy' }))} />
                <Chip label="Endurance" sub="Muscular endurance (12–20 reps)" full active={editForm.trainingFocus === 'Endurance'} onPress={() => setEditForm((f: any) => ({ ...f, trainingFocus: 'Endurance' }))} />
              </View>

              <TouchableOpacity style={[s.saveBtn, editSaving && { opacity: 0.7 }]}
                onPress={saveEdit} disabled={editSaving}>
                {editSaving
                  ? <ActivityIndicator color="#000" />
                  : <Text style={s.saveBtnTxt}>SAVE CHANGES</Text>}
              </TouchableOpacity>
              <View style={{ height: 40 }} />
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

// ── Sub-components ─────────────────────────────────────────────────────────────

function EditLabel({ children }: { children: React.ReactNode }) {
  return <Text style={{ color: '#666', fontSize: 11, fontWeight: '700', textTransform: 'uppercase', marginTop: 16, marginBottom: 8, letterSpacing: 0.8 }}>{children}</Text>;
}

function BioItem({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ alignItems: 'center', flex: 1, minWidth: '30%' }}>
      <Text style={{ color: '#555', fontSize: 10, fontWeight: '700', textTransform: 'uppercase' }}>{label}</Text>
      <Text style={{ color: '#FFF', fontSize: 15, fontWeight: '800', marginTop: 2 }}>{value}</Text>
    </View>
  );
}

function NutriBar({ label, val, pct, color }: { label: string; val: string; pct: number; color: string }) {
  return (
    <View style={{ marginBottom: 14 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}>
        <Text style={{ color: '#888', fontSize: 12, fontWeight: '700' }}>{label}</Text>
        <Text style={{ color: '#DDD', fontSize: 12 }}>{val}</Text>
      </View>
      <View style={{ height: 5, backgroundColor: '#1C1C1C', borderRadius: 3 }}>
        <View style={{ height: '100%', borderRadius: 3, backgroundColor: color, width: `${Math.min(100, Math.round(pct * 100))}%` }} />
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
  headerRight:{ flexDirection: 'row', alignItems: 'center', gap: 12 },
  starBadge:{ color: GOLD, fontWeight: '800', fontSize: 14 },
  editBtn: { backgroundColor: '#1C1C1C', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 7, borderWidth: 1, borderColor: '#2C2C2C' },
  editBtnTxt:{ color: GOLD, fontSize: 12, fontWeight: '700' },
  scroll:  { padding: 16 },

  card:     { backgroundColor: CARD, borderRadius: 16, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: '#1C1C1C' },
  cardTitle:{ color: GOLD, fontSize: 12, fontWeight: '800', letterSpacing: 1.5, textTransform: 'uppercase', marginBottom: 14 },

  name:     { color: '#FFF', fontSize: 22, fontWeight: '900', marginBottom: 4 },
  goalBadge:{ color: GOLD, fontSize: 13, fontWeight: '700', marginBottom: 16 },
  bioGrid:  { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },

  statsRow: { flexDirection: 'row', gap: 10, marginBottom: 12 },
  statCard: { backgroundColor: CARD, borderRadius: 14, padding: 14, alignItems: 'center', borderWidth: 1, borderColor: '#1C1C1C' },
  statNum:  { color: GOLD, fontSize: 28, fontWeight: '900' },
  statLabel:{ color: '#888', fontSize: 11, fontWeight: '700', marginTop: 4 },

  adaptNote:{ color: '#888', fontSize: 12, marginTop: 8, fontStyle: 'italic' },

  tipRow:   { backgroundColor: '#0A0A18', borderRadius: 10, padding: 12, marginBottom: 8, borderWidth: 1, borderColor: '#1C1C2C' },
  tipTxt:   { color: '#8888CC', fontSize: 13, lineHeight: 19 },

  bwSparkline: { flexDirection: 'row', gap: 8, alignItems: 'flex-end', marginBottom: 12, height: 90 },
  bwBar:    { flex: 1, alignItems: 'center', gap: 4 },
  bwWeight: { color: '#888', fontSize: 9 },
  bwFill:   { width: '100%', backgroundColor: GOLD, borderRadius: 4 },
  bwDate:   { color: '#444', fontSize: 8 },
  trendMsg: { backgroundColor: '#1A1000', borderRadius: 10, padding: 10, borderWidth: 1, borderColor: '#3D2B00' },
  trendGood:{ backgroundColor: '#0D1A0D', borderColor: '#1A3C1A' },
  trendTxt: { color: AMBER, fontSize: 13, lineHeight: 18 },

  trophyCard:  { flexDirection: 'row', alignItems: 'center', backgroundColor: '#161616', borderRadius: 12, padding: 12, marginBottom: 8, gap: 12, borderWidth: 1, borderColor: '#2A2A2A' },
  trophyLocked:{ opacity: 0.35 },
  trophyIcon:  { fontSize: 24 },
  trophyName:  { color: '#FFF', fontWeight: '700', fontSize: 14 },
  trophyDesc:  { color: '#555', fontSize: 12, marginTop: 2 },
  trophyDate:  { color: '#444', fontSize: 10 },

  resetBtn:{ minHeight: 52, borderRadius: 12, backgroundColor: '#2A0000', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#5A0000', marginTop: 8 },
  resetTxt:{ color: '#FF6B6B', fontWeight: '800', fontSize: 15 },

  emptyTxt: { color: '#444', fontSize: 13, lineHeight: 20 },

  // Edit modal
  modalBg:  { flex: 1, backgroundColor: 'rgba(0,0,0,0.95)', ...(Platform.OS === 'web' ? { position: 'fixed' as any, top: 0, left: 0, right: 0, bottom: 0 } : {}) },
  modal:    { flex: 1, backgroundColor: BG, padding: 20, borderTopLeftRadius: 20, borderTopRightRadius: 20, marginTop: 40 },
  modalHeader:{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  modalTitle: { color: '#FFF', fontSize: 20, fontWeight: '900' },
  editInput:{ backgroundColor: '#1A1A1A', color: '#FFF', borderRadius: 10, paddingHorizontal: 14, paddingVertical: 13, fontSize: 15, borderWidth: 1, borderColor: '#252525', marginBottom: 4 },
  row2:     { flexDirection: 'row', gap: 10 },
  chipRow:  { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 4 },
  chip:     { borderWidth: 1, borderColor: '#2C2C2C', backgroundColor: '#161616', paddingVertical: 9, paddingHorizontal: 13, borderRadius: 10 },
  chipOn:   { backgroundColor: GOLD, borderColor: GOLD },
  chipTxt:  { color: '#888', fontWeight: '700', fontSize: 12 },
  chipTxtOn:{ color: '#000' },
  chipSub:  { color: '#444', fontSize: 9, marginTop: 1 },
  chipSubOn:{ color: '#000', opacity: 0.7 },
  chipCol:  { gap: 10, marginBottom: 4 },
  saveBtn:  { backgroundColor: GOLD, paddingVertical: 15, borderRadius: 12, alignItems: 'center', marginTop: 24 },
  saveBtnTxt:{ color: '#000', fontWeight: '900', fontSize: 15, letterSpacing: 1 },
});
