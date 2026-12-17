import React from 'react';
import { View, StyleSheet, Pressable, ScrollView } from 'react-native';
import Animated, { useSharedValue, useAnimatedStyle, withTiming, runOnJS } from 'react-native-reanimated';
import { BlurView } from 'expo-blur';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CheckCircle2, Flame, Scale, Zap, Info } from 'lucide-react-native';
import AppleText from './AppleText';
import AppleButton from './AppleButton';
import { Colors, Radius, Spacing, animateTo } from '../../theme';
import { ExecutionScoreBreakdown } from '../../utils/coach';

interface Props {
  visible: boolean;
  score: number;
  breakdown: {
    workout: boolean;
    protein: number;
    targetProtein: number;
    calories: number;
    targetCalories: number;
    recovery: number;
    detail?: ExecutionScoreBreakdown;
  };
  onClose: () => void;
}

const SHEET_HEIGHT = 600;

const ExecutionScoreModal: React.FC<Props> = ({ visible, score, breakdown, onClose }) => {
  const insets = useSafeAreaInsets();
  const translateY = useSharedValue(SHEET_HEIGHT);

  React.useEffect(() => {
    if (visible) {
      translateY.value = animateTo(0, 'spring');
    } else {
      translateY.value = withTiming(SHEET_HEIGHT);
    }
  }, [visible]);

  const close = () => {
    translateY.value = withTiming(SHEET_HEIGHT, {}, () => {
      runOnJS(onClose)();
    });
  };

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
  }));

  if (!visible) return null;

  const proteinProgress = Math.min(breakdown.protein / (breakdown.targetProtein || 1), 1);
  const calDelta = Math.abs(breakdown.calories - (breakdown.targetCalories || 2000));
  const calProgress =
    breakdown.calories <= 0
      ? 0
      : calDelta <= 200
      ? 1
      : calDelta >= 500
      ? 0
      : Math.max(0, 1 - (calDelta - 200) / 300);
  const detail = breakdown.detail;
  const isRest = !!detail?.isRestOrRecoveryDay;
  const recoveryLogged = detail?.recoveryLogged ?? true;
  const severeLowCalories =
    breakdown.calories > 0 &&
    (breakdown.calories < 1200 ||
      (breakdown.targetCalories > 0 && breakdown.calories < breakdown.targetCalories - 600));

  return (
    <View style={styles.overlay}>
      <Animated.View style={StyleSheet.absoluteFill}>
        <BlurView intensity={30} tint="dark" style={StyleSheet.absoluteFill}>
          <Pressable style={styles.backdrop} onPress={close} />
        </BlurView>
      </Animated.View>

      <Animated.View style={[styles.sheet, animatedStyle, { paddingBottom: Math.max(insets.bottom, 20) }]}>
        <View style={styles.handle} />
        
        <ScrollView showsVerticalScrollIndicator={false}>
          <View style={styles.header}>
            <AppleText style={styles.title}>Daily Execution</AppleText>
            <View style={styles.scoreCircle}>
              <AppleText style={styles.scoreNum}>{score}</AppleText>
              <AppleText style={styles.scoreDenom}>/100</AppleText>
            </View>
            <AppleText style={styles.status}>
              {score >= 90
                ? 'STRONG CONSISTENCY'
                : score >= 70
                ? 'STEADY HABITS'
                : isRest
                ? 'RECOVERY DAY'
                : 'BUILDING MOMENTUM'}
            </AppleText>
          </View>

          <View style={styles.section}>
            <AppleText style={styles.sectionTitle}>BREAKDOWN</AppleText>
            
            {/* WORKOUT */}
            <View style={styles.item}>
              <View style={[styles.iconWrap, { backgroundColor: 'rgba(0,122,255,0.1)' }]}>
                <Zap size={20} color={Colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <AppleText style={styles.itemTitle}>Workout Session</AppleText>
                <AppleText style={styles.itemSub}>
                  {breakdown.workout
                    ? `Completed (${detail?.workoutPts ?? 40}/40 pts)`
                    : isRest
                    ? 'Planned Rest / Recovery Day (not penalized)'
                    : 'No session logged today (0/40 pts)'}
                </AppleText>
              </View>
              {(breakdown.workout || isRest) && <CheckCircle2 size={20} color={Colors.success} />}
            </View>

            {/* PROTEIN */}
            <View style={styles.item}>
              <View style={[styles.iconWrap, { backgroundColor: 'rgba(255,45,85,0.1)' }]}>
                <Flame size={20} color="#FF2D55" />
              </View>
              <View style={{ flex: 1 }}>
                <View style={styles.row}>
                   <AppleText style={styles.itemTitle}>Protein Intake</AppleText>
                   <AppleText style={styles.itemVal}>
                     {breakdown.protein}g / {breakdown.targetProtein}g · {detail?.proteinPts ?? Math.round(proteinProgress * 30)}/30 pts
                   </AppleText>
                </View>
                <View style={styles.barBg}>
                   <View style={[styles.barFill, { width: `${proteinProgress * 100}%`, backgroundColor: '#FF2D55' }]} />
                </View>
              </View>
            </View>

            {/* CALORIES */}
            <View style={styles.item}>
              <View style={[styles.iconWrap, { backgroundColor: 'rgba(52,199,89,0.1)' }]}>
                <Scale size={20} color={Colors.success} />
              </View>
              <View style={{ flex: 1 }}>
                <View style={styles.row}>
                   <AppleText style={styles.itemTitle}>Caloric Consistency</AppleText>
                   <AppleText style={styles.itemVal}>
                     {breakdown.calories} kcal · {detail?.caloriePts ?? Math.round(calProgress * 10)}/10 pts
                   </AppleText>
                </View>
                <View style={styles.barBg}>
                   <View style={[styles.barFill, { width: `${calProgress * 100}%`, backgroundColor: Colors.success }]} />
                </View>
                {severeLowCalories ? (
                  <AppleText style={[styles.itemSub, { color: Colors.error, marginTop: 4 }]}>
                    Intake is well below target — avoid excessive restriction; fuel recovery properly.
                  </AppleText>
                ) : null}
              </View>
            </View>

            {/* RECOVERY */}
            <View style={styles.item}>
              <View style={[styles.iconWrap, { backgroundColor: 'rgba(88,86,214,0.1)' }]}>
                <Info size={20} color="#5856D6" />
              </View>
              <View style={{ flex: 1 }}>
                <AppleText style={styles.itemTitle}>Sleep & Recovery</AppleText>
                <AppleText style={styles.itemSub}>
                  {recoveryLogged
                    ? `Sleep ${detail?.sleepPts ?? 0}/10 · Fatigue ${detail?.fatiguePts ?? 0}/10`
                    : 'Not checked in yet today'}
                </AppleText>
              </View>
              <AppleText style={styles.itemVal}>
                {!recoveryLogged
                  ? 'Unlogged'
                  : breakdown.recovery >= 75
                  ? 'Good'
                  : breakdown.recovery >= 50
                  ? 'Moderate'
                  : 'Needs Rest'}
              </AppleText>
            </View>
          </View>

          <View style={styles.infoBox}>
            <AppleText style={styles.infoText}>
              {detail?.modeNote ||
                'Consistency score tracks habits across training, protein, fuel balance, sleep, and fatigue. Never train injured or sacrifice sleep just to raise a number.'}
            </AppleText>
          </View>

          <AppleButton title="Close" onPress={close} variant="secondary" style={{ marginTop: 24 }} />
        </ScrollView>
      </Animated.View>
    </View>
  );
};

