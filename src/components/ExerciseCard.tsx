import React, { useState, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput, Animated } from 'react-native';
import { Exercise, Set as WorkoutSet, volume, resolveId } from '../utils/storage';

interface ExerciseCardProps {
  exercise: Exercise;
  lastBestSet: WorkoutSet | null;
  lastDate: number | null; // Epoch ms
  personalBest: { 
    bestWeight?: { weight: number; reps: number; date: number };
    bestVolume?: { weight: number; reps: number; date: number };
  } | null;
  onUpdateSet: (exerciseId: string, setId: string, updates: Partial<WorkoutSet>) => void;
  onAddSet: (exerciseId: string) => void;
  onRemoveExercise: (exerciseId: string) => void;
  onCompleteSet: (exerciseId: string, setId: string) => void; 
}

export const ExerciseCard: React.FC<ExerciseCardProps> = ({
  exercise,
  lastBestSet,
  lastDate,
  personalBest,
  onUpdateSet,
  onAddSet,
  onRemoveExercise,
  onCompleteSet,
}) => {
  const [expanded, setExpanded] = useState(true);
  const [activeScalingSetId, setActiveScalingSetId] = useState<string | null>(null);
  const scaleAnim = useRef(new Animated.Value(1)).current;

  const animateCheck = () => {
    Animated.sequence([
      Animated.timing(scaleAnim, { toValue: 1.2, duration: 100, useNativeDriver: true }),
      Animated.timing(scaleAnim, { toValue: 1, duration: 100, useNativeDriver: true }),
    ]).start();
  };

  const getDaysAgoLabel = (ts: number | null) => {
    if (!ts) return '';
    const now = Date.now();
    const diffDays = Math.floor((now - ts) / (1000 * 60 * 60 * 24));
    if (diffDays === 0) return 'Today';
    if (diffDays === 1) return 'Yesterday';
    return `${diffDays} days ago`;
  };

  return (
    <View style={styles.card}>
      <TouchableOpacity 
        style={styles.header} 
        onPress={() => setExpanded(!expanded)}
        activeOpacity={0.7}
      >
        <View style={styles.headerLeft}>
          <Text style={styles.name}>{exercise.name}</Text>
          <View style={styles.historyRow}>
            <Text style={styles.historyTxt}>
              Last: {lastBestSet ? `${lastBestSet.weight}kg × ${lastBestSet.reps}` : 'No data'}
              {lastDate && <Text style={styles.recencyTxt}> ({getDaysAgoLabel(lastDate)})</Text>}
            </Text>
          </View>
          <View style={styles.pbSection}>
            {personalBest?.bestWeight && (
              <Text style={styles.pbTxt}>Best W: {personalBest.bestWeight.weight}kg</Text>
            )}
            {personalBest?.bestVolume && (
              <Text style={styles.pbTxt}> | Best V: {volume(personalBest.bestVolume.weight, personalBest.bestVolume.reps)}</Text>
            )}
          </View>
        </View>
        <TouchableOpacity onPress={() => onRemoveExercise(exercise.id)}>
          <Text style={styles.removeIcon}>✕</Text>
        </TouchableOpacity>
      </TouchableOpacity>

      {expanded && (
        <View style={styles.content}>
          <View style={styles.labels}>
            <Text style={[styles.label, { width: 40 }]}>SET</Text>
            <Text style={[styles.label, { flex: 1 }]}>WEIGHT (KG)</Text>
            <Text style={[styles.label, { flex: 1 }]}>REPS</Text>
            <Text style={[styles.label, { width: 40 }]}>DONE</Text>
          </View>

          {exercise.sets.map((set, i) => {
            const curVol = volume(set.weight, set.reps);
            
            // ⭐ LOGIC: Must beat last session's BEST set
            const isImproved = lastBestSet && (
              set.weight > lastBestSet.weight ||
              (set.weight === lastBestSet.weight && set.reps > lastBestSet.reps) ||
              curVol > volume(lastBestSet.weight, lastBestSet.reps) + 1e-6
            );

            // PR LOGIC: Match against global bests
            const matchesWeightPR = personalBest?.bestWeight && set.weight >= personalBest.bestWeight.weight && set.completed;
            const matchesVolumePR = personalBest?.bestVolume && curVol >= volume(personalBest.bestVolume.weight, personalBest.bestVolume.reps) - 1e-6 && set.completed;

            return (
              <View key={set.id} style={styles.setRow}>
                <Text style={styles.setNum}>{i + 1}</Text>
                
                <TextInput
                  style={[styles.input, matchesWeightPR && styles.pbInput]}
                  keyboardType="numeric"
                  value={String(set.weight)}
                  onChangeText={(val) => onUpdateSet(exercise.id, set.id, { weight: Number(val) || 0 })}
                  placeholderTextColor="#444"
                />

                <TextInput
                  style={[styles.input, matchesVolumePR && styles.pbInput]}
                  keyboardType="numeric"
                  value={String(set.reps)}
                  onChangeText={(val) => onUpdateSet(exercise.id, set.id, { reps: Number(val) || 0 })}
                  placeholderTextColor="#444"
                />

                <Animated.View style={{ transform: [{ scale: set.id === activeScalingSetId ? scaleAnim : 1 }] }}>
                  <TouchableOpacity 
                    style={[styles.check, set.completed && styles.checked]}
                    onPress={() => {
                      if (set.completed) {
                        onUpdateSet(exercise.id, set.id, { completed: false });
                      } else {
                        setActiveScalingSetId(set.id);
                        animateCheck();
                        onCompleteSet(exercise.id, set.id);
                      }
                    }}
                  >
                    {set.completed && <Text style={styles.checkIcon}>✓</Text>}
                  </TouchableOpacity>
                </Animated.View>

                {isImproved && <Text style={styles.star}>⭐</Text>}
              </View>
            );
          })}

          <TouchableOpacity style={styles.addBtn} onPress={() => onAddSet(exercise.id)}>
            <Text style={styles.addBtnTxt}>+ ADD SET</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  card: { backgroundColor: '#111', borderRadius: 12, marginBottom: 16, overflow: 'hidden', borderWidth: 1, borderColor: '#222' },
  header: { padding: 16, flexDirection: 'row', justifyContent: 'space-between', backgroundColor: '#1A1A1A' },
  headerLeft: { flex: 1 },
  name: { color: '#FFF', fontSize: 18, fontWeight: '700', marginBottom: 4 },
  historyRow: { flexDirection: 'row', marginBottom: 4 },
  historyTxt: { color: '#888', fontSize: 12 },
  recencyTxt: { color: '#555', fontStyle: 'italic' },
  pbSection: { flexDirection: 'row', flexWrap: 'wrap' },
  pbTxt: { color: '#F39C12', fontSize: 12, fontWeight: '600' },
  removeIcon: { color: '#444', fontSize: 18, paddingLeft: 10 },
  content: { padding: 16 },
  labels: { flexDirection: 'row', marginBottom: 8 },
  label: { color: '#555', fontSize: 10, fontWeight: '800' },
  setRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 12, gap: 8 },
  setNum: { width: 40, color: '#444', fontWeight: '700' },
  input: { flex: 1, backgroundColor: '#1A1A1A', color: '#FFF', padding: 8, borderRadius: 6, fontSize: 16, fontWeight: '600', textAlign: 'center', borderWidth: 1, borderColor: 'transparent' },
  pbInput: { borderColor: 'rgba(243, 156, 18, 0.3)', color: '#F39C12' },
  check: { width: 40, height: 40, backgroundColor: '#1A1A1A', borderRadius: 20, justifyContent: 'center', alignItems: 'center', borderWidth: 2, borderColor: '#333' },
  checked: { backgroundColor: '#F39C12', borderColor: '#F39C12' },
  checkIcon: { color: '#000', fontSize: 18, fontWeight: '900' },
  star: { fontSize: 14, marginLeft: 4 },
  addBtn: { marginTop: 8, paddingVertical: 10, alignItems: 'center', borderWidth: 1, borderColor: '#333', borderRadius: 8, borderStyle: 'dashed' },
  addBtnTxt: { color: '#666', fontSize: 12, fontWeight: '700' },
});
