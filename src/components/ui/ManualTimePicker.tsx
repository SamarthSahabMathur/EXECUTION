import React, { useEffect, useState } from 'react';
import {
  StyleSheet,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Clock } from 'lucide-react-native';
import AppleText from './AppleText';
import { Colors } from '../../theme';
import {
  formatReminderTime12h,
  from12HourParts,
  Meridiem,
  parseManualHourInput,
  shiftTimeMinutes,
  to12HourParts,
} from '../../utils/customReminderHelpers';

interface ManualTimePickerProps {
  hour: number;
  minute: number;
  onChange: (next: { hour: number; minute: number }) => void;
}

const QUICK_TIMES: Array<{ label: string; hour: number; minute: number }> = [
  { label: '7:00 AM', hour: 7, minute: 0 },
  { label: '9:00 AM', hour: 9, minute: 0 },
  { label: '1:00 PM', hour: 13, minute: 0 },
  { label: '6:00 PM', hour: 18, minute: 0 },
  { label: '9:00 PM', hour: 21, minute: 0 },
  { label: '10:30 PM', hour: 22, minute: 30 },
];

/**
 * Manual time selector supporting direct HH:MM typing (12h or 24h), AM/PM toggle,
 * 1-minute / 5-minute / 1-hour steppers, and quick time presets.
 */
