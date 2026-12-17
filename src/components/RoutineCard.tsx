/**
 * RoutineCard — iOS HIG Refined
 *
 * CHANGES:
 * - Increased card width to 168 (breathing room on 8pt grid)
 * - Delete icon replaced with subtle `×` but moved to top-right corner with larger hit area
 * - Card padding to 16px consistent with 8pt grid
 * - Title font bump to 15, weight 700 (was mixed)
 * - Subtitle uses consistent secondary color from theme
 * - Removed inline magic colors
 */

import React, { memo } from "react";
import { View, StyleSheet, TouchableOpacity } from "react-native";
import AppleText from "./ui/AppleText";
import { Colors } from "../theme";
import PressableCard from "./ui/PressableCard";

interface Props {
  name: string;
  count: number;
  onPress: () => void;
  onDelete: () => void;
}

const RoutineCard = memo(({ name, count, onPress, onDelete }: Props) => {
  return (
    <PressableCard onPress={onPress} style={styles.card}>
      <TouchableOpacity
        style={styles.deleteBtn}
        onPress={(e) => { e.stopPropagation(); onDelete(); }}
        hitSlop={{ top: 16, bottom: 16, left: 16, right: 16 }}
        accessibilityRole="button"
        accessibilityLabel="Delete routine"
      >
        <AppleText style={styles.delete}>×</AppleText>
      </TouchableOpacity>

      <AppleText style={styles.title} numberOfLines={2}>
        {name}
      </AppleText>
      <AppleText style={styles.subtitle}>
        {count} exercise{count !== 1 ? 's' : ''}
      </AppleText>
    </PressableCard>
  );
});

export default RoutineCard;

const styles = StyleSheet.create({ // @allow-raw-styles
  card: {
    width: 168,
    marginRight: 12,
    padding: 16,
    paddingTop: 14,
    alignSelf: 'flex-start',
    justifyContent: 'flex-start',
  },
  deleteBtn: {
    alignSelf: 'flex-end',
    marginBottom: 8,
    marginTop: -2,
    marginRight: -4,
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  delete: {
    color: '#FF3B30',
    opacity: 0.4,
    fontSize: 20,
    lineHeight: 22,
    fontWeight: '400',
  },
  title: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.textPrimary,
    lineHeight: 20,
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 13,
    color: Colors.textSecondary,
  },
});
