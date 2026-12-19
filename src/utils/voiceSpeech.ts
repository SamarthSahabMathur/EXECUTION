import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

export interface VoiceCapabilities {
  canListen: boolean;
  canSpeak: boolean;
  engineLabel: string;
}

let cachedSpeechRec: any = null;
let cachedSpeechMod: any = null;

const getSpeechRecognitionModule = (): any => {
  if (cachedSpeechRec !== null) return cachedSpeechRec;
  try {
    // Dynamically required so web/tests without native bridge never crash
    cachedSpeechRec = require('expo-speech-recognition').ExpoSpeechRecognitionModule;
  } catch {
    cachedSpeechRec = undefined;
  }
  return cachedSpeechRec;
};

const getSpeechModule = (): any => {
  if (cachedSpeechMod !== null) return cachedSpeechMod;
  try {
    cachedSpeechMod = require('expo-speech');
  } catch {
    cachedSpeechMod = undefined;
  }
  return cachedSpeechMod;
};

export const getVoiceCapabilities = (): VoiceCapabilities => {
  const rec = getSpeechRecognitionModule();
  const webSpeech =
    Platform.OS === 'web' &&
    typeof window !== 'undefined' &&
    Boolean((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);
  const nativeSpeechAvailable = Boolean(rec && typeof rec.isRecognitionAvailable === 'function' ? rec.isRecognitionAvailable() : rec);

  const canListen = Platform.OS === 'web' ? webSpeech : nativeSpeechAvailable;
  const tts = getSpeechModule();
  const canSpeak =
    Platform.OS === 'web'
      ? typeof window !== 'undefined' && 'speechSynthesis' in window
      : Boolean(tts && typeof tts.speak === 'function');

  return {
    canListen,
    canSpeak,
    engineLabel:
      Platform.OS === 'web'
        ? webSpeech
          ? 'Browser Web Speech (Free)'
          : 'Text Command Fallback'
        : 'Device On-Device Speech (Free)',
  };
};

export const speakVoiceFeedback = (text: string) => {
  if (!text) return;
  try {
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        utter.rate = 1.05;
        window.speechSynthesis.speak(utter);
      }
      return;
    }
    const tts = getSpeechModule();
    if (tts?.stop) tts.stop();
    if (tts?.speak) {
      tts.speak(text, { language: 'en-US', rate: 1.02 });
    }
  } catch {
    // Non-critical spoken feedback
  }
};

export const stopVoiceFeedback = () => {
  try {
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      return;
    }
    const tts = getSpeechModule();
    if (tts?.stop) tts.stop();
  } catch {
    // Ignore
  }
};

export function useFreeVoiceListener(options: {
  onFinalTranscript: (transcript: string) => void;
}) {
  const [isListening, setIsListening] = useState(false);
  const [partialText, setPartialText] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const webRecRef = useRef<any>(null);
  const subsRef = useRef<Array<{ remove: () => void }>>([]);
  const onFinalRef = useRef(options.onFinalTranscript);
  onFinalRef.current = options.onFinalTranscript;

  const stopListening = useCallback(() => {
    try {
      if (Platform.OS === 'web') {
        webRecRef.current?.stop?.();
        webRecRef.current = null;
      } else {
        const rec = getSpeechRecognitionModule();
        rec?.stop?.();
      }
    } catch {
      // Ignore stop errors
    } finally {
      setIsListening(false);
    }
  }, []);

  useEffect(() => {
    return () => {
      subsRef.current.forEach((s) => s?.remove?.());
      subsRef.current = [];
      webRecRef.current?.abort?.();
    };
  }, []);

  const startListening = useCallback(async () => {
    setErrorMsg('');
    setPartialText('');

    if (Platform.OS === 'web') {
      const Ctor =
        typeof window !== 'undefined' &&
        ((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);
      if (!Ctor) {
        setErrorMsg('Browser speech recognition unavailable here — type a command below to run it.');
        return false;
      }
      try {
        const recognition = new Ctor();
        recognition.lang = 'en-US';
        recognition.interimResults = true;
        recognition.maxAlternatives = 1;
        recognition.continuous = false;

        recognition.onstart = () => setIsListening(true);
        recognition.onresult = (event: any) => {
          const result = event.results?.[event.results.length - 1];
          const text = result?.[0]?.transcript || '';
          setPartialText(text);
          if (result?.isFinal && text.trim()) {
            onFinalRef.current(text.trim());
          }
        };
        recognition.onerror = (ev: any) => {
          setIsListening(false);
          if (ev?.error && ev.error !== 'no-speech' && ev.error !== 'aborted') {
            setErrorMsg(`Mic error: ${ev.error}. You can type a command below anytime.`);
          }
        };
        recognition.onend = () => setIsListening(false);

        webRecRef.current = recognition;
        recognition.start();
        return true;
      } catch (e: any) {
        setErrorMsg(e?.message || 'Could not start browser mic. Type a command below.');
        setIsListening(false);
        return false;
      }
    }

    // Native iOS / Android path via expo-speech-recognition
    const rec = getSpeechRecognitionModule();
    if (!rec) {
      setErrorMsg('Speech module unavailable — rebuild APK with EAS or type a command below.');
      return false;
    }

    try {
      const perm = await rec.requestPermissionsAsync();
      if (!perm?.granted) {
        setErrorMsg('Microphone permission was denied. Enable mic access in device settings or type below.');
        return false;
      }

      subsRef.current.forEach((s) => s?.remove?.());
      subsRef.current = [];

      if (typeof rec.addListener === 'function') {
        subsRef.current.push(
          rec.addListener('start', () => setIsListening(true)),
          rec.addListener('end', () => setIsListening(false)),
          rec.addListener('error', (ev: any) => {
            setIsListening(false);
            if (ev?.error && ev.error !== 'no-speech') {
              setErrorMsg(ev?.message || `Voice error: ${ev.error}`);
            }
          }),
          rec.addListener('result', (ev: any) => {
            const text = ev?.results?.[0]?.transcript || '';
            setPartialText(text);
            if (ev?.isFinal && text.trim()) {
              onFinalRef.current(text.trim());
            }
          })
        );
      }

      rec.start({
        lang: 'en-US',
        interimResults: true,
        continuous: false,
      });
      return true;
    } catch (e: any) {
      setIsListening(false);
      setErrorMsg(e?.message || 'Could not start speech recognition.');
      return false;
    }
  }, []);

  return {
    isListening,
    partialText,
    errorMsg,
    startListening,
    stopListening,
    setPartialText,
    setErrorMsg,
  };
}
