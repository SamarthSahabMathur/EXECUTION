import React, { useState } from 'react';
import { Modal, Pressable, View } from 'react-native';
import { BookOpen, Dumbbell, History, Utensils } from 'lucide-react-native';
import { Colors, Radius, Spacing } from '../../theme';
import { createAppStyles } from '../../theme/styles';
import AppleText from './AppleText';
import AppleButton from './AppleButton';

const STEPS = [
  {
    title: 'Your training home',
    section: 'WORKOUT',
    description: 'Tap “Start Workout” on the Workout screen to choose a saved routine or begin a blank session. During training, record sets and use LAST and TARGET to guide your next effort.',
    buttonLabel: 'Start Workout',
    effect: 'Opens workout setup. You can choose a routine, then enter fatigue and sleep before the session starts.',
    icon: Dumbbell,
  },
  {
    title: 'Build your plan',
    section: 'PLAN',
    description: 'Tap Plan in the bottom bar, create a routine, then assign it to a weekday in Weekly schedule. You can also mark rest days, keep days on automatic split order, and enable optional workout reminders.',
    buttonLabel: 'Plan → + Create Routine',
    effect: 'Saved routines can be assigned to weekdays. Home uses the schedule when suggesting a workout and still adjusts for recovery.',
    icon: BookOpen,
  },
  {
    title: 'Track your nutrition',
    section: 'NUTRITION',
    description: 'Tap “Nutrition” in the bottom bar, then use the food search or quick-add controls to log what you eat.',
    buttonLabel: 'Nutrition → Add Food',
    effect: 'Updates today’s calories and macros. Bodyweight entries help show longer-term trends.',
    icon: Utensils,
  },
  {
    title: 'Review your progress',
    section: 'HISTORY',
    description: 'Tap “History” in the bottom bar to see completed sessions and your weekly coaching report. Tap “Charts” to open exercise trends.',
    buttonLabel: 'History → Charts',
    effect: 'Shows saved workout history, performance charts, personal bests, and a weekly report using the information you logged.',
    icon: History,
  },
];

interface Props {
  visible: boolean;
  onFinish: () => void;
  onOpenTab: (tab: 'WORKOUT' | 'PLAN' | 'NUTRITION' | 'HISTORY') => void;
}

const FirstRunTutorial: React.FC<Props> = ({ visible, onFinish, onOpenTab }) => {
  const [stepIndex, setStepIndex] = useState(0);
  const step = STEPS[stepIndex];
  const Icon = step.icon;
  const isLast = stepIndex === STEPS.length - 1;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onFinish}>
      <View style={styles.backdrop}>
        <View style={styles.card} accessibilityViewIsModal accessibilityLabel="First time app tutorial">
          <View style={styles.topRow}>
            <AppleText style={styles.counter}>{stepIndex + 1} OF {STEPS.length}</AppleText>
            <Pressable onPress={onFinish} accessibilityRole="button" accessibilityLabel="Skip tutorial" hitSlop={10}>
              <AppleText style={styles.skip}>Skip</AppleText>
            </Pressable>
          </View>

          <View style={styles.iconWrap}>
            <Icon size={30} color={Colors.primary} strokeWidth={2.2} />
          </View>
          <AppleText style={styles.section}>{step.section}</AppleText>
          <AppleText style={styles.title}>{step.title}</AppleText>
          <AppleText style={styles.description}>{step.description}</AppleText>

          <View style={styles.actionBox}>
            <AppleText style={styles.actionHeading}>BUTTON TO TRY</AppleText>
            <AppleText style={styles.actionLabel}>{step.buttonLabel}</AppleText>
            <AppleText style={styles.actionEffect}>{step.effect}</AppleText>
            <Pressable
              style={styles.openButton}
              onPress={() => onOpenTab(step.section as 'WORKOUT' | 'PLAN' | 'NUTRITION' | 'HISTORY')}
              accessibilityRole="button"
              accessibilityLabel={`Open ${step.section} tab`}
            >
              <AppleText style={styles.openButtonText}>Go to {step.section}</AppleText>
            </Pressable>
          </View>

          <View style={styles.dots} accessibilityLabel={`Tutorial step ${stepIndex + 1} of ${STEPS.length}`}>
            {STEPS.map((_, index) => (
              <View key={index} style={[styles.dot, index === stepIndex && styles.activeDot]} />
            ))}
          </View>

          {stepIndex > 0 && (
            <Pressable style={styles.backButton} onPress={() => setStepIndex(index => index - 1)} accessibilityRole="button">
              <AppleText style={styles.backText}>Back</AppleText>
            </Pressable>
          )}
          <AppleButton
            title={isLast ? 'Finish Tutorial' : 'Next'}
            onPress={() => isLast ? onFinish() : setStepIndex(index => index + 1)}
            style={styles.nextButton}
          />
        </View>
      </View>
    </Modal>
  );
};

export default FirstRunTutorial;

const styles = createAppStyles({
  backdrop: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.lg,
    backgroundColor: 'rgba(0,0,0,0.42)',
  },
  card: {
    width: '100%',
    maxWidth: 440,
    padding: Spacing.lg,
    borderRadius: Radius.xl,
    backgroundColor: Colors.card,
    alignItems: 'center',
  },
  topRow: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  counter: { color: Colors.textSecondary, fontSize: 12, fontWeight: '700', letterSpacing: 0.6 },
  skip: { color: Colors.primary, fontSize: 14, fontWeight: '600' },
  iconWrap: {
    width: 64,
    height: 64,
    borderRadius: Radius.full,
    backgroundColor: 'rgba(0,122,255,0.09)',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: Spacing.xl,
    marginBottom: Spacing.md,
  },
  section: { color: Colors.primary, fontSize: 12, fontWeight: '700', letterSpacing: 1 },
  title: { marginTop: Spacing.sm, color: Colors.textPrimary, fontSize: 24, fontWeight: '700', textAlign: 'center' },
  description: { marginTop: Spacing.md, color: Colors.textSecondary, fontSize: 15, lineHeight: 23, textAlign: 'center' },
  actionBox: {
    width: '100%',
    marginTop: Spacing.lg,
    padding: Spacing.md,
    borderRadius: Radius.md,
    backgroundColor: 'rgba(0,122,255,0.06)',
  },
  actionHeading: { color: Colors.textSecondary, fontSize: 11, fontWeight: '700', letterSpacing: 0.7 },
  actionLabel: { marginTop: Spacing.xs, color: Colors.textPrimary, fontSize: 15, fontWeight: '700' },
  actionEffect: { marginTop: Spacing.xs, color: Colors.textSecondary, fontSize: 13, lineHeight: 19 },
  openButton: { alignSelf: 'flex-start', marginTop: Spacing.sm, minHeight: 36, justifyContent: 'center' },
  openButtonText: { color: Colors.primary, fontSize: 14, fontWeight: '700' },
  dots: { flexDirection: 'row', gap: 8, marginTop: Spacing.xl, marginBottom: Spacing.lg },
  dot: { width: 7, height: 7, borderRadius: Radius.full, backgroundColor: Colors.border },
  activeDot: { width: 22, backgroundColor: Colors.primary },
  backButton: { position: 'absolute', bottom: 34, left: Spacing.lg, minHeight: 44, justifyContent: 'center' },
  backText: { color: Colors.textSecondary, fontSize: 15, fontWeight: '600' },
  nextButton: { width: '100%' },
});
