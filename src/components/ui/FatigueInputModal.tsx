import React, { useState } from 'react';
import {
  Modal,
  View,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  Pressable,
  Platform,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import AppleText from './AppleText';
import AppleButton from './AppleButton';
import { Colors, Shadows } from '../../theme';
import { Moon, BatteryMedium, HeartPulse, X } from 'lucide-react-native';

interface Props {
  visible: boolean;
  onClose: () => void;
  onSubmit: (fatigue: number, sleep: number, symptomAlert?: boolean) => void;
  initialFatigue?: number;
  initialSleep?: number;
}

const SLEEP_OPTIONS = [4, 5, 6, 7, 8, 9];

export const FatigueInputModal: React.FC<Props> = ({
  visible,
  onClose,
  onSubmit,
  initialFatigue = 4,
  initialSleep = 7,
}) => {
  const [fatigue, setFatigue] = useState<number>(initialFatigue);
  const [sleep, setSleep] = useState<number>(initialSleep);
  const [symptomAlert, setSymptomAlert] = useState<boolean>(false);

  const getFatigueColor = (level: number) => {
    if (level <= 4) return '#34C759'; // green - fresh
    if (level <= 7) return '#FF9500'; // orange - moderate
    return '#FF3B30'; // red - high fatigue
  };

  const getContextTip = () => {
    if (fatigue >= 8 && sleep < 6) {
      return '⚠️ High fatigue + low sleep: Consider a lighter deload or technique day.';
    }
    if (fatigue >= 8) {
      return '⚡ Body feels heavily fatigued. Warm up thoroughly and listen to your joints.';
    }
    if (sleep >= 8 && fatigue <= 4) {
      return '🔥 Optimal recovery! You are primed to push progressive overload today.';
    }
    if (sleep < 6) {
      return '😴 Short sleep detected. Stay hydrated and prioritize steady pacing.';
    }
    return '💪 Ready to go! Stick to your prescribed working sets and focus on form.';
  };

  const handleFatigueSelect = (val: number) => {
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    }
    setFatigue(val);
  };

  const handleSleepSelect = (val: number) => {
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    }
    setSleep(val);
  };

  const handleSubmit = () => {
    if (Platform.OS !== 'web') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    }
    onSubmit(fatigue, sleep, symptomAlert);
  };

  return (
    <Modal
      visible={visible}
      transparent
      statusBarTranslucent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={[styles.card, { maxHeight: '88%' }]}>
          <ScrollView showsVerticalScrollIndicator={false} bounces={false}>
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.headerTitleRow}>
              <HeartPulse size={20} color={Colors.primary} />
              <AppleText style={styles.title}>Check-in & Recovery</AppleText>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
              <X size={20} color={Colors.textSecondary} />
            </TouchableOpacity>
          </View>

          <AppleText style={styles.subtitle}>
            Calibrate today's coaching insights and overload recommendations.
          </AppleText>

          {/* Fatigue Section */}
          <View style={styles.section}>
            <View style={styles.sectionTitleRow}>
              <BatteryMedium size={16} color={getFatigueColor(fatigue)} />
              <AppleText style={styles.sectionLabel}>
                Fatigue Level: <AppleText style={{ color: getFatigueColor(fatigue), fontWeight: '700' }}>{fatigue}/10</AppleText>
              </AppleText>
            </View>
            <View style={styles.circlesRow}>
              {Array.from({ length: 10 }, (_, i) => i + 1).map((val) => {
                const isSelected = val === fatigue;
                const dotColor = getFatigueColor(val);
                return (
                  <TouchableOpacity
                    key={val}
                    onPress={() => handleFatigueSelect(val)}
                    style={[
                      styles.circle,
                      isSelected && { backgroundColor: dotColor, borderColor: dotColor },
                    ]}
                    activeOpacity={0.7}
                  >
                    <AppleText
                      style={[
                        styles.circleText,
                        isSelected && styles.circleTextSelected,
                      ]}
                    >
                      {val}
                    </AppleText>
                  </TouchableOpacity>
                );
              })}
            </View>
            <View style={styles.fatigueLegend}>
              <AppleText style={styles.legendText}>1: Fresh</AppleText>
              <AppleText style={styles.legendText}>5: Moderate</AppleText>
              <AppleText style={styles.legendText}>10: Exhausted</AppleText>
            </View>
          </View>

          {/* Sleep Section */}
          <View style={styles.section}>
            <View style={styles.sectionTitleRow}>
              <Moon size={16} color={Colors.primary} />
              <AppleText style={styles.sectionLabel}>
                Sleep Last Night: <AppleText style={{ color: Colors.primary, fontWeight: '700' }}>{sleep} hours</AppleText>
              </AppleText>
            </View>
            <View style={styles.sleepRow}>
              {SLEEP_OPTIONS.map((hours) => {
                const isSelected = hours === sleep;
                return (
                  <TouchableOpacity
                    key={hours}
                    onPress={() => handleSleepSelect(hours)}
                    style={[
                      styles.sleepPill,
                      isSelected && styles.sleepPillSelected,
                    ]}
                    activeOpacity={0.7}
                  >
                    <AppleText
                      style={[
                        styles.sleepText,
                        isSelected && styles.sleepTextSelected,
                      ]}
                    >
                      {hours === 9 ? '9h+' : `${hours}h`}
                    </AppleText>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* Safety & Symptom Check */}
          <TouchableOpacity
            style={[styles.symptomRow, symptomAlert && styles.symptomRowActive]}
            onPress={() => setSymptomAlert((v) => !v)}
            activeOpacity={0.75}
          >
            <AppleText style={[styles.symptomLabel, symptomAlert && { color: Colors.error }]}>
              {symptomAlert
                ? '✓ Experiencing sharp pain, dizziness, chest discomfort, or injury'
                : 'Experiencing pain, dizziness, chest discomfort, or injury?'}
            </AppleText>
          </TouchableOpacity>

          {symptomAlert ? (
            <View style={styles.stopBanner}>
              <AppleText style={styles.stopTitle}>Stop-Training Safety Guidance</AppleText>
              <AppleText style={styles.stopText}>
                Do not push through sharp pain, dizziness, chest discomfort, or acute injury. Rest today and seek evaluation from a qualified healthcare professional if symptoms persist.
              </AppleText>
            </View>
          ) : (
            <View style={styles.tipCard}>
              <AppleText style={styles.tipText}>{getContextTip()}</AppleText>
            </View>
          )}

          {/* Action */}
          <AppleButton
            title={symptomAlert ? 'Rest / Close Safely' : 'Start Session'}
            onPress={symptomAlert ? onClose : handleSubmit}
            style={styles.submitBtn}
          />
          {symptomAlert ? (
            <TouchableOpacity onPress={handleSubmit} style={{ marginTop: 10, alignItems: 'center' }}>
              <AppleText style={{ fontSize: 12, color: Colors.textSecondary }}>
                Log light recovery note & open without overload
              </AppleText>
            </TouchableOpacity>
          ) : null}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

export default FatigueInputModal;

const styles = StyleSheet.create({ // @allow-raw-styles
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#FFF',
    borderRadius: 22,
    padding: 22,
    ...Shadows.lg,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  closeBtn: {
    padding: 4,
  },
  subtitle: {
    fontSize: 13,
    color: Colors.textSecondary,
    marginBottom: 20,
    lineHeight: 18,
  },
  section: {
    marginBottom: 20,
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 12,
  },
  sectionLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  circlesRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  circle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1.5,
    borderColor: '#E5E5EA',
    backgroundColor: '#F8F9FA',
    justifyContent: 'center',
    alignItems: 'center',
  },
  circleText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  circleTextSelected: {
    color: '#FFF',
  },
  fatigueLegend: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 8,
    paddingHorizontal: 2,
  },
  legendText: {
    fontSize: 11,
    color: '#AEAEB2',
  },
  sleepRow: {
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'space-between',
  },
  sleepPill: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: '#F2F2F7',
    alignItems: 'center',
  },
  sleepPillSelected: {
    backgroundColor: Colors.primary,
  },
  sleepText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  sleepTextSelected: {
    color: '#FFF',
  },
  tipCard: {
    backgroundColor: 'rgba(0,122,255,0.06)',
    borderRadius: 12,
    padding: 12,
    marginBottom: 20,
  },
  tipText: {
    fontSize: 13,
    lineHeight: 18,
    color: Colors.primary,
    fontWeight: '500',
  },
  submitBtn: {
    width: '100%',
  },
  symptomRow: {
    backgroundColor: '#F2F2F7',
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
  },
  symptomRowActive: {
    backgroundColor: 'rgba(255,59,48,0.1)',
    borderWidth: 1,
    borderColor: Colors.error,
  },
  symptomLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  stopBanner: {
    backgroundColor: 'rgba(255,59,48,0.1)',
    borderRadius: 12,
    padding: 12,
    marginBottom: 16,
    borderLeftWidth: 3,
    borderLeftColor: Colors.error,
  },
  stopTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.error,
    marginBottom: 4,
  },
  stopText: {
    fontSize: 12,
    color: Colors.textPrimary,
    lineHeight: 17,
  },
});
