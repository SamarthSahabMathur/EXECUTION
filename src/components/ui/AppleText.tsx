import React from "react";
import { Text, StyleSheet, TextProps, TextStyle, StyleProp } from "react-native";
import { Colors, Typography } from "../../theme";

type Variant = "largeTitle" | "title" | "body" | "caption" | "sectionHeader";

interface Props extends TextProps {
  variant?: Variant;
  style?: StyleProp<TextStyle>;
  color?: string; // controlled override
}

const AppleText: React.FC<Props> = ({
  variant = "body",
  style,
  color,
  children,
  allowFontScaling,
  maxFontSizeMultiplier = 1.2,
  ...rest
}) => {
  return (
    <Text
      {...rest}
      allowFontScaling={allowFontScaling}
      maxFontSizeMultiplier={maxFontSizeMultiplier}
      style={[
        styles.base,
        Typography[variant],
        { color: color || Colors.textPrimary },
        style,
      ]}
    >
      {children}
    </Text>
  );
};

export default AppleText;

const styles = StyleSheet.create({ // @allow-raw-styles
  base: {
    includeFontPadding: false,
  },
});
