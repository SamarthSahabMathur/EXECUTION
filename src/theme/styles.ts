import { StyleSheet, ViewStyle, TextStyle, ImageStyle } from "react-native";
import { Spacing } from "./index";

type Styles = Record<string, ViewStyle | TextStyle | ImageStyle>;

const spacingKeys = ["margin", "padding", "gap"];

/**
 * PRODUCTION-GRADE STYLE AUDITOR
 * 
 * Target: ONLY margin, padding, and gap properties.
 * Rule: Values must match exactly a Spacing token.
 * Exception: Allows '0' and strings (for calc/derived logic).
 */
const scanStyle = (style: any) => {
  if (!style || typeof style !== "object") return;

  // Handle arrays (RN style composition)
  if (Array.isArray(style)) {
    style.filter(Boolean).forEach(scanStyle);
    return;
  }

  Object.entries(style).forEach(([key, value]) => {
    // 1. Recursive scan for nested styles (e.g. shadowOffset)
    if (value && typeof value === "object" && !Array.isArray(value)) {
      scanStyle(value);
      return;
    }

    // 2. Audit Spacing Properties
    const isSpacingKey = spacingKeys.some((k) => key.toLowerCase().includes(k));
    
    if (isSpacingKey && typeof value === "number" && value !== 0) {
      const allowedValues = Object.values(Spacing) as number[];
      if (!allowedValues.includes(value)) {
        console.error(
          `❌ DESIGN SYSTEM VIOLATION: Raw number "${value}" detected in property "${key}". Use Spacing tokens.`
        );
      }
    }
  });
};

export const createAppStyles = <T extends Styles>(styles: T): T => {
  if (__DEV__) {
    Object.values(styles).forEach(scanStyle);
  }
  return StyleSheet.create(styles);
};
