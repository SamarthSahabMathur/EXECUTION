/**
 * SetupScreen — Collects user info, generates workout plan via backend.
 * Shown only once (or when user wants to reset their plan).
 */
import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { API_URL } from '../api/config';

const GOALS   = ['Muscle Gain', 'Fat Loss', 'Maintenance'];
const LEVELS  = ['Beginner', 'Intermediate', 'Advanced'];
const DAYS    = ['2', '3', '4', '5', '6'];

export default function SetupScreen({ navigation }: any) {
  const insets = useSafeAreaInsets();
  const [weight, setWeight]         = useState('');
  const [targetWeight, setTWeight]  = useState('');
  const [height, setHeight]         = useState('');
  const [age,    setAge]            = useState('');
  const [gender, setGender]         = useState('Male');
  const [activity, setActivity]     = useState('light');
  const [goal, setGoal]             = useState('Muscle Gain');
  const [level, setLevel]           = useState('Beginner');
  const [days, setDays]             = useState('3');
  const [loading, setLoading]       = useState(false);

  const handleSetup = async () => {
    if (!weight || !height || !age || !targetWeight) {
      Alert.alert('Missing Info', 'Please enter all metrics (Weight, Height, Age, Target Weight).');
      return;
    }

    const w = parseFloat(weight);
    const tw = parseFloat(targetWeight);
    const h = parseFloat(height);
    const a = parseInt(age, 10);

    if (w < 30 || w > 200)   return Alert.alert('Invalid Weight', 'Weight must be between 30kg and 200kg.');
    if (tw < 30 || tw > 200) return Alert.alert('Invalid Target', 'Target Weight must be between 30kg and 200kg.');
    if (h < 100 || h > 250)  return Alert.alert('Invalid Height', 'Height must be between 100cm and 250cm.');
    if (a < 13 || a > 90)    return Alert.alert('Invalid Age', 'Age must be between 13 and 90 years.');

    setLoading(true);
    console.log(`[SYS] Generating plan at: ${API_URL}/user/setup`);
    
    try {
      const res  = await fetch(`${API_URL}/user/setup`, {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({
          weight:          parseFloat(weight),
          targetWeight:    parseFloat(targetWeight),
          height:          parseFloat(height),
          age:             parseInt(age, 10),
          gender,
          activityLevel:   activity,
          goal,
          experienceLevel: level,
          daysPerWeek:     parseInt(days, 10),
        }),
      });
      
      const json = await res.json();
      console.log('[SYS] Setup response:', json);

      if (json.success) {
        navigation.replace('Home');
      } else {
        Alert.alert('Error', json.error || 'Something went wrong.');
      }
    } catch (err: any) {
      console.error('[SYS] Setup Error:', err);
      Alert.alert('Connection Error', `Failed to connect to backend at ${API_URL}.\n\nVerify your PC IP and that the server is running.`);
    } finally {
      setLoading(false);
    }
  };

  const Chip = ({ label, active, onPress }: any) => (
    <TouchableOpacity
      style={[styles.chip, active && styles.chipActive]}
      onPress={onPress}
      activeOpacity={0.7}
    >
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
    </TouchableOpacity>
  );

  const scrollContent = [
    styles.container,
    {
      paddingTop: insets.top + 20,
      paddingBottom: insets.bottom + 36,
      paddingLeft: 20 + insets.left,
      paddingRight: 20 + insets.right,
    },
  ];

  return (
    <KeyboardAvoidingView
      style={styles.bg}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? insets.top : 0}
    >
    <ScrollView
      style={styles.bgFlex}
      contentContainerStyle={scrollContent}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      showsVerticalScrollIndicator={false}
    >
      <Text style={styles.brand}>EXECUTION</Text>
      <Text style={styles.subtitle}>Setup your training program</Text>

      {/* Weight & Target Weight */}
      <View style={{ flexDirection: 'row', gap: 16 }}>
        <View style={{ flex: 1 }}>
          <Text style={styles.label}>Current Weight (kg)</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g. 75"
            placeholderTextColor="#555"
            keyboardType="numeric"
            value={weight}
            onChangeText={setWeight}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.label}>Target Weight (kg)</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g. 80"
            placeholderTextColor="#555"
            keyboardType="numeric"
            value={targetWeight}
            onChangeText={setTWeight}
          />
        </View>
      </View>

      {/* Height & Age */}
      <View style={{ flexDirection: 'row', gap: 16 }}>
        <View style={{ flex: 1 }}>
          <Text style={styles.label}>Height (cm)</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g. 175"
            placeholderTextColor="#555"
            keyboardType="numeric"
            value={height}
            onChangeText={setHeight}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.label}>Age</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g. 25"
            placeholderTextColor="#555"
            keyboardType="numeric"
            value={age}
            onChangeText={setAge}
          />
        </View>
      </View>

      {/* Gender */}
      <Text style={styles.label}>Gender</Text>
      <View style={styles.chipRow}>
        {['Male', 'Female'].map(g => (
          <Chip key={g} label={g} active={gender === g} onPress={() => setGender(g)} />
        ))}
      </View>

      {/* Activity Level */}
      <Text style={styles.label}>Activity Level</Text>
      <View style={styles.chipRow}>
        {[
          { id: 'sedentary', label: 'Sedentary' },
          { id: 'light',     label: 'Light' },
          { id: 'moderate',  label: 'Moderate' },
          { id: 'active',    label: 'Active' },
        ].map(a => (
          <Chip key={a.id} label={a.label} active={activity === a.id} onPress={() => setActivity(a.id)} />
        ))}
      </View>

      {/* Goal */}
      <Text style={styles.label}>Goal</Text>
      <View style={styles.chipRow}>
        {GOALS.map(g => (
          <Chip key={g} label={g} active={goal === g} onPress={() => setGoal(g)} />
        ))}
      </View>

      {/* Experience */}
      <Text style={styles.label}>Experience Level</Text>
      <View style={styles.chipRow}>
        {LEVELS.map(l => (
          <Chip key={l} label={l} active={level === l} onPress={() => setLevel(l)} />
        ))}
      </View>

      {/* Days */}
      <Text style={styles.label}>Training Days / Week</Text>
      <View style={styles.chipRow}>
        {DAYS.map(d => (
          <Chip key={d} label={d} active={days === d} onPress={() => setDays(d)} />
        ))}
      </View>

      {/* Submit */}
      <TouchableOpacity
        style={[styles.btn, loading && { opacity: 0.6 }]}
        onPress={handleSetup}
        disabled={loading}
        activeOpacity={0.8}
      >
        {loading
          ? <ActivityIndicator color="#000" />
          : <Text style={styles.btnText}>GENERATE MY PLAN →</Text>
        }
      </TouchableOpacity>
    </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  bg:            { flex: 1, backgroundColor: '#0A0A0A' },
  bgFlex:        { flex: 1 },
  container:     { flexGrow: 1 },
  brand:         { color: '#00E5FF', fontSize: 32, fontWeight: '900', letterSpacing: 4 },
  subtitle:      { color: '#555', fontSize: 14, marginBottom: 32 },
  label:         { color: '#888', fontSize: 13, fontWeight: '600', marginTop: 20, marginBottom: 8, letterSpacing: 1 },
  input:         { backgroundColor: '#161616', color: '#FFF', fontSize: 16, minHeight: 48, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 10, borderWidth: 1, borderColor: '#222' },
  chipRow:       { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  chip:          { backgroundColor: '#161616', borderWidth: 1, borderColor: '#2A2A2A', minHeight: 44, paddingVertical: 12, paddingHorizontal: 16, borderRadius: 8, justifyContent: 'center' },
  chipActive:    { backgroundColor: '#00E5FF', borderColor: '#00E5FF' },
  chipText:      { color: '#888', fontWeight: '600', fontSize: 13 },
  chipTextActive:{ color: '#000' },
  btn:           { backgroundColor: '#00E5FF', minHeight: 52, paddingVertical: 16, paddingHorizontal: 20, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginTop: 40 },
  btnText:       { color: '#000', fontWeight: '900', fontSize: 16, letterSpacing: 1 },
});
