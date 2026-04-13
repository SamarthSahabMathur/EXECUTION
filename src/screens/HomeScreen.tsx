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
  const [streak, setStreak] = useState(0);
  const [completedToday, setCompletedToday] = useState(false);
  const [loading, setLoading] = useState(true);
  const [slowMessage, setSlowMessage] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [refreshError, setRefreshError] = useState(false);

  const pulse = useRef(new Animated.Value(0.85)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const workoutRef = useRef<any>(null);
  workoutRef.current = workout;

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
    return () => {
      anim.stop();
    };
  }, [loading, pulse]);

  useEffect(() => {
    if (!refreshError) return;
    const t = setTimeout(() => setRefreshError(false), 3000);
    return () => clearTimeout(t);
  }, [refreshError]);

  useEffect(() => {
    if (!refreshError) return;
    fadeAnim.setValue(0);
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 300,
      useNativeDriver: true,
    }).start();
  }, [refreshError, fadeAnim]);

  const fetchToday = async () => {
    console.log(`[SYS] Fetching today's workout at: ${API_URL}/workout/today`);

    const hadData = !!workoutRef.current;
    let slowTimer: ReturnType<typeof setTimeout> | null = null;

    try {
      setRefreshError(false);
      setLoadError(false);

      if (!hadData) {
        setSlowMessage(false);
        setLoading(true);
        slowTimer = setTimeout(() => {
          setSlowMessage(true);
        }, 5000);
      }

      const res = await fetch(`${API_URL}/workout/today`);
      let json: any = {};
      try {
        json = await res.json();
      } catch {
        json = {};
      }

      console.log('[SYS] FetchToday response:', json);

      if (!res.ok) {
        if (!workoutRef.current) {
          setLoadError(true);
        } else {
          setRefreshError(true);
        }
        return;
      }

      if (json.success && json.data) {
        setWorkout(json.data);
        setNutrition(json.nutrition || null);
        setLastSessionWins(Array.isArray(json.lastSessionHighlights) ? json.lastSessionHighlights : []);
        setStreak(Number(json.streak) || 0);
        setCompletedToday(!!json.completedToday);
        setRefreshError(false);
      } else {
        navigation.replace('Setup');
      }
    } catch (err) {
      console.error('[SYS] FetchToday error:', err);
      if (!workoutRef.current) {
        setLoadError(true);
      } else {
        setRefreshError(true);
      }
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

  const adjustProtein = async (grams: number) => {
    try {
      const res = await fetch(`${API_URL}/nutrition/quick`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ addProteinGrams: grams }),
      });
      const json = await res.json().catch(() => ({}));
      if (json.success && json.nutrition) setNutrition(json.nutrition);
    } catch {
      /* keep last nutrition */
    }
  };

  const toggleDiet = async () => {
    const next = !(nutrition?.dietOnTrack ?? false);
    try {
      const res = await fetch(`${API_URL}/nutrition/quick`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dietOnTrack: next }),
      });
      const json = await res.json().catch(() => ({}));
      if (json.success && json.nutrition) setNutrition(json.nutrition);
    } catch {
      /* keep last */
    }
  };

  const scrollPad = {
    paddingTop: Math.max(insets.top, 12),
    paddingBottom: insets.bottom + 28,
    paddingLeft: 16 + insets.left,
    paddingRight: 16 + insets.right,
  };

  if (loading) {
    return (
      <View style={[styles.center, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        <Animated.View style={{ opacity: pulse, alignItems: 'center' }}>
          <ActivityIndicator size="large" color="#00E5FF" />
        </Animated.View>

        <Text style={styles.loadingPrimary}>Preparing your workout...</Text>

        {slowMessage ? (
          <Text style={styles.loadingSecondary}>Server waking up...</Text>
        ) : null}
      </View>
    );
  }

  if (loadError) {
    return (
      <View style={[styles.center, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        <Text style={styles.errorTitle}>Failed to load</Text>
        <TouchableOpacity
          style={styles.retryBtn}
          onPress={fetchToday}
          activeOpacity={0.75}
        >
          <Text style={styles.retryBtnText}>Retry</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (!workout) return null;

  return (
    <View style={styles.bg}>
      <ScrollView
        contentContainerStyle={[styles.scroll, scrollPad]}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              fetchToday();
            }}
            tintColor="#00E5FF"
          />
        }
      >
        <View>
          {refreshError ? (
            <Animated.View style={[styles.refreshError, { opacity: fadeAnim }]}>
              <Text style={styles.refreshErrorText}>
                {`⚠️ Couldn't refresh. Showing last data.`}
              </Text>
            </Animated.View>
          ) : null}

          <View style={{ marginTop: refreshError ? 6 : 0 }}>
            <View style={styles.topRow}>
              <Text style={styles.streak}>🔥 {streak} Day Streak</Text>
              {completedToday ? (
                <View style={styles.doneBadge}>
                  <Text style={styles.doneBadgeText}>✅ Completed Today</Text>
                </View>
              ) : null}
            </View>

            <Text style={styles.title}>{workout.dayName}</Text>

            {lastSessionWins.length > 0 ? (
              <View style={styles.winsCard}>
                <Text style={styles.winsTitle}>Last session wins</Text>
                {lastSessionWins.map((line, idx) => (
                  <Text key={idx} style={styles.winsLine}>
                    {line}
                  </Text>
                ))}
              </View>
            ) : null}

            {nutrition && typeof nutrition.proteinTargetGrams === 'number' ? (
              <View style={styles.nutritionCard}>
                <Text style={styles.nutritionTitle}>Recovery fuel</Text>
                <Text style={styles.nutritionLine}>
                  Protein: {nutrition.proteinLoggedGrams ?? 0} / {nutrition.proteinTargetGrams} g
                </Text>
                <View style={styles.nutritionBtns}>
                  <TouchableOpacity
                    style={styles.nutBtn}
                    onPress={() => adjustProtein(20)}
                    activeOpacity={0.75}
                  >
                    <Text style={styles.nutBtnText}>+20 g</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.nutBtn}
                    onPress={() => adjustProtein(30)}
                    activeOpacity={0.75}
                  >
                    <Text style={styles.nutBtnText}>+30 g</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.nutBtn, styles.nutBtnWide, nutrition.dietOnTrack && styles.nutBtnOn]}
                    onPress={() => toggleDiet()}
                    activeOpacity={0.75}
                  >
                    <Text style={[styles.nutBtnText, nutrition.dietOnTrack && styles.nutBtnTextOn]}>
                      {nutrition.dietOnTrack ? '✓ On track today' : 'Mark diet on track'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            ) : null}

            {(workout.exercises || []).map((ex: any, i: number) => (
              <View key={ex.id || i} style={styles.exRow}>
                <Text style={styles.exName}>{ex.name}</Text>
              </View>
            ))}

            <TouchableOpacity
              style={styles.startBtn}
              onPress={() => navigation.navigate('Workout', { workout })}
              activeOpacity={0.75}
            >
              <Text style={styles.startBtnText}>START WORKOUT</Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  bg: { flex: 1, backgroundColor: '#0A0A0A' },
  center: {
    flex: 1,
    backgroundColor: '#0A0A0A',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  loadingPrimary: {
    color: '#888',
    marginTop: 20,
    fontSize: 15,
  },
  loadingSecondary: {
    color: '#FF6B35',
    marginTop: 10,
    fontSize: 14,
  },
  errorTitle: {
    color: '#EEE',
    fontSize: 17,
    marginBottom: 20,
  },
  retryBtn: {
    backgroundColor: '#00E5FF',
    paddingHorizontal: 28,
    minHeight: 48,
    paddingVertical: 14,
    borderRadius: 10,
    justifyContent: 'center',
  },
  retryBtnText: {
    color: '#000',
    fontWeight: '800',
    fontSize: 15,
  },
  scroll: { flexGrow: 1 },
  refreshError: {
    backgroundColor: '#2A1A00',
    padding: 8,
    borderRadius: 8,
    marginBottom: 10,
    alignItems: 'center',
  },
  refreshErrorText: {
    color: '#FFB300',
    fontSize: 12,
  },
  topRow: {
    marginBottom: 12,
    gap: 10,
  },
  streak: {
    color: '#FF9F43',
    fontSize: 16,
    fontWeight: '800',
  },
  doneBadge: {
    alignSelf: 'flex-start',
    backgroundColor: '#132818',
    borderRadius: 8,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: '#00C85355',
  },
  doneBadgeText: {
    color: '#7BED9F',
    fontSize: 13,
    fontWeight: '700',
  },
  title: {
    color: '#FFF',
    fontSize: 24,
    fontWeight: '800',
    marginBottom: 16,
  },

  winsCard: {
    backgroundColor: '#101818',
    borderRadius: 12,
    padding: 14,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#1E3333',
  },
  winsTitle: {
    color: '#00E5FF',
    fontWeight: '800',
    fontSize: 13,
    marginBottom: 8,
    letterSpacing: 0.4,
  },
  winsLine: {
    color: '#DDD',
    fontSize: 14,
    lineHeight: 22,
    marginBottom: 2,
  },

  nutritionCard: {
    backgroundColor: '#121212',
    borderRadius: 12,
    padding: 14,
    marginBottom: 18,
    borderWidth: 1,
    borderColor: '#252525',
  },
  nutritionTitle: {
    color: '#00E5FF',
    fontWeight: '800',
    fontSize: 13,
    marginBottom: 6,
    letterSpacing: 0.5,
  },
  nutritionLine: {
    color: '#AAA',
    fontSize: 14,
    marginBottom: 10,
  },
  nutritionBtns: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  nutBtn: {
    backgroundColor: '#1E1E1E',
    minHeight: 44,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#333',
    justifyContent: 'center',
  },
  nutBtnWide: {
    flexGrow: 1,
    flexBasis: '100%',
    alignItems: 'center',
  },
  nutBtnOn: {
    borderColor: '#00C853',
    backgroundColor: '#0F1A12',
  },
  nutBtnText: {
    color: '#CCC',
    fontWeight: '700',
    fontSize: 12,
  },
  nutBtnTextOn: {
    color: '#7BED9F',
  },
  exRow: {
    padding: 12,
    borderBottomWidth: 1,
    borderColor: '#222',
  },
  exName: {
    color: '#EEE',
    fontSize: 16,
  },
  startBtn: {
    marginTop: 28,
    backgroundColor: '#00E5FF',
    minHeight: 52,
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  startBtnText: {
    color: '#000',
    fontWeight: '900',
    fontSize: 16,
    letterSpacing: 0.5,
  },
});
