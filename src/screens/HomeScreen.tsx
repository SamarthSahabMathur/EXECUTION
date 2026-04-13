import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  RefreshControl,
  Animated,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { API_URL } from '../api/config';

export default function HomeScreen({ navigation }: any) {
  const insets = useSafeAreaInsets();

  const [workout, setWorkout] = useState<any>(null);
  const [nutrition, setNutrition] = useState<any>(null);
  const [lastSessionWins, setLastSessionWins] = useState<string[]>([]);
  const [lastSessionCoachNotes, setLastSessionCoachNotes] = useState<{
    deloadFeedback: string[];
    recoveryHint: string;
  } | null>(null);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [completedToday, setCompletedToday] = useState(false);
  const [weeklyCompletionRate, setWeeklyCompletionRate] = useState(0);
  const [last7Days, setLast7Days] = useState<Array<{ date: string; completed: boolean }>>([]);

  const [loading, setLoading] = useState(true);
  const [slowMessage, setSlowMessage] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [refreshError, setRefreshError] = useState(false);

  const pulse = useRef(new Animated.Value(0.85)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const workoutRef = useRef<any>(null);
  workoutRef.current = workout;

  // animation
  useEffect(() => {
    if (!loading) return;

    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 800,
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0.82,
          duration: 800,
          useNativeDriver: true,
        }),
      ])
    );

    anim.start();
    return () => anim.stop();
  }, [loading]);

  // refresh error timeout
  useEffect(() => {
    if (!refreshError) return;
    const t = setTimeout(() => setRefreshError(false), 3000);
    return () => clearTimeout(t);
  }, [refreshError]);

  const fetchToday = async () => {
    const hadData = !!workoutRef.current;
    let slowTimer: any = null;

    try {
      setRefreshError(false);
      setLoadError(false);

      if (!hadData) {
        setSlowMessage(false);
        setLoading(true);
        slowTimer = setTimeout(() => setSlowMessage(true), 5000);
      }

      const res = await fetch(`${API_URL}/workout/today`);
      const json = await res.json().catch(() => ({}));
      if (json.needsSetup) {
        navigation.replace('Setup');
        return;
      }

      if (!res.ok) {
        hadData ? setRefreshError(true) : setLoadError(true);
        return;
      }

      if (json.success && json.data) {
        setWorkout(json.data);
        setNutrition(json.nutrition);
        setLastSessionWins(json.lastSessionHighlights || []);
        setLastSessionCoachNotes(json.lastSessionCoachNotes || null);
        setStreak(json.streak || 0);
        setBestStreak(json.bestStreak || 0);
        setCompletedToday(json.completedToday || false);
        setWeeklyCompletionRate(json.weeklyCompletionRate || 0);
        setLast7Days(Array.isArray(json.last7Days) ? json.last7Days : []);
      } else {
        navigation.replace('Setup');
      }
    } catch (err) {
      hadData ? setRefreshError(true) : setLoadError(true);
    } finally {
      if (slowTimer) clearTimeout(slowTimer);
      setLoading(false);
      setRefreshing(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      fetchToday();
    }, [])
  );

  if (loading) {
    return (
      <View style={styles.center}>
        <Animated.View style={{ opacity: pulse }}>
          <ActivityIndicator size="large" color="#00E5FF" />
        </Animated.View>

        <Text style={styles.loadingText}>Preparing your workout...</Text>

        {slowMessage && (
          <Text style={{ color: '#FF6B35', marginTop: 10 }}>
            Server waking up...
          </Text>
        )}
      </View>
    );
  }

  if (loadError) {
    return (
      <View style={styles.center}>
        <Text style={{ color: '#fff' }}>Failed to load</Text>

        <TouchableOpacity style={styles.retryBtn} onPress={fetchToday}>
          <Text>Retry</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (!workout) return null;

  return (
    <View style={styles.bg}>
      <ScrollView
        contentContainerStyle={{ padding: 16 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              fetchToday();
            }}
          />
        }
      >
        <Text style={styles.streak}>🔥 {streak} Day Streak</Text>
        <Text style={styles.bestStreak}>🏆 Best: {bestStreak} days</Text>

        {completedToday && (
          <Text style={{ color: '#7BED9F' }}>✅ Completed Today</Text>
        )}

        <View style={styles.weekCard}>
          <Text style={styles.weekTitle}>Weekly consistency</Text>
          <Text style={styles.weekRate}>{weeklyCompletionRate}%</Text>
          <View style={styles.weekDots}>
            {last7Days.map((d) => (
              <View
                key={d.date}
                style={[styles.dot, d.completed ? styles.dotOn : styles.dotOff]}
              />
            ))}
          </View>
        </View>

        {lastSessionCoachNotes?.deloadFeedback?.length ? (
          <View style={styles.alertCard}>
            {lastSessionCoachNotes.deloadFeedback.map((x, i) => (
              <Text key={i} style={styles.alertLine}>{x}</Text>
            ))}
          </View>
        ) : null}

        <Text style={styles.title}>{workout.dayName}</Text>

        {nutrition && (
          <Text style={{ color: '#aaa' }}>
            Protein: {nutrition.proteinLoggedGrams} /{' '}
            {nutrition.proteinTargetGrams} g
          </Text>
        )}

        {workout.exercises.map((ex: any) => (
          <View key={ex.id} style={styles.exRow}>
            <Text style={{ color: '#fff' }}>{ex.name}</Text>
          </View>
        ))}

        <TouchableOpacity
          style={styles.startBtn}
          onPress={() => navigation.navigate('Workout', { workout })}
        >
          <Text style={{ fontWeight: 'bold' }}>START WORKOUT</Text>
        </TouchableOpacity>

        <View style={styles.bottomRow}>
          <TouchableOpacity
            style={styles.secondaryBtn}
            onPress={() => navigation.navigate('Progress')}
          >
            <Text style={styles.secondaryBtnTxt}>Progress</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.secondaryBtn}
            onPress={() => navigation.navigate('Settings')}
          >
            <Text style={styles.secondaryBtnTxt}>Settings</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  bg: { flex: 1, backgroundColor: '#0A0A0A' },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    color: '#888',
    marginTop: 20,
  },
  retryBtn: {
    marginTop: 20,
    backgroundColor: '#00E5FF',
    padding: 12,
    borderRadius: 10,
  },
  streak: {
    color: '#FF9F43',
    fontWeight: 'bold',
  },
  bestStreak: {
    color: '#888',
    marginTop: 4,
    marginBottom: 6,
  },
  weekCard: {
    backgroundColor: '#111',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#222',
    marginTop: 8,
    marginBottom: 12,
    padding: 12,
  },
  weekTitle: {
    color: '#AAA',
    fontSize: 13,
  },
  weekRate: {
    color: '#00E5FF',
    fontSize: 24,
    fontWeight: '800',
    marginTop: 2,
  },
  weekDots: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
  },
  dot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  dotOn: {
    backgroundColor: '#00C853',
  },
  dotOff: {
    backgroundColor: '#2A2A2A',
  },
  alertCard: {
    backgroundColor: '#2A1A00',
    borderWidth: 1,
    borderColor: '#5E3C00',
    borderRadius: 10,
    padding: 10,
    marginBottom: 10,
  },
  alertLine: {
    color: '#FFB74D',
    fontSize: 12,
    lineHeight: 18,
  },
  title: {
    color: '#fff',
    fontSize: 22,
    marginVertical: 12,
  },
  exRow: {
    padding: 10,
    borderBottomWidth: 1,
    borderColor: '#222',
  },
  startBtn: {
    marginTop: 20,
    backgroundColor: '#00E5FF',
    padding: 16,
    borderRadius: 10,
    alignItems: 'center',
  },
  bottomRow: {
    marginTop: 12,
    flexDirection: 'row',
    gap: 10,
  },
  secondaryBtn: {
    flex: 1,
    backgroundColor: '#1A1A1A',
    borderWidth: 1,
    borderColor: '#2C2C2C',
    minHeight: 46,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  secondaryBtnTxt: {
    color: '#DDD',
    fontWeight: '700',
  },
});