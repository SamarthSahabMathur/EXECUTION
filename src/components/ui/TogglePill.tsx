import React from "react";
import { Pressable, StyleSheet } from "react-native";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
} from "react-native-reanimated";
import AppleText from "./AppleText";
import { Colors, Radius, Spacing, animateTo } from "../../theme";

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

interface Props {
  value: boolean;
  onToggle: () => void;
}

const TogglePill: React.FC<Props> = ({ value, onToggle }) => {
  const scale = useSharedValue(1);

  const anim = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <AnimatedPressable
      onPress={onToggle}
      onPressIn={() => (scale.value = animateTo(0.97, 'spring'))}
      onPressOut={() => (scale.value = animateTo(1, 'spring'))}
      style={[
        styles.base,
        value ? styles.active : styles.inactive,
        anim,
      ]}
    >
      <AppleText
        variant="body"
        color={value ? "#fff" : Colors.textSecondary}
        style={styles.text}
      >
        {value ? "Taken" : "Not taken"}
      </AppleText>
    </AnimatedPressable>
  );
};

export default TogglePill;

const styles = StyleSheet.create({ // @allow-raw-styles
  base: {
    height: 52,
    borderRadius: Radius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  active: {
    backgroundColor: Colors.primary,
  },
  inactive: {
    backgroundColor: "#EFEFF4",
  },
  text: {
    fontWeight: "600",
  },
});
