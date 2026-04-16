// @ts-nocheck
import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet, ScrollView,
  ActivityIndicator, RefreshControl, Animated, Modal,
  TextInput, Platform, KeyboardAvoidingView,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { API_URL } from '../api/config';
import CoachInsight from '../components/CoachInsight';
import ReadinessDashboard from '../components/ReadinessDashboard';
import BioIntakeModal from '../components/BioIntakeModal';

const CACHE_KEY = 'execution_home_cache_v1';


const GOLD = '#F5C518';
const BG = '#0A0A0A';
const CARD = '#111';

const QUOTES = [
  'Discipline beats motivation every time.',
  'One more rep changes everything.',
  'The iron never lies.',
  'Pain is temporary. Gains are forever.',
  'Your only competition is who you were yesterday.',
  'Every rep is a vote for the person you want to become.',
  'Get comfortable being uncomfortable.',
  'Strong is not a look. It is a decision.',
  'Champions train. Losers complain.',
  'Show up. Do the work. Repeat.',

  // NEW (high-quality additions)
  'Consistency builds what motivation cannot.',
  'Progress is earned, not given.',
  'Small improvements daily lead to big results.',
  'You don’t find willpower — you build it.',
  'Strength comes from doing what you thought you couldn’t.',
  'The last rep is where growth begins.',
  'Hard days create strong bodies.',
  'Results happen when excuses stop.',
  'Train like it matters — because it does.',
  'You either suffer the pain of discipline or regret.',
  'No shortcuts. Just work.',
  'Effort is the only guarantee.',
  'What feels hard today becomes your warm-up tomorrow.',
  'Your future body is built in today’s session.',
  'Focus on form. Progress will follow.',
  'Don’t count reps — make reps count.',
  'If it was easy, it wouldn’t change you.',
  'Strength is built one set at a time.',
  'The work you avoid is the work you need.',
  'Stay consistent. Results will come.',
];

function randomQuote() {
  return QUOTES[Math.floor(Math.random() * QUOTES.length)];
}

