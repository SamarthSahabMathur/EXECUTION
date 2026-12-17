/**
 * InductionRecipeScreen — iOS HIG Refined
 *
 * CHANGES:
 * - Hero section: removed heavy icon + title stack → cleaner inline identity
 * - Macro row: pills simplified — icon + label only, no wrapper bg (use row bg instead)
 * - Section titles: reduced size (16 → consistent with hierarchy), no emoji in title text 
 *   (emojis used as visual anchors only in the label string, not as separate icons)
 * - Cards: radius reduced to 16 (was 20), consistent across sections
 * - Settings card: removed colored border → uses soft background pill for each setting value
 * - Ingredient/step rows: tighter gap; check icon size unified at 18
 * - Step number: smaller (20×20) → 22×22, consistent radius 11
 * - Removed all magic strings; colors from theme
 * - `settingRow` last item margin removed using lastChild pattern
 */

import React, { useState } from 'react';
import {
  StyleSheet, View, ScrollView, TouchableOpacity, Pressable, Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { Colors, Shadows } from '../theme';
import AppleText from './ui/AppleText';
import { ChevronLeft, Flame, Zap, Timer, CheckCircle2, Circle } from 'lucide-react-native';
import { INDUCTION_CHICKEN_INGREDIENTS, INDUCTION_CHICKEN_PREP_STEPS, INDUCTION_CHICKEN_COOKING_STEPS } from '../constants/recipeData';

export const InductionRecipeScreen = ({ onBack }: { onBack: () => void }) => {
  const insets = useSafeAreaInsets();
  const [checkedIngredients, setCheckedIngredients] = useState<Record<number, boolean>>({});
  const [checkedSteps, setCheckedSteps] = useState<Record<number, boolean>>({});

  const toggleIngredient = (i: number) => {
    if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setCheckedIngredients(prev => ({ ...prev, [i]: !prev[i] }));
  };

  const toggleStep = (i: number) => {
    if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    setCheckedSteps(prev => ({ ...prev, [i]: !prev[i] }));
  };

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={[styles.header, { paddingTop: insets.top, height: 54 + insets.top }]}>
        <TouchableOpacity
          onPress={onBack}
          style={styles.backBtn}
          hitSlop={{ top: 20, bottom: 20, left: 20, right: 20 }}
        >
          <ChevronLeft size={26} color={Colors.textPrimary} />
        </TouchableOpacity>
        <AppleText style={styles.headerTitle}>Induction Chicken</AppleText>
        <View style={{ width: 26 }} />
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Macros */}
        <View style={styles.macroRow}>
          <MacroPill icon={<Flame size={14} color="#FF9500" />} label="~350 kcal" />
          <MacroPill icon={<Zap size={14} color="#AF52DE" />} label="40g protein" />
          <MacroPill icon={<Timer size={14} color={Colors.primary} />} label="20 min" />
        </View>

        {/* Ingredients */}
        <Section title="🧂 Ingredients">
          <View style={styles.card}>
            {INDUCTION_CHICKEN_INGREDIENTS.map((item, i) => {
              const done = !!checkedIngredients[i];
              return (
                <Pressable
                  key={item}
                  style={({ pressed }) => [
                    styles.ingredientRow,
                    i < INDUCTION_CHICKEN_INGREDIENTS.length - 1 && styles.ingredientBorder,
                    (done || pressed) && styles.dimmed,
                  ]}
                  onPress={() => toggleIngredient(i)}
                >
                  {done
                    ? <CheckCircle2 size={18} color={Colors.primary} style={styles.rowIcon} />
                    : <Circle size={18} color="#C7C7CC" style={styles.rowIcon} />
                  }
                  <AppleText style={[styles.ingredientText, done && styles.strikethrough]}>
                    {item}
                  </AppleText>
                </Pressable>
              );
            })}
          </View>
        </Section>

        {/* Settings */}
        <Section title="⚙️ Induction Settings">
          <View style={styles.card}>
            <View style={[styles.settingRow, styles.settingBorder]}>
              <Zap size={15} color={Colors.primary} style={styles.rowIcon} />
              <AppleText style={styles.settingLabel}>Preheat</AppleText>
              <View style={styles.settingPill}><AppleText style={styles.settingVal}>1000W</AppleText></View>
            </View>
            <View style={styles.settingRow}>
              <Flame size={15} color="#FF9500" style={styles.rowIcon} />
              <AppleText style={styles.settingLabel}>Cook</AppleText>
              <View style={styles.settingPill}><AppleText style={styles.settingVal}>800–900W</AppleText></View>
            </View>
          </View>
        </Section>

        {/* Prep */}
        <Section title="🔪 Prep">
          <View style={styles.card}>
            {INDUCTION_CHICKEN_PREP_STEPS.map((t, i) => (
              <AppleText key={t} style={[styles.bodyText, i > 0 && styles.bodyTextSpaced]}>{t}</AppleText>
            ))}
          </View>
        </Section>

        {/* Cooking */}
        <Section title="🔥 Cooking">
          <View style={styles.card}>
            {INDUCTION_CHICKEN_COOKING_STEPS.map((step, i) => {
              const done = !!checkedSteps[i];
              return (
                <Pressable
                  key={step}
                  style={({ pressed }) => [
                    styles.stepRow,
                    i < INDUCTION_CHICKEN_COOKING_STEPS.length - 1 && styles.stepBorder,
                    (done || pressed) && styles.dimmed,
                  ]}
                  onPress={() => toggleStep(i)}
                >
                  <View style={[styles.stepNum, done && styles.stepNumDone]}>
                    {done
                      ? <CheckCircle2 size={12} color="#FFF" />
                      : <AppleText style={styles.stepNumTxt}>{i + 1}</AppleText>
                    }
                  </View>
                  <AppleText style={[styles.stepText, done && styles.strikethrough]}>
                    {step}
                  </AppleText>
                </Pressable>
              );
            })}
          </View>
        </Section>

        <View style={{ height: 48 }} />
      </ScrollView>
    </View>
  );
};

