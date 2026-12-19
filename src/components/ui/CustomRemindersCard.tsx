import React, { useEffect, useState } from 'react';
import {
  Linking,
  Modal,
  Platform,
  ScrollView,
  Switch,
  TextInput,
  TouchableOpacity,
  View,
  StyleSheet,
} from 'react-native';
import { Bell, BellRing, Plus, Trash2 } from 'lucide-react-native';
import AppleText from './AppleText';
import ManualTimePicker from './ManualTimePicker';
import { Colors, Shadows } from '../../theme';
import {
  CUSTOM_REMINDER_PRESETS,
  CustomReminder,
  describeCustomReminder,
  formatReminderTime12h,
  getReminderPermissionStatus,
  requestWorkoutReminderPermission,
  sendTestReminderNotification,
} from '../../utils/workoutReminders';
import { WEEKDAYS, WeekdayKey } from '../../utils/weeklySchedule';

interface Props {
  reminders: CustomReminder[];
  onAddReminder: (input: Omit<CustomReminder, 'id' | 'createdAt'>) => Promise<boolean | void> | boolean | void;
  onToggleReminder: (id: string, enabled: boolean) => Promise<boolean | void> | boolean | void;
  onDeleteReminder: (id: string) => void;
}

const CustomRemindersCard: React.FC<Props> = ({
  reminders = [],
  onAddReminder,
  onToggleReminder,
  onDeleteReminder,
}) => {
  const [showModal, setShowModal] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [hour, setHour] = useState(21);
  const [minute, setMinute] = useState(0);
  const [repeatType, setRepeatType] = useState<CustomReminder['repeatType']>('daily');
  const [selectedDays, setSelectedDays] = useState<WeekdayKey[]>(['monday', 'wednesday', 'friday']);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [permState, setPermState] = useState<{ granted: boolean; canAskAgain: boolean }>({
    granted: true,
    canAskAgain: true,
  });

  const refreshPermissionStatus = () => {
    if (Platform.OS === 'web') return;
    getReminderPermissionStatus()
      .then((res) => setPermState({ granted: res.granted, canAskAgain: res.canAskAgain }))
      .catch(() => {});
  };

  useEffect(() => {
    refreshPermissionStatus();
  }, [reminders.length]);

  const toggleDay = (day: WeekdayKey) => {
    setSelectedDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
  };

  const handleSaveNew = async () => {
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setErrorMsg('Enter what you want to be reminded about.');
      return;
    }
    if (repeatType === 'weekdays' && selectedDays.length === 0) {
      setErrorMsg('Select at least one weekday.');
      return;
    }
    setIsSaving(true);
    setErrorMsg('');
    try {
      const res = await onAddReminder({
        title: cleanTitle,
        body: body.trim() || undefined,
        hour,
        minute,
        repeatType,
        ...(repeatType === 'weekdays' ? { weekdays: selectedDays } : {}),
        enabled: true,
      });
      if (res === false) {
        setErrorMsg('Reminder saved locally, but notification permission is off in device settings.');
      }
      setShowModal(false);
      setTitle('');
      setBody('');
    } catch {
      setErrorMsg('Could not save reminder. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleQuickPreset = async (preset: (typeof CUSTOM_REMINDER_PRESETS)[number]) => {
    setErrorMsg('');
    const res = await onAddReminder({
      title: preset.title,
      body: preset.body,
      hour: preset.hour,
      minute: preset.minute,
      repeatType: preset.repeatType,
      enabled: true,
    });
    if (res === false && Platform.OS !== 'web') {
      setErrorMsg('Saved locally — allow notifications in phone settings so alerts fire on time.');
    }
  };

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <AppleText style={styles.cardTitle}>Custom reminders</AppleText>
          <AppleText style={styles.note}>
            Set daily, weekday, or one-time notifications — or use Voice (“Remind me to take creatine at 9 pm”).
          </AppleText>
        </View>
        <View style={styles.headerActions}>
          {Platform.OS !== 'web' ? (
            <TouchableOpacity
              onPress={async () => {
                setErrorMsg('');
                setStatusMsg('');
                const res = await sendTestReminderNotification();
                refreshPermissionStatus();
                if (res.ok) {
                  setStatusMsg('Test notification scheduled — check your phone banner in 3 seconds.');
                } else {
                  setErrorMsg(res.error || 'Could not send test notification.');
                }
              }}
              style={styles.testBtn}
              activeOpacity={0.8}
            >
              <BellRing size={13} color={Colors.primary} />
              <AppleText style={styles.testBtnTxt}>Test</AppleText>
            </TouchableOpacity>
          ) : null}
          <TouchableOpacity
            onPress={() => {
              setErrorMsg('');
              setStatusMsg('');
              setShowModal(true);
            }}
            style={styles.addBtn}
            activeOpacity={0.8}
          >
            <Plus size={14} color="#FFF" />
            <AppleText style={styles.addBtnTxt}>Add</AppleText>
          </TouchableOpacity>
        </View>
      </View>

      {Platform.OS !== 'web' && !permState.granted ? (
        <View style={styles.permBanner}>
          <View style={{ flex: 1 }}>
            <AppleText style={styles.permBannerTitle}>Notifications are turned off</AppleText>
            <AppleText style={styles.permBannerSub}>
              Allow notifications so reminders ring and appear on your phone.
            </AppleText>
          </View>
          <TouchableOpacity
            style={styles.permBannerBtn}
            onPress={async () => {
              const ok = await requestWorkoutReminderPermission();
              refreshPermissionStatus();
              if (!ok) {
                Linking.openSettings().catch(() => {});
              }
            }}
            activeOpacity={0.8}
          >
            <AppleText style={styles.permBannerBtnTxt}>
              {permState.canAskAgain ? 'Allow' : 'Settings'}
            </AppleText>
          </TouchableOpacity>
        </View>
      ) : null}

      {/* Quick Presets */}
      <View style={styles.presetWrap}>
        {CUSTOM_REMINDER_PRESETS.filter(
          (p) => !reminders.some((r) => r.title.toLowerCase() === p.title.toLowerCase())
        )
          .slice(0, 4)
          .map((preset) => (
            <TouchableOpacity
              key={preset.title}
              style={styles.presetPill}
              onPress={() => void handleQuickPreset(preset)}
              activeOpacity={0.75}
            >
              <AppleText style={styles.presetTxt}>
                + {preset.title} ({formatReminderTime12h(preset.hour, preset.minute)})
              </AppleText>
            </TouchableOpacity>
          ))}
      </View>

      {reminders.length === 0 ? (
        <AppleText style={styles.emptyTxt}>
          No custom reminders yet. Tap Add or a quick preset above.
        </AppleText>
      ) : (
        <View style={{ marginTop: 10, gap: 8 }}>
          {reminders.map((r) => (
            <View key={r.id} style={styles.itemRow}>
              <View style={styles.itemIcon}>
                <Bell size={15} color={r.enabled ? Colors.primary : Colors.textSecondary} />
              </View>
              <View style={{ flex: 1 }}>
                <AppleText style={styles.itemTitle} numberOfLines={1}>
                  {r.title}
                </AppleText>
                <AppleText style={styles.itemSub}>
                  {describeCustomReminder(r)}
                </AppleText>
              </View>
              <Switch
                accessibilityLabel={`Toggle reminder ${r.title}`}
                value={r.enabled}
                onValueChange={(val) => void onToggleReminder(r.id, val)}
                trackColor={{ false: Colors.border, true: Colors.primary + '88' }}
                thumbColor={r.enabled ? Colors.primary : '#F4F4F5'}
              />
              <TouchableOpacity
                onPress={() => onDeleteReminder(r.id)}
                style={styles.delBtn}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                accessibilityLabel={`Delete reminder ${r.title}`}
              >
                <Trash2 size={16} color="#FF3B30" />
              </TouchableOpacity>
            </View>
          ))}
        </View>
      )}

      {Platform.OS === 'web' && reminders.length > 0 ? (
        <AppleText style={styles.webNote}>
          Saved to your profile — scheduled device notifications trigger on the Android/iOS app.
        </AppleText>
      ) : null}
      {statusMsg ? <AppleText style={styles.statusTxt}>{statusMsg}</AppleText> : null}
      {errorMsg ? <AppleText style={styles.errorTxt}>{errorMsg}</AppleText> : null}

      {/* Create Custom Reminder Modal */}
      <Modal
        visible={showModal}
        transparent
        statusBarTranslucent
        animationType="fade"
        onRequestClose={() => setShowModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <ScrollView
              showsVerticalScrollIndicator={false}
              bounces={false}
              keyboardShouldPersistTaps="handled"
            >
            <AppleText style={styles.modalTitle}>New Custom Notification</AppleText>

            <AppleText style={styles.inputLabel}>REMIND ME TO</AppleText>
            <TextInput
              style={styles.input}
              placeholder="e.g. Take Creatine, Drink 500ml Water..."
              placeholderTextColor="#AEAEB2"
              value={title}
              onChangeText={setTitle}
            />

            <AppleText style={styles.inputLabel}>NOTE (OPTIONAL)</AppleText>
            <TextInput
              style={styles.input}
              placeholder="Short note shown in notification"
              placeholderTextColor="#AEAEB2"
              value={body}
              onChangeText={setBody}
            />

            <AppleText style={styles.inputLabel}>TIME</AppleText>
            <ManualTimePicker
              hour={hour}
              minute={minute}
              onChange={({ hour: nextHour, minute: nextMinute }) => {
                setHour(nextHour);
                setMinute(nextMinute);
              }}
            />

            <AppleText style={styles.inputLabel}>REPEAT</AppleText>
            <View style={styles.repeatRow}>
              {(['daily', 'weekdays', 'once'] as const).map((rt) => {
                const active = repeatType === rt;
                return (
                  <TouchableOpacity
                    key={rt}
                    onPress={() => setRepeatType(rt)}
                    style={[styles.repeatPill, active && styles.repeatPillActive]}
                  >
                    <AppleText style={[styles.repeatTxt, active && styles.repeatTxtActive]}>
                      {rt === 'daily' ? 'Every Day' : rt === 'weekdays' ? 'Custom Days' : 'Once'}
                    </AppleText>
                  </TouchableOpacity>
                );
              })}
            </View>

            {repeatType === 'weekdays' && (
              <View style={styles.daysRow}>
                {WEEKDAYS.map((d) => {
                  const sel = selectedDays.includes(d.key);
                  return (
                    <TouchableOpacity
                      key={d.key}
                      onPress={() => toggleDay(d.key)}
                      style={[styles.dayPill, sel && styles.dayPillActive]}
                    >
                      <AppleText style={[styles.dayTxt, sel && styles.dayTxtActive]}>
                        {d.label.slice(0, 3)}
                      </AppleText>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}

            {errorMsg ? <AppleText style={styles.errorTxt}>{errorMsg}</AppleText> : null}

            <View style={styles.modalActions}>
              <TouchableOpacity onPress={() => setShowModal(false)} style={styles.cancelBtn}>
                <AppleText style={styles.cancelTxt}>Cancel</AppleText>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleSaveNew}
                disabled={isSaving}
                style={[styles.saveBtn, isSaving && { opacity: 0.6 }]}
              >
                <AppleText style={styles.saveTxt}>{isSaving ? 'Saving…' : 'Save Reminder'}</AppleText>
              </TouchableOpacity>
            </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
};

export default CustomRemindersCard;

const styles = StyleSheet.create({ // @allow-raw-styles
  card: {
    backgroundColor: '#FFF',
    borderRadius: 18,
    padding: 16,
    marginBottom: 14,
    ...Shadows.sm,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginBottom: 3,
  },
  note: {
    fontSize: 12,
    lineHeight: 17,
    color: Colors.textSecondary,
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.primary,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  testBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
  },
  testBtnTxt: {
    color: Colors.primary,
    fontSize: 12,
    fontWeight: '700',
  },
  permBanner: {
    marginTop: 10,
    padding: 10,
    borderRadius: 12,
    backgroundColor: '#FFF7ED',
    borderWidth: 1,
    borderColor: '#FED7AA',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  permBannerTitle: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#9A3412',
  },
  permBannerSub: {
    fontSize: 11.5,
    color: '#B45309',
    marginTop: 1,
  },
  permBannerBtn: {
    backgroundColor: '#EA580C',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
  },
  permBannerBtnTxt: {
    color: '#FFF',
    fontSize: 12,
    fontWeight: '700',
  },
  statusTxt: {
    marginTop: 8,
    fontSize: 12,
    color: '#248A3D',
    fontWeight: '600',
  },
  addBtnTxt: {
    color: '#FFF',
    fontSize: 12,
    fontWeight: '700',
  },
  presetWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 10,
  },
  presetPill: {
    backgroundColor: 'rgba(0,122,255,0.08)',
    borderRadius: 10,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  presetTxt: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.primary,
  },
  emptyTxt: {
    marginTop: 10,
    fontSize: 12,
    color: Colors.textSecondary,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#F7F8FA',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  itemIcon: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: 'rgba(0,122,255,0.10)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  itemSub: {
    fontSize: 11.5,
    color: Colors.textSecondary,
    marginTop: 1,
  },
  delBtn: {
    padding: 4,
  },
  webNote: {
    marginTop: 8,
    fontSize: 11,
    color: Colors.textSecondary,
  },
  errorTxt: {
    marginTop: 8,
    fontSize: 12,
    color: '#D93025',
    fontWeight: '600',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalCard: {
    width: '100%',
    maxWidth: 400,
    maxHeight: '88%',
    backgroundColor: '#FFF',
    borderRadius: 20,
    padding: 18,
    ...Shadows.lg,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.textPrimary,
    marginBottom: 12,
  },
  inputLabel: {
    fontSize: 10.5,
    fontWeight: '800',
    color: Colors.textSecondary,
    letterSpacing: 0.6,
    marginTop: 8,
    marginBottom: 5,
  },
  input: {
    backgroundColor: '#F2F2F7',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: Colors.textPrimary,
  },
  repeatRow: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 6,
  },
  repeatPill: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#F2F2F7',
  },
  repeatPillActive: {
    backgroundColor: Colors.primary,
  },
  repeatTxt: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  repeatTxtActive: {
    color: '#FFF',
  },
  daysRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 4,
  },
  dayPill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#F2F2F7',
  },
  dayPillActive: {
    backgroundColor: Colors.primary,
  },
  dayTxt: {
    fontSize: 11.5,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  dayTxtActive: {
    color: '#FFF',
  },
  modalActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: '#F2F2F7',
    alignItems: 'center',
  },
  cancelTxt: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  saveBtn: {
    flex: 1.3,
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: Colors.primary,
    alignItems: 'center',
  },
  saveTxt: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFF',
  },
});
