import React from "react";
import { ViewStyle, StyleProp, Pressable } from "react-native";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  cancelAnimation,
} from "react-native-reanimated";
import { Colors, Radius, Shadows, Spacing, animateTo } from "../../theme";
import { createAppStyles } from "../../theme/styles";
import AppleText from "./AppleText";

interface Props {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  variant?: "primary" | "secondary";
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
}

const AppleButton: React.FC<Props> = ({
  title,
  onPress,
  disabled,
  variant = "primary",
  style,
  contentStyle,
}) => {
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const onPressIn = () => {
    if (!disabled) {
      cancelAnimation(scale);
      scale.value = animateTo(0.97);
    }
  };

  const onPressOut = () => {
    if (!disabled) {
      cancelAnimation(scale);
      scale.value = animateTo(1);
    }
  };

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      style={style}
      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
      pressRetentionOffset={{ top: 10, bottom: 10, left: 10, right: 10 }}
      accessibilityRole="button"
      accessibilityLabel={title}
    >
      <Animated.View
        style={[
          styles.base,
          variant === "primary" ? styles.primary : styles.secondary,
          { minHeight: 44 }, // Guaranteed touch target
          animatedStyle,
          contentStyle,
        ]}
      >
        <AppleText
          style={[
            styles.text,
            variant === "secondary" && styles.secondaryText,
          ]}
        >
          {title}
        </AppleText>
      </Animated.View>
    </Pressable>
  );
};

export default AppleButton;

const styles = createAppStyles({
  base: {
    borderRadius: Radius.lg,
    alignItems: "center",
    justifyContent: "center",
    width: '100%',
  },
  primary: {
    paddingVertical: Spacing.action,
    backgroundColor: Colors.primary,
    ...Shadows.sm,
  },

  secondary: {
    paddingVertical: Spacing.inner,
    backgroundColor: Colors.secondaryAction,
  },
  text: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
  },
  secondaryText: {
    color: Colors.primary,
    fontWeight: "600",
  },
});

