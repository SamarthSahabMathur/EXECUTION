import React, { useEffect, useState } from 'react';
import {
  BackHandler,
  View,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AppleText from './ui/AppleText';
import AppleButton from './ui/AppleButton';
import { Colors } from '../theme';
import { supabase } from '../utils/supabase';
import { invalidateUserCache } from '../utils/backgroundSync';
import { X } from 'lucide-react-native';

interface Props {
  visible: boolean;
  onClose: () => void;
  onAuthSuccess: (email: string | null) => void;
}

export const AuthModal: React.FC<Props> = ({ visible, onClose, onAuthSuccess }) => {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: 'error' | 'info'; text: string } | null>(null);
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (!visible || Platform.OS === 'web') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [visible, onClose]);

  const handleSubmit = async () => {
    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      setMessage({ type: 'error', text: 'Enter both email and password.' });
      return;
    }

    setLoading(true);
    setMessage(null);
    try {
      if (mode === 'signin') {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });
        if (error) throw error;
        invalidateUserCache();
        onAuthSuccess(data.user?.email ?? cleanEmail);
        onClose();
      } else {
        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
        });
        if (error) throw error;
        invalidateUserCache();
        if (data.session) {
          onAuthSuccess(data.user?.email ?? cleanEmail);
          onClose();
        } else {
          setMessage({
            type: 'info',
            text: 'Check your email to confirm your account, then sign in.',
          });
        }
      }
    } catch (e: any) {
      setMessage({ type: 'error', text: e?.message || 'Authentication failed.' });
    } finally {
      setLoading(false);
    }
  };

  if (!visible) return null;

  return (
    <View
      style={[
        st.safe,
        {
          paddingBottom: insets.bottom,
        },
      ]}
    >
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={st.flex}>
          <View style={st.header}>
            <AppleText style={st.title}>
              {mode === 'signin' ? 'Sign In for Cloud Sync' : 'Create Cloud Account'}
            </AppleText>
            <TouchableOpacity onPress={onClose} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
              <X size={22} color={Colors.textSecondary} />
            </TouchableOpacity>
          </View>

          <View style={st.body}>
            <AppleText style={st.sub}>
              Sync workouts, personal bests, body weight, and custom foods across devices.
            </AppleText>

            {message ? (
              <View style={[st.msgBox, message.type === 'info' && st.msgInfo]}>
                <AppleText style={[st.msgTxt, message.type === 'info' && { color: Colors.primary }]}>
                  {message.text}
                </AppleText>
              </View>
            ) : null}

            <AppleText style={st.label}>EMAIL</AppleText>
            <TextInput
              style={st.input}
              placeholder="you@example.com"
              placeholderTextColor="#AEAEB2"
              autoCapitalize="none"
              keyboardType="email-address"
              value={email}
              onChangeText={setEmail}
            />

            <AppleText style={st.label}>PASSWORD</AppleText>
            <TextInput
              style={st.input}
              placeholder="••••••••"
              placeholderTextColor="#AEAEB2"
              secureTextEntry
              value={password}
              onChangeText={setPassword}
            />

            <AppleButton
              title={loading ? 'Please wait...' : mode === 'signin' ? 'Sign In' : 'Create Account'}
              onPress={handleSubmit}
              disabled={loading}
              style={{ marginTop: 24 }}
            />

            <TouchableOpacity
              style={st.switchBtn}
              onPress={() => {
                setMode((m) => (m === 'signin' ? 'signup' : 'signin'));
                setMessage(null);
              }}
            >
              <AppleText style={st.switchTxt}>
                {mode === 'signin'
                  ? "Don't have an account? Create one"
                  : 'Already have an account? Sign in'}
              </AppleText>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
    </View>
  );
};

const st = StyleSheet.create({ // @allow-raw-styles
  safe: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 9999,
    elevation: 24,
    backgroundColor: '#F2F2F7',
  },
  flex: { flex: 1 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 14,
    backgroundColor: '#FFF',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E5E5EA',
  },
  title: { fontSize: 17, fontWeight: '700', color: Colors.textPrimary },
  body: { padding: 20 },
  sub: { fontSize: 13, color: Colors.textSecondary, lineHeight: 19, marginBottom: 16 },
  msgBox: {
    backgroundColor: 'rgba(255,59,48,0.1)',
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
  },
  msgInfo: { backgroundColor: 'rgba(0,122,255,0.1)' },
  msgTxt: { color: Colors.error, fontSize: 13, fontWeight: '600' },
  label: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textSecondary,
    letterSpacing: 0.8,
    marginTop: 12,
    marginBottom: 6,
  },
  input: {
    backgroundColor: '#FFF',
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 48,
    fontSize: 15,
    color: Colors.textPrimary,
  },
  switchBtn: { marginTop: 20, alignItems: 'center', paddingVertical: 8 },
  switchTxt: { fontSize: 14, fontWeight: '600', color: Colors.primary },
});
