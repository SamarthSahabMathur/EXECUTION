import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Animated } from 'react-native';

interface RestTimerProps {
  timeLeft: number;
  isActive: boolean;
  onSkip: () => void;
}

export const RestTimer: React.FC<RestTimerProps> = ({ 
  timeLeft, 
  isActive, 
  onSkip 
}) => {
  if (!isActive) return null;

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>RESTING</Text>
        <Text style={styles.timer}>{timeLeft}s</Text>
      </View>
      
      <View style={styles.btnRow}>
        <TouchableOpacity style={styles.btn} onPress={onSkip}>
          <Text style={styles.btnTxt}>SKIP</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#1A1A1A',
    padding: 16,
    borderRadius: 12,
    marginVertical: 10,
    borderWidth: 1,
    borderColor: '#333',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  title: {
    color: '#888',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1,
  },
  timer: {
    color: '#FFF',
    fontSize: 24,
    fontWeight: '800',
  },
  btnRow: {
    flexDirection: 'row',
    gap: 12,
  },
  btn: {
    backgroundColor: '#222',
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 6,
  },
  btnTxt: {
    color: '#FFF',
    fontSize: 12,
    fontWeight: '700',
  },
});
