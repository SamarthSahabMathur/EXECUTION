import React from 'react';
import { View, StyleSheet, ScrollView, Pressable, Platform } from 'react-native';
import Animated, { useSharedValue, useAnimatedStyle, withTiming, runOnJS } from 'react-native-reanimated';
import { GestureDetector, Gesture } from 'react-native-gesture-handler';
import { BlurView } from 'expo-blur';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import AppleText from './AppleText';
import AppleButton from './AppleButton';
import { Colors, Radius, Spacing, animateTo } from '../../theme';
import { confirmAlert } from '../../utils/alerts';

interface Props {
  visible: boolean;
  logs: Record<string, number>; // date string -> weight
  onClose: () => void;
  onDelete: (date: string) => void;
}

const SHEET_HEIGHT = 500;

const WeightHistoryModal: React.FC<Props> = ({ visible, logs, onClose, onDelete }) => {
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

  const panGesture = Gesture.Pan()
    .onUpdate((e) => { if (e.translationY > 0) translateY.value = e.translationY; })
    .onEnd((e) => {
      if (e.translationY > 120) runOnJS(close)();
      else translateY.value = animateTo(0, 'spring');
    });

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
  }));

  const sortedDates = Object.keys(logs).sort((a, b) => (a < b ? 1 : -1));

  if (!visible) return null;

  return (
    <View style={styles.overlay}>
      <Animated.View style={StyleSheet.absoluteFill}>
        <BlurView intensity={20} tint="dark" style={StyleSheet.absoluteFill}>
          <Pressable style={styles.backdrop} onPress={close} />
        </BlurView>
      </Animated.View>

      <Animated.View style={[styles.sheet, animatedStyle, { paddingBottom: Math.max(insets.bottom, 20) }]}>
        <GestureDetector gesture={panGesture}>
          <View style={styles.dragZone}>
            <View style={styles.handle} />
            <View style={styles.header}>
              <AppleText variant="title" style={{ fontWeight: '800' }}>Weight History</AppleText>
              <AppleText variant="caption" color={Colors.textSecondary}>{sortedDates.length} entries</AppleText>
            </View>
          </View>
        </GestureDetector>

        <ScrollView style={styles.list} showsVerticalScrollIndicator={false}>
          {sortedDates.length === 0 ? (
            <View style={styles.empty}>
              <AppleText variant="caption">No weigh-ins logged yet.</AppleText>
            </View>
          ) : (
            sortedDates.map((date) => (
              <View key={date} style={styles.row}>
                <View>
                  <AppleText style={{ fontWeight: '600' }}>{date}</AppleText>
                  <AppleText variant="caption" color={Colors.textSecondary}>Morning Weigh-in</AppleText>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
                  <AppleText style={{ fontWeight: '700', fontSize: 18 }}>{logs[date]}kg</AppleText>
                  <Pressable 
                    onPress={() => {
                      if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                      confirmAlert(
                        'Delete Entry',
                        `Remove ${logs[date]}kg log for ${date}?`,
                        () => onDelete(date),
                        'Delete'
                      );
                    }}
                    style={styles.deleteBtn}
                  >
                    <AppleText color="#FF3B30" style={{ fontSize: 20 }}>×</AppleText>
                  </Pressable>
                </View>
              </View>
            ))
          )}
        </ScrollView>
      </Animated.View>
    </View>
  );
};

export default WeightHistoryModal;

const styles = StyleSheet.create({ // @allow-raw-styles
  overlay: { ...StyleSheet.absoluteFillObject, justifyContent: 'flex-end', zIndex: 1000 },
  backdrop: { ...StyleSheet.absoluteFillObject },
  sheet: {
    minHeight: SHEET_HEIGHT,
    maxHeight: '90%',
    backgroundColor: Colors.card,
    borderTopLeftRadius: Radius.lg * 1.5,
    borderTopRightRadius: Radius.lg * 1.5,
    padding: Spacing.lg,
    userSelect: 'none' as any,
  },
  handle: { width: 36, height: 5, borderRadius: 2.5, backgroundColor: '#E5E5EA', alignSelf: 'center', marginBottom: 20 },
  dragZone: { width: '100%', alignItems: 'center' },
  header: { marginBottom: 20, alignItems: 'center' },
  list: { flex: 1 },
  row: { 
    flexDirection: 'row', 
    justifyContent: 'space-between', 
    alignItems: 'center', 
    paddingVertical: 14, 
    borderBottomWidth: 1, 
    borderBottomColor: '#F2F2F7' 
  },
  empty: { padding: 40, alignItems: 'center' },
  deleteBtn: { width: 32, height: 32, justifyContent: 'center', alignItems: 'center' }
});