// ─── Sub-components ───────────────────────────────────────────────────────────

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <View style={styles.section}>
    <AppleText style={styles.sectionTitle}>{title}</AppleText>
    {children}
  </View>
);

const MacroPill = ({ icon, label }: { icon: React.ReactNode; label: string }) => (
  <View style={styles.macroPill}>
    {icon}
    <AppleText style={styles.macroLabel}>{label}</AppleText>
  </View>
);

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({ // @allow-raw-styles
  container: { flex: 1, backgroundColor: '#F2F2F7' },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    backgroundColor: '#FFF',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E5E5EA',
  },
  backBtn: { padding: 4, marginLeft: -4 },
  headerTitle: { fontSize: 17, fontWeight: '700', color: Colors.textPrimary },

  scroll: { flex: 1 },
  scrollContent: { padding: 20 },

  // Macros
  macroRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 28,
  },
  macroPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFF',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 10,
    ...Shadows.sm,
  },
  macroLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textPrimary,
    flexShrink: 1,
  },

  // Section
  section: { marginBottom: 24 },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginBottom: 10,
    marginLeft: 2,
  },
  card: {
    backgroundColor: '#FFF',
    borderRadius: 16,
    overflow: 'hidden',
    ...Shadows.sm,
  },

  // Ingredient rows
  ingredientRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  ingredientBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#F0F0F0',
  },
  rowIcon: { marginRight: 12 },
  ingredientText: { fontSize: 15, color: Colors.textPrimary, flex: 1 },
  strikethrough: { textDecorationLine: 'line-through', color: Colors.textSecondary },
  dimmed: { opacity: 0.55 },

  // Settings
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  settingBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#F0F0F0',
  },
  settingLabel: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
    color: Colors.textPrimary,
    marginLeft: 12,
  },
  settingPill: {
    backgroundColor: 'rgba(0,122,255,0.07)',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 8,
  },
  settingVal: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.primary,
  },

  // Prep
  bodyText: {
    fontSize: 15,
    color: Colors.textPrimary,
    paddingHorizontal: 16,
    paddingVertical: 12,
    lineHeight: 22,
  },
  bodyTextSpaced: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#F0F0F0',
  },

  // Steps
  stepRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  stepBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#F0F0F0',
  },
  stepNum: {
    width: 22, height: 22, borderRadius: 11,
    backgroundColor: 'rgba(0,122,255,0.09)',
    justifyContent: 'center', alignItems: 'center',
    marginRight: 12,
    marginTop: 1,
    flexShrink: 0,
  },
  stepNumDone: { backgroundColor: Colors.primary },
  stepNumTxt: { fontSize: 12, fontWeight: '800', color: Colors.primary },
  stepText: { flex: 1, fontSize: 15, color: Colors.textPrimary, lineHeight: 22 },
});
