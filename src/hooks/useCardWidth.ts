import { useWindowDimensions } from "react-native";
import { useState, useEffect, useRef, useMemo } from "react";
import { Spacing } from "../theme";

/**
 * Responsive card width calculation.
 * Accounts for 16px padding on each side and a 16px gap between cards.
 * Provides a rounded width for exactly 2 cards per row.
 * Includes a bypass for orientation-flicker on rotation.
 */
export const useCardWidth = () => {
  const { width } = useWindowDimensions();
  const [stableWidth, setStableWidth] = useState(width);
  const frameId = useRef<number | null>(null);

  useEffect(() => {
    // One-frame debounce to avoid subpixel shimmer during orientation shifts
    if (frameId.current) cancelAnimationFrame(frameId.current);
    frameId.current = requestAnimationFrame(() => {
      setStableWidth(width);
    });
    return () => {
      if (frameId.current) cancelAnimationFrame(frameId.current);
    };
  }, [width]);

  return useMemo(() => {
    const horizontalPadding = 32; // 16px each side
    const gap = 16; 

    return Math.round((stableWidth - horizontalPadding - gap) / 2);
  }, [stableWidth]);
};
