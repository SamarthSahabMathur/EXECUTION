import React, { useEffect, useRef, useState } from "react";
import {
  View,
  StyleSheet,
  TextInput,
  Pressable,
  Keyboard,
  Platform,
  KeyboardAvoidingView,
} from "react-native";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  runOnJS,
} from "react-native-reanimated";
import { GestureDetector, Gesture } from "react-native-gesture-handler";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import AppleText from "./AppleText";
import AppleButton from "./AppleButton";
import { Colors, Radius, Spacing, animateTo } from "../../theme";
import * as Haptics from "expo-haptics";
import { BlurView } from 'expo-blur';

const SHEET_HEIGHT = 420;

interface Props {
  visible: boolean;
  title?: string;
  initialValue?: number | string;
  onClose: () => void;
  onSubmit: (v: number | string) => void;
  presets?: number[];
  suffix?: string;
  min?: number;
  max?: number;
  isNumeric?: boolean;
}

const QuickInputModal: React.FC<Props> = ({
  visible,
  title = "Set value",
  initialValue = 60,
  onClose,
  onSubmit,
  presets = [],
  suffix = "",
  min = 0,
  max = 10000,
  isNumeric = true,
}) => {
  const insets = useSafeAreaInsets();
  const [text, setText] = useState(String(initialValue));
  const inputRef = useRef<TextInput>(null);

  const translateY = useSharedValue(SHEET_HEIGHT);

  useEffect(() => {
    if (visible) {
      setText(String(initialValue));
      translateY.value = animateTo(0, 'spring');

      // Avoid focusing during orientation shift
      setTimeout(() => {
          if (visible) inputRef.current?.focus();
      }, 300);
    } else {
      translateY.value = withTiming(SHEET_HEIGHT);
    }
  }, [visible, initialValue]);

  const close = () => {
    translateY.value = withTiming(SHEET_HEIGHT, {}, () => {
      runOnJS(onClose)();
    });
  };

  const handleSubmit = () => {
    if (isNumeric) {
      let value = parseFloat(text);
      if (isNaN(value)) value = typeof initialValue === 'number' ? initialValue : 0;
      value = Math.max(min, Math.min(max, value));
      onSubmit(value);
    } else {
      onSubmit(text);
    }

    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    Keyboard.dismiss();
    close();
  };

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
  }));

  const panGesture = Gesture.Pan()
    .onUpdate((event) => {
      if (event.translationY > 0) {
        translateY.value = event.translationY;
      }
    })
    .onEnd((event) => {
      if (event.translationY > 120) {
        runOnJS(close)();
      } else {
        translateY.value = animateTo(0, 'spring');
      }
    });

  if (!visible) return null;

  return (
    <View style={styles.overlay}>
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: 1 }]}>
        <BlurView intensity={20} tint="dark" style={StyleSheet.absoluteFill}>
            <Pressable style={styles.backdrop} onPress={close} />
        </BlurView>
      </Animated.View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? insets.top + 20 : Math.min(insets.top + 20, 60)}
        style={{ width: '100%' }}
      >
        <GestureDetector gesture={panGesture}>
            <Animated.View
                style={[
                styles.sheet,
                animatedStyle,
                { paddingBottom: Math.max(insets.bottom, Spacing.lg) },
                ]}
            >
                <View style={styles.handle} />
                
                <AppleText variant="sectionHeader" style={{ textAlign: 'center', marginBottom: 8 }}>{title}</AppleText>

                <View style={styles.inputContainer}>
                    <TextInput
                        ref={inputRef}
                        value={text}
                        onChangeText={(t) => isNumeric ? setText(t.replace(/[^\d.]/g, "")) : setText(t)}
                        keyboardType={isNumeric ? (Platform.OS === "ios" ? "decimal-pad" : "numeric") : "default"}
                        style={[styles.input, !isNumeric && { fontSize: 18, height: 100, textAlign: 'left', width: '100%', backgroundColor: '#F2F2F7', padding: 12, borderRadius: 12 }]}
                        multiline={!isNumeric}
                        returnKeyType={isNumeric ? "done" : "default"}
                        onSubmitEditing={isNumeric ? handleSubmit : undefined}
                        allowFontScaling={false}
                    />
                    {isNumeric && suffix !== "" && (
                        <AppleText variant="title" style={styles.suffixText}>
                            {suffix === 's' ? 'seconds' : suffix}
                        </AppleText>
                    )}
                </View>

                {presets.length > 0 && (
                    <View style={styles.presets}>
                        {presets.map((p) => (
                        <Pressable
                            key={p}
                            style={styles.pill}
                            onPress={() => {
                                setText(String(p));
                                if (Platform.OS !== 'web') {
                                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                                }
                            }}
                            hitSlop={8}
                        >
                            <AppleText variant="caption" style={{ fontWeight: '700' }}>{p}{suffix}</AppleText>
                        </Pressable>
                        ))}
                    </View>
                )}

                <View style={styles.actions}>
                    <AppleButton title="Cancel" onPress={close} variant="secondary" style={{ flex: 1 }} />
                    <AppleButton title="Set" onPress={handleSubmit} style={{ flex: 1 }} />
                </View>
            </Animated.View>
        </GestureDetector>
      </KeyboardAvoidingView>
    </View>
  );
};

export default QuickInputModal;

const styles = StyleSheet.create({ // @allow-raw-styles
  overlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: "flex-end",
    zIndex: 1000,
    elevation: 10,
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.4)",
  },
  sheet: {
    minHeight: 380,
    backgroundColor: Colors.card,
    borderTopLeftRadius: Radius.lg * 1.5,
    borderTopRightRadius: Radius.lg * 1.5,
    padding: Spacing.lg,

    shadowColor: "#000",
    shadowOpacity: 0.15,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: -4 },
  },
  handle: {
    width: 36,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: "#E5E5EA",
    alignSelf: "center",
    marginBottom: 20,
  },
  inputContainer: {
    alignItems: 'center',
    marginVertical: 10,
  },
  input: {
    fontSize: 48,
    fontWeight: '800',
    color: Colors.textPrimary,
    textAlign: "center",
  },
  suffixText: {
    color: Colors.textSecondary,
    marginTop: -4,
  },
  presets: {
    flexDirection: "row",
    justifyContent: "center",
    flexWrap: 'wrap',
    gap: 8,
    marginVertical: 20,
  },
  pill: {
    backgroundColor: "#F2F2F7",
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
    minWidth: 60,
    alignItems: 'center',
  },
  actions: {
    flexDirection: "row",
    gap: 12,
    marginTop: 20,
  },
});
