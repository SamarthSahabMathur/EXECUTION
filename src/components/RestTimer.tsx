import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Modal, Alert, Dimensions, PixelRatio } from 'react-native';
import { BlurView } from 'expo-blur';

interface RestTimerProps {
  timeLeft: number;
  isActive: boolean;
  isPaused: boolean;
  exerciseName: string;
  onSkip: () => void;
  onPause: () => void;
  onResume: () => void;
  onAdjust: (ms: number) => void;
}

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const res = (size: number) => Math.round(PixelRatio.roundToNearestPixel(size * (SCREEN_WIDTH / 375)));

export const RestTimer: React.FC<RestTimerProps> = ({ 
  timeLeft, 
  isActive, 
  isPaused,
  exerciseName,
  onSkip,
  onPause,
  onResume,
  onAdjust
}) => {
  if (!isActive) return null;

  return (
    <Modal visible={isActive} transparent animationType="slide">
      <BlurView intensity={80} tint="dark" style={StyleSheet.absoluteFill}>
        <View style={styles.fullScreen}>
          
          <View style={styles.content}>
            <Text style={styles.statusLabel}>RESTING FOR</Text>
            <Text style={styles.exerciseName}>{exerciseName}</Text>
            
            <TouchableOpacity 
              onLongPress={() => {
                Alert.prompt('Manual Edit', 'Enter total rest seconds...', (val) => {
                  const s = parseInt(val);
                  if (!isNaN(s)) {
                    const diffMs = (s - timeLeft) * 1000;
                    onAdjust(diffMs);
                  }
                }, 'plain-text', timeLeft.toString());
              }}
            >
              <Text style={styles.timer}>{timeLeft}s</Text>
              <Text style={styles.editHint}>LONG PRESS TO EDIT</Text>
            </TouchableOpacity>

            <View style={styles.controlGrid}>
              <TouchableOpacity style={styles.adjustBtn} onPress={() => onAdjust(-10000)}>
                <Text style={styles.adjustTxt}>-10s</Text>
              </TouchableOpacity>
              
              <TouchableOpacity style={styles.mainBtn} onPress={() => isPaused ? onResume() : onPause()}>
                <Text style={styles.mainBtnTxt}>{isPaused ? 'RESUME' : 'PAUSE'}</Text>
              </TouchableOpacity>

              <TouchableOpacity style={styles.adjustBtn} onPress={() => onAdjust(10000)}>
                <Text style={styles.adjustTxt}>+10s</Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity style={styles.skipBtn} onPress={onSkip}>
              <Text style={styles.skipTxt}>SKIP REST</Text>
            </TouchableOpacity>
          </View>

        </View>
      </BlurView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  fullScreen: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.8)',
  },
  content: {
    alignItems: 'center',
    width: '100%',
  },
  statusLabel: {
    color: '#F39C12',
    fontSize: res(14),
    fontWeight: '900',
    letterSpacing: 2,
    marginBottom: 8,
  },
  exerciseName: {
    color: '#FFF',
    fontSize: res(20),
    fontWeight: '800',
    marginBottom: 40,
    textAlign: 'center',
    paddingHorizontal: 40,
  },
  timer: {
    color: '#FFF',
    fontSize: res(100),
    fontWeight: '900',
    letterSpacing: -5,
  },
  editHint: {
    color: '#444',
    textAlign: 'center',
    fontSize: res(11),
    fontWeight: '700',
    marginTop: -10,
    marginBottom: 40,
  },
  controlGrid: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 20,
    marginBottom: 40,
  },
  adjustBtn: {
    width: res(50),
    height: res(50),
    borderRadius: res(25),
    backgroundColor: '#111',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#333',
  },
  adjustTxt: {
    color: '#888',
    fontSize: res(12),
    fontWeight: '800',
  },
  mainBtn: {
    width: res(80),
    height: res(80),
    borderRadius: res(40),
    backgroundColor: '#FFF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  mainBtnTxt: {
    color: '#000',
    fontSize: res(14),
    fontWeight: '900',
  },
  skipBtn: {
    paddingVertical: 16,
    paddingHorizontal: 32,
  },
  skipTxt: {
    color: '#666',
    fontSize: res(14),
    fontWeight: '800',
    letterSpacing: 1,
  },
});
