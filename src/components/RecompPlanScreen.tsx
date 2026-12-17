import React, { useState, useMemo } from 'react';
import {
  View,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AppleText from './ui/AppleText';
import { Colors, Spacing, Radius, Shadows } from '../theme';
import { useBottomNavHeight } from './ui/BottomNav';
import { UserGoals, getWeightAnalysis } from '../utils/nutrition';
import { Routine } from '../utils/storage';
import {
  MEDICAL_COACHING_DISCLAIMER,
  SAFETY_STOP_WARNING,
  TRANSPARENCY_FAQ,
} from '../utils/safety';

// ─── Data ────────────────────────────────────────────────────────────────────

const SECTIONS = ['Split', 'Progression', 'Roadmap', 'Rules'] as const;
type Section = typeof SECTIONS[number];

const DEFAULT_WEEKLY_SPLIT = [
  { day: 'Monday', type: 'Push A', focus: 'Chest · Shoulders · Triceps', isRest: false },
  { day: 'Tuesday', type: 'Pull A', focus: 'Back · Biceps · Deadlift', isRest: false },
  { day: 'Wednesday', type: 'Legs A', focus: 'Squat focus', isRest: false },
  { day: 'Thursday', type: 'REST', focus: 'Recovery · eat at target', isRest: true },
  { day: 'Friday', type: 'Push B', focus: 'Hypertrophy focus', isRest: false },
  { day: 'Saturday', type: 'Pull B', focus: 'Volume focus', isRest: false },
  { day: 'Sunday', type: 'Legs B', focus: 'RDL · BSS · Optional', isRest: true },
];

const RULES = [
  { title: 'Hit your daily protein target', note: 'Use the Nutrition Calculator to combine meals accurately.', color: Colors.primary },
  { title: 'Fuel consistently from morning', note: 'Spread protein across 3–4 feedings for muscle protein synthesis.', color: Colors.primary },
  { title: 'Double progression model', note: 'Hit the top of your rep range across working sets, then increase weight.', color: Colors.primary },
  { title: 'Track raw vs cooked weights', note: 'Weigh rice, oats, and meats consistently in the same prep state.', color: Colors.success },
  { title: 'Weigh every morning', note: 'Log fasted morning weight for a clean 7-day smoothed trend.', color: '#FF9500' },
  { title: '7–8 hours sleep minimum', note: 'Recovery determines overload readiness and CNS performance.', color: '#FF9500' },
  { title: 'Never sacrifice form', note: 'If form breaks, hold or reduce load — never ego lift.', color: Colors.error },
  { title: 'Deload every 5th–6th week', note: 'Reduce load or volume when recovery dips across multiple sessions.', color: Colors.error },
];

interface Props {
  userGoals?: UserGoals;
  weightLogs?: Record<string, number>;
  routines?: Routine[];
  historyCount?: number;
}

// ─── Sub-components ───────────────────────────────────────────────────────────

const SplitTab = ({
  userGoals,
  latestWeight,
  routines,
}: {
  userGoals?: UserGoals;
  latestWeight: number | null;
  routines: Routine[];
}) => {
  const age = userGoals?.age ?? 25;
  const height = userGoals?.height_cm ?? 175;
  const currentW = latestWeight ?? userGoals?.effective_weight ?? userGoals?.current_weight ?? 70;
  const targetW = userGoals?.target_weight;
  const tdee = userGoals?.tdee ?? 2500;
  const goalMode = (userGoals?.goal_type || 'recomp').toUpperCase();
  const modeLabel = (userGoals?.progression_mode || 'hypertrophy').toUpperCase();

  const targetCal = userGoals?.target_calories ?? tdee;
  const restCal = Math.max(1200, targetCal - 200);
  const proteinG = userGoals?.target_protein ?? Math.round(currentW * 1.8);
  const fatG = userGoals?.target_fat ?? Math.max(40, Math.round((targetCal * 0.25) / 9));
  const carbsG =
    userGoals?.target_carbs ??
    Math.max(50, Math.round((targetCal - proteinG * 4 - fatG * 9) / 4));
  const restCarbsG = Math.max(40, Math.round((restCal - proteinG * 4 - fatG * 9) / 4));

  const statsRows: Array<[string, string]> = [
    ['Goal Mode', `${goalMode} · ${modeLabel}`],
    ['Age / Height', `${age} yrs · ${height} cm`],
    ['Current Weight', `${currentW} kg${targetW ? ` → Goal ${targetW} kg` : ''}`],
    ['Est. TDEE', `~${tdee.toLocaleString()} kcal`],
  ];

  return (
    <View>
      <View style={[styles.card, { borderLeftWidth: 3, borderLeftColor: Colors.primary }]}>
        <AppleText style={styles.cardTitle}>Your Live Stats</AppleText>
        {statsRows.map(([k, v]) => (
          <View key={k} style={styles.statRow}>
            <AppleText style={styles.statKey}>{k}</AppleText>
            <AppleText style={styles.statVal}>{v}</AppleText>
          </View>
        ))}
      </View>

      <View style={styles.card}>
        <AppleText style={styles.cardTitle}>
          {routines.length > 0 ? 'Your Saved Routines' : 'Weekly Split Template'}
        </AppleText>
        {routines.length > 0
          ? routines.map((r) => (
              <View key={r.id} style={styles.splitRow}>
                <View style={[styles.splitDot, { backgroundColor: Colors.primary }]} />
                <View style={{ flex: 1 }}>
                  <AppleText style={styles.splitDay}>
                    <AppleText style={{ fontWeight: '700' }}>{r.name}</AppleText>
                  </AppleText>
                  <AppleText style={styles.splitFocus} numberOfLines={2}>
                    {r.plannedExercises.join(' · ')}
                  </AppleText>
                </View>
              </View>
            ))
          : DEFAULT_WEEKLY_SPLIT.map((d) => (
              <View key={d.day} style={[styles.splitRow, d.isRest && { opacity: 0.55 }]}>
                <View
                  style={[
                    styles.splitDot,
                    { backgroundColor: d.isRest ? Colors.textSecondary : Colors.primary },
                  ]}
                />
                <View style={{ flex: 1 }}>
                  <AppleText style={styles.splitDay}>
                    {d.day} — <AppleText style={{ fontWeight: '700' }}>{d.type}</AppleText>
                  </AppleText>
                  <AppleText style={styles.splitFocus}>{d.focus}</AppleText>
                </View>
              </View>
            ))}
      </View>

      <View style={styles.card}>
        <AppleText style={styles.cardTitle}>Calorie & Macro Targets</AppleText>
        <View style={styles.targetRow}>
          <View style={[styles.targetBox, { borderColor: Colors.primary }]}>
            <AppleText style={[styles.targetLabel, { color: Colors.primary }]}>Training Day</AppleText>
            <AppleText style={styles.targetCal}>{targetCal.toLocaleString()}</AppleText>
            <AppleText style={styles.targetUnit}>kcal</AppleText>
            <AppleText style={styles.targetMacro}>
              P {proteinG}g · C {carbsG}g · F {fatG}g
            </AppleText>
          </View>
          <View style={[styles.targetBox, { borderColor: Colors.textSecondary }]}>
            <AppleText style={[styles.targetLabel, { color: Colors.textSecondary }]}>Rest Day</AppleText>
            <AppleText style={styles.targetCal}>{restCal.toLocaleString()}</AppleText>
            <AppleText style={styles.targetUnit}>kcal</AppleText>
            <AppleText style={styles.targetMacro}>
              P {proteinG}g · C {restCarbsG}g · F {fatG}g
            </AppleText>
          </View>
        </View>
      </View>
    </View>
  );
};

const ProgressionTab = ({ mode }: { mode: string }) => (
  <View>
    <View style={styles.card}>
      <AppleText style={styles.cardTitle}>Double Progression Model ({mode.toUpperCase()})</AppleText>
      <AppleText style={[styles.note, { marginBottom: 12 }]}>
        Hit top of rep range across working sets for 2 consecutive sessions → increase weight next session.
      </AppleText>
      {[
        { wk: '1', weight: '60 kg', sets: '3 × 8', status: 'Start', color: Colors.textSecondary },
        { wk: '2', weight: '60 kg', sets: '3 × 9', status: '+1 rep', color: Colors.primary },
        { wk: '3', weight: '60 kg', sets: '3 × 10', status: 'Progress', color: Colors.primary },
        { wk: '4', weight: '60 kg', sets: '3 × 12', status: 'Top of range!', color: '#FF9500' },
        { wk: '5', weight: '62.5 kg', sets: '3 × 8', status: '↑ Weight, reset reps', color: Colors.success },
      ].map((row) => (
        <View key={row.wk} style={styles.tableRow}>
          <AppleText style={styles.tableWk}>Wk {row.wk}</AppleText>
          <AppleText style={styles.tableWeight}>{row.weight}</AppleText>
          <AppleText style={styles.tableSets}>{row.sets}</AppleText>
          <View style={[styles.statusChip, { backgroundColor: row.color + '18' }]}>
            <AppleText style={[styles.statusText, { color: row.color }]}>{row.status}</AppleText>
          </View>
        </View>
      ))}
    </View>

    <View style={styles.card}>
      <AppleText style={styles.cardTitle}>Equipment Increment Rules</AppleText>
      {[
        ['Barbell compounds', '+2.5 kg'],
        ['Dumbbell compounds', '+2.0 kg'],
        ['Dumbbell isolations', '+1.0 kg'],
        ['Machines & cables', '+2.5–5.0 kg'],
        ['Bodyweight', '+1 rep, then add external load'],
        ['Training mode ranges', 'Beg 5–8 · Hyp 8–12 · Adv 4–6'],
      ].map(([k, v]) => (
        <View key={k} style={styles.statRow}>
          <AppleText style={styles.statKey}>{k}</AppleText>
          <AppleText style={[styles.statVal, { fontSize: 13 }]}>{v}</AppleText>
        </View>
      ))}
    </View>
  </View>
);

const RoadmapTab = ({ tdee }: { tdee: number }) => {
  const roadmap = [
    { weeks: '1–2', title: 'Form Foundation', color: Colors.textSecondary, items: ['Learn movement patterns', 'Form over weight — no ego lifting', 'Track protein & calories consistently'] },
    { weeks: '3–5', title: 'First Progress Block', color: Colors.primary, items: ['Apply double progression consistently', 'Log every working set', 'Expect rapid neurological strength gains'] },
    { weeks: '6', title: 'Deload Week', color: '#FF9500', items: ['Reduce weights by 30–40%', 'Same movement quality, lower fatigue', `Eat near maintenance (~${tdee.toLocaleString()} kcal)`] },
    { weeks: '7–10', title: 'Second Training Block', color: Colors.primary, items: ['Push new working-weight PRs', 'Monitor 7-day weight trend', 'Continue double progression'] },
    { weeks: '11', title: 'Deload Week 2', color: '#FF9500', items: ['Same deload protocol', 'Review strength charts', 'Assess 7-day weight trend'] },
    { weeks: '12', title: 'Reassess & Recalibrate', color: Colors.success, items: ['Compare progress photos & measurements', 'Review 1RM trends', 'Adjust goal calories in Settings'] },
  ];

  return (
    <View style={styles.card}>
      <AppleText style={[styles.cardTitle, { marginBottom: 16 }]}>12-Week Training Blueprint</AppleText>
      {roadmap.map((phase, i) => (
        <View key={i} style={styles.roadmapRow}>
          <View style={[styles.roadmapLine, i === roadmap.length - 1 && { opacity: 0 }]} />
          <View style={[styles.roadmapDot, { backgroundColor: phase.color }]} />
          <View style={styles.roadmapContent}>
            <AppleText style={[styles.roadmapWeeks, { color: phase.color }]}>WEEK {phase.weeks}</AppleText>
            <AppleText style={styles.roadmapTitle}>{phase.title}</AppleText>
            {phase.items.map((item, j) => (
              <AppleText key={j} style={styles.roadmapItem}>· {item}</AppleText>
            ))}
          </View>
        </View>
      ))}
    </View>
  );
};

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

      <View style={[styles.card, { borderLeftWidth: 3, borderLeftColor: Colors.error }]}>
        <AppleText style={styles.cardTitle}>Overtraining Warning Signs</AppleText>
        {['Soreness lasting 4+ days', 'Strength consistently dropping', 'Poor sleep despite being tired', 'Low motivation across sessions'].map((s, i) => (
          <AppleText key={i} style={[styles.roadmapItem, { color: Colors.error }]}>⚠  {s}</AppleText>
        ))}
        <AppleText style={[styles.note, { marginTop: 10 }]}>3+ signs → Take a deload week. Eat at maintenance. Sleep 8+ hrs.</AppleText>
      </View>
    </View>
  );
};

// ─── Main Screen ─────────────────────────────────────────────────────────────

const RecompPlanScreen: React.FC<Props> = ({
  userGoals,
  weightLogs = {},
  routines = [],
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
        <AppleText style={styles.headerSub}>Live targets · progression model · blueprint</AppleText>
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
          <SplitTab userGoals={userGoals} latestWeight={latestWeight} routines={routines} />
        )}
        {activeSection === 'Progression' && (
          <ProgressionTab mode={userGoals?.progression_mode || 'hypertrophy'} />
        )}
        {activeSection === 'Roadmap' && <RoadmapTab tdee={userGoals?.tdee ?? 2500} />}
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