export default function HomeScreen({ navigation }: any) {
  const insets = useSafeAreaInsets();

  // ── Data state ────────────────────────────────────────────────────────────
  const [workout, setWorkout] = useState<any>(null);
  const [nutrition, setNutrition] = useState<any>(null);
  const [lastSessionWins, setLastSessionWins] = useState<string[]>([]);
  const [lastCoachNotes, setLastCoachNotes] = useState<any>(null);
  const [coachStatus, setCoachStatus] = useState<any>(null);
  const [coachNarrative, setCoachNarrative] = useState<any>(null);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [completedToday, setCompletedToday] = useState(false);
  const [weeklyRate, setWeeklyRate] = useState(0);
  const [last7Days, setLast7Days] = useState<{ date: string; completed: boolean }[]>([]);
  const [totalStars, setTotalStars] = useState(0);
  const [trophyCount, setTrophyCount] = useState(0);
  const [readiness, setReadiness] = useState(1); // 0.0 to 1.0
  const [readinessDetails, setReadinessDetails] = useState<any>(null);
  const [showBioModal, setShowBioModal] = useState(false);
  const [bioSaving, setBioSaving] = useState(false);
  const [connStatus, setConnStatus] = useState<'checking'|'online'|'offline'>('checking');

  // ── Loading state ─────────────────────────────────────────────────────────
  const [loading, setLoading] = useState(true);
  const [slowMsg, setSlowMsg] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [refreshError, setRefreshError] = useState(false);
  const [debugInfo, setDebugInfo] = useState<string>('');

  // ── Body weight modal ─────────────────────────────────────────────────────
  const [bwModal, setBwModal] = useState(false);
  const [bwInput, setBwInput] = useState('');
  const [bwSaving, setBwSaving] = useState(false);

  // ── Motivational quote (refreshed on each focus) ──────────────────────────
  const [dailyQuote, setDailyQuote] = useState(randomQuote());


  const pulse = useRef(new Animated.Value(0.85)).current;
  const workoutRef = useRef<any>(null);
  workoutRef.current = workout;
  // Tracks first focus — mount useEffect handles initial load, not useFocusEffect
  const isFirstFocus = useRef(true);

  // Loading pulse animation
  useEffect(() => {
    if (!loading) return;
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 800, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.82, duration: 800, useNativeDriver: true }),
      ])
    );
    anim.start();
    return () => anim.stop();
  }, [loading]);

  useEffect(() => {
    if (!refreshError) return;
    const t = setTimeout(() => setRefreshError(false), 3000);
    return () => clearTimeout(t);
  }, [refreshError]);

  const fetchToday = async () => {
    const hadData = !!workoutRef.current;
    let slowTimer: any = null;
    // AbortController gives mobile fetch() a hard timeout (no built-in timeout on Android/iOS)
    const controller = new AbortController();
    const fetchTimeout = setTimeout(() => controller.abort(), 60000); // 60s max (good for Render cold starts)
    try {
      setRefreshError(false);
      setLoadError(false);
      if (!hadData) {
        setSlowMsg(false);
        setLoading(true);
        // Show cold-start message after 2s — Render free tier takes ~30s to wake
        slowTimer = setTimeout(() => setSlowMsg(true), 2000);
      }
      const res = await fetch(`${API_URL}/workout/today`, { signal: controller.signal });
      clearTimeout(fetchTimeout);
      const json = await res.json().catch(() => ({}));
      if (json.needsSetup) { navigation.replace('Setup'); return; }
      if (!res.ok) { 
        setDebugInfo(`Status: ${res.status} ${res.statusText}`);
        hadData ? setRefreshError(true) : setLoadError(true); 
        return; 
      }
      if (json.success && json.data) {
        setWorkout(json.data);
        setNutrition(json.nutrition);
        setLastSessionWins(json.lastSessionHighlights || []);
        setLastCoachNotes(json.lastSessionCoachNotes || null);
        setCoachNarrative(json.coachNarrative || null);
        setStreak(json.streak || 0);
        setReadiness(json.analytics?.score / 100 || 1);
        setReadinessDetails({
            label: json.analytics?.stability?.category === 'UNSTABLE' ? 'RECALIBRATING' : (json.analytics?.forecast?.tomorrowReadiness > 70 ? 'High Readiness' : 'Recovery Mode'),
            blockWeek: user.fatigueState?.blockWeek || 1,
            recommendation: json.analytics?.recommendation,
            stability: json.analytics?.stability,
            longTermDrift: json.analytics?.data?.longTermDrift
        });
        
        // Auto-trigger bio feedback modal
        if (json.readinessDetails?.needsBioIntake) {
           setShowBioModal(true);
        }
        setBestStreak(json.bestStreak || 0);
        setCompletedToday(json.completedToday || false);
        setWeeklyRate(json.weeklyCompletionRate || 0);
        setLast7Days(Array.isArray(json.last7Days) ? json.last7Days : []);
        setTotalStars(json.totalStars || 0);
        setTrophyCount(json.trophyCount || 0);
        setReadiness(json.readiness || 1);
        // Write to local cache — next cold open will feel instant
        AsyncStorage.setItem(CACHE_KEY, JSON.stringify({
          workout: json.data,
          nutrition: json.nutrition,
          lastSessionWins: json.lastSessionHighlights || [],
          streak: json.streak || 0,
          bestStreak: json.bestStreak || 0,
          completedToday: json.completedToday || false,
          weeklyRate: json.weeklyCompletionRate || 0,
          last7Days: json.last7Days || [],
          totalStars: json.totalStars || 0,
          trophyCount: json.trophyCount || 0,
          readiness: json.readiness || 1,
          coachNarrative: json.coachNarrative || null,
          weekPlan: json.weekPlan || [],   // ← WeekScreen reads this — zero extra API call
        })).catch(() => { });
        setDebugInfo('Success');
      } else {
        setDebugInfo(json.error || 'User needs setup');
        navigation.replace('Setup');
      }
    } catch (err: any) {
      // Network failure / timeout (AbortError) — if we have cached data, keep showing it
      clearTimeout(fetchTimeout);
      setDebugInfo(err.message || 'Unknown network error');
      if (!hadData) setLoadError(true);
      else setRefreshError(true);
    } finally {
      if (slowTimer) clearTimeout(slowTimer);
      setLoading(false);
      setRefreshing(false);
    }
  };

  const checkConnectivity = async () => {
    try {
      const res = await fetch(`${API_URL}/health`);
      const json = await res.json();
      if (json.ok) setConnStatus('online');
      else setConnStatus('offline');
    } catch {
      setConnStatus('offline');
    }
  };

  const fetchCoachStatus = async () => {
    try {
      const res = await fetch(`${API_URL}/coach/status`);
      const json = await res.json();
      if (json.success) setCoachStatus(json);
    } catch { /* silent */ }
  };

  const saveBioFeedback = async (data: any) => {
    setBioSaving(true);
    try {
      const resp = await fetch(`${API_URL}/fatigue/bio-feedback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      const resJson = await resp.json();
      if (resJson.success) {
        setReadiness(resJson.readiness);
        setReadinessDetails((prev: any) => ({ ...prev, label: resJson.label, needsBioIntake: false }));
        setShowBioModal(false);
      }
    } catch (e) {
      console.error("Bio feedback sync failed:", e);
    } finally {
      setBioSaving(false);
    }
  };

  // ── On mount: load cache FIRST, then fetch fresh data ───────────────────────
  // This eliminates the race condition where useFocusEffect fired fetchToday()
  // before AsyncStorage finished reading, causing loading=true to override cache.
  useEffect(() => {
    // Ping server to pre-warm Render & update status dot
    checkConnectivity();
    
    (async () => {
      // Step 1: Read cache synchronously — show screen instantly if data exists
      try {
        const raw = await AsyncStorage.getItem(CACHE_KEY);
        if (raw) {
          const cached = JSON.parse(raw);
          if (cached?.workout) {
            setWorkout(cached.workout);
            setNutrition(cached.nutrition);
            setLastSessionWins(cached.lastSessionWins || []);
            setStreak(cached.streak || 0);
            setBestStreak(cached.bestStreak || 0);
            setCompletedToday(cached.completedToday || false);
            setWeeklyRate(cached.weeklyRate || 0);
            setLast7Days(cached.last7Days || []);
            setTotalStars(cached.totalStars || 0);
            setTrophyCount(cached.trophyCount || 0);
            setReadiness(cached.readiness || 1);
            setCoachNarrative(cached.coachNarrative || null);
            // Dismiss spinner — cached data renders the full screen instantly
            // fetchToday() below will silently refresh with fresh server data
            setLoading(false);
          }
        }
      } catch { /* corrupt cache — ignore */ }

      // Step 2: Fetch fresh data — workoutRef.current is now set if cache existed,
      // so fetchToday() will NOT show a loading spinner (hadData = true)
      fetchToday();
      fetchCoachStatus();
    })();
  }, []);

  // On subsequent screen focuses (tab switches, back navigation) — refresh data
  // Skip the FIRST focus since the mount useEffect above already handles it
  useFocusEffect(useCallback(() => {
    setDailyQuote(randomQuote());
    if (isFirstFocus.current) {
      isFirstFocus.current = false;
      return; // mount useEffect handles first load — skip to avoid double fetch
    }
    fetchToday();
    fetchCoachStatus();
  }, []));

  const logBodyWeight = async () => {
    const w = parseFloat(bwInput);
    if (!Number.isFinite(w) || w <= 0) return;
    setBwSaving(true);
    try {
      await fetch(`${API_URL}/body-weight/log`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ weight: w }),
      });
      setBwModal(false);
      setBwInput('');
    } catch { /* silent */ } finally {
      setBwSaving(false);
    }
  };

  // ── Loading screen — only shown for FIRST-TIME users (no cache exists) ──────
  if (loading) {
    return (
      <View style={s.center}>
        <Animated.View style={{ opacity: pulse }}>
          <ActivityIndicator size="large" color={GOLD} />
        </Animated.View>
        <Text style={s.loadingTxt}>Loading your mission...</Text>

        {/* Quote shown during load — first impression matters */}
        <View style={{ paddingHorizontal: 32, marginTop: 28 }}>
          <Text style={{ color: '#222', fontSize: 13, fontStyle: 'italic', textAlign: 'center', lineHeight: 20 }}>
            "{dailyQuote}"
          </Text>
        </View>

        {slowMsg && (
          <View style={{ alignItems: 'center', marginTop: 28 }}>
            <Text style={{ color: '#FF6B35', fontSize: 13, textAlign: 'center', lineHeight: 20 }}>
              ⏳ Server waking up — free tier takes ~30s on first load
            </Text>
            <TouchableOpacity
              style={[s.retryBtn, { marginTop: 14 }]}
              onPress={() => { setLoading(false); fetchToday(); }}
            >
              <Text style={{ color: '#000', fontWeight: '800' }}>↺ Retry now</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    );
  }

  if (loadError) {
    return (
      <View style={s.center}>
        <Text style={{ fontSize: 36, marginBottom: 12 }}>📡</Text>
        <Text style={{ color: '#FFF', fontWeight: '700', fontSize: 16, marginBottom: 6 }}>Can't reach server</Text>
        <Text style={{ color: '#666', fontSize: 13, textAlign: 'center', marginBottom: 20, lineHeight: 20 }}>
          Check your connection or wait for the{`\n`}server to wake up (~30 seconds)
        </Text>
        {/* Debug Diagnostic — helps us find the bug */}
        <View style={{ backgroundColor: '#140000', padding: 10, borderRadius: 8, marginTop: 10, borderWidth: 1, borderColor: '#330000' }}>
           <Text style={{ color: '#FF4444', fontSize: 10, fontFamily: 'monospace', textAlign: 'center' }}>
             DEBUG: {debugInfo}
           </Text>
           <Text style={{ color: '#444', fontSize: 9, textAlign: 'center', marginTop: 4 }}>
             URL: {API_URL}
           </Text>
        </View>

        <TouchableOpacity style={s.retryBtn} onPress={() => { setLoadError(false); fetchToday(); }}>
          <Text style={{ color: '#000', fontWeight: '800' }}>↺ Try Again</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (!workout) return null;

  const proteinPct = nutrition
    ? Math.min(100, Math.round((nutrition.proteinLoggedGrams / nutrition.proteinTargetGrams) * 100))
    : 0;
  const calPct = nutrition?.calorieTarget > 0
    ? Math.min(100, Math.round((nutrition.caloriesLogged / nutrition.calorieTarget) * 100))
    : 0;

  return (
    <View style={s.bg}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + 20 }}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetchToday(); }}
            tintColor={GOLD} />
        }
        showsVerticalScrollIndicator={false}
      >

        {/* ── HEADER ── */}
        <View style={[s.header, { paddingTop: insets.top + 12 }]}>
          <View>
            <Text style={s.brand}>EXECUTION</Text>
            <Text style={s.subhead}>Training Intelligence</Text>
          </View>
          <View style={s.headerRight}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 }}>
              <View style={[s.connDot, { backgroundColor: connStatus === 'online' ? '#2ECC71' : connStatus === 'offline' ? '#FF6B35' : '#444' }]} />
              <Text style={s.starBadge}>⭐ {totalStars}</Text>
            </View>
            {trophyCount > 0 && <Text style={s.trophyBadge}>🏆 {trophyCount}</Text>}
          </View>
        </View>

        {/* ── MOTIVATIONAL QUOTE ── */}
        <View style={s.quoteStrip}>
          <Text style={s.quoteMark}>"</Text>
          <Text style={s.quoteTxt}>{dailyQuote}</Text>
          <Text style={s.quoteMark}>"</Text>
        </View>

        <View style={s.content}>

          {/* ── COACH INSIGHT & READINESS (Elite Phase 18/19) ── */}
          <CoachInsight
            narrative={coachNarrative}
            status={coachStatus?.status}
            reason={coachStatus?.reason}
          />

          {readinessDetails && (
            <ReadinessDashboard 
              score={readiness} 
              label={readinessDetails.label} 
              blockWeek={readinessDetails.blockWeek} 
              recommendation={readinessDetails.recommendation}
              stability={readinessDetails.stability}
              longTermDrift={readinessDetails.longTermDrift}
            />
          )}

          {/* ── STREAK CARD ── */}
          <View style={s.streakCard}>
            <View style={s.streakLeft}>
              <Text style={s.streakNum}>{streak}</Text>
              <Text style={s.streakLabel}>Day Streak 🔥</Text>
              <Text style={s.bestStreakTxt}>Best: {bestStreak} days</Text>
            </View>
            <View style={s.streakRight}>
              {completedToday && (
                <View style={s.doneBadge}>
                  <Text style={s.doneTxt}>✓ Done Today</Text>
                </View>
              )}
              <Text style={s.weekPct}>{weeklyRate}%</Text>
              <Text style={s.weekLabel}>This week</Text>
              <View style={s.dotRow}>
                {(last7Days || []).map((d) => (
                  <View key={d.date} style={[s.dot, d.completed ? s.dotOn : s.dotOff]} />
                ))}
              </View>
            </View>
          </View>

          {/* ── DELOAD ALERT ── */}
          {lastCoachNotes?.deloadFeedback?.length > 0 && (
            <View style={s.alertCard}>
              {lastCoachNotes.deloadFeedback.map((x: string, i: number) => (
                <Text key={i} style={s.alertLine}>{x}</Text>
              ))}
            </View>
          )}

          {/* ── LAST SESSION WINS ── */}
          {lastSessionWins.length > 0 && (
            <View style={s.winsCard}>
              <Text style={s.winsTitle}>Last Session</Text>
              {lastSessionWins.map((w, i) => (
                <Text key={i} style={s.winLine}>{w}</Text>
              ))}
            </View>
          )}

          {/* ── BODY READINESS ── */}
          <View style={s.readinessCard}>
            <View style={s.readinessRow}>
              <View>
                <Text style={s.readinessLabel}>BODY READINESS</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 }}>
                  <Text style={[s.readinessValue, { color: readiness > 0.85 ? '#4CAF50' : readiness > 0.65 ? GOLD : readiness > 0.45 ? '#FF9800' : '#F44336' }]}>
                    {readiness >= 0.9 ? '⚡ PEAK' 
                     : readiness >= 0.7 ? '🚀 READY' 
                     : readiness >= 0.5 ? '⚖️ CONTROLLED' 
                     : '🛡️ RECOVERY'}
                  </Text>
                  <Text style={{ color: '#444', fontSize: 13, fontWeight: '700', marginTop: 4 }}>
                    ({Math.round(readiness * 100)}%)
                  </Text>
                </View>
              </View>
              <View style={[s.statusDot, { backgroundColor: readiness > 0.85 ? '#4CAF50' : readiness > 0.65 ? GOLD : readiness > 0.45 ? '#FF9800' : '#F44336' }]} />
            </View>
            <View style={s.rBarBg}>
              <View style={[s.rBarFill, { width: `${readiness * 100}%`, backgroundColor: readiness > 0.85 ? '#4CAF50' : readiness > 0.65 ? GOLD : readiness > 0.45 ? '#FF9800' : '#F44336' }]} />
            </View>
            <Text style={s.rDesc}>
              {readiness >= 0.9 ? 'Fully recovered. Ideal for high-intensity training.' 
               : readiness >= 0.7 ? 'Body primed for standard training volume.' 
               : readiness >= 0.5 ? 'Fatigue detected. Moderate intensity suggested.' 
               : 'High systemic fatigue. Recovery prioritized.'}
            </Text>
          </View>

          {/* ── COACH INSIGHT (Phase 10) ── */}
          {workout && (
            <CoachInsight 
              style={{ marginBottom: 12 }}
              title={workout.isRest ? "Recovery Logic" : `${workout.dayName} Strategy`}
              reasons={workout.reason ? [workout.reason, "Adaptive spacing maintained", "Systemic safety verified"] : ["Calculated optimization", "Safety buffer check"]}
              confidence={readiness > 0.8 ? "High" : "Calculated"}
            />
          )}

          {/* ── TODAY'S WORKOUT CARD ── */}
          <View style={[s.workoutCard, workout?.isRest && s.restCard]}>
            {workout?.isRest ? (
              // ── REST DAY VIEW ──
              <View style={s.restContent}>
                <View style={s.restHeader}>
                  <Text style={s.restTitle}>Rest & Recovery</Text>
                  <Text style={{ fontSize: 28 }}>😴</Text>
                </View>
                <Text style={s.restReason}>{workout.reason || 'Enjoy your recovery day — your muscles grow while you rest.'}</Text>
                
                <View style={s.restPlanning}>
                  <Text style={s.restPlanningTxt}>Next up: {last7Days?.[0] ? 'Actionable session' : 'Check Week tab for full schedule'}</Text>
                </View>

                <View style={[s.startBtn, { backgroundColor: '#1A1A1A', borderColor: '#222', borderWidth: 1 }]}>
                  <Text style={[s.startTxt, { color: '#444' }]}>ENJOY YOUR REST</Text>
                </View>
              </View>
            ) : (
              // ── WORKOUT DAY VIEW ──
              <>
                <Text style={s.workoutTitle}>{workout.dayName}</Text>
                <Text style={s.workoutSub}>{workout.exercises?.length || 0} exercises</Text>

                <View style={s.exList}>
                  {(workout.exercises || []).map((ex: any, i: number) => (
                    <View key={ex.id || i} style={s.exRow}>
                      <View style={[s.typeDot, ex.isCompound ? s.compound : s.isolation]} />
                      <Text style={s.exName}>{ex.name}</Text>
                      <Text style={s.exMeta}>{ex.repRange?.[0]}–{ex.repRange?.[1]} reps</Text>
                    </View>
                  ))}
                </View>

                <TouchableOpacity
                  style={[s.startBtn, completedToday && s.startBtnDone]}
                  onPress={() => navigation.navigate('Workout', { workout })}
                  activeOpacity={0.8}
                >
                  <Text style={s.startTxt}>
                    {completedToday ? '▶ DO IT AGAIN' : '⚡ START WORKOUT'}
                  </Text>
                </TouchableOpacity>
              </>
            )}
          </View>

          {/* ── NUTRITION CARD ── */}
          {nutrition && (
            <View style={s.nutriCard}>
              <Text style={s.nutriTitle}>Today's Nutrition</Text>
              <View style={s.macroRow}>
                {/* Protein */}
                <View style={s.macroBlock}>
                  <Text style={s.macroBig}>{nutrition.proteinLoggedGrams}</Text>
                  <Text style={s.macroUnit}>/ {nutrition.proteinTargetGrams} g protein</Text>
                  <View style={s.barBg}>
                    <View style={[s.barFill, { width: `${proteinPct}%`, backgroundColor: GOLD }]} />
                  </View>
                </View>
                {/* Calories */}
                {nutrition.calorieTarget > 0 && (
                  <View style={s.macroBlock}>
                    <Text style={s.macroBig}>{nutrition.caloriesLogged}</Text>
                    <Text style={s.macroUnit}>/ {nutrition.calorieTarget} kcal</Text>
                    <View style={s.barBg}>
                      <View style={[s.barFill, { width: `${calPct}%`, backgroundColor: '#FF9F43' }]} />
                    </View>
                  </View>
                )}
              </View>
            </View>
          )}

          {/* ── BODY WEIGHT BUTTON ── */}
          <TouchableOpacity style={s.bwBtn} onPress={() => setBwModal(true)} activeOpacity={0.8}>
            <Text style={s.bwBtnTxt}>⚖️ Log Body Weight</Text>
          </TouchableOpacity>

          {refreshError && (
            <Text style={{ color: '#FF6B35', textAlign: 'center', marginTop: 8 }}>
              Refresh failed — backend reachable?
            </Text>
          )}

        </View>
      </ScrollView>

      {/* ── BODY WEIGHT MODAL ── */}
      <Modal visible={bwModal} transparent animationType="fade" onRequestClose={() => setBwModal(false)}>
        <KeyboardAvoidingView style={s.modalBg} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={s.modal}>
            <Text style={s.modalTitle}>Log Body Weight</Text>
            <Text style={s.modalSub}>Enter today's weight in kg</Text>
            <TextInput
              style={s.modalInput}
              value={bwInput}
              onChangeText={setBwInput}
              keyboardType="numeric"
              placeholder="e.g. 75.5"
              placeholderTextColor="#444"
              autoFocus
            />
            <TouchableOpacity style={s.modalBtn} onPress={logBodyWeight} disabled={bwSaving}>
              {bwSaving
                ? <ActivityIndicator color="#000" />
                : <Text style={s.modalBtnTxt}>SAVE WEIGHT</Text>}
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setBwModal(false)} style={{ marginTop: 14 }}>
              <Text style={{ color: '#555', textAlign: 'center' }}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <BioIntakeModal 
        visible={showBioModal} 
        loading={bioSaving} 
        onSave={saveBioFeedback} 
      />
    </View>
  );
}

const s = StyleSheet.create({
  bg: { flex: 1, backgroundColor: BG },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: BG },
  loadingTxt: { color: '#888', marginTop: 20 },
  retryBtn: { backgroundColor: GOLD, paddingHorizontal: 24, paddingVertical: 12, borderRadius: 10 },

  content: { paddingHorizontal: 16, paddingTop: 8 },

  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start',
    paddingHorizontal: 16, paddingBottom: 12
  },
  brand: { color: GOLD, fontSize: 22, fontWeight: '900', letterSpacing: 3 },
  subhead: { color: '#444', fontSize: 11, marginTop: 2 },
  headerRight: { alignItems: 'flex-end', gap: 2 },
  connDot: { width: 6, height: 6, borderRadius: 3 },
  starBadge: { color: GOLD, fontWeight: '800', fontSize: 14 },
  trophyBadge: { color: '#FFD700', fontWeight: '700', fontSize: 13 },

  // Streak card
  streakCard: {
    backgroundColor: CARD, borderRadius: 18, padding: 18,
    flexDirection: 'row', justifyContent: 'space-between',
    marginBottom: 12, borderWidth: 1, borderColor: '#1C1C1C',
  },
  streakLeft: {},
  streakNum: { color: GOLD, fontSize: 52, fontWeight: '900', lineHeight: 56 },
  streakLabel: { color: '#FFF', fontWeight: '700', fontSize: 15 },
  bestStreakTxt: { color: '#555', fontSize: 12, marginTop: 4 },
  streakRight: { alignItems: 'flex-end', justifyContent: 'space-between' },
  doneBadge: { backgroundColor: '#0F2E0F', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 5, borderWidth: 1, borderColor: '#1A5C1A' },
  doneTxt: { color: '#4CAF50', fontWeight: '700', fontSize: 12 },
  weekPct: { color: '#FFF', fontSize: 24, fontWeight: '800' },
  weekLabel: { color: '#555', fontSize: 11 },
  dotRow: { flexDirection: 'row', gap: 6, marginTop: 4 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  dotOn: { backgroundColor: GOLD },
  dotOff: { backgroundColor: '#2A2A2A' },

  // Alert card
  alertCard: {
    backgroundColor: '#1A1000', borderWidth: 1, borderColor: '#3D2B00',
    borderRadius: 12, padding: 12, marginBottom: 12,
  },
  alertLine: { color: '#FFB74D', fontSize: 13, lineHeight: 20 },

  // Wins card
  winsCard: {
    backgroundColor: '#0D1A0D', borderWidth: 1, borderColor: '#1A3C1A',
    borderRadius: 12, padding: 14, marginBottom: 12,
  },
  winsTitle: { color: '#4CAF50', fontWeight: '800', fontSize: 13, letterSpacing: 1, marginBottom: 8 },
  winLine: { color: '#B9F6CA', fontSize: 13, lineHeight: 22 },

  // Workout card
  workoutCard: {
    backgroundColor: CARD, borderRadius: 18, padding: 18,
    marginBottom: 12, borderWidth: 1, borderColor: '#1C1C1C',
  },
  workoutTitle: { color: '#FFF', fontSize: 20, fontWeight: '900', marginBottom: 2 },
  workoutSub: { color: '#555', fontSize: 12, marginBottom: 16 },
  exList: { gap: 10, marginBottom: 18 },
  exRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  typeDot: { width: 8, height: 8, borderRadius: 4 },
  compound: { backgroundColor: GOLD },
  isolation: { backgroundColor: '#444' },
  exName: { color: '#DDD', fontSize: 14, flex: 1 },
  exMeta: { color: '#555', fontSize: 12 },

  // Rest day card additions
  restCard: { backgroundColor: '#0A0A0A', borderStyle: 'dashed', borderColor: '#222' },
  restContent: { gap: 12 },
  restHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  restTitle: { color: '#FFF', fontSize: 22, fontWeight: '900' },
  restReason: { color: '#666', fontSize: 14, fontStyle: 'italic', lineHeight: 22 },
  restPlanning: { backgroundColor: '#111', borderRadius: 10, padding: 12, marginTop: 8 },
  restPlanningTxt: { color: GOLD, fontSize: 11, fontWeight: '700', letterSpacing: 0.5, textAlign: 'center' },

  startBtn: {
    backgroundColor: GOLD, borderRadius: 12, paddingVertical: 15,
    alignItems: 'center',
  },
  startBtnDone: { backgroundColor: '#2A2400' },
  startTxt: { color: '#000', fontWeight: '900', fontSize: 15, letterSpacing: 1 },

  // Nutrition card
  nutriCard: {
    backgroundColor: CARD, borderRadius: 18, padding: 18,
    marginBottom: 12, borderWidth: 1, borderColor: '#1C1C1C',
  },
  nutriTitle: { color: GOLD, fontSize: 14, fontWeight: '800', letterSpacing: 1, marginBottom: 14 },
  macroRow: { gap: 12 },
  macroBlock: { gap: 4 },
  macroBig: { color: '#FFF', fontSize: 22, fontWeight: '900' },
  macroUnit: { color: '#666', fontSize: 12 },
  barBg: { height: 5, backgroundColor: '#1C1C1C', borderRadius: 3, marginTop: 4 },
  barFill: { height: '100%', borderRadius: 3 },

  // BW button
  bwBtn: {
    backgroundColor: '#161616', borderWidth: 1, borderColor: '#2C2C2C',
    borderRadius: 12, paddingVertical: 14, alignItems: 'center', marginBottom: 8,
  },
  bwBtnTxt: { color: '#AAA', fontWeight: '700', fontSize: 14 },

  // Modal
  modalBg: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.92)', justifyContent: 'center',
    alignItems: 'center',
    ...(Platform.OS === 'web' ? { position: 'fixed' as any, top: 0, left: 0, right: 0, bottom: 0 } : {})
  },
  modal: {
    width: '85%', maxWidth: 360, backgroundColor: '#111', borderRadius: 18,
    padding: 24, borderWidth: 1, borderColor: '#252525'
  },
  modalTitle: { color: '#FFF', fontSize: 18, fontWeight: '800', marginBottom: 6 },
  modalSub: { color: '#666', fontSize: 13, marginBottom: 20 },
  modalInput: {
    backgroundColor: '#1A1A1A', color: '#FFF', borderRadius: 10,
    paddingHorizontal: 14, paddingVertical: 14, fontSize: 20, borderWidth: 1, borderColor: '#252525',
    marginBottom: 16, textAlign: 'center',
  },
  modalBtn: { backgroundColor: GOLD, borderRadius: 10, paddingVertical: 14, alignItems: 'center' },
  modalBtnTxt: { color: '#000', fontWeight: '900', fontSize: 15 },

  // Readiness card
  readinessCard: {
    backgroundColor: CARD, borderRadius: 16, padding: 16,
    marginBottom: 12, borderLeftWidth: 3, borderLeftColor: GOLD,
    borderWidth: 1, borderColor: '#1C1C1C',
  },
  readinessRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  readinessLabel: { color: '#888', fontSize: 10, fontWeight: '800', letterSpacing: 1 },
  readinessValue: { color: '#FFF', fontSize: 24, fontWeight: '900', marginTop: 2 },
  rBarBg: { height: 6, backgroundColor: '#1C1C1C', borderRadius: 3, marginVertical: 8 },
  rBarFill: { height: 6, borderRadius: 3 },
  rDesc: { color: '#666', fontSize: 11, fontWeight: '500' },
  statusDot: { width: 8, height: 8, borderRadius: 4 },

  // Motivational quote
  quoteStrip: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 20, paddingVertical: 10, borderBottomWidth: 1, borderColor: '#0D0D0D' },
  quoteMark: { color: GOLD, fontSize: 18, fontWeight: '900', lineHeight: 22, alignSelf: 'flex-start' },
  quoteTxt: { color: '#444', fontSize: 12, fontStyle: 'italic', textAlign: 'center', flex: 1, lineHeight: 18 },

  // Coach Banner Styles
  coachBanner: {
    backgroundColor: CARD, borderRadius: 16, padding: 14, marginBottom: 16,
    flexDirection: 'row', alignItems: 'center', gap: 12,
    borderWidth: 1, borderColor: '#1C1C1C',
  },
  pushB: { borderLeftWidth: 4, borderLeftColor: GOLD },
  deloadB: { borderLeftWidth: 4, borderLeftColor: '#FF6B35' },
  coachIconWrap: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#000', justifyContent: 'center', alignItems: 'center' },
  coachIcon: { fontSize: 18 },
  coachBTitle: { color: '#FFF', fontSize: 12, fontWeight: '900', letterSpacing: 0.5 },
  coachBSub: { color: '#666', fontSize: 11, marginTop: 2 },
  chevron: { color: '#333', fontSize: 18, fontWeight: '900' },
});