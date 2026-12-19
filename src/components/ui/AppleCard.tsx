import React from "react";
import { View, StyleSheet, ViewStyle, StyleProp } from "react-native";
import { Colors, Radius, Spacing, Shadows } from "../../theme";

interface Props {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  onLayout?: (e: any) => void;
  renderToHardwareTextureAndroid?: boolean;
  shouldRasterizeIOS?: boolean;
}

const AppleCard: React.FC<Props> = ({ 
  children, 
  style,
  onLayout,
  renderToHardwareTextureAndroid, 
  shouldRasterizeIOS 
}) => {
  const flattened = StyleSheet.flatten(style);
  const bg = typeof flattened?.backgroundColor === "string" ? flattened.backgroundColor : "";
  const isTranslucentBg = bg.includes("rgba(") || bg === "transparent";

  return (
    <View 
      style={[
        styles.card,
        style,
        isTranslucentBg ? { elevation: 0, shadowOpacity: 0 } : null,
      ]} 
      onLayout={onLayout}
      renderToHardwareTextureAndroid={renderToHardwareTextureAndroid}
      shouldRasterizeIOS={shouldRasterizeIOS}
    >
      {children}
    </View>
  );
};

export default AppleCard;

const styles = StyleSheet.create({ // @allow-raw-styles
  card: {
    backgroundColor: Colors.card,
    borderRadius: Radius.md,
    padding: Spacing.md,
    ...Shadows.sm,
  },
});
