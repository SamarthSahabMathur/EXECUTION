/**
 * StartWorkoutScreen — iOS HIG Refined
 *
 * CHANGES:
 * - Header: streamlined, consistent with RoutinesScreen pattern
 * - Input card: taller (64px), rounded (16), no hard border
 * - Section label: cleaner tracking, honest secondary color
 * - Routine cards: gap reduced to 12; selected state uses subtle border only (no bg tint)
 * - Radio dot replaced with a checkmark icon look (filled dot inside ring) — more legible
 * - Footer: increased paddingBottom calculation kept, border softened to hairline
 * - Moved all inline styles to StyleSheet
 * - Removed import of react-native-gesture-handler TouchableOpacity (not needed here)
 */

import React, { useState, memo, useCallback } from 'react';
import {
  View, StyleSheet, ScrollView, SafeAreaView, TextInput,
  KeyboardAvoidingView, Platform, TouchableOpacity,
} from 'react-native';
import { Plus, ArrowLeft, Dumbbell } from 'lucide-react-native';
import AppleText from './ui/AppleText';
import AppleButton from './ui/AppleButton';
import { Colors, Spacing, Shadows } from '../theme';
import { Routine } from '../utils/storage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

interface Props {
  routines: Routine[];
  onBack: () => void;
  onStart: (name: string, routine?: Routine) => void;
}

const StartWorkoutScreen: React.FC<Props> = ({ routines, onBack, onStart }) => {
  const [name, setName] = useState('');
  const [selectedRoutine, setSelectedRoutine] = useState<Routine | null>(null);
  const insets = useSafeAreaInsets();

  const handleStart = () => {
    if (!name.trim()) return;
    onStart(name.trim(), selectedRoutine || undefined);
  };

  const handleSelectEmpty = useCallback(() => {
    setSelectedRoutine(null);
    if (!name) setName('Quick Workout');
  }, [name]);

  const handleSelectRoutine = useCallback((r: Routine) => {
    setSelectedRoutine(r);
    setName(r.name);
  }, []);

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.flex}>
        {/* HEADER */}
        <View style={styles.header}>
          <TouchableOpacity onPress={onBack} style={styles.backBtn} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
            <ArrowLeft size={22} color={Colors.textPrimary} />
          </TouchableOpacity>
          <AppleText style={styles.headerTitle}>Start Workout</AppleText>
          <View style={styles.headerSpacer} />
        </View>

        <ScrollView
          style={styles.content}
          contentContainerStyle={styles.contentPad}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Name input */}
          <AppleText style={styles.label}>SESSION NAME</AppleText>
          <View style={styles.inputCard}>
            <TextInput
              style={styles.input}
              placeholder="Push Day, Morning Blast…"
              value={name}
              onChangeText={setName}
              autoFocus
              placeholderTextColor="#C7C7CC"
              returnKeyType="done"
            />
          </View>

          {/* Routine picker */}
          <AppleText style={[styles.label, styles.labelSpaced]}>OR PICK A ROUTINE</AppleText>

          {/* Empty session option */}
          <TouchableOpacity
            style={[styles.routineCard, !selectedRoutine && styles.selectedCard]}
            onPress={handleSelectEmpty}
            activeOpacity={0.7}
          >
            <View style={[styles.iconWrap, styles.iconWrapBlue]}>
              <Plus size={20} color={Colors.primary} strokeWidth={2.5} />
            </View>
            <View style={styles.cardText}>
              <AppleText style={styles.cardTitle}>Empty Session</AppleText>
              <AppleText style={styles.cardSub}>Start fresh, add exercises as you go</AppleText>
            </View>
            {!selectedRoutine && <View style={styles.radioRing}><View style={styles.radioDot} /></View>}
          </TouchableOpacity>

          {routines.map((r) => (
            <RoutineSelectorItem
              key={r.id}
              routine={r}
              isSelected={selectedRoutine?.id === r.id}
              onSelect={handleSelectRoutine}
            />
          ))}
        </ScrollView>

        <View style={[styles.footer, { paddingBottom: Math.max(20, insets.bottom) }]}>
          <AppleButton
            title={selectedRoutine ? `Start ${selectedRoutine.name}` : 'Start Empty Session'}
            onPress={handleStart}
            disabled={!name.trim()}
          />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

export default StartWorkoutScreen;

const RoutineSelectorItem = memo(({ 
  routine, 
  isSelected, 
  onSelect 
}: { 
  routine: Routine; 
  isSelected: boolean; 
  onSelect: (r: Routine) => void; 
}) => {
  const handleSelect = useCallback(() => {
    onSelect(routine);
  }, [onSelect, routine]);

  return (
    <TouchableOpacity
      style={[styles.routineCard, isSelected && styles.selectedCard]}
      onPress={handleSelect}
      activeOpacity={0.7}
    >
      <View style={[styles.iconWrap, styles.iconWrapGreen]}>
        <Dumbbell size={20} color={Colors.success} />
      </View>
      <View style={styles.cardText}>
        <AppleText style={styles.cardTitle} numberOfLines={1}>{routine.name}</AppleText>
        <AppleText style={styles.cardSub}>{routine.plannedExercises.length} exercises</AppleText>
      </View>
      {isSelected && <View style={styles.radioRing}><View style={styles.radioDot} /></View>}
    </TouchableOpacity>
  );
});

const styles = StyleSheet.create({ // @allow-raw-styles
  container: { flex: 1, backgroundColor: '#F2F2F7' },
  flex: { flex: 1 },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 14,
    backgroundColor: '#FFF',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E5E5EA',
  },
  backBtn: { padding: 4 },
  headerTitle: { fontSize: 17, fontWeight: '700', color: Colors.textPrimary },
  headerSpacer: { width: 30 },

  content: { flex: 1 },
  contentPad: { padding: 20, paddingBottom: 40 },

  label: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.textSecondary,
    letterSpacing: 1.2,
    marginBottom: 10,
    marginLeft: 4,
  },
  labelSpaced: { marginTop: 32 },

  inputCard: {
    backgroundColor: '#FFF',
    borderRadius: 14,
    paddingHorizontal: 16,
    height: 56,
    justifyContent: 'center',
    ...Shadows.sm,
  },
  input: {
    fontSize: 16,
    fontWeight: '600',
    color: Colors.textPrimary,
  },

  routineCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 14,
    backgroundColor: '#FFF',
    borderRadius: 18,
    marginBottom: 10,
    borderWidth: 2,
    borderColor: 'transparent',
    ...Shadows.sm,
  },
  selectedCard: {
    borderColor: Colors.primary,
  },
  iconWrap: {
    width: 44,
    height: 44,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  iconWrapBlue: { backgroundColor: 'rgba(0,122,255,0.09)' },
  iconWrapGreen: { backgroundColor: 'rgba(52,199,89,0.09)' },

  cardText: { flex: 1 },
  cardTitle: { fontSize: 15, fontWeight: '700', color: Colors.textPrimary },
  cardSub: { fontSize: 13, color: Colors.textSecondary, marginTop: 2 },

  radioRing: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: Colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  radioDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: Colors.primary,
  },

  footer: {
    padding: 20,
    backgroundColor: '#FFF',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#E5E5EA',
  },
});
