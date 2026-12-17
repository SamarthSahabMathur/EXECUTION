import { Platform } from "react-native";

export const Colors = {
  background: "#F6F8FF",
  card: "#FFFFFF",
  primary: "#007AFF",
  success: "#34C759",
  textPrimary: "#000000",
  textSecondary: "#6E6E73",
  error: "#FF3B30",
  border: "#E5E5EA",
  secondaryAction: "rgba(0,122,255,0.06)",
};

export const Gradients = {
  premium: ["#FFF9F5", "#F2F5FF", "#E8EEFF"] as const, // Increased contrast icy pastels
};

export const Spacing = {
  xs: 6,
  sm: 8,
  sm2: 10,   // Micro-layout alignment
  md: 16,
  lg: 20,
  xl: 32,
  xxl: 48,
  // Semantic extensions
  section: 32,
  sectionGap: 24,
  cardGap: 16,
  inner: 12,
  action: 14, // Standard button height padding
  text: 6,
  tiny: 4, // Visual refinements
} as const;

export const Radius = {
  md: 16,
  lg: 20,
  xl: 28,
  full: 999,
} as const;

export const Typography = {
  largeTitle: { fontSize: 28, fontWeight: "600" as const },
  title: { fontSize: 17, fontWeight: "600" as const },
  sectionHeader: { fontSize: 14, fontWeight: "500" as const, opacity: 0.7 },
  caption: { fontSize: 13, fontWeight: "400" as const, color: "#6E6E73", opacity: 0.8 },
  label: { fontSize: 12, fontWeight: "500" as const, color: "#6E6E73", opacity: 0.6 },
  body: { fontSize: 16 },
} as const;

import { withSpring, withTiming, Easing } from "react-native-reanimated";

/**
 * PRODUCTION-RESILIENT UTILITIES
 */

// Designer-locked spring config for 10/10 interaction feel
export const SPRING_CONFIG = {
  damping: 20,
  stiffness: 150,
  mass: 1,
  overshootClamping: true,
  restDisplacementThreshold: 0.01,
  restSpeedThreshold: 0.01,
  velocity: 0, // Clamped momentum
} as const;

// Designer-locked curves for Apple-level stability
export const APPLE_CURVE = Easing.out(Easing.cubic);

export const animateTo = (target: number, type: 'spring' | 'timing' = 'timing') => {
  'worklet';
  if (type === 'spring') {
    return withSpring(target, SPRING_CONFIG);
  }
  return withTiming(target, { 
    duration: 140, // Locked press-feedback duration
    easing: APPLE_CURVE 
  });
};

// Safe AbortController fallback
export const createAbort = () => 
  typeof AbortController !== 'undefined' ? new AbortController() : null;

// Design-locked Layout patterns
export const Layout = {
  section: { marginTop: Spacing.section },
  sectionGap: { marginTop: Spacing.sectionGap },
  cardGap: { marginTop: Spacing.cardGap },
} as const;

export const Shadows = {
  sm: Platform.select({
    ios: {
      shadowColor: "#000",
      shadowOpacity: 0.04,
      shadowRadius: 6,
      shadowOffset: { width: 0, height: 2 },
    },
    android: { elevation: 2 },
    default: { boxShadow: "0 2px 6px rgba(0,0,0,0.04)" }
  }),
  md: Platform.select({
    ios: {
      shadowColor: "#000",
      shadowOpacity: 0.06,
      shadowRadius: 12,
      shadowOffset: { width: 0, height: 6 },
    },
    android: { elevation: 4 },
    default: { boxShadow: "0 6px 12px rgba(0,0,0,0.06)" }
  }),
  lg: Platform.select({
    ios: {
      shadowColor: "#000",
      shadowOpacity: 0.12,
      shadowRadius: 24,
      shadowOffset: { width: 0, height: 8 },
    },
    android: { elevation: 8 },
    default: { boxShadow: "0 8px 24px rgba(0,0,0,0.12)" }
  })
} as const;


