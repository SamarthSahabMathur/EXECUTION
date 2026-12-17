import React from "react";
import { Pressable, ViewStyle, StyleProp } from "react-native";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  cancelAnimation,
} from "react-native-reanimated";
import AppleCard from "./AppleCard";
import { animateTo } from "../../theme";
import { createAppStyles } from "../../theme/styles";

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

interface Props {
  children: React.ReactNode;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  scale?: number;
}

const PressableCard: React.FC<Props> = ({ children, onPress, style, scale: activeScale = 0.98 }) => {
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const onPressIn = () => {
    cancelAnimation(scale);
    scale.value = animateTo(activeScale);
  };

  const onPressOut = () => {
    cancelAnimation(scale);
    scale.value = animateTo(1);
  };

  return (
    <AnimatedPressable
      onPress={onPress}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      style={[styles.wrapper, animatedStyle]}
      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
      pressRetentionOffset={{ top: 10, bottom: 10, left: 10, right: 10 }}
    >
      <AppleCard style={style}>
        {children}
      </AppleCard>
    </AnimatedPressable>
  );
};

export default PressableCard;

const styles = createAppStyles({
  wrapper: {
    // Audit-ready wrapper
  },
});

