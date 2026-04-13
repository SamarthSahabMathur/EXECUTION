import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Alert, ActivityIndicator } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { API_URL } from '../api/config';

export default function SettingsScreen({ navigation }: any) {
  const insets = useSafeAreaInsets();
  const [resetting, setResetting] = useState(false);

  const doReset = async () => {
    setResetting(true);
    try {
      await fetch(`${API_URL}/user/reset`, { method: 'DELETE' });
      await AsyncStorage.clear();
      navigation.reset({ index: 0, routes: [{ name: 'Setup' }] });
    } catch {
      Alert.alert('Reset failed', 'Could not reset now. Please try again.');
    } finally {
      setResetting(false);
    }
  };

  return (
    <View style={[styles.bg, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 }]}>
      <TouchableOpacity onPress={() => navigation.goBack()} style={styles.back} activeOpacity={0.75}>
        <Text style={styles.backTxt}>← Back</Text>
      </TouchableOpacity>
      <Text style={styles.title}>Settings</Text>
      <Text style={styles.sub}>Reset app data and start setup again.</Text>

      <TouchableOpacity
        style={[styles.resetBtn, resetting && { opacity: 0.7 }]}
        onPress={() =>
          Alert.alert('Reset App?', 'This will delete your profile and history.', [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Reset', style: 'destructive', onPress: () => void doReset() },
          ])
        }
        disabled={resetting}
        activeOpacity={0.75}
      >
        {resetting ? <ActivityIndicator color="#000" /> : <Text style={styles.resetTxt}>Reset App</Text>}
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  bg: { flex: 1, backgroundColor: '#0A0A0A', paddingHorizontal: 16 },
  back: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  backTxt: { color: '#00E5FF', fontWeight: '700', fontSize: 14 },
  title: { color: '#FFF', fontSize: 26, fontWeight: '900', marginTop: 10 },
  sub: { color: '#777', marginTop: 6, marginBottom: 22 },
  resetBtn: {
    minHeight: 52,
    borderRadius: 12,
    backgroundColor: '#FF6B6B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  resetTxt: { color: '#000', fontWeight: '800', fontSize: 15 },
});
