import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Modal,
  Platform,
  TextInput,
  TouchableOpacity,
  View,
  StyleSheet,
  ScrollView,
} from 'react-native';
import { Mic, MicOff, Volume2, VolumeX, X, Send, Sparkles, RotateCcw } from 'lucide-react-native';
import AppleText from './AppleText';
import { Colors, Shadows } from '../../theme';
import {
  containsWakePhrase,
  parseVoiceCommand,
  ParsedVoiceIntent,
  VOICE_COMMAND_EXAMPLES,
} from '../../utils/voiceCommands';
import {
  getVoiceCapabilities,
  speakVoiceFeedback,
  stopVoiceFeedback,
  useFreeVoiceListener,
} from '../../utils/voiceSpeech';
import { FoodItem } from '../../utils/nutritionCalculator';

export interface VoiceExecutionResult {
  ok: boolean;
  message: string;
  undoLabel?: string;
  onUndo?: () => void;
}

interface Props {
  visible: boolean;
  onOpen: () => void;
  onClose: () => void;
  customFoods?: FoodItem[];
  bottomOffset?: number;
  showFloatingButton?: boolean;
  onExecuteIntent: (intent: ParsedVoiceIntent) => Promise<VoiceExecutionResult> | VoiceExecutionResult;
}

const VoiceAssistantOverlay: React.FC<Props> = ({
  visible,
  onOpen,
  onClose,
  customFoods = [],
  bottomOffset = 82,
  showFloatingButton = true,
  onExecuteIntent,
}) => {
  const [typedInput, setTypedInput] = useState('');
  const [spokenReplies, setSpokenReplies] = useState(true);
  const [handsFreeWakeMode, setHandsFreeWakeMode] = useState(false);
  const [showExamples, setShowExamples] = useState(false);
  const [lastResult, setLastResult] = useState<VoiceExecutionResult | null>(null);
  const [lastHeard, setLastHeard] = useState('');
  const capabilities = useMemo(() => getVoiceCapabilities(), []);
  const handsFreeRef = useRef(handsFreeWakeMode);
  handsFreeRef.current = handsFreeWakeMode;
  const visibleRef = useRef(visible);
  visibleRef.current = visible;

  const runCommandText = useCallback(
    async (raw: string, fromHandsFreeLoop = false) => {
      const clean = raw.trim();
      if (!clean) return;
      setLastHeard(clean);

      if (fromHandsFreeLoop && handsFreeRef.current && !containsWakePhrase(clean)) {
        // In wake-word hands-free loop, ignore ambient speech unless user said "Coach..." / "Execution..."
        setLastResult({
          ok: false,
          message: `Heard "${clean}". Say "Hey Coach ..." first in Wake Mode, or turn Wake Mode off for direct commands.`,
        });
        return;
      }

      const intent = parseVoiceCommand(clean, { customFoods });
      const res = await onExecuteIntent(intent);
      setLastResult(res);
      if (spokenReplies && res.message) {
        speakVoiceFeedback(res.message);
      }
    },
    [customFoods, onExecuteIntent, spokenReplies]
  );

  const {
    isListening,
    partialText,
    errorMsg,
    startListening,
    stopListening,
  } = useFreeVoiceListener({
    onFinalTranscript: (transcript) => {
      void runCommandText(transcript, true);
    },
  });

  // Automatically restart mic smoothly only while Hands-Free Wake Mode is active AND sheet is visible
  useEffect(() => {
    if (!visible || !handsFreeWakeMode || isListening || !capabilities.canListen) return;
    const t = setTimeout(() => {
      if (visibleRef.current && handsFreeRef.current) {
        void startListening();
      }
    }, 600);
    return () => clearTimeout(t);
  }, [visible, handsFreeWakeMode, isListening, capabilities.canListen, startListening]);

  // Ensure mic & TTS stop when sheet closes
  useEffect(() => {
    if (!visible) {
      stopListening();
      stopVoiceFeedback();
      setHandsFreeWakeMode(false);
    }
  }, [visible, stopListening]);

  const handleToggleMic = () => {
    if (isListening) {
      stopListening();
    } else {
      void startListening();
    }
  };

  return (
    <>
      {/* Floating Mic FAB */}
      {!visible && showFloatingButton && (
        <TouchableOpacity
          onPress={() => {
            onOpen();
            if (capabilities.canListen && Platform.OS !== 'web') {
              void startListening();
            }
          }}
          style={[styles.fab, { bottom: bottomOffset }]}
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityLabel="Open Voice Assistant"
        >
          <Mic size={21} color="#FFF" />
        </TouchableOpacity>
      )}

      {/* Voice Sheet Modal */}
      <Modal
        visible={visible}
        transparent
        animationType="slide"
        onRequestClose={onClose}
      >
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            {/* Top Bar */}
            <View style={styles.headerRow}>
              <View style={styles.titleWrap}>
                <Sparkles size={16} color={Colors.primary} />
                <AppleText style={styles.title}>Voice Coach & Commands</AppleText>
              </View>
              <View style={styles.headerActions}>
                <TouchableOpacity
                  onPress={() => setSpokenReplies((v) => !v)}
                  style={styles.iconBtn}
                  accessibilityLabel="Toggle spoken reply"
                >
                  {spokenReplies ? (
                    <Volume2 size={18} color={Colors.primary} />
                  ) : (
                    <VolumeX size={18} color={Colors.textSecondary} />
                  )}
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={onClose}
                  style={styles.iconBtn}
                  accessibilityLabel="Close voice assistant"
                >
                  <X size={20} color={Colors.textPrimary} />
                </TouchableOpacity>
              </View>
            </View>

            <AppleText style={styles.engineNote}>
              {capabilities.engineLabel} · Zero API cost · Offline parser
            </AppleText>

            <ScrollView style={{ maxHeight: 420 }} showsVerticalScrollIndicator={false}>
              {/* Mic Trigger + Hands-free toggle */}
              <View style={styles.micCard}>
                <TouchableOpacity
                  onPress={handleToggleMic}
                  style={[styles.micCircle, isListening && styles.micCircleActive]}
                  activeOpacity={0.8}
                >
                  {isListening ? <MicOff size={26} color="#FFF" /> : <Mic size={26} color="#FFF" />}
                </TouchableOpacity>
                <AppleText style={styles.micStatus}>
                  {isListening
                    ? partialText
                      ? `"${partialText}"`
                      : handsFreeWakeMode
                      ? 'Listening for "Hey Coach ..."'
                      : 'Listening… speak your command'
                    : capabilities.canListen
                    ? 'Tap Mic to speak, or type a command below'
                    : 'Speech mic unavailable in this browser — type a command below'}
                </AppleText>

                {capabilities.canListen && (
                  <TouchableOpacity
                    onPress={() => setHandsFreeWakeMode((v) => !v)}
                    style={[styles.wakePill, handsFreeWakeMode && styles.wakePillActive]}
                  >
                    <AppleText style={[styles.wakeTxt, handsFreeWakeMode && styles.wakeTxtActive]}>
                      {handsFreeWakeMode
                        ? 'Hands-Free Wake ("Hey Coach") ON'
                        : 'Enable Hands-Free Wake ("Hey Coach") while open'}
                    </AppleText>
                  </TouchableOpacity>
                )}

                {errorMsg ? <AppleText style={styles.errTxt}>{errorMsg}</AppleText> : null}
              </View>

              {/* Result / Undo Feedback */}
              {lastResult && (
                <View style={[styles.resultBox, !lastResult.ok && styles.resultBoxWarn]}>
                  {lastHeard ? (
                    <AppleText style={styles.heardLabel}>Heard: “{lastHeard}”</AppleText>
                  ) : null}
                  <AppleText style={styles.resultTxt}>{lastResult.message}</AppleText>
                  {lastResult.onUndo && (
                    <TouchableOpacity
                      onPress={() => {
                        lastResult.onUndo?.();
                        setLastResult({ ok: true, message: 'Action undone.' });
                      }}
                      style={styles.undoBtn}
                    >
                      <RotateCcw size={13} color={Colors.primary} />
                      <AppleText style={styles.undoTxt}>
                        {lastResult.undoLabel || 'Undo'}
                      </AppleText>
                    </TouchableOpacity>
                  )}
                </View>
              )}

              {/* Type Fallback / Quick Command Input */}
              <View style={styles.inputRow}>
                <TextInput
                  style={styles.textInput}
                  placeholder='e.g. "Add 3 eggs" or "Remind me at 9 pm to take creatine"'
                  placeholderTextColor="#AEAEB2"
                  value={typedInput}
                  onChangeText={setTypedInput}
                  returnKeyType="send"
                  onSubmitEditing={() => {
                    void runCommandText(typedInput, false);
                    setTypedInput('');
                  }}
                />
                <TouchableOpacity
                  onPress={() => {
                    void runCommandText(typedInput, false);
                    setTypedInput('');
                  }}
                  style={styles.sendBtn}
                >
                  <Send size={16} color="#FFF" />
                </TouchableOpacity>
              </View>

              {/* Collapsible Command Examples */}
              <TouchableOpacity
                onPress={() => setShowExamples((v) => !v)}
                style={styles.examplesToggle}
              >
                <AppleText style={styles.examplesToggleTxt}>
                  {showExamples ? 'Hide voice examples ▴' : 'What can I say? ▾'}
                </AppleText>
              </TouchableOpacity>

              {showExamples && (
                <View style={styles.examplesWrap}>
                  {VOICE_COMMAND_EXAMPLES.map((ex) => (
                    <TouchableOpacity
                      key={ex.example}
                      style={styles.examplePill}
                      onPress={() => void runCommandText(ex.example, false)}
                    >
                      <AppleText style={styles.exampleTag}>{ex.label}</AppleText>
                      <AppleText style={styles.exampleCmd}>“{ex.example}”</AppleText>
                    </TouchableOpacity>
                  ))}
                  <AppleText style={styles.wakeNote}>
                    Note: Android/iOS do not allow free background mic listening when closed; use “Hey Google, open Execution” to launch the app hands-free, or keep this sheet open in Hands-Free Wake Mode between gym sets.
                  </AppleText>
                </View>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
};

export default VoiceAssistantOverlay;

const styles = StyleSheet.create({ // @allow-raw-styles
  fab: {
    position: 'absolute',
    right: 16,
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: Colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 40,
    ...Shadows.md,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#FFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 18,
    paddingBottom: 28,
    ...Shadows.lg,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  titleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    fontSize: 17,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconBtn: {
    padding: 6,
  },
  engineNote: {
    fontSize: 11.5,
    color: Colors.textSecondary,
    marginTop: 2,
    marginBottom: 12,
  },
  micCard: {
    alignItems: 'center',
    backgroundColor: '#F5F7FC',
    borderRadius: 18,
    padding: 16,
    marginBottom: 12,
  },
  micCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: Colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 10,
  },
  micCircleActive: {
    backgroundColor: '#FF3B30',
  },
  micStatus: {
    fontSize: 13.5,
    fontWeight: '600',
    color: Colors.textPrimary,
    textAlign: 'center',
  },
  wakePill: {
    marginTop: 10,
    backgroundColor: '#E9ECF5',
    borderRadius: 12,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  wakePillActive: {
    backgroundColor: 'rgba(52,199,89,0.16)',
  },
  wakeTxt: {
    fontSize: 11.5,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  wakeTxtActive: {
    color: '#1F7A38',
  },
  errTxt: {
    marginTop: 8,
    fontSize: 11.5,
    color: '#CC7700',
    textAlign: 'center',
  },
  resultBox: {
    backgroundColor: 'rgba(52,199,89,0.10)',
    borderRadius: 14,
    padding: 12,
    marginBottom: 12,
  },
  resultBoxWarn: {
    backgroundColor: 'rgba(255,149,0,0.12)',
  },
  heardLabel: {
    fontSize: 11,
    color: Colors.textSecondary,
    marginBottom: 2,
  },
  resultTxt: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  undoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    marginTop: 6,
    backgroundColor: '#FFF',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  undoTxt: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.primary,
  },
  inputRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
  },
  textInput: {
    flex: 1,
    backgroundColor: '#F2F2F7',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13.5,
    color: Colors.textPrimary,
  },
  sendBtn: {
    width: 44,
    borderRadius: 12,
    backgroundColor: Colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  examplesToggle: {
    paddingVertical: 4,
    alignSelf: 'flex-start',
  },
  examplesToggleTxt: {
    fontSize: 12.5,
    fontWeight: '700',
    color: Colors.primary,
  },
  examplesWrap: {
    marginTop: 8,
    gap: 6,
  },
  examplePill: {
    backgroundColor: '#F7F8FA',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  exampleTag: {
    fontSize: 10.5,
    fontWeight: '800',
    color: Colors.primary,
  },
  exampleCmd: {
    fontSize: 12.5,
    color: Colors.textPrimary,
    marginTop: 1,
  },
  wakeNote: {
    marginTop: 4,
    fontSize: 11,
    lineHeight: 15,
    color: Colors.textSecondary,
  },
});
