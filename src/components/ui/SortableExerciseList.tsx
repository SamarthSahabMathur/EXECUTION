import React, { memo, useCallback, useRef } from 'react';
import { View, StyleSheet, Platform } from 'react-native';
import * as Haptics from 'expo-haptics';
import Animated, { 
  useSharedValue, 
  useAnimatedStyle, 
  withSpring, 
  runOnJS, 
  useDerivedValue,
  withTiming,
} from 'react-native-reanimated';
import { GestureDetector, Gesture } from 'react-native-gesture-handler';
import { Exercise, resolveId } from '../../utils/storage';
import { ExerciseCard } from '../ExerciseCard';
import { SPRING_CONFIG, animateTo } from '../../theme';
import { useRenderTracker } from '../../utils/debug';

interface SortableExerciseListProps {
  exercises: Exercise[];
  onOrderChange: (newOrder: string[]) => void;
  onDragStart?: () => void;
  onDragEnd?: () => void;
  scrollRef: React.RefObject<any>;
  personalBests: any;
  onUpdateSet: any;
  onAddSet: any;
  onRemoveExercise: any;
  onRemoveSet?: any;
  onCompleteSet: any;
  onSetRest: any;
  onUpdateNotes: any;
  onToggleStar: (exId: string) => void;
  onTogglePain?: (exId: string) => void;
  progressionMode?: 'beginner' | 'hypertrophy' | 'advanced';
  recovery?: { fatigue: number; sleep: number };
  history: import('../../utils/storage').WorkoutDay[];
}

const SortableExerciseList: React.FC<SortableExerciseListProps> = ({ 
  exercises, 
  onOrderChange,
  onDragStart,
  onDragEnd,
  ...cardProps
}) => {
  useRenderTracker('ExerciseList', { stable: false });
  const activeId = useSharedValue<string | null>(null);
  const itemHeights = useRef<Record<string, number>>({});

  const onItemLayout = useCallback((id: string, height: number) => {
    itemHeights.current[id] = height;
  }, []);

  return (
    <View style={styles.container}>
      {exercises
        .slice()
        .sort((a, b) => (a.order || 0) - (b.order || 0))
        .map((ex) => (
           <SortableItem 
             key={ex.id}
             exercise={ex}
             activeId={activeId}
             onOrderChange={onOrderChange}
             onDragStart={onDragStart}
             onDragEnd={onDragEnd}
             itemHeightsRef={itemHeights}
             onItemLayout={onItemLayout}
             allExercises={exercises}
             {...cardProps}
          />
        ))}
    </View>
  );
};

const SortableItem = memo(({ 
  exercise, activeId, itemHeightsRef, onItemLayout, allExercises, onOrderChange, onDragStart, onDragEnd, ...props 
}: any) => {
  const scale = useSharedValue(1);
  const opacity = useSharedValue(1);
  const translateY = useSharedValue(0);
  const isDragging = useDerivedValue(() => activeId.value === exercise.id);

  const handleDragStart = () => {
    if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    activeId.value = exercise.id;
    onDragStart?.();
    scale.value = animateTo(1.02, 'spring');
    opacity.value = animateTo(0.9, 'spring');
  };

  const handleDragEnd = () => {
    const currentOrder = allExercises.slice().sort((a: any, b: any) => (a.order || 0) - (b.order || 0));
    const currentIndex = currentOrder.findIndex((e: any) => e.id === exercise.id);
    const dragDist = translateY.value;
    
    let offset = 0;
    let newIndex = currentIndex;
    
    if (dragDist > 0) {
      for (let i = currentIndex + 1; i < currentOrder.length; i++) {
        const h = itemHeightsRef.current[currentOrder[i].id] || 400;
        offset += h;
        if (dragDist > offset - h / 2) newIndex = i;
        else break;
      }
    } else if (dragDist < 0) {
      for (let i = currentIndex - 1; i >= 0; i--) {
        const h = itemHeightsRef.current[currentOrder[i].id] || 400;
        offset -= h;
        if (dragDist < offset + h / 2) newIndex = i;
        else break;
      }
    }

    if (newIndex !== currentIndex) {
      if (Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      const updated = [...currentOrder];
      const [moved] = updated.splice(currentIndex, 1);
      updated.splice(newIndex, 0, moved);
      onOrderChange(updated.map(e => e.id));
    }

    activeId.value = null;
    onDragEnd?.();
    translateY.value = animateTo(0, 'spring');
    scale.value = animateTo(1, 'spring');
    opacity.value = animateTo(1, 'spring');
  };

  const longPress = Gesture.LongPress()
    .minDuration(400)
    .onStart(() => runOnJS(handleDragStart)());

  const pan = Gesture.Pan()
    .manualActivation(true)
    .onTouchesMove((_e, state) => {
      if (activeId.value === exercise.id) state.activate();
    })
    .onUpdate((e) => {
      if (activeId.value === exercise.id) translateY.value = e.translationY;
    })
    .onEnd(() => {
      if (activeId.value === exercise.id) runOnJS(handleDragEnd)();
    });

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }, { translateY: translateY.value }],
    opacity: opacity.value,
    zIndex: isDragging.value ? 999 : 1,
    shadowOpacity: isDragging.value ? withTiming(0.2) : 0,
    elevation: isDragging.value ? 5 : 0,
  }));

  return (
    <GestureDetector gesture={Gesture.Simultaneous(longPress, pan)}>
      <Animated.View 
        style={animatedStyle}
        onLayout={(e) => onItemLayout(exercise.id, e.nativeEvent.layout.height)}
      >
        <ExerciseCard 
           exercise={exercise} 
           {...props} 
           lastSessionSets={(() => {
              const resId = resolveId(exercise.name);
              const history = props.history || [];
              // Find latest session containing this exercise
              for (let i = history.length - 1; i >= 0; i--) {
                 const session = history[i];
                 const prevEx = session.exercises.find((e: any) => e.id === resId || resolveId(e.name) === resId);
                 if (prevEx) return prevEx.sets;
              }
              return null;
           })()}
           recentSessions={(() => {
              const resId = resolveId(exercise.name);
              const history = props.history || [];
              const recent = [];
              const ninetyDaysAgo = Date.now() - 90 * 24 * 60 * 60 * 1000;
              for (let i = history.length - 1; i >= 0; i--) {
                 const session = history[i];
                 const sessionDate = new Date(session.date).getTime();
                 if (sessionDate < ninetyDaysAgo) continue;
                 const prevEx = session.exercises.find((e: any) => e.id === resId || resolveId(e.name) === resId);
                 if (prevEx) {
                   recent.push({ date: session.date, sets: prevEx.sets });
                 }
              }
              return recent;
           })()}
        />
      </Animated.View>
    </GestureDetector>
  );
});

export default SortableExerciseList;

const styles = StyleSheet.create({ // @allow-raw-styles
  container: { width: '100%' }
});
