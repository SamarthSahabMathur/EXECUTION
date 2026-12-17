import React, { useMemo } from "react";
import { View, StyleSheet, Platform, Pressable } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BlurView } from "expo-blur";
import { Dumbbell, Utensils, History, BookOpen } from "lucide-react-native";
import AppleText from "./AppleText";
import { Colors, Spacing } from "../../theme";
import { createAppStyles } from "../../theme/styles";

const NAV_HEIGHT = 65; // Slightly taller for icons

const TABS = [
  { id: 'WORKOUT',    label: 'Workout',   icon: Dumbbell },
  { id: 'NUTRITION',  label: 'Nutrition', icon: Utensils },
  { id: 'PLAN',       label: 'Plan',      icon: BookOpen },
  { id: 'HISTORY',    label: 'History',   icon: History },
];

interface Props {
  activeTab: string;
  onTabChange: (t: any) => void;
}

const BottomNav: React.FC<Props> = ({ activeTab, onTabChange }) => {
  const insets = useSafeAreaInsets();

  const containerStyle = useMemo(
    () => [
      styles.container,
      {
        height: NAV_HEIGHT + insets.bottom,
        paddingBottom: insets.bottom,
      },
    ],
    [insets.bottom]
  );

  const Content =
    Platform.OS === "ios" ? (
      <BlurView
        intensity={50}
        tint="light"
        style={StyleSheet.absoluteFill}
      />
    ) : (
      <View
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: Platform.OS === 'android' ? '#FFFFFF' : "rgba(255,255,255,0.95)" },
        ]}
      />
    );

  return (
    <View 
      style={containerStyle}
      shouldRasterizeIOS={true} 
      renderToHardwareTextureAndroid={Number(Platform.Version) >= 29 && !__DEV__}
      accessibilityRole="tablist"
    >

      {Content}

      <View style={styles.topSeparator} />

      <View style={styles.row}>
        {TABS.map((tab) => {
          const isActive = tab.id === activeTab;
          const Icon = tab.icon;
          return (
            <Pressable
              key={tab.id}
              onPress={() => onTabChange(tab.id)}
              style={styles.tab}
              hitSlop={{ top: 12, bottom: 20, left: 12, right: 12 }}
              accessibilityRole="tab"
              accessibilityState={{ selected: isActive }}
              accessibilityLabel={`${tab.label} tab`}
            >
              <View style={styles.inner}>
                <Icon 
                  size={24} 
                  color={isActive ? Colors.primary : Colors.textSecondary} 
                  strokeWidth={isActive ? 2.5 : 2}
                  style={{ opacity: isActive ? 1 : 0.6 }}
                />
                <AppleText
                  style={[
                    styles.label,
                    { 
                      color: isActive ? Colors.primary : Colors.textSecondary,
                      opacity: isActive ? 1 : 0.6,
                      fontWeight: isActive ? '700' : '500'
                    }
                  ]}
                  numberOfLines={1}
                >
                  {tab.label}
                </AppleText>
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
};

export const useBottomNavHeight = () => {
  const insets = useSafeAreaInsets();
  return NAV_HEIGHT + insets.bottom;
};

const styles = createAppStyles({
  container: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: "flex-start",
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: -2 },
    elevation: 8,
    overflow: "hidden",
  },
  topSeparator: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: "rgba(0,0,0,0.08)",
  },
  row: {
    height: NAV_HEIGHT,
    flexDirection: "row",
    justifyContent: "space-around",
    alignItems: "center",
    paddingHorizontal: Spacing.lg,
  },
  tab: {
    paddingVertical: Spacing.xs,
    paddingHorizontal: 8,
    flex: 1, // Fair distribution
    alignItems: 'center',
  },
  inner: {
    alignItems: "center",
    gap: 4,
    maxWidth: '100%',
  },
  label: {
    fontSize: 11,
    letterSpacing: 0.2,
    flexShrink: 1,
  },
});

export default BottomNav;

