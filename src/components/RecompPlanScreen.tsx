import React, { useState, useMemo } from 'react';
import {
  View,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Modal,
  Switch,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AppleText from './ui/AppleText';
import { Colors, Spacing, Radius, Shadows } from '../theme';
import { useBottomNavHeight } from './ui/BottomNav';
import { UserGoals, getWeightAnalysis } from '../utils/nutrition';
import { MODE_REP_RANGES, type ProgressionMode } from '../utils/coach';
import { EQUIPMENT_INCREMENTS } from '../utils/exerciseDb';
import { Routine } from '../utils/storage';
import type { WeeklySchedule, WeeklyScheduleSlot, WeekdayKey } from '../utils/weeklySchedule';
import { normalizeWeeklySchedule, WEEKDAYS, getWeekdayKey } from '../utils/weeklySchedule';
import { DEFAULT_WORKOUT_REMINDERS, type CustomReminder, type WorkoutReminderPreferences } from '../utils/workoutReminders';
import CustomRemindersCard from './ui/CustomRemindersCard';
import {
  MEDICAL_COACHING_DISCLAIMER,
  SAFETY_STOP_WARNING,
  TRANSPARENCY_FAQ,
} from '../utils/safety';

// ─── Data ────────────────────────────────────────────────────────────────────

const SECTIONS = ['Split', 'Progression', 'Roadmap', 'Rules'] as const;
type Section = typeof SECTIONS[number];

const RULES = [
  { title: 'Log completed working sets', note: 'The coach uses completed working sets for exercise recommendations; warm-ups and unfinished sets are excluded.', color: Colors.primary },
  { title: 'Follow the exercise target', note: 'Rep ranges can differ by movement. Check LAST and TARGET on each exercise card.', color: Colors.primary },
  { title: 'Repeat before adding load', note: 'The coach looks for repeated upper-range performance before suggesting a load increase.', color: Colors.primary },
  { title: 'Log sleep and fatigue', note: 'Recovery entries help the coach decide when to hold or adjust a target.', color: '#FF9500' },
  { title: 'Stop and report pain', note: 'Do not push through pain. Mark the exercise and seek qualified evaluation when needed.', color: Colors.error },
  { title: 'Use nutrition trends', note: 'Treat calorie targets as estimates and review consistent bodyweight trends over time.', color: Colors.success },
];

interface Props {
  userGoals?: UserGoals;
  weightLogs?: Record<string, number>;
  routines?: Routine[];
  historyCount?: number;
  onCreateRoutine?: () => void;
  onManageRoutines?: () => void;
  onSetupProfile?: () => void;
  weeklySchedule?: WeeklySchedule;
  onUpdateWeeklySchedule?: (schedule: WeeklySchedule) => void;
  workoutReminders?: WorkoutReminderPreferences;
  onUpdateWorkoutReminders?: (preferences: WorkoutReminderPreferences) => Promise<boolean | void> | boolean | void;
  customReminders?: CustomReminder[];
  onAddCustomReminder?: (input: Omit<CustomReminder, 'id' | 'createdAt'>) => Promise<boolean | void> | boolean | void;
  onToggleCustomReminder?: (id: string, enabled: boolean) => Promise<boolean | void> | boolean | void;
  onDeleteCustomReminder?: (id: string) => void;
}

// ─── Sub-components ───────────────────────────────────────────────────────────

const SplitTab = ({
  userGoals,
  latestWeight,
  routines,
  onCreateRoutine,
  onManageRoutines,
  onSetupProfile,
  weeklySchedule,
  onUpdateWeeklySchedule,
  workoutReminders,
  onUpdateWorkoutReminders,
  customReminders = [],
  onAddCustomReminder,
  onToggleCustomReminder,
  onDeleteCustomReminder,
}: {
  userGoals?: UserGoals;
  latestWeight: number | null;
  routines: Routine[];
  onCreateRoutine?: () => void;
  onManageRoutines?: () => void;
  onSetupProfile?: () => void;
  weeklySchedule?: WeeklySchedule;
  onUpdateWeeklySchedule?: (schedule: WeeklySchedule) => void;
  workoutReminders?: WorkoutReminderPreferences;
  onUpdateWorkoutReminders?: (preferences: WorkoutReminderPreferences) => Promise<boolean | void> | boolean | void;
  customReminders?: CustomReminder[];
  onAddCustomReminder?: (input: Omit<CustomReminder, 'id' | 'createdAt'>) => Promise<boolean | void> | boolean | void;
  onToggleCustomReminder?: (id: string, enabled: boolean) => Promise<boolean | void> | boolean | void;
  onDeleteCustomReminder?: (id: string) => void;
}) => {
  const [showProfileDetails, setShowProfileDetails] = useState(false);
  const [editingScheduleDay, setEditingScheduleDay] = useState<WeekdayKey | null>(null);
  const [showReminderTimePicker, setShowReminderTimePicker] = useState(false);
  const [reminderTimeDraft, setReminderTimeDraft] = useState({ hour: 8, minute: 0 });
  const [isSavingReminder, setIsSavingReminder] = useState(false);
  const [reminderError, setReminderError] = useState('');
  const schedule = normalizeWeeklySchedule(weeklySchedule);
  const todayKey = getWeekdayKey(new Date());
  const reminderPreferences = workoutReminders ?? DEFAULT_WORKOUT_REMINDERS;
  const reminderDays = WEEKDAYS.filter(({ key }) => {
    const slot = schedule[key];
    return slot.type === 'routine' && routines.some((routine) => routine.id === slot.routineId);
  });
  const formatReminderTime = (hour: number, minute: number) =>
    new Date(2020, 0, 1, hour, minute).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  const adjustReminderTime = (minutes: number) => {
    const current = reminderTimeDraft.hour * 60 + reminderTimeDraft.minute;
    const next = (current + minutes + 1440) % 1440;
    setReminderTimeDraft({ hour: Math.floor(next / 60), minute: next % 60 });
  };
  const saveReminderPreferences = async (next: WorkoutReminderPreferences) => {
    if (!onUpdateWorkoutReminders) return false;
    setIsSavingReminder(true);
    setReminderError('');
    try {
      const result = await onUpdateWorkoutReminders(next);
      if (result === false) {
        setReminderError('Notification permission was not granted. Allow notifications in your device settings to turn reminders on.');
        return false;
      }
      return true;
    } catch (error) {
      console.warn('[Reminders] Could not update workout reminders:', error);
      setReminderError('Could not update reminders. Please try again.');
      return false;
    } finally {
      setIsSavingReminder(false);
    }
  };
  const currentW = latestWeight ?? userGoals?.effective_weight ?? userGoals?.current_weight;
  const targetW = userGoals?.target_weight;
  const tdee = userGoals?.tdee;
  const targetCal = userGoals?.target_calories ?? tdee;
  const proteinG = userGoals?.target_protein ?? (currentW ? Math.round(currentW * 1.8) : undefined);
  const fatG = userGoals?.target_fat ?? (targetCal ? Math.max(40, Math.round((targetCal * 0.25) / 9)) : undefined);
  const carbsG = userGoals?.target_carbs ?? (targetCal && proteinG && fatG
    ? Math.max(50, Math.round((targetCal - proteinG * 4 - fatG * 9) / 4))
    : undefined);
  const statsRows: Array<[string, string]> = [
    ...(userGoals?.goal_type ? [['Goal', userGoals.goal_type.toUpperCase()] as [string, string]] : []),
    ...(userGoals?.progression_mode ? [['Training mode', userGoals.progression_mode.toUpperCase()] as [string, string]] : []),
    ...(userGoals?.age ? [['Age', `${userGoals.age} yrs`] as [string, string]] : []),
    ...(userGoals?.height_cm ? [['Height', `${userGoals.height_cm} cm`] as [string, string]] : []),
    ...(currentW ? [['Current weight', `${currentW} kg${targetW ? ` · Goal ${targetW} kg` : ''}`] as [string, string]] : []),
    ...(tdee ? [['Estimated maintenance', `~${tdee.toLocaleString()} kcal`] as [string, string]] : []),
  ];

  const openRoutineManager = routines.length > 0 ? onManageRoutines : onCreateRoutine;
  const chooseScheduleSlot = (slot: WeeklyScheduleSlot) => {
    if (!editingScheduleDay || !onUpdateWeeklySchedule) return;
    onUpdateWeeklySchedule({ ...schedule, [editingScheduleDay]: slot });
    setEditingScheduleDay(null);
  };

  return (
    <View>
      <View style={styles.card}>
        <View style={styles.planHeaderRow}>
          <View style={{ flex: 1 }}>
            <AppleText style={styles.cardTitle}>Your training plan</AppleText>
            <AppleText style={styles.note}>
              {routines.length > 0
                ? `${routines.length} saved ${routines.length === 1 ? 'routine' : 'routines'} · shown in workout order`
                : 'Create routines to build your own workout order.'}
            </AppleText>
          </View>
          {routines.length > 0 ? (
            <TouchableOpacity onPress={openRoutineManager} style={styles.smallAction} activeOpacity={0.75}>
              <AppleText style={styles.smallActionText}>Manage</AppleText>
            </TouchableOpacity>
          ) : null}
        </View>
        {routines.length > 0 ? (
          <View style={{ marginTop: 14 }}>
            {routines.map((r, index) => (
              <View key={r.id} style={[styles.routineRow, index === routines.length - 1 && { borderBottomWidth: 0 }]}>
                <View style={styles.routineOrder}><AppleText style={styles.routineOrderText}>{String(index + 1).padStart(2, '0')}</AppleText></View>
                <View style={{ flex: 1 }}>
                  <AppleText style={styles.splitDay} numberOfLines={1}>{r.name}</AppleText>
                  <AppleText style={styles.splitFocus} numberOfLines={1}>
                    {(r.plannedExercises || []).length} exercises{r.plannedExercises?.length ? ` · ${r.plannedExercises.slice(0, 2).join(' · ')}${r.plannedExercises.length > 2 ? '…' : ''}` : ''}
                  </AppleText>
                </View>
              </View>
            ))}
          </View>
        ) : (
          <View style={styles.emptyPlan}>
            <AppleText style={styles.emptyPlanTitle}>No saved routines yet</AppleText>
            <AppleText style={styles.note}>Add the workouts you want to follow. You can choose exercises and reorder the routines later.</AppleText>
            <TouchableOpacity onPress={openRoutineManager} style={styles.primaryAction} activeOpacity={0.8}>
              <AppleText style={styles.primaryActionText}>Create your first routine</AppleText>
            </TouchableOpacity>
          </View>
        )}
      </View>

      <View style={styles.card}>
        <AppleText style={styles.cardTitle}>Weekly schedule</AppleText>
        <AppleText style={styles.note}>
          Choose a routine, mark a rest day, or leave a day on automatic split order. You can still choose another workout at any time.
        </AppleText>
        <View style={{ marginTop: 10 }}>
          {WEEKDAYS.map(({ key, label }) => {
            const slot = schedule[key];
            const assignedRoutine = slot.type === 'routine'
              ? routines.find((routine) => routine.id === slot.routineId)
              : undefined;
            const slotLabel = slot.type === 'rest'
              ? 'Rest day'
              : slot.type === 'routine'
              ? assignedRoutine?.name || 'Choose another routine'
              : 'Automatic sequence';
            const isEditing = editingScheduleDay === key;

            return (
              <View key={key} style={styles.scheduleDayWrap}>
                <TouchableOpacity
                  onPress={() => setEditingScheduleDay(isEditing ? null : key)}
                  style={styles.scheduleDayRow}
                  activeOpacity={0.75}
                >
                  <View style={{ flex: 1 }}>
                    <AppleText style={styles.scheduleDayName}>{label}{key === todayKey ? ' · Today' : ''}</AppleText>
                    <AppleText style={styles.scheduleDayValue}>{slotLabel}</AppleText>
                  </View>
                  <AppleText style={styles.scheduleEditText}>{isEditing ? 'Close' : 'Change'}</AppleText>
                </TouchableOpacity>
                {isEditing ? (
                  <View style={styles.scheduleChoices}>
                    <TouchableOpacity
                      onPress={() => chooseScheduleSlot({ type: 'auto' })}
                      style={[styles.scheduleChoice, slot.type === 'auto' && styles.scheduleChoiceSelected]}
                      activeOpacity={0.75}
                    >
                      <AppleText style={[styles.scheduleChoiceText, slot.type === 'auto' && styles.scheduleChoiceTextSelected]}>Automatic sequence</AppleText>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => chooseScheduleSlot({ type: 'rest' })}
                      style={[styles.scheduleChoice, slot.type === 'rest' && styles.scheduleChoiceSelected]}
                      activeOpacity={0.75}
                    >
                      <AppleText style={[styles.scheduleChoiceText, slot.type === 'rest' && styles.scheduleChoiceTextSelected]}>Rest day</AppleText>
                    </TouchableOpacity>
                    {routines.map((routine) => {
                      const isSelected = slot.type === 'routine' && slot.routineId === routine.id;
                      return (
                        <TouchableOpacity
                          key={routine.id}
                          onPress={() => chooseScheduleSlot({ type: 'routine', routineId: routine.id })}
                          style={[styles.scheduleChoice, isSelected && styles.scheduleChoiceSelected]}
                          activeOpacity={0.75}
                        >
                          <AppleText style={[styles.scheduleChoiceText, isSelected && styles.scheduleChoiceTextSelected]}>{routine.name}</AppleText>
                        </TouchableOpacity>
                      );
                    })}
                    {routines.length === 0 ? (
                      <AppleText style={[styles.note, { width: '100%' }]}>Create a routine first to assign a workout day.</AppleText>
                    ) : null}
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      </View>

      <View style={styles.card}>
        <View style={styles.reminderTitleRow}>
          <View style={{ flex: 1 }}>
            <AppleText style={styles.cardTitle}>Workout reminders</AppleText>
            <AppleText style={styles.note}>Optional reminders for planned training days.</AppleText>
          </View>
          {Platform.OS !== 'web' ? (
            <Switch
              accessibilityLabel="Enable workout reminders"
              value={reminderPreferences.enabled}
              disabled={isSavingReminder || (reminderDays.length === 0 && !reminderPreferences.enabled)}
              onValueChange={(enabled) => {
                void saveReminderPreferences({ ...reminderPreferences, enabled });
              }}
              trackColor={{ false: Colors.border, true: Colors.primary + '88' }}
              thumbColor={reminderPreferences.enabled ? Colors.primary : '#F4F4F5'}
            />
          ) : null}
        </View>

        {Platform.OS === 'web' ? (
          <AppleText style={styles.note}>Install the Android or iOS app to receive device reminders.</AppleText>
        ) : (
          <>
            <TouchableOpacity
              onPress={() => {
                setReminderTimeDraft({ hour: reminderPreferences.hour, minute: reminderPreferences.minute });
                setShowReminderTimePicker(true);
              }}
              style={styles.reminderTimeRow}
              activeOpacity={0.75}
            >
              <View style={{ flex: 1 }}>
                <AppleText style={styles.reminderTimeLabel}>Reminder time</AppleText>
                <AppleText style={styles.note}>Uses this phone’s local time.</AppleText>
              </View>
              <AppleText style={styles.reminderTimeValue}>{formatReminderTime(reminderPreferences.hour, reminderPreferences.minute)}</AppleText>
            </TouchableOpacity>
            <AppleText style={styles.reminderFootnote}>
              {reminderDays.length > 0
                ? `Repeats on ${reminderDays.length} scheduled workout ${reminderDays.length === 1 ? 'day' : 'days'}.`
                : 'Assign a saved routine to a weekday to receive reminders.'}
              {' '}Rest days and automatic-sequence days are skipped.
            </AppleText>
          </>
        )}
        {reminderError ? <AppleText style={styles.reminderError}>{reminderError}</AppleText> : null}
      </View>

      {onAddCustomReminder && onToggleCustomReminder && onDeleteCustomReminder ? (
        <CustomRemindersCard
          reminders={customReminders}
          onAddReminder={onAddCustomReminder}
          onToggleReminder={onToggleCustomReminder}
          onDeleteReminder={onDeleteCustomReminder}
        />
      ) : null}

      <Modal
        visible={showReminderTimePicker}
        transparent
        animationType="fade"
        onRequestClose={() => setShowReminderTimePicker(false)}
      >
        <View style={styles.reminderModalBackdrop}>
          <View style={styles.reminderModalCard}>
            <AppleText style={styles.reminderModalTitle}>Choose reminder time</AppleText>
            <AppleText style={styles.reminderModalTime}>
              {formatReminderTime(reminderTimeDraft.hour, reminderTimeDraft.minute)}
            </AppleText>
            <View style={styles.reminderAdjustRow}>
              <TouchableOpacity onPress={() => adjustReminderTime(-60)} style={styles.reminderAdjustButton} activeOpacity={0.75}>
                <AppleText style={styles.reminderAdjustText}>− 1 hour</AppleText>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => adjustReminderTime(60)} style={styles.reminderAdjustButton} activeOpacity={0.75}>
                <AppleText style={styles.reminderAdjustText}>+ 1 hour</AppleText>
              </TouchableOpacity>
            </View>
            <View style={styles.reminderAdjustRow}>
              <TouchableOpacity onPress={() => adjustReminderTime(-15)} style={styles.reminderAdjustButton} activeOpacity={0.75}>
                <AppleText style={styles.reminderAdjustText}>− 15 min</AppleText>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => adjustReminderTime(15)} style={styles.reminderAdjustButton} activeOpacity={0.75}>
                <AppleText style={styles.reminderAdjustText}>+ 15 min</AppleText>
              </TouchableOpacity>
            </View>
            <AppleText style={styles.reminderModalNote}>The reminder repeats weekly at this local time.</AppleText>
            <View style={styles.reminderModalActions}>
              <TouchableOpacity onPress={() => setShowReminderTimePicker(false)} style={styles.reminderCancelButton} activeOpacity={0.75}>
                <AppleText style={styles.reminderCancelText}>Cancel</AppleText>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={async () => {
                  const saved = await saveReminderPreferences({ ...reminderPreferences, ...reminderTimeDraft });
                  if (saved) setShowReminderTimePicker(false);
                }}
                style={[styles.primaryAction, isSavingReminder && { opacity: 0.6 }]}
                disabled={isSavingReminder}
                activeOpacity={0.8}
              >
                <AppleText style={styles.primaryActionText}>{isSavingReminder ? 'Saving…' : 'Save time'}</AppleText>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <View style={styles.card}>
        <AppleText style={styles.cardTitle}>Calorie & Macro Targets</AppleText>
        {targetCal ? (
          <View style={styles.targetRow}>
            <View style={[styles.targetBox, { borderColor: Colors.primary }]}>
              <AppleText style={[styles.targetLabel, { color: Colors.primary }]}>Daily target</AppleText>
              <AppleText style={styles.targetCal}>{targetCal.toLocaleString()}</AppleText>
              <AppleText style={styles.targetUnit}>kcal</AppleText>
              {proteinG && carbsG && fatG ? <AppleText style={styles.targetMacro}>P {proteinG}g · C {carbsG}g · F {fatG}g</AppleText> : null}
            </View>
          </View>
        ) : (
          <View style={styles.emptyPlan}>
            <AppleText style={styles.note}>Set up your profile to see your calorie and macro targets here.</AppleText>
            {onSetupProfile ? (
              <TouchableOpacity onPress={onSetupProfile} style={styles.smallAction} activeOpacity={0.75}>
                <AppleText style={styles.smallActionText}>Set up profile</AppleText>
              </TouchableOpacity>
            ) : null}
          </View>
        )}
      </View>

      <View style={styles.card}>
        <TouchableOpacity onPress={() => setShowProfileDetails((show) => !show)} style={styles.planHeaderRow} activeOpacity={0.75}>
          <View style={{ flex: 1 }}>
            <AppleText style={styles.cardTitle}>Profile details</AppleText>
            <AppleText style={styles.note}>{statsRows.length ? 'Your saved training and body details' : 'No profile details saved yet'}</AppleText>
          </View>
          <AppleText style={styles.smallActionText}>{showProfileDetails ? 'Hide' : 'View'}</AppleText>
        </TouchableOpacity>
        {showProfileDetails ? (
          statsRows.length ? statsRows.map(([k, v]) => (
            <View key={k} style={styles.statRow}>
              <AppleText style={styles.statKey}>{k}</AppleText>
              <AppleText style={styles.statVal}>{v}</AppleText>
            </View>
          )) : <AppleText style={styles.note}>Add your details in profile settings to see them here.</AppleText>
        ) : null}
      </View>
    </View>
  );
};

const ProgressionTab = ({ mode }: { mode: ProgressionMode }) => {
  const [minReps, maxReps] = MODE_REP_RANGES[mode];
  const modeLabel = mode.charAt(0).toUpperCase() + mode.slice(1);
  const incrementRows = [
    ['Barbell', `+${EQUIPMENT_INCREMENTS.barbell} kg`],
    ['Dumbbell', `+${EQUIPMENT_INCREMENTS.dumbbell} kg`],
    ['Machine / cable', `+${EQUIPMENT_INCREMENTS.machine} kg`],
    ['Bodyweight', 'Build reps first'],
  ];

  return (
    <View>
      <View style={[styles.card, { borderLeftWidth: 3, borderLeftColor: Colors.primary }]}>
        <AppleText style={styles.cardTitle}>Your progression mode</AppleText>
        <View style={styles.modeSummary}>
          <View style={{ flex: 1 }}>
            <AppleText style={styles.modeLabel}>{modeLabel}</AppleText>
            <AppleText style={styles.note}>Typical starting range; individual exercises can use their own range.</AppleText>
          </View>
          <View style={styles.repRangeBadge}>
            <AppleText style={styles.repRangeText}>{minReps}-{maxReps} reps</AppleText>
          </View>
        </View>
      </View>

      <View style={styles.card}>
        <AppleText style={styles.cardTitle}>How the next target is chosen</AppleText>
        {[
          ['1', 'Log completed working sets', 'The coach uses your recorded performance for that exercise. Warm-ups and unfinished sets do not qualify.'],
          ['2', 'Build reps with good form', `Work within the exercise target. The general ${minReps}-${maxReps} range may differ for a specific movement.`],
          ['3', 'Repeat before adding load', 'The coach looks for repeated upper-range performance, then suggests a small equipment-appropriate increase when recovery allows.'],
        ].map(([number, title, note]) => (
          <View key={number} style={styles.progressionStep}>
            <View style={styles.routineOrder}><AppleText style={styles.routineOrderText}>{number}</AppleText></View>
            <View style={{ flex: 1 }}>
              <AppleText style={styles.progressionStepTitle}>{title}</AppleText>
              <AppleText style={styles.note}>{note}</AppleText>
            </View>
          </View>
        ))}
      </View>

      <View style={styles.card}>
        <AppleText style={styles.cardTitle}>Recovery and safety can hold progression</AppleText>
        <AppleText style={styles.note}>
          High fatigue, poor sleep, a longer break, very hard sets, or reported pain can change the next target. Follow the exercise card explanation; a heavier load is not always the next step.
        </AppleText>
      </View>

      <View style={styles.card}>
        <AppleText style={styles.cardTitle}>Default load increments</AppleText>
        {incrementRows.map(([label, value]) => (
          <View key={label} style={styles.statRow}>
            <AppleText style={styles.statKey}>{label}</AppleText>
            <AppleText style={[styles.statVal, { fontSize: 13 }]}>{value}</AppleText>
          </View>
        ))}
        <AppleText style={[styles.note, { marginTop: 8 }]}>An exercise can have its own increment. Duration and distance exercises progress using their tracked measure.</AppleText>
      </View>
    </View>
  );
};

const RoadmapTab = ({
  historyCount,
  routineCount,
  onCreateRoutine,
}: {
  historyCount: number;
  routineCount: number;
  onCreateRoutine?: () => void;
}) => (
  <View>
    <View style={styles.card}>
      <AppleText style={styles.cardTitle}>A plan that adapts as you train</AppleText>
      <AppleText style={styles.note}>
        There is no fixed week-by-week schedule here. Your next steps come from your saved routines, completed sessions, and the recovery information you log.
      </AppleText>
    </View>
    <View style={styles.card}>
      <AppleText style={styles.cardTitle}>Your next steps</AppleText>
      <View style={styles.roadmapRow}>
        <View style={[styles.roadmapDot, { backgroundColor: routineCount ? Colors.success : Colors.primary }]} />
        <View style={styles.roadmapContent}>
          <AppleText style={styles.roadmapTitle}>Set your routine order</AppleText>
          <AppleText style={styles.roadmapItem}>
            {routineCount ? `${routineCount} saved ${routineCount === 1 ? 'routine' : 'routines'} are available in your workout order.` : 'Create a routine to give your next workout a clear starting point.'}
          </AppleText>
          {!routineCount && onCreateRoutine ? (
            <TouchableOpacity onPress={onCreateRoutine} style={[styles.smallAction, { alignSelf: 'flex-start', marginTop: 8 }]} activeOpacity={0.75}>
              <AppleText style={styles.smallActionText}>Create a routine</AppleText>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>
      <View style={styles.roadmapRow}>
        <View style={[styles.roadmapDot, { backgroundColor: historyCount ? Colors.success : Colors.textSecondary }]} />
        <View style={styles.roadmapContent}>
          <AppleText style={styles.roadmapTitle}>Log completed workouts</AppleText>
          <AppleText style={styles.roadmapItem}>
            {historyCount ? `${historyCount} ${historyCount === 1 ? 'workout is' : 'workouts are'} in your history. New sessions make exercise recommendations more useful.` : 'No completed sessions are saved yet. Your exercise targets will have limited history until you log workouts.'}
          </AppleText>
        </View>
      </View>
      <View style={[styles.roadmapRow, { marginBottom: 0 }]}>
        <View style={[styles.roadmapDot, { backgroundColor: Colors.primary }]} />
        <View style={styles.roadmapContent}>
          <AppleText style={styles.roadmapTitle}>Review your trends</AppleText>
          <AppleText style={styles.roadmapItem}>Use History for exercise charts and the weekly coach report when enough data is available.</AppleText>
        </View>
      </View>
    </View>
  </View>
);

const RulesTab = () => {
  const [expandedIdx, setExpandedIdx] = useState<number | null>(null);
  const [showFullWarning, setShowFullWarning] = useState(false);
  return (
    <View>
      <View style={[styles.card, { borderLeftWidth: 3, borderLeftColor: Colors.error }]}>
        <TouchableOpacity
          onPress={() => setShowFullWarning((v) => !v)}
          style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}
          activeOpacity={0.75}
        >
          <View style={{ flex: 1, marginRight: 8 }}>
            <AppleText style={[styles.cardTitle, { color: Colors.error, marginBottom: 2 }]}>
              Medical & Safety Notice
            </AppleText>
            <AppleText style={styles.note}>
              Educational aid — stop if sharp joint pain, dizziness, or chest discomfort occurs.
            </AppleText>
          </View>
          <AppleText style={{ fontSize: 12, fontWeight: '700', color: Colors.primary }}>
            {showFullWarning ? 'Hide ▴' : 'Read ▾'}
          </AppleText>
        </TouchableOpacity>
        {showFullWarning ? (
          <View style={{ marginTop: 10 }}>
            <AppleText style={[styles.note, { color: Colors.textPrimary, marginBottom: 8 }]}>
              {SAFETY_STOP_WARNING}
            </AppleText>
            <AppleText style={styles.note}>{MEDICAL_COACHING_DISCLAIMER}</AppleText>
          </View>
        ) : null}
      </View>

      {RULES.map((r, i) => (
        <View key={i} style={[styles.card, styles.ruleCard, { borderLeftColor: r.color }]}>
          <AppleText style={styles.ruleTitle}>{r.title}</AppleText>
          <AppleText style={styles.ruleNote}>{r.note}</AppleText>
        </View>
      ))}

      <View style={[styles.card, { borderLeftWidth: 3, borderLeftColor: Colors.primary }]}>
        <AppleText style={styles.cardTitle}>Transparency & How Calculations Work</AppleText>
        {TRANSPARENCY_FAQ.map((faq, idx) => (
          <TouchableOpacity
            key={faq.title}
            onPress={() => setExpandedIdx((prev) => (prev === idx ? null : idx))}
            style={{
              paddingVertical: 10,
              borderTopWidth: idx === 0 ? 0 : StyleSheet.hairlineWidth,
              borderTopColor: Colors.border,
            }}
            activeOpacity={0.75}
          >
            <AppleText style={{ fontSize: 13, fontWeight: '700', color: Colors.primary }}>
              {expandedIdx === idx ? '▾ ' : '▸ '}
              {faq.title}
            </AppleText>
            {expandedIdx === idx ? (
              <AppleText style={[styles.note, { marginTop: 4 }]}>{faq.body}</AppleText>
            ) : null}
          </TouchableOpacity>
        ))}
      </View>

      <View style={[styles.card, { borderLeftWidth: 3, borderLeftColor: '#FF9500' }]}>
        <AppleText style={styles.cardTitle}>Rest and deloads</AppleText>
        <AppleText style={styles.note}>
          The plan does not schedule deloads on a fixed week. If fatigue and performance stay poor across multiple sessions, consider reducing working sets or taking an extra rest day.
        </AppleText>
      </View>
    </View>
  );
};

// ─── Main Screen ─────────────────────────────────────────────────────────────

const RecompPlanScreen: React.FC<Props> = ({
  userGoals,
  weightLogs = {},
  routines = [],
  historyCount = 0,
  onCreateRoutine,
  onManageRoutines,
  onSetupProfile,
  weeklySchedule,
  onUpdateWeeklySchedule,
  workoutReminders,
  onUpdateWorkoutReminders,
  customReminders = [],
  onAddCustomReminder,
  onToggleCustomReminder,
  onDeleteCustomReminder,
}) => {
  const insets = useSafeAreaInsets();
  const navHeight = useBottomNavHeight();
  const [activeSection, setActiveSection] = useState<Section>('Split');

  const latestWeight = useMemo(() => {
    const weightsAsc = Object.entries(weightLogs)
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([, w]) => w);
    const { avg } = getWeightAnalysis(weightsAsc);
    if (avg) return avg;
    return weightsAsc.length > 0 ? weightsAsc[weightsAsc.length - 1] : null;
  }, [weightLogs]);

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {/* Header */}
      <View style={styles.header}>
        <AppleText style={styles.headerTitle}>Training Plan</AppleText>
        <AppleText style={styles.headerSub}>Training split, progression, and daily targets</AppleText>
      </View>

      {/* Inner tabs */}
      <View style={styles.tabBar}>
        {SECTIONS.map((s) => (
          <TouchableOpacity
            key={s}
            onPress={() => setActiveSection(s)}
            style={[styles.tab, activeSection === s && styles.tabActive]}
            activeOpacity={0.7}
          >
            <AppleText style={[styles.tabText, activeSection === s && styles.tabTextActive]}>{s}</AppleText>
          </TouchableOpacity>
        ))}
      </View>

      {/* Content */}
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: navHeight + 20 }]}
        showsVerticalScrollIndicator={false}
      >
        {activeSection === 'Split' && (
          <SplitTab
            userGoals={userGoals}
            latestWeight={latestWeight}
            routines={routines}
            onCreateRoutine={onCreateRoutine}
            onManageRoutines={onManageRoutines}
            onSetupProfile={onSetupProfile}
            weeklySchedule={weeklySchedule}
            onUpdateWeeklySchedule={onUpdateWeeklySchedule}
            workoutReminders={workoutReminders}
            onUpdateWorkoutReminders={onUpdateWorkoutReminders}
            customReminders={customReminders}
            onAddCustomReminder={onAddCustomReminder}
            onToggleCustomReminder={onToggleCustomReminder}
            onDeleteCustomReminder={onDeleteCustomReminder}
          />
        )}
        {activeSection === 'Progression' && (
          <ProgressionTab mode={userGoals?.progression_mode || 'hypertrophy'} />
        )}
        {activeSection === 'Roadmap' && (
          <RoadmapTab
            historyCount={historyCount ?? 0}
            routineCount={routines.length}
            onCreateRoutine={onCreateRoutine}
          />
        )}
        {activeSection === 'Rules' && <RulesTab />}
      </ScrollView>
    </View>
  );
};

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({ // @allow-raw-styles
  container: { flex: 1, backgroundColor: Colors.background },
  header: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.md, paddingBottom: Spacing.sm },
  headerTitle: { fontSize: 28, fontWeight: '700', color: Colors.textPrimary, letterSpacing: -0.5 },
  headerSub: { fontSize: 13, color: Colors.textSecondary, marginTop: 2 },
  tabBar: { flexDirection: 'row', paddingHorizontal: Spacing.lg, gap: 6, marginBottom: 4 },
  tab: { flex: 1, paddingVertical: 8, borderRadius: Radius.full, backgroundColor: Colors.card, alignItems: 'center', borderWidth: 1, borderColor: Colors.border },
  tabActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  tabText: { fontSize: 12, fontWeight: '600', color: Colors.textSecondary },
  tabTextActive: { color: '#fff' },
  scrollContent: { padding: Spacing.lg },
  card: { backgroundColor: Colors.card, borderRadius: Radius.md, padding: Spacing.md, marginBottom: 12, ...Shadows.sm },
  planHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  modeSummary: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  modeLabel: { fontSize: 20, fontWeight: '700', color: Colors.textPrimary, marginBottom: 4 },
  repRangeBadge: { paddingHorizontal: 12, paddingVertical: 9, borderRadius: Radius.md, backgroundColor: Colors.primary + '14' },
  repRangeText: { fontSize: 14, fontWeight: '700', color: Colors.primary },
  progressionStep: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: Colors.border },
  progressionStepTitle: { fontSize: 14, fontWeight: '700', color: Colors.textPrimary, marginBottom: 3 },
  smallAction: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: Radius.full, backgroundColor: Colors.primary + '14' },
  smallActionText: { fontSize: 13, fontWeight: '700', color: Colors.primary },
  routineRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: Colors.border },
  scheduleDayWrap: { borderBottomWidth: 1, borderBottomColor: Colors.border },
  scheduleDayRow: { flexDirection: 'row', alignItems: 'center', minHeight: 54, gap: 8 },
  scheduleDayName: { fontSize: 13, fontWeight: '700', color: Colors.textPrimary },
  scheduleDayValue: { fontSize: 12, color: Colors.textSecondary, marginTop: 2 },
  scheduleEditText: { color: Colors.primary, fontSize: 12, fontWeight: '700', paddingVertical: 8, paddingLeft: 12 },
  scheduleChoices: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, paddingBottom: 12 },
  scheduleChoice: { borderRadius: Radius.full, borderWidth: 1, borderColor: Colors.border, paddingHorizontal: 11, paddingVertical: 8, backgroundColor: Colors.background },
  scheduleChoiceSelected: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  scheduleChoiceText: { fontSize: 12, fontWeight: '600', color: Colors.textSecondary },
  scheduleChoiceTextSelected: { color: '#fff' },
  reminderTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  reminderTimeRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, borderTopWidth: 1, borderTopColor: Colors.border, marginTop: 12 },
  reminderTimeLabel: { fontSize: 14, fontWeight: '600', color: Colors.textPrimary, marginBottom: 2 },
  reminderTimeValue: { fontSize: 15, fontWeight: '700', color: Colors.primary },
  reminderFootnote: { fontSize: 12, color: Colors.textSecondary, lineHeight: 17, marginTop: 2 },
  reminderError: { fontSize: 12, color: Colors.error, lineHeight: 17, marginTop: 8 },
  reminderModalBackdrop: { flex: 1, backgroundColor: 'rgba(10,10,10,0.44)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  reminderModalCard: { width: '100%', maxWidth: 360, borderRadius: Radius.lg, backgroundColor: Colors.card, borderWidth: 1, borderColor: Colors.border, padding: 20 },
  reminderModalTitle: { fontSize: 17, fontWeight: '700', color: Colors.textPrimary, textAlign: 'center' },
  reminderModalTime: { fontSize: 34, fontWeight: '800', color: Colors.textPrimary, textAlign: 'center', marginTop: 14, marginBottom: 16 },
  reminderAdjustRow: { flexDirection: 'row', gap: 8, marginTop: 8 },
  reminderAdjustButton: { flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: Radius.md, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.background, paddingVertical: 11 },
  reminderAdjustText: { fontSize: 13, fontWeight: '600', color: Colors.textPrimary },
  reminderModalNote: { fontSize: 12, color: Colors.textSecondary, textAlign: 'center', marginTop: 14, lineHeight: 17 },
  reminderModalActions: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 10, marginTop: 20 },
  reminderCancelButton: { paddingHorizontal: 12, paddingVertical: 10 },
  reminderCancelText: { fontSize: 13, fontWeight: '600', color: Colors.textSecondary },
  routineOrder: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.primary + '14' },
  routineOrderText: { fontSize: 12, fontWeight: '700', color: Colors.primary },
  emptyPlan: { marginTop: 14, gap: 8 },
  emptyPlanTitle: { fontSize: 14, fontWeight: '700', color: Colors.textPrimary },
  primaryAction: { alignSelf: 'flex-start', paddingHorizontal: 14, paddingVertical: 10, borderRadius: Radius.full, backgroundColor: Colors.primary, marginTop: 4 },
  primaryActionText: { fontSize: 13, fontWeight: '700', color: '#fff' },
  cardTitle: { fontSize: 15, fontWeight: '700', color: Colors.textPrimary, marginBottom: 10 },
  statRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 7, borderBottomWidth: 1, borderBottomColor: Colors.border },
  statKey: { fontSize: 14, color: Colors.textSecondary },
  statVal: { fontSize: 14, fontWeight: '600', color: Colors.textPrimary, maxWidth: '58%', textAlign: 'right' },
  note: { fontSize: 13, color: Colors.textSecondary, lineHeight: 18 },
  splitRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginBottom: 10 },
  splitDot: { width: 8, height: 8, borderRadius: 4, marginTop: 5 },
  splitDay: { fontSize: 14, color: Colors.textPrimary },
  splitFocus: { fontSize: 12, color: Colors.textSecondary, marginTop: 1 },
  targetRow: { flexDirection: 'row', gap: 10 },
  targetBox: { flex: 1, borderWidth: 1.5, borderRadius: Radius.md, padding: 12, alignItems: 'center' },
  targetLabel: { fontSize: 11, fontWeight: '700', letterSpacing: 0.5, textTransform: 'uppercase', marginBottom: 4 },
  targetCal: { fontSize: 28, fontWeight: '800', color: Colors.textPrimary },
  targetUnit: { fontSize: 12, color: Colors.textSecondary, marginBottom: 4 },
  targetMacro: { fontSize: 11, color: Colors.textSecondary, textAlign: 'center' },
  tableRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: Colors.border, gap: 6 },
  tableWk: { width: 36, fontSize: 12, color: Colors.textSecondary, fontWeight: '600' },
  tableWeight: { width: 60, fontSize: 13, color: Colors.textPrimary },
  tableSets: { width: 52, fontSize: 13, color: Colors.textPrimary },
  statusChip: { flex: 1, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, alignItems: 'center' },
  statusText: { fontSize: 11, fontWeight: '700' },
  roadmapRow: { flexDirection: 'row', marginBottom: 20, position: 'relative' },
  roadmapLine: { position: 'absolute', left: 6, top: 14, bottom: -20, width: 1.5, backgroundColor: Colors.border },
  roadmapDot: { width: 14, height: 14, borderRadius: 7, marginTop: 2, marginRight: 12, borderWidth: 2, borderColor: Colors.background },
  roadmapContent: { flex: 1 },
  roadmapWeeks: { fontSize: 11, fontWeight: '700', letterSpacing: 1.5, textTransform: 'uppercase' },
  roadmapTitle: { fontSize: 16, fontWeight: '700', color: Colors.textPrimary, marginTop: 2, marginBottom: 4 },
  roadmapItem: { fontSize: 13, color: Colors.textSecondary, lineHeight: 20 },
  ruleCard: { borderLeftWidth: 3, marginBottom: 10 },
  ruleTitle: { fontSize: 15, fontWeight: '700', color: Colors.textPrimary, marginBottom: 4 },
  ruleNote: { fontSize: 13, color: Colors.textSecondary },
});

export default RecompPlanScreen;