export default ExecutionScoreModal;

const styles = StyleSheet.create({ // @allow-raw-styles
  overlay: { ...StyleSheet.absoluteFillObject, justifyContent: 'flex-end', zIndex: 2000 },
  backdrop: { ...StyleSheet.absoluteFillObject },
  sheet: {
    minHeight: SHEET_HEIGHT,
    maxHeight: '92%',
    backgroundColor: Colors.card,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    padding: 24,
  },
  handle: { width: 36, height: 5, borderRadius: 2.5, backgroundColor: '#E5E5EA', alignSelf: 'center', marginBottom: 24 },
  header: { alignItems: 'center', marginBottom: 32 },
  title: { fontSize: 13, fontWeight: '800', color: Colors.textSecondary, letterSpacing: 1.5, marginBottom: 12 },
  scoreCircle: { 
    width: 120, height: 120, borderRadius: 60, 
    backgroundColor: '#F2F2F7', justifyContent: 'center', alignItems: 'center',
    flexDirection: 'row'
  },
  scoreNum: { fontSize: 44, fontWeight: '900', color: Colors.textPrimary },
  scoreDenom: { fontSize: 18, fontWeight: '600', color: Colors.textSecondary, marginTop: 12 },
  status: { marginTop: 12, fontSize: 15, fontWeight: '700', color: Colors.primary },
  
  section: { gap: 20 },
  sectionTitle: { fontSize: 12, fontWeight: '800', color: Colors.textSecondary, letterSpacing: 1, marginBottom: 4 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  iconWrap: { width: 40, height: 40, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
  itemTitle: { fontSize: 15, fontWeight: '600', color: Colors.textPrimary },
  itemSub: { fontSize: 13, color: Colors.textSecondary },
  itemVal: { fontSize: 13, fontWeight: '700', color: Colors.textPrimary },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  barBg: { height: 6, backgroundColor: '#F2F2F7', borderRadius: 3, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 3 },

  infoBox: { 
    marginTop: 32, padding: 16, backgroundColor: '#F9F9F9', borderRadius: Radius.md,
    borderLeftWidth: 3, borderLeftColor: Colors.border
  },
  infoText: { fontSize: 12, color: Colors.textSecondary, lineHeight: 18, fontStyle: 'italic' }
});
