import React, { useEffect } from "react";
import { View, StyleSheet, ActivityIndicator } from "react-native";
import Animated, { 
  useSharedValue, 
  withTiming, 
  withRepeat, 
  withSequence, 
  withDelay, 
  cancelAnimation,
  useAnimatedStyle 
} from "react-native-reanimated";
import AppleText from "./AppleText";
import { Colors, Radius, Spacing } from "../../theme";

interface StatusChipProps {
  isVisible?: boolean;
}

const StatusChip = ({ isVisible = true }: StatusChipProps) => {
  const opacity = useSharedValue(0.6);

  useEffect(() => {
    if (!isVisible) {
      cancelAnimation(opacity);
      opacity.value = 0.6; // reset to neutral
      return;
    }

    // Battery-efficient pulse with a natural pause
    opacity.value = withRepeat(
      withSequence(
        withTiming(0.8, { duration: 600 }),
        withDelay(800, withTiming(0.4, { duration: 600 }))
      ),
      -1,
      true
    );

    return () => cancelAnimation(opacity);
  }, [isVisible]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value
  }));

  return (
    <View style={styles.outerContainer}>
      <Animated.View 
        style={[styles.container, animatedStyle]}
        accessibilityRole="summary"
        accessibilityLabel="Syncing data with Neural Link"
      >
        <ActivityIndicator 
          size="small" 
          color={Colors.textSecondary} 
          style={{ transform: [{ scale: 0.7 }] }} 
        />
        <AppleText variant="caption" style={{ opacity: 0.8 }}>
          Syncing Neural Link…
        </AppleText>
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({ // @allow-raw-styles
  outerContainer: {
    width: '100%',
    alignItems: "center",
    justifyContent: "center",
  },
  container: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 6,
    backgroundColor: "rgba(0,0,0,0.035)",
    borderRadius: Radius.md,
    minWidth: 160, // Fixed width to prevent jitter
  },
});

export default StatusChip;
