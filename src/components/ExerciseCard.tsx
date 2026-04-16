import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput, Alert, Dimensions, PixelRatio } from 'react-native';
import { Exercise, WorkoutSet, volume, resolveId } from '../utils/storage';

// Responsive Helpers
const { width: SCREEN_WIDTH } = Dimensions.get('window');
const res = (size: number) => Math.round(PixelRatio.roundToNearestPixel(size * (SCREEN_WIDTH / 375)));

interface ExerciseCardProps {
  exercise: Exercise;
  lastBestSet: WorkoutSet | null;
  lastDate: number | null;
  personalBest: any | null;
  onUpdateSet: (exId: string, setId: string, updates: Partial<WorkoutSet>) => void;
  onAddSet: (exId: string) => void;
  onRemoveExercise: (exId: string) => void;
  onCompleteSet: (exId: string, setId: string) => void;
  onSetRest: (exId: string, secs: number) => void;
  onUpdateNotes: (exId: string, notes: string) => void;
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
  onSetRest,
  onUpdateNotes
}) => {
  const [showNotes, setShowNotes] = useState(false);

  const getDaysAgo = (ts: number | null) => {
    if (!ts) return null;
    const diff = Date.now() - ts;
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    if (days === 0) return 'Today';
    if (days === 1) return 'Yesterday';
    return `${days}d ago`;
  };

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={styles.titleWrap}>
          <Text style={styles.name}>{exercise.name}</Text>
          <View style={styles.metaRow}>
            {lastDate && <Text style={styles.recency}>{getDaysAgo(lastDate)}</Text>}
            <TouchableOpacity 
              style={styles.restSetting} 
              onPress={() => {
                Alert.prompt('Set Rest Time', 'Duration in seconds', (val) => {
                  const s = parseInt(val);
                  if (!isNaN(s)) onSetRest(exercise.id, s);
                }, 'plain-text', exercise.restTime?.toString());
              }}
            >
              <Text style={styles.restTxt}>⏱️ {exercise.restTime || 60}s</Text>
            </TouchableOpacity>
          </View>
        </View>
        <TouchableOpacity 
          style={{ padding: 4 }}
          onPress={() => onRemoveExercise(exercise.id)}
        >
          <Text style={styles.remove}>REMOVE</Text>
        </TouchableOpacity>
      </View>

      <TouchableOpacity 
        style={{ marginBottom: 16 }}
        onPress={() => setShowNotes(!showNotes)}
      >
        <Text style={{ color: '#555', fontSize: 11, fontWeight: '800' }}>
          {showNotes ? '▼ HIDE NOTES' : exercise.notes ? '💬 VIEW NOTES' : '➕ ADD NOTES'}
        </Text>
      </TouchableOpacity>

      {showNotes && (
        <TextInput
          style={styles.notesInput}
          placeholder="Technical cues or equipment settings..."
          placeholderTextColor="#444"
          multiline
          value={exercise.notes || ''}
          onChangeText={(t) => onUpdateNotes(exercise.id, t)}
        />
      )}

      <View style={styles.pbGrid}>
        <View style={styles.pbItem}>
          <Text style={styles.pbLabel}>MAX WEIGHT</Text>
          <Text style={styles.pbVal}>{personalBest?.bestWeight?.weight || 0}kg</Text>
        </View>
        <View style={styles.pbItem}>
          <Text style={styles.pbLabel}>EST. 1RM</Text>
          <Text style={styles.pbVal}>{personalBest?.bestWeight?.estimated1RM || 0}kg</Text>
        </View>
        <View style={styles.pbItem}>
          <Text style={styles.pbLabel}>MAX VOLUME</Text>
          <Text style={styles.pbVal}>{personalBest?.bestVolume ? Math.round(volume(personalBest.bestVolume.weight, personalBest.bestVolume.reps)) : 0}</Text>
        </View>
      </View>

      <View style={styles.setList}>
        <View style={styles.setRow}>
          <Text style={[styles.col, styles.colNarrow, styles.label]}>SET</Text>
          <Text style={[styles.col, styles.label]}>KG</Text>
          <Text style={[styles.col, styles.label]}>REPS</Text>
          <Text style={[styles.col, styles.colNarrow]} />
        </View>

        {exercise.sets.map((set, i) => {
          const isDone = set.completed;
          const curVol = volume(set.weight, set.reps);
          
          // Improved Progress Detection
          const existingRepBest = personalBest?.bestWeightPerRepRange?.[set.reps];
          const isRepPB = !isDone && existingRepBest && (set.weight > existingRepBest.weight);
          const isWeightPB = !isDone && personalBest?.bestWeight && (set.weight > personalBest.bestWeight.weight);
          const isStar = isRepPB || isWeightPB;


          // Type toggle logic: N -> W -> D -> F -> N
          const toggleType = () => {
            if (isDone) return;
            const flow: Record<string, 'N' | 'W' | 'D' | 'F'> = { 'N': 'W', 'W': 'D', 'D': 'F', 'F': 'N' };
            onUpdateSet(exercise.id, set.id, { type: flow[set.type] || 'N' });
          };

          return (
            <View key={set.id} style={[styles.setRow, isDone && styles.doneRow]}>
              <TouchableOpacity 
                style={[styles.col, styles.colNarrow, styles.typeTag, set.type !== 'N' && styles.typeTagActive]}
                onPress={toggleType}
              >
                <Text style={[styles.setIndex, set.type !== 'N' && styles.typeTxtActive]}>
                  {set.type === 'N' ? i + 1 : set.type}
                </Text>
                {isStar && <Text style={styles.star}>⭐</Text>}
              </TouchableOpacity>
              
              <TextInput
                style={[styles.col, styles.input, isDone && styles.doneInput]}
                keyboardType="numeric"
                value={set.weight.toString()}
                onChangeText={(v) => onUpdateSet(exercise.id, set.id, { weight: parseFloat(v) || 0 })}
                editable={!isDone}
                selectTextOnFocus
              />
              
              <TextInput
                style={[styles.col, styles.input, isDone && styles.doneInput]}
                keyboardType="numeric"
                value={set.reps.toString()}
                onChangeText={(v) => onUpdateSet(exercise.id, set.id, { reps: parseInt(v) || 0 })}
                editable={!isDone}
                selectTextOnFocus
              />

              <TouchableOpacity 
                style={[styles.col, styles.colNarrow, styles.check, isDone && styles.checkDone]}
                onPress={() => onCompleteSet(exercise.id, set.id)}
              >
                <Text style={styles.checkTxt}>{isDone ? '✓' : ''}</Text>
              </TouchableOpacity>
            </View>
          );
        })}
      </View>

      <TouchableOpacity style={styles.addSet} onPress={() => onAddSet(exercise.id)}>
        <Text style={styles.addSetTxt}>+ ADD SET</Text>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  card: { backgroundColor: '#111', borderRadius: 16, padding: res(15), marginBottom: 20, borderWidth: 1, borderColor: '#222' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 15 },
  titleWrap: { flex: 1, marginRight: 8 },
  name: { color: '#FFF', fontSize: res(18), fontWeight: '900', letterSpacing: -0.5, marginBottom: 4 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  recency: { color: '#555', fontSize: res(10), fontWeight: '800', textTransform: 'uppercase' },
  restSetting: { backgroundColor: '#1A1A1A', paddingVertical: 4, paddingHorizontal: 8, borderRadius: 6, borderWidth: 1, borderColor: '#333' },
  restTxt: { color: '#F39C12', fontSize: res(10), fontWeight: '900' },
  remove: { color: '#444', fontSize: res(9), fontWeight: '900' },
  
  pbGrid: { flexDirection: 'row', gap: 12, marginBottom: 15, paddingBottom: 15, borderBottomWidth: 1, borderBottomColor: '#222' },
  pbItem: { flex: 1 },
  pbLabel: { color: '#444', fontSize: res(8), fontWeight: '900', marginBottom: 4 },
  pbVal: { color: '#AAA', fontSize: res(12), fontWeight: '800' },

  notesInput: { backgroundColor: '#0A0A0A', borderLeftWidth: 2, borderLeftColor: '#F39C12', padding: 12, color: '#AAA', fontSize: res(12), marginBottom: 16, borderRadius: 4 },

  setList: { marginBottom: 12 },
  setRow: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6, paddingHorizontal: 4, borderRadius: 10 },
  doneRow: { backgroundColor: '#B8E986', opacity: 1 },
  label: { color: '#444', fontSize: res(9), fontWeight: '900' },
  col: { flex: 2, height: res(36), justifyContent: 'center' },
  colNarrow: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  
  typeTag: { width: res(30), height: res(30), borderRadius: res(15), backgroundColor: '#1A1A1A', justifyContent: 'center', alignItems: 'center' },
  typeTagActive: { backgroundColor: '#F39C12' },
  setIndex: { color: '#666', fontSize: res(13), fontWeight: '800' },
  typeTxtActive: { color: '#000' },
  
  star: { position: 'absolute', top: -10, right: 0, fontSize: 10 },
  
  input: { backgroundColor: '#1A1A1A', borderRadius: 8, textAlign: 'center', color: '#FFF', fontSize: res(15), fontWeight: '700', borderWidth: 1, borderColor: '#333', minWidth: 40 },
  doneInput: { backgroundColor: 'transparent', borderColor: 'transparent', color: '#000' },
  
  check: { width: res(32), height: res(32), backgroundColor: '#222', borderRadius: 8, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#333' },
  checkDone: { backgroundColor: 'rgba(0,0,0,0.1)', borderColor: 'transparent' },
  checkTxt: { color: '#000', fontSize: res(14), fontWeight: '900' },
  
  addSet: { paddingVertical: 12, alignItems: 'center', borderTopWidth: 1, borderTopColor: '#222' },
  addSetTxt: { color: '#F39C12', fontSize: res(12), fontWeight: '900' },
});