const ManualTimePicker: React.FC<ManualTimePickerProps> = ({
  hour,
  minute,
  onChange,
}) => {
  const parts = to12HourParts(hour, minute);
  const [hourText, setHourText] = useState(String(parts.hour12).padStart(2, '0'));
  const [minuteText, setMinuteText] = useState(String(parts.minute).padStart(2, '0'));
  const [hourFocused, setHourFocused] = useState(false);
  const [minuteFocused, setMinuteFocused] = useState(false);

  useEffect(() => {
    const next = to12HourParts(hour, minute);
    if (!hourFocused) {
      setHourText(String(next.hour12).padStart(2, '0'));
    }
    if (!minuteFocused) {
      setMinuteText(String(next.minute).padStart(2, '0'));
    }
  }, [hour, minute, hourFocused, minuteFocused]);

  const handleHourChange = (raw: string) => {
    const digits = raw.replace(/\D/g, '').slice(0, 2);
    setHourText(digits);
    const parsed = parseManualHourInput(digits, parts.period);
    if (parsed) {
      onChange({ hour: parsed.hour24, minute: parts.minute });
    }
  };

  const handleHourBlur = () => {
    setHourFocused(false);
    const parsed = parseManualHourInput(hourText, parts.period);
    if (parsed) {
      onChange({ hour: parsed.hour24, minute: parts.minute });
      setHourText(String(parsed.hour12).padStart(2, '0'));
    } else {
      setHourText(String(parts.hour12).padStart(2, '0'));
    }
  };

  const handleMinuteChange = (raw: string) => {
    const digits = raw.replace(/\D/g, '').slice(0, 2);
    setMinuteText(digits);
    if (!digits) return;
    const m = parseInt(digits, 10);
    if (Number.isFinite(m) && m >= 0 && m <= 59) {
      onChange({ hour, minute: m });
    }
  };

  const handleMinuteBlur = () => {
    setMinuteFocused(false);
    const digits = minuteText.replace(/\D/g, '');
    const m = parseInt(digits, 10);
    if (Number.isFinite(m) && m >= 0 && m <= 59) {
      onChange({ hour, minute: m });
      setMinuteText(String(m).padStart(2, '0'));
    } else {
      setMinuteText(String(parts.minute).padStart(2, '0'));
    }
  };

  const setMeridiem = (nextPeriod: Meridiem) => {
    if (nextPeriod === parts.period) return;
    onChange(from12HourParts(parts.hour12, parts.minute, nextPeriod));
  };

  const adjust = (deltaMin: number) => {
    onChange(shiftTimeMinutes(hour, minute, deltaMin));
  };

  return (
    <View style={styles.container}>
      <View style={styles.previewRow}>
        <Clock size={14} color={Colors.primary} />
        <AppleText style={styles.previewTxt}>
          {formatReminderTime12h(hour, minute)}
        </AppleText>
        <AppleText style={styles.hintTxt}>Tap boxes to type any time</AppleText>
      </View>

      {/* Manual HH : MM + AM/PM row */}
      <View style={styles.manualRow}>
        <View style={styles.digitGroup}>
          <TextInput
            style={[styles.digitBox, hourFocused && styles.digitBoxFocused]}
            value={hourText}
            onChangeText={handleHourChange}
            onFocus={() => setHourFocused(true)}
            onBlur={handleHourBlur}
            keyboardType="number-pad"
            maxLength={2}
            selectTextOnFocus
            accessibilityLabel="Hour"
          />
          <AppleText style={styles.boxSubLabel}>HR</AppleText>
        </View>

        <AppleText style={styles.colon}>:</AppleText>

        <View style={styles.digitGroup}>
          <TextInput
            style={[styles.digitBox, minuteFocused && styles.digitBoxFocused]}
            value={minuteText}
            onChangeText={handleMinuteChange}
            onFocus={() => setMinuteFocused(true)}
            onBlur={handleMinuteBlur}
            keyboardType="number-pad"
            maxLength={2}
            selectTextOnFocus
            accessibilityLabel="Minute"
          />
          <AppleText style={styles.boxSubLabel}>MIN</AppleText>
        </View>

        <View style={styles.meridiemCol}>
          {(['AM', 'PM'] as const).map((p) => {
            const active = parts.period === p;
            return (
              <TouchableOpacity
                key={p}
                onPress={() => setMeridiem(p)}
                style={[styles.meridiemBtn, active && styles.meridiemBtnActive]}
                activeOpacity={0.75}
                accessibilityRole="button"
                accessibilityLabel={p}
              >
                <AppleText style={[styles.meridiemTxt, active && styles.meridiemTxtActive]}>
                  {p}
                </AppleText>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* Fine-tune steppers (including exact 1-minute steps) */}
      <View style={styles.stepGrid}>
        {[
          { label: '−1 hr', delta: -60 },
          { label: '+1 hr', delta: 60 },
          { label: '−5m', delta: -5 },
          { label: '+5m', delta: 5 },
          { label: '−1m', delta: -1 },
          { label: '+1m', delta: 1 },
        ].map((item) => (
          <TouchableOpacity
            key={item.label}
            onPress={() => adjust(item.delta)}
            style={styles.stepBtn}
            activeOpacity={0.75}
          >
            <AppleText style={styles.stepTxt}>{item.label}</AppleText>
          </TouchableOpacity>
        ))}
      </View>

      {/* Quick one-tap presets */}
      <View style={styles.quickRow}>
        {QUICK_TIMES.map((qt) => {
          const isSelected = hour === qt.hour && minute === qt.minute;
          return (
            <TouchableOpacity
              key={qt.label}
              onPress={() => onChange({ hour: qt.hour, minute: qt.minute })}
              style={[styles.quickChip, isSelected && styles.quickChipActive]}
              activeOpacity={0.75}
            >
              <AppleText style={[styles.quickTxt, isSelected && styles.quickTxtActive]}>
                {qt.label}
              </AppleText>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
};

export default ManualTimePicker;

const styles = StyleSheet.create({ // @allow-raw-styles
  container: {
    marginTop: 8,
  },
  previewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 10,
  },
  previewTxt: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.primary,
  },
  hintTxt: {
    marginLeft: 'auto',
    fontSize: 11,
    color: Colors.textSecondary,
    fontWeight: '500',
  },
  manualRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 10,
  },
  digitGroup: {
    alignItems: 'center',
  },
  digitBox: {
    width: 72,
    height: 60,
    borderRadius: 14,
    backgroundColor: '#F2F2F7',
    borderWidth: 1.5,
    borderColor: '#E5E5EA',
    textAlign: 'center',
    fontSize: 28,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  digitBoxFocused: {
    backgroundColor: '#EFF6FF',
    borderColor: Colors.primary,
  },
  boxSubLabel: {
    marginTop: 4,
    fontSize: 10,
    fontWeight: '700',
    color: Colors.textSecondary,
    letterSpacing: 0.6,
  },
  colon: {
    fontSize: 28,
    fontWeight: '800',
    color: Colors.textPrimary,
    marginBottom: 16,
  },
  meridiemCol: {
    gap: 6,
    marginLeft: 6,
    marginBottom: 16,
  },
  meridiemBtn: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 9,
    backgroundColor: '#F2F2F7',
    borderWidth: 1,
    borderColor: '#E5E5EA',
    alignItems: 'center',
  },
  meridiemBtnActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  meridiemTxt: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  meridiemTxtActive: {
    color: '#FFF',
  },
  stepGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 8,
  },
  stepBtn: {
    flexGrow: 1,
    minWidth: '14%',
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#F2F2F7',
    alignItems: 'center',
  },
  stepTxt: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  quickRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  quickChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#DCEBFF',
  },
  quickChipActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  quickTxt: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.primary,
  },
  quickTxtActive: {
    color: '#FFF',
  },
});
