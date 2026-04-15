// @ts-nocheck
import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  ScrollView, Alert, ActivityIndicator, KeyboardAvoidingView, Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { API_URL } from '../api/config';

const GOALS    = ['Fat Loss', 'Maintenance', 'Muscle Gain'];
const LEVELS   = ['Beginner', 'Intermediate', 'Advanced'];
const DAYS     = ['2', '3', '4', '5', '6'];
const EQUIPMENT  = ['Gym', 'Home'];
const SESSION_TIME = ['30', '45', '60'];
const FOCUS    = ['Strength', 'Hypertrophy', 'Endurance'];
const INJURIES = ['Knee', 'Shoulder', 'Back', 'Hip'];
const ACTIVITY = ['Sedentary', 'Light', 'Moderate', 'Active'];

export default function SetupScreen({ navigation }: any) {
  const insets = useSafeAreaInsets();

  // Profile
  const [name,        setName]        = useState('');
  const [weight,      setWeight]      = useState('');
  const [targetWeight,setTWeight]     = useState('');
  const [height,      setHeight]      = useState('');
  const [age,         setAge]         = useState('');
  const [gender,      setGender]      = useState('Male');

  // Training
  const [goal,         setGoal]        = useState('Muscle Gain');
  const [level,        setLevel]       = useState('Beginner');
  const [days,         setDays]        = useState('3');
  const [equipment,    setEquipment]   = useState('Gym');
  const [sessionTime,  setSessionTime] = useState('45');
  const [trainingFocus,setFocus]       = useState('Hypertrophy');
  const [activityLevel,setActivity]    = useState('Light');
  const [injuryFlags,  setInjuries]    = useState<string[]>([]);
  const [loading,      setLoading]     = useState(false);

  const Chip = ({ label, active, onPress, sub }: { label: string; active: boolean; onPress: () => void; sub?: string }) => (
    <TouchableOpacity style={[s.chip, active && s.chipOn]} onPress={onPress} activeOpacity={0.75}>
      <Text style={[s.chipTxt, active && s.chipTxtOn]}>{label}</Text>
      {sub && <Text style={[s.chipSub, active && s.chipSubOn]}>{sub}</Text>}
    </TouchableOpacity>
  );

  const handleSetup = async () => {
    if (!name.trim() || !weight || !height || !age || !targetWeight) {
      Alert.alert('Missing Info', 'Please fill in all fields including your name.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/user/setup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name:          name.trim(),
          weight:        parseFloat(weight),
          targetWeight:  parseFloat(targetWeight),
          height:        parseFloat(height),
          age:           parseInt(age, 10),
          gender,
          goal,
          experienceLevel: level,
          daysPerWeek:   parseInt(days, 10),
          equipment,
          sessionTime:   parseInt(sessionTime, 10),
          trainingFocus,
          activityLevel: activityLevel.toLowerCase(),
          injuryFlags,
        }),
      });
      const json = await res.json();
      if (json.success) {
        navigation.replace('Home');
      } else {
        Alert.alert('Error', json.error || 'Setup failed');
      }
    } catch {
      Alert.alert('Error', 'Connection failed — is the backend running?');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: '#0A0A0A' }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={{ padding: 20, paddingTop: insets.top + 20, paddingBottom: insets.bottom + 40 }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* HEADER */}
        <Text style={s.brand}>EXECUTION</Text>
        <Text style={s.tagline}>Your adaptive performance engine</Text>

        {/* ── PERSONAL INFO ── */}
        <View style={s.section}>
          <Text style={s.sectionTitle}>Personal Info</Text>

          <TextInput placeholder="Name" placeholderTextColor="#555"
            style={s.input} value={name} onChangeText={setName} />

          <View style={s.row2}>
            <TextInput placeholder="Weight (kg)" placeholderTextColor="#555"
              style={[s.input, s.half]} value={weight} onChangeText={setWeight} keyboardType="numeric" />
            <TextInput placeholder="Target (kg)" placeholderTextColor="#555"
              style={[s.input, s.half]} value={targetWeight} onChangeText={setTWeight} keyboardType="numeric" />
          </View>

          <View style={s.row2}>
            <TextInput placeholder="Height (cm)" placeholderTextColor="#555"
              style={[s.input, s.half]} value={height} onChangeText={setHeight} keyboardType="numeric" />
            <TextInput placeholder="Age" placeholderTextColor="#555"
              style={[s.input, s.half]} value={age} onChangeText={setAge} keyboardType="numeric" />
          </View>

          <Text style={s.label}>Gender</Text>
          <View style={s.chipRow}>
            {['Male', 'Female'].map((g) => (
              <Chip key={g} label={g} active={gender === g} onPress={() => setGender(g)} />
            ))}
          </View>

          <Text style={s.label}>Activity Level</Text>
          <View style={s.chipRow}>
            {ACTIVITY.map((a) => (
              <Chip key={a} label={a} active={activityLevel === a} onPress={() => setActivity(a)} />
            ))}
          </View>
        </View>

        {/* ── TRAINING SETTINGS ── */}
        <View style={s.section}>
          <Text style={s.sectionTitle}>Training Settings</Text>

          <Text style={s.label}>Goal</Text>
          <View style={s.chipCol}>
            <Chip label="Fat Loss" sub="Weight management & toning" active={goal === 'Fat Loss'} onPress={() => setGoal('Fat Loss')} />
            <Chip label="Maintenance" sub="Preserve muscle & energy" active={goal === 'Maintenance'} onPress={() => setGoal('Maintenance')} />
            <Chip label="Muscle Gain" sub="Muscle growth focus" active={goal === 'Muscle Gain'} onPress={() => setGoal('Muscle Gain')} />
          </View>

          <Text style={s.label}>Experience Level</Text>
          <View style={s.chipRow}>
            {LEVELS.map((l) => <Chip key={l} label={l} active={level === l} onPress={() => setLevel(l)} />)}
          </View>

          <Text style={s.label}>Days Per Week</Text>
          <View style={s.chipRow}>
            {DAYS.map((d) => <Chip key={d} label={d} active={days === d} onPress={() => setDays(d)} />)}
          </View>

          <Text style={s.label}>Equipment</Text>
          <View style={s.chipRow}>
            {EQUIPMENT.map((e) => <Chip key={e} label={e} active={equipment === e} onPress={() => setEquipment(e)} />)}
          </View>

          <Text style={s.label}>Session Duration</Text>
          <View style={s.chipRow}>
            {SESSION_TIME.map((t) => (
              <Chip key={t} label={`${t} min`} active={sessionTime === t} onPress={() => setSessionTime(t)} />
            ))}
          </View>

          <Text style={s.label}>Training Focus</Text>
          <View style={s.chipCol}>
            <Chip label="Strength" sub="Max strength focus (3–6 reps)" active={trainingFocus === 'Strength'} onPress={() => setFocus('Strength')} />
            <Chip label="Hypertrophy" sub="Muscle growth focus (8–12 reps)" active={trainingFocus === 'Hypertrophy'} onPress={() => setFocus('Hypertrophy')} />
            <Chip label="Endurance" sub="Muscular endurance (12–20 reps)" active={trainingFocus === 'Endurance'} onPress={() => setFocus('Endurance')} />
          </View>
        </View>

        {/* ── OPTIONAL ── */}
        <View style={s.section}>
          <Text style={s.sectionTitle}>Injuries (optional)</Text>
          <View style={s.chipRow}>
            {INJURIES.map((flag) => {
              const active = injuryFlags.includes(flag);
              return (
                <Chip key={flag} label={flag} active={active}
                  onPress={() => setInjuries((prev) =>
                    active ? prev.filter((x) => x !== flag) : [...prev, flag]
                  )}
                />
              );
            })}
          </View>
        </View>

        <TouchableOpacity style={[s.btn, loading && { opacity: 0.7 }]} onPress={handleSetup} disabled={loading}>
          {loading
            ? <ActivityIndicator color="#000" />
            : <Text style={s.btnTxt}>⚡ BUILD MY PLAN</Text>}
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  brand:       { color: '#F5C518', fontSize: 30, fontWeight: '900', letterSpacing: 4 },
  tagline:     { color: '#555', fontSize: 13, marginTop: 4, marginBottom: 20 },

  section:     { backgroundColor: '#111', borderRadius: 16, padding: 16, marginBottom: 16,
                  borderWidth: 1, borderColor: '#1C1C1C' },
  sectionTitle:{ color: '#F5C518', fontWeight: '800', fontSize: 14, letterSpacing: 1.5,
                  marginBottom: 12, textTransform: 'uppercase' },

  label:       { color: '#888', fontSize: 12, fontWeight: '700', marginTop: 14, marginBottom: 8,
                  textTransform: 'uppercase', letterSpacing: 0.8 },

  row2:        { flexDirection: 'row', gap: 10 },
  chipRow:     { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },

  input:       {
    backgroundColor: '#1A1A1A', color: '#FFF', paddingVertical: 13,
    paddingHorizontal: 14, borderRadius: 10, fontSize: 15,
    marginTop: 10, borderWidth: 1, borderColor: '#252525',
  },
  half:        { flex: 1 },

  chip:        {
    borderWidth: 1, borderColor: '#2C2C2C', backgroundColor: '#161616',
    minHeight: 40, paddingVertical: 9, paddingHorizontal: 14, borderRadius: 10,
  },
  chipOn:      { backgroundColor: '#F5C518', borderColor: '#F5C518' },
  chipTxt:     { color: '#888', fontWeight: '700', fontSize: 13 },
  chipTxtOn:   { color: '#000' },
  chipSub:     { color: '#444', fontSize: 10, marginTop: 2 },
  chipSubOn:   { color: '#000', opacity: 0.7 },
  chipCol:     { gap: 10 },

  btn:         {
    backgroundColor: '#F5C518', paddingVertical: 16, borderRadius: 14,
    alignItems: 'center', marginTop: 8,
  },
  btnTxt:      { color: '#000', fontWeight: '900', fontSize: 16, letterSpacing: 1 },
});