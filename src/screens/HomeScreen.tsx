/**
 * HomeScreen — Shows today's workout and allows navigation.
 */
import React, { useEffect, useState, useCallback } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet,
  ScrollView, ActivityIndicator, RefreshControl, Alert, Modal, Platform,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';

import { API_URL } from '../api/config';

export default function HomeScreen({ navigation }: any) {
  const [workout,    setWorkout]    = useState<any>(null);
  const [nutrition,  setNutrition]  = useState<any>(null);
  const [loading,    setLoading]    = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [applying,   setApplying]   = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);
  const [showResetAck, setShowResetAck] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);

  const fetchToday = async () => {
    console.log(`[SYS] Fetching today's workout at: ${API_URL}/workout/today`);
    try {
      const res  = await fetch(`${API_URL}/workout/today`);
      const json = await res.json();
      console.log('[SYS] FetchToday response:', json);

      if (json.success && json.data) {
        setWorkout(json.data);
        setNutrition(json.nutrition || null);
      } else {
        // No routine yet → go to setup
        console.log('[SYS] No routine found, redirecting to Setup');
        navigation.replace('Setup');
      }
    } catch (err: any) {
      console.error('[SYS] FetchToday error:', err);
      // No backend → go to setup
      navigation.replace('Setup');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useFocusEffect(useCallback(() => { fetchToday(); }, []));

  const handleApplyProgression = () => setShowConfirm(true);

  const executeProgression = async () => {
    setShowConfirm(false);
    setApplying(true);
    try {
      await new Promise(resolve => setTimeout(resolve, 800));
      const res  = await fetch(`${API_URL}/workout/next-week`);
      const json = await res.json();
      if (json.success) {
        setShowSuccess(true);
        fetchToday();
      }
    } catch (err) {
      console.error('[SYS] Progression Error:', err);
      Alert.alert('Error', 'Connection failed.');
    } finally {
      setApplying(false);
    }
  };

  const handleReset = () => {
    Alert.alert(
      '⚠️ Nuclear Reset',
      'This will DELETE your profile, routine, and logs. This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'WIPE DATA',
          style: 'destructive',
          onPress: async () => {
            try {
              const res = await fetch(`${API_URL}/user/reset`, { method: 'POST' });
              let json: { success?: boolean; error?: string } = {};
              try {
                json = await res.json();
              } catch {
                /* empty */
              }
              if (res.ok && json.success) {
                setShowResetAck(true);
              } else {
                setResetError(
                  typeof json.error === 'string' ? json.error : 'Reset failed. Try again.'
                );
              }
            } catch {
              setResetError('Connection failed. Is the backend running?');
            }
          },
        },
      ]
    );
  };

  const dismissResetAck = () => {
    setShowResetAck(false);
    navigation.replace('Setup');
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#00E5FF" />
      </View>
    );
  }

  if (!workout) return null;

  return (
    <View style={styles.bg}>
      {/* Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.brand}>EXECUTION</Text>
          <Text style={styles.dayLabel}>BIOMETRIC SYNC ACTIVE</Text>
        </View>
        <TouchableOpacity style={styles.progressBtn} onPress={() => navigation.navigate('Progress')}>
          <Text style={styles.progressBtnText}>📈 Progress</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetchToday(); }} tintColor="#00E5FF" />}
      >
        {/* Nutrition Dashboard */}
        {nutrition && (
          <View style={styles.nutritionCard}>
            <View style={styles.nutItem}>
              <Text style={styles.nutVal}>{nutrition.calories}</Text>
              <Text style={styles.nutLab}>CALORIES</Text>
            </View>
            <View style={styles.nutDivider} />
            <View style={styles.nutItem}>
              <Text style={styles.nutVal}>{nutrition.protein}g</Text>
              <Text style={styles.nutLab}>PROTEIN</Text>
            </View>
            <View style={styles.nutDivider} />
            <View style={styles.nutItem}>
              <Text style={styles.nutVal}>{nutrition.targetWeight}kg</Text>
              <Text style={styles.nutLab}>TARGET</Text>
            </View>
          </View>
        )}

        {/* Current Workout Card */}
        <View style={styles.workoutCard}>
          <Text style={styles.workoutName}>{workout.dayName}</Text>
          <Text style={styles.workoutMeta}>{workout.exercises?.length} exercises</Text>
        </View>

        {/* Exercise List Preview */}
        {(workout.exercises || []).slice(0, 6).map((ex: any, i: number) => (
          <View key={i} style={styles.exRow}>
            <View style={styles.exBadge}>
              <Text style={styles.exBadgeText}>{ex.muscleGroup?.[0] ?? '?'}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.exName}>{ex.name}</Text>
              <Text style={styles.exMeta}>
                {ex.targetSets} sets × {ex.repRange?.[0]}–{ex.repRange?.[1]} reps  ·  {ex.targetWeight} kg
              </Text>
            </View>
          </View>
        ))}

        {/* Start Workout Button */}
        <TouchableOpacity
          style={styles.startBtn}
          onPress={() => navigation.navigate('Workout', { workout })}
          activeOpacity={0.85}
        >
          <Text style={styles.startBtnText}>START WORKOUT →</Text>
        </TouchableOpacity>

        {/* Weekly Progression */}
        <TouchableOpacity 
          style={styles.progressionBtn} 
          onPress={handleApplyProgression} 
          activeOpacity={0.8}
          disabled={applying}
        >
          {applying ? (
            <ActivityIndicator color="#FF6B35" />
          ) : (
            <Text style={styles.progressionBtnText}>⚡ Apply Weekly Progression</Text>
          )}
        </TouchableOpacity>

        <View style={{ flexDirection: 'row' }}>
          <TouchableOpacity 
            style={[styles.resetBtn, { flex: 1, marginRight: 10 }]} 
            onPress={() => navigation.navigate('Setup')} 
            activeOpacity={0.8}
          >
            <Text style={styles.resetBtnText}>⚙️ Change Stats</Text>
          </TouchableOpacity>

          <TouchableOpacity 
            style={[styles.resetBtn, { flex: 1, borderColor: '#FF3D0033' }]} 
            onPress={handleReset} 
            activeOpacity={0.8}
          >
            <Text style={[styles.resetBtnText, { color: '#FF3D00' }]}>☢️ REST MODE</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      {/* CONFIRMATION MODAL */}
      <Modal visible={showConfirm} transparent animationType="fade">
        <View style={[styles.modalOverlay, styles.modalOverlayWeb]}>
          <View style={styles.modalCard}>
            <Text style={styles.modalEmoji}>⚡</Text>
            <Text style={styles.modalTitle}>SYNC PROGRESSION?</Text>
            <Text style={styles.modalSubtitle}>
              Analyze your performance and update training weights for the next microcycle.
            </Text>
            <TouchableOpacity style={styles.modalBtn} onPress={executeProgression}>
              <Text style={styles.modalBtnText}>CONFIRM SYNC</Text>
            </TouchableOpacity>
            <TouchableOpacity style={{ marginTop: 16 }} onPress={() => setShowConfirm(false)}>
              <Text style={{ color: '#444', fontWeight: '700' }}>CANCEL</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* SUCCESS MODAL */}
      <Modal visible={showSuccess} transparent animationType="fade">
        <View style={[styles.modalOverlay, styles.modalOverlayWeb]}>
          <View style={[styles.modalCard, { borderColor: '#00C853' }]}>
            <Text style={styles.modalEmoji}>✅</Text>
            <Text style={styles.modalTitle}>MISSION COMPLETE</Text>
            <Text style={styles.modalSubtitle}>
              Weekly progression applied. All weights have been synchronized.
            </Text>
            <TouchableOpacity style={[styles.modalBtn, { backgroundColor: '#00C853' }]} onPress={() => setShowSuccess(false)}>
              <Text style={styles.modalBtnText}>LOCK IN</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* RESET ACK — after wipe succeeds */}
      <Modal visible={showResetAck} transparent animationType="fade" onRequestClose={dismissResetAck}>
        <View style={[styles.modalOverlay, styles.modalOverlayWeb]}>
          <View style={[styles.modalCard, { borderColor: '#FF3D00' }]}>
            <Text style={styles.modalEmoji}>☢️</Text>
            <Text style={styles.modalTitle}>REST MODE COMPLETE</Text>
            <Text style={styles.modalSubtitle}>
              Your profile, routine, and workout logs have been wiped from the server. You can set up fresh from the next screen.
            </Text>
            <TouchableOpacity style={[styles.modalBtn, { backgroundColor: '#00E5FF' }]} onPress={dismissResetAck}>
              <Text style={styles.modalBtnText}>CONTINUE TO SETUP</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* RESET ERROR */}
      <Modal visible={!!resetError} transparent animationType="fade" onRequestClose={() => setResetError(null)}>
        <View style={[styles.modalOverlay, styles.modalOverlayWeb]}>
          <View style={[styles.modalCard, { borderColor: '#555' }]}>
            <Text style={styles.modalEmoji}>⚠️</Text>
            <Text style={styles.modalTitle}>RESET FAILED</Text>
            <Text style={styles.modalSubtitle}>{resetError}</Text>
            <TouchableOpacity style={styles.modalBtn} onPress={() => setResetError(null)}>
              <Text style={styles.modalBtnText}>OK</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  bg:              { flex: 1, backgroundColor: '#0A0A0A' },
  center:          { flex: 1, backgroundColor: '#0A0A0A', justifyContent: 'center', alignItems: 'center' },
  header:          { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingTop: 52, paddingBottom: 16, borderBottomWidth: 1, borderColor: '#1A1A1A' },
  brand:           { color: '#00E5FF', fontSize: 22, fontWeight: '900', letterSpacing: 4 },
  dayLabel:        { color: '#444', fontSize: 11, letterSpacing: 2, marginTop: 2 },
  progressBtn:     { backgroundColor: '#161616', borderWidth: 1, borderColor: '#2A2A2A', paddingVertical: 8, paddingHorizontal: 14, borderRadius: 8 },
  progressBtnText: { color: '#888', fontSize: 13, fontWeight: '600' },
  scroll:          { padding: 20, paddingBottom: 60 },
  nutritionCard:   { flexDirection: 'row', backgroundColor: '#111', borderRadius: 14, padding: 16, marginBottom: 20, borderWidth: 1, borderColor: '#1E1E1E', justifyContent: 'space-around', alignItems: 'center' },
  nutItem:         { alignItems: 'center', flex: 1 },
  nutVal:          { color: '#00E5FF', fontSize: 18, fontWeight: '900' },
  nutLab:          { color: '#444', fontSize: 9, fontWeight: '700', marginTop: 2, letterSpacing: 1 },
  nutDivider:      { width: 1, height: 30, backgroundColor: '#222' },
  workoutCard:     { backgroundColor: '#111', borderWidth: 1, borderColor: '#00E5FF33', borderRadius: 14, padding: 20, marginBottom: 24 },
  workoutName:     { color: '#FFF', fontSize: 26, fontWeight: '800' },
  workoutMeta:     { color: '#444', fontSize: 13, marginTop: 4 },
  exRow:           { flexDirection: 'row', alignItems: 'center', marginBottom: 14 },
  exBadge:         { width: 38, height: 38, borderRadius: 10, backgroundColor: '#161616', borderWidth: 1, borderColor: '#2A2A2A', justifyContent: 'center', alignItems: 'center', marginRight: 14 },
  exBadgeText:     { color: '#00E5FF', fontWeight: '900', fontSize: 14 },
  exName:          { color: '#EEE', fontSize: 15, fontWeight: '600' },
  exMeta:          { color: '#555', fontSize: 12, marginTop: 2 },
  startBtn:        { backgroundColor: '#00E5FF', borderRadius: 14, padding: 18, alignItems: 'center', marginTop: 24, marginBottom: 14 },
  startBtnText:    { color: '#000', fontWeight: '900', fontSize: 17, letterSpacing: 1 },
  progressionBtn:  { backgroundColor: '#161616', borderWidth: 1, borderColor: '#FF6B35', borderRadius: 12, padding: 14, alignItems: 'center', marginBottom: 12 },
  progressionBtnText: { color: '#FF6B35', fontWeight: '700', fontSize: 14 },
  resetBtn:        { backgroundColor: '#161616', borderWidth: 1, borderColor: '#333', borderRadius: 12, padding: 14, alignItems: 'center' },
  resetBtnText:    { color: '#555', fontWeight: '600', fontSize: 13 },

  // Modal Styles
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.92)', justifyContent: 'center', alignItems: 'center', padding: 24 },
  modalOverlayWeb:
    Platform.OS === 'web'
      ? {
          position: 'fixed' as const,
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          zIndex: 99999,
        }
      : {},
  modalCard:    { width: '100%', backgroundColor: '#000', borderRadius: 24, padding: 32, alignItems: 'center', borderWidth: 1, borderColor: '#FF6B35', shadowColor: '#FF6B35', shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.5, shadowRadius: 20 },
  modalEmoji:   { fontSize: 48, marginBottom: 16 },
  modalTitle:   { color: '#FFF', fontSize: 22, fontWeight: '900', textAlign: 'center', letterSpacing: 2, marginBottom: 12 },
  modalSubtitle:{ color: '#555', fontSize: 14, textAlign: 'center', lineHeight: 22, marginBottom: 32 },
  modalBtn:     { backgroundColor: '#FF6B35', width: '100%', paddingVertical: 18, borderRadius: 14, alignItems: 'center' },
  modalBtnText: { color: '#000', fontSize: 15, fontWeight: '900', letterSpacing: 1 },
});
