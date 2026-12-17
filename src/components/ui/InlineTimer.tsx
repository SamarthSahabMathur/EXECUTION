import React, { memo, useCallback, useEffect, useRef } from 'react';
import { StyleSheet, TouchableOpacity, TextInput } from 'react-native';
import Animated, { 
  useSharedValue, 
  useAnimatedProps, 
  withTiming, 
  Easing, 
  useDerivedValue,
  runOnJS,
  cancelAnimation
} from 'react-native-reanimated';
import { Colors, APPLE_CURVE } from '../../theme';
import AppleText from './AppleText';

const AnimatedTextInput = Animated.createAnimatedComponent(TextInput);

interface InlineTimerProps {
  initialSeconds: number;
}

/**
 * PRODUCTION-GRADE ISOLATED TIMER
 * Use Reanimated shared value to drive UI updates.
 * NO parent re-renders during active countdown.
 */
const InlineTimer: React.FC<InlineTimerProps> = memo(({ initialSeconds }) => {
  const timeLeft = useSharedValue(initialSeconds);
  const isActive = useSharedValue(false);

  // Bind value to input without React-state updates
  const animatedProps = useAnimatedProps(() => {
    const s = Math.ceil(timeLeft.value);
    const m = Math.floor(s / 60);
    const rs = s % 60;
    return {
      text: m > 0 ? `${m}:${rs.toString().padStart(2, '0')}s` : `${s}s`
    } as any;
  });

  const toggle = useCallback(() => {
    if (isActive.value) {
      // STOP
      cancelAnimation(timeLeft);
      isActive.value = false;
      timeLeft.value = initialSeconds;
    } else {
      // START
      isActive.value = true;
      timeLeft.value = withTiming(0, {
        duration: initialSeconds * 1000,
        easing: Easing.linear
      }, (done) => {
        if (done) {
          isActive.value = false;
          timeLeft.value = initialSeconds;
          // Integration point for haptics if needed
        }
      });
    }
  }, [initialSeconds]);

  return (
    <TouchableOpacity 
      onPress={toggle}
      activeOpacity={0.7}
      style={styles.container}
    >
      <AnimatedTextInput
        underlineColorAndroid="transparent"
        editable={false}
        animatedProps={animatedProps}
        style={styles.text}
      />
    </TouchableOpacity>
  );
});

export default InlineTimer;

const styles = StyleSheet.create({ // @allow-raw-styles
  container: {
    backgroundColor: 'rgba(0,122,255,0.06)',
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 6,
    minWidth: 50, // Rigid layout safety
    height: 24,
    justifyContent: 'center',
    alignItems: 'center',
  },
  text: {
    color: '#007AFF', // Pure primary
    fontSize: 12,
    fontWeight: '800',
    textAlign: 'center',
    padding: 0,
    margin: 0,
  }
});
