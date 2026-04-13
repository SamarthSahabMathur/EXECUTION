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

const GOALS = ['Muscle Gain', 'Fat Loss', 'Maintenance'];
const LEVELS = ['Beginner', 'Intermediate', 'Advanced'];
const DAYS = ['2', '3', '4', '5', '6'];
const EQUIPMENT = ['Gym', 'Home'];
const SESSION_TIME = ['30', '45', '60'];
const FOCUS = ['Strength', 'Hypertrophy', 'Fat Loss'];
const INJURIES = ['knee', 'shoulder', 'back'];

export default function SetupScreen({ navigation }: any) {
  const insets = useSafeAreaInsets();

  const [weight, setWeight] = useState('');
  const [targetWeight, setTWeight] = useState('');
  const [height, setHeight] = useState('');
  const [age, setAge] = useState('');
  const [goal, setGoal] = useState('Muscle Gain');
  const [level, setLevel] = useState('Beginner');
  const [days, setDays] = useState('3');
  const [equipment, setEquipment] = useState('Gym');
  const [sessionTime, setSessionTime] = useState('45');
  const [trainingFocus, setTrainingFocus] = useState('Hypertrophy');
  const [injuryFlags, setInjuryFlags] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);

  const Chip = ({
    label,
    active,
    onPress,
  }: {
    label: string;
    active: boolean;
    onPress: () => void;
  }) => (
    <TouchableOpacity
      style={[styles.chip, active && styles.chipOn]}
      onPress={onPress}
      activeOpacity={0.75}
    >
      <Text style={[styles.chipText, active && styles.chipTextOn]}>{label}</Text>
    </TouchableOpacity>
  );

  const handleSetup = async () => {
    if (!weight || !height || !age || !targetWeight) {
      Alert.alert('Missing Info', 'Fill all fields');
      return;
    }

    setLoading(true);

    try {
      const res = await fetch(`${API_URL}/user/setup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          weight: parseFloat(weight),
          targetWeight: parseFloat(targetWeight),
          height: parseFloat(height),
          age: parseInt(age, 10),
          goal,
          experienceLevel: level,
          daysPerWeek: parseInt(days, 10),
          equipment,
          sessionTime: parseInt(sessionTime, 10),
          trainingFocus,
          injuryFlags,
        }),
      });

      const json = await res.json();

      if (json.success) {
        navigation.replace('Home');
      } else {
        Alert.alert('Error', json.error || 'Setup failed');
      }
    } catch (err) {
      Alert.alert('Error', 'Connection failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: '#0A0A0A' }}>
      <ScrollView
        contentContainerStyle={{
          padding: 20,
          paddingTop: insets.top + 20,
          paddingBottom: insets.bottom + 30,
        }}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={{ color: '#00E5FF', fontSize: 28, fontWeight: 'bold' }}>
          EXECUTION
        </Text>
        <Text style={styles.sub}>Build your adaptive coaching profile</Text>

        <TextInput
          placeholder="Weight"
          placeholderTextColor="#666"
          style={styles.input}
          value={weight}
          onChangeText={setWeight}
          keyboardType="numeric"
        />

        <TextInput
          placeholder="Target Weight"
          placeholderTextColor="#666"
          style={styles.input}
          value={targetWeight}
          onChangeText={setTWeight}
          keyboardType="numeric"
        />

        <TextInput
          placeholder="Height"
          placeholderTextColor="#666"
          style={styles.input}
          value={height}
          onChangeText={setHeight}
          keyboardType="numeric"
        />

        <TextInput
          placeholder="Age"
          placeholderTextColor="#666"
          style={styles.input}
          value={age}
          onChangeText={setAge}
          keyboardType="numeric"
        />

        <Text style={styles.label}>Goal</Text>
        <View style={styles.row}>
          {GOALS.map((g) => (
            <Chip key={g} label={g} active={goal === g} onPress={() => setGoal(g)} />
          ))}
        </View>

        <Text style={styles.label}>Experience Level</Text>
        <View style={styles.row}>
          {LEVELS.map((g) => (
            <Chip key={g} label={g} active={level === g} onPress={() => setLevel(g)} />
          ))}
        </View>

        <Text style={styles.label}>Days Per Week</Text>
        <View style={styles.row}>
          {DAYS.map((g) => (
            <Chip key={g} label={g} active={days === g} onPress={() => setDays(g)} />
          ))}
        </View>

        <Text style={styles.label}>Equipment</Text>
        <View style={styles.row}>
          {EQUIPMENT.map((g) => (
            <Chip key={g} label={g} active={equipment === g} onPress={() => setEquipment(g)} />
          ))}
        </View>

        <Text style={styles.label}>Session Time</Text>
        <View style={styles.row}>
          {SESSION_TIME.map((g) => (
            <Chip
              key={g}
              label={`${g} min`}
              active={sessionTime === g}
              onPress={() => setSessionTime(g)}
            />
          ))}
        </View>

        <Text style={styles.label}>Training Focus</Text>
        <View style={styles.row}>
          {FOCUS.map((g) => (
            <Chip
              key={g}
              label={g}
              active={trainingFocus === g}
              onPress={() => setTrainingFocus(g)}
            />
          ))}
        </View>

        <Text style={styles.label}>Injuries (optional)</Text>
        <View style={styles.row}>
          {INJURIES.map((flag) => {
            const active = injuryFlags.includes(flag);
            return (
              <Chip
                key={flag}
                label={flag}
                active={active}
                onPress={() =>
                  setInjuryFlags((prev) =>
                    active ? prev.filter((x) => x !== flag) : [...prev, flag]
                  )
                }
              />
            );
          })}
        </View>

        <TouchableOpacity style={styles.btn} onPress={handleSetup}>
          {loading ? (
            <ActivityIndicator color="#000" />
          ) : (
            <Text style={styles.btnText}>GENERATE PLAN</Text>
          )}
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  sub: {
    color: '#666',
    marginTop: 4,
    marginBottom: 16,
  },
  label: {
    color: '#AAA',
    marginTop: 16,
    marginBottom: 8,
    fontWeight: '700',
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    borderWidth: 1,
    borderColor: '#333',
    backgroundColor: '#161616',
    minHeight: 42,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    justifyContent: 'center',
  },
  chipOn: {
    backgroundColor: '#00E5FF',
    borderColor: '#00E5FF',
  },
  chipText: {
    color: '#CCC',
    fontWeight: '700',
    fontSize: 12,
  },
  chipTextOn: {
    color: '#000',
  },
  input: {
    backgroundColor: '#161616',
    color: '#fff',
    padding: 14,
    marginTop: 12,
    borderRadius: 10,
  },
  btn: {
    backgroundColor: '#00E5FF',
    padding: 16,
    marginTop: 20,
    borderRadius: 10,
    alignItems: 'center',
  },
  btnText: {
    color: '#000',
    fontWeight: 'bold',
  },
});