import React, { useState } from 'react';
import {
  View, Text, StyleSheet, Modal, TouchableOpacity,
  Dimensions, ActivityIndicator
} from 'react-native';
import { BlurView } from 'expo-blur';
import Slider from '@react-native-community/slider'; // Ensure installed or use fallback

const { width } = Dimensions.get('window');
const GOLD = '#F5C518';

interface Props {
  visible: boolean;
  onSave: (data: { soreness: number; sleep: number; stress: number }) => void;
  loading: boolean;
}

export default function BioIntakeModal({ visible, onSave, loading }: Props) {
  const [sleep, setSleep] = useState(3);
  const [soreness, setSoreness] = useState(1);
  const [stress, setStress] = useState(2);

  return (
    <Modal visible={visible} transparent animationType="fade">
      <BlurView intensity={80} style={styles.overlay} tint="dark">
        <View style={styles.content}>
          <Text style={styles.title}>BIO-LOGISTICS INTAKE</Text>
          <Text style={styles.subtitle}>Synchronizing Master Engine with your biology...</Text>

          <View style={styles.field}>
            <View style={styles.fieldHeader}>
              <Text style={styles.label}>SLEEP QUALITY</Text>
              <Text style={styles.value}>{sleep}/5</Text>
            </View>
            <Slider
              style={styles.slider}
              minimumValue={1}
              maximumValue={5}
              step={1}
              value={sleep}
              onValueChange={setSleep}
              minimumTrackTintColor={GOLD}
              maximumTrackTintColor="#333"
              thumbTintColor={GOLD}
            />
            <Text style={styles.desc}>{sleep <= 2 ? 'Poor Recovery' : sleep >= 4 ? 'Deep Repair' : 'Normal'}</Text>
          </View>

          <View style={styles.field}>
            <View style={styles.fieldHeader}>
              <Text style={styles.label}>MUSCLE SORENESS</Text>
              <Text style={styles.value}>{soreness}/5</Text>
            </View>
            <Slider
              style={styles.slider}
              minimumValue={1}
              maximumValue={5}
              step={1}
              value={soreness}
              onValueChange={setSoreness}
              minimumTrackTintColor={GOLD}
              maximumTrackTintColor="#333"
              thumbTintColor={GOLD}
            />
            <Text style={styles.desc}>{soreness >= 4 ? 'High Inflammation' : soreness <= 1 ? 'Tissue Fresh' : 'Moderate'}</Text>
          </View>

          <View style={styles.field}>
            <View style={styles.fieldHeader}>
              <Text style={styles.label}>STRESS LEVELS</Text>
              <Text style={styles.value}>{stress}/5</Text>
            </View>
            <Slider
              style={styles.slider}
              minimumValue={1}
              maximumValue={5}
              step={1}
              value={stress}
              onValueChange={setStress}
              minimumTrackTintColor={GOLD}
              maximumTrackTintColor="#333"
              thumbTintColor={GOLD}
            />
            <Text style={styles.desc}>{stress >= 4 ? 'CNS Taxed' : stress <= 1 ? 'High Readiness' : 'Normal'}</Text>
          </View>

          <TouchableOpacity
            style={styles.saveBtn}
            onPress={() => onSave({ sleep, soreness, stress })}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color="#000" />
            ) : (
              <Text style={styles.saveBtnText}>SYNC BIOLOGY</Text>
            )}
          </TouchableOpacity>
        </View>
      </BlurView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  content: {
    width: width * 0.85,
    backgroundColor: '#111',
    borderRadius: 24,
    padding: 24,
    borderWidth: 1,
    borderColor: '#333',
  },
  title: {
    color: GOLD,
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: 2,
    textAlign: 'center',
  },
  subtitle: {
    color: '#666',
    fontSize: 12,
    textAlign: 'center',
    marginTop: 4,
    marginBottom: 24,
  },
  field: {
    marginBottom: 20,
  },
  fieldHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  label: {
    color: '#888',
    fontSize: 10,
    fontWeight: '800',
  },
  value: {
    color: '#FFF',
    fontSize: 12,
    fontWeight: '700',
  },
  slider: {
    width: '100%',
    height: 40,
  },
  desc: {
    color: '#555',
    fontSize: 10,
    fontWeight: '600',
    marginTop: -4,
  },
  saveBtn: {
    backgroundColor: GOLD,
    height: 50,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 10,
  },
  saveBtnText: {
    color: '#000',
    fontWeight: '900',
    letterSpacing: 1,
  },
});
