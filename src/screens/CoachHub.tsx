// @ts-nocheck
import React, { useEffect, useState, useCallback } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  ActivityIndicator, Animated, Dimensions
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_URL } from '../api/config';

const GOLD = '#F5C518';
const BG = '#0A0A0A';
const CARD = '#111';
const CACHE_KEY = 'coach_hub_cache_v1';

const { width } = Dimensions.get('window');

export default function CoachHub({ navigation }: any) {
  const insets = useSafeAreaInsets();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [committing, setCommitting] = useState(false);

  const fetchStatus = async () => {
    try {
      const res = await fetch(`${API_URL}/api/coach/status`);
      const json = await res.json();
      if (json.success) {
        setData(json);
        AsyncStorage.setItem(CACHE_KEY, JSON.stringify(json));
      }
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  };

  useEffect(() => {
    (async () => {
      const cached = await AsyncStorage.getItem(CACHE_KEY);
      if (cached) {
        setData(JSON.parse(cached));
        setLoading(false);
      }
      fetchStatus();
    })();
  }, []);

  const commitStrategy = async (strat: string) => {
    setCommitting(true);
    try {
      const res = await fetch(`${API_URL}/api/coach/commit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ strategy: strat })
      });
      const json = await res.json();
      if (json.success) {
        fetchStatus();
      }
    } catch (e) { console.error(e); }
    finally { setCommitting(false); }
  };

  if (loading && !data) {
    return (
      <View style={s.center}>
        <ActivityIndicator color={GOLD} />
        <Text style={s.loadingTxt}>Analyzing your training patterns...</Text>
      </View>
    );
  }

  const { status, plateau, reason, trendData, activeStrategy } = data || {};

  return (
    <View style={s.bg}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}>
        {/* Header */}
        <View style={[s.header, { paddingTop: insets.top + 20 }]}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={s.backBtn}>
            <Text style={s.backIcon}>←</Text>
          </TouchableOpacity>
          <View>
            <Text style={s.title}>COACH <Text style={{ color: GOLD }}>HUB</Text></Text>
            <Text style={s.subhead}>Slow-Brain Strategic Intelligence</Text>
          </View>
        </View>

        <View style={s.p16}>
          {/* Status Alert */}
          <View style={[s.statusCard, activeStrategy === 'push' && s.pushState, activeStrategy === 'deload' && s.deloadState]}>
            <Text style={s.statusLabel}>CURRENT STRATEGY</Text>
            <Text style={s.statusValue}>{activeStrategy?.toUpperCase() || 'STANDARD'}</Text>
            <View style={s.divider} />
            <Text style={s.reasonTxt}>{reason || 'Training within optimal parameters. No intervention required.'}</Text>
          </View>

          {/* Performance Chart (Lightweight Custom View Plotter) */}
          <View style={s.chartCard}>
            <Text style={s.chartTitle}>PERFORMANCE TREND (14 DAYS)</Text>
            <View style={s.chartArea}>
              {trendData?.map((item: any, i: number) => {
                const heightPercent = Math.min(100, (item.perf / 20) * 100);
                const fatiguePercent = Math.min(100, (item.fatigue / 1.2) * 100);
                return (
                  <View key={i} style={s.chartCol}>
                    <View style={[s.fatigueLine, { height: `${fatiguePercent}%` }]} />
                    <View style={[s.bar, { height: `${heightPercent}%` }]} />
                    <Text style={s.dayLabel}>{i+1}</Text>
                  </View>
                );
              })}
            </View>
            <View style={s.legend}>
              <View style={s.legendItem}><View style={[s.dot, { backgroundColor: GOLD }]} /><Text style={s.legendTxt}>Perf</Text></View>
              <View style={s.legendItem}><View style={[s.dot, { backgroundColor: '#FF6B35' }]} /><Text style={s.legendTxt}>Fatigue</Text></View>
            </View>
          </View>

          {/* Action Center */}
          <Text style={s.sectionLabel}>STRATEGY ACTIONS</Text>
          
          {status === 'push' && activeStrategy !== 'push' && (
            <TouchableOpacity style={s.pushBtn} onPress={() => commitStrategy('push')} disabled={committing}>
              {committing ? <ActivityIndicator color="#000" /> : (
                <>
                  <Text style={s.btnMain}>START PUSH PHASE ⚡</Text>
                  <Text style={s.btnSub}>Coach suggests: High readiness detected</Text>
                </>
              )}
            </TouchableOpacity>
          )}

          {status === 'deload' && activeStrategy !== 'deload' && (
            <TouchableOpacity style={s.deloadBtn} onPress={() => commitStrategy('deload')} disabled={committing}>
               {committing ? <ActivityIndicator color="#FFF" /> : (
                <>
                   <Text style={[s.btnMain, { color: '#FFF' }]}>INITIATE DELOAD 🛡️</Text>
                   <Text style={[s.btnSub, { color: 'rgba(255,255,255,0.6)' }]}>Coach suggests: High systematic fatigue</Text>
                </>
               )}
            </TouchableOpacity>
          )}

          {activeStrategy === 'standard' && status === 'maintain' && (
            <View style={s.stableNotice}>
              <Text style={s.stableTxt}>System Status: STABLE</Text>
              <Text style={s.stableSub}>Continue following current adaptive volume guidance.</Text>
            </View>
          )}

          {/* Plateau Inspector */}
          <View style={s.inspectorCard}>
            <Text style={s.chartTitle}>INTELLIGENCE SENSORS</Text>
            <InspectorRow label="Stagnation Index" value={plateau ? 'TRUE' : 'FALSE'} color={plateau ? '#F44336' : '#4CAF50'} />
            <InspectorRow label="Trend Analysis" value={status === 'push' ? 'UPWARD' : status === 'deload' ? 'STALLED' : 'STABLE'} color={GOLD} />
            <InspectorRow label="Trust Multiplier" value="0.85" color="#FFF" />
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const InspectorRow = ({ label, value, color }: any) => (
  <View style={s.inspectRow}>
    <Text style={s.inspectLabel}>{label}</Text>
    <Text style={[s.inspectValue, { color }]}>{value}</Text>
  </View>
);

const s = StyleSheet.create({
  bg: { flex: 1, backgroundColor: BG },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: BG },
  loadingTxt: { color: '#666', marginTop: 16, fontSize: 13 },
  p16: { paddingHorizontal: 16 },
  header: { paddingHorizontal: 16, paddingBottom: 20, flexDirection: 'row', alignItems: 'center', gap: 16 },
  backBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: CARD, justifyContent: 'center', alignItems: 'center' },
  backIcon: { color: '#FFF', fontSize: 20 },
  title: { color: '#FFF', fontSize: 24, fontWeight: '900', letterSpacing: 1 },
  subhead: { color: '#444', fontSize: 11, marginTop: 2 },
  statusCard: { backgroundColor: CARD, borderRadius: 20, padding: 20, marginBottom: 16, borderWidth: 1, borderColor: '#1C1C1C' },
  pushState: { borderLeftWidth: 4, borderLeftColor: GOLD, backgroundColor: '#1A1800' },
  deloadState: { borderLeftWidth: 4, borderLeftColor: '#FF6B35', backgroundColor: '#1A0D00' },
  statusLabel: { color: '#555', fontSize: 10, fontWeight: '800', letterSpacing: 1.5 },
  statusValue: { color: '#FFF', fontSize: 28, fontWeight: '900', marginTop: 4 },
  divider: { height: 1, backgroundColor: '#1C1C1C', marginVertical: 14 },
  reasonTxt: { color: '#888', fontSize: 14, lineHeight: 22 },
  chartCard: { backgroundColor: CARD, borderRadius: 16, padding: 16, marginBottom: 16 },
  chartTitle: { color: '#555', fontSize: 10, fontWeight: '800', letterSpacing: 1, marginBottom: 16 },
  chartArea: { height: 120, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', paddingHorizontal: 8 },
  chartCol: { width: 12, height: '100%', alignItems: 'center', justifyContent: 'flex-end' },
  bar: { width: 6, backgroundColor: GOLD, borderRadius: 3, zIndex: 2 },
  fatigueLine: { width: 2, backgroundColor: '#FF6B35', opacity: 0.3, position: 'absolute', bottom: 0, zIndex: 1 },
  dayLabel: { color: '#333', fontSize: 8, marginTop: 4, fontWeight: '700' },
  legend: { flexDirection: 'row', gap: 16, marginTop: 14, paddingHorizontal: 8 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  legendTxt: { color: '#555', fontSize: 10, fontWeight: '700' },
  sectionLabel: { color: '#333', fontSize: 10, fontWeight: '900', letterSpacing: 2, marginBottom: 12, marginTop: 8 },
  pushBtn: { backgroundColor: GOLD, borderRadius: 16, padding: 20, marginBottom: 16 },
  deloadBtn: { backgroundColor: '#1C1C1C', borderWidth: 1, borderColor: '#FF6B35', borderRadius: 16, padding: 20, marginBottom: 16 },
  btnMain: { color: '#000', fontSize: 16, fontWeight: '900', letterSpacing: 1 },
  btnSub: { color: 'rgba(0,0,0,0.5)', fontSize: 12, marginTop: 4, fontWeight: '600' },
  stableNotice: { backgroundColor: '#0D0D0D', borderRadius: 16, padding: 20, borderWidth: 1, borderColor: '#1C1C1C', alignItems: 'center' },
  stableTxt: { color: '#4CAF50', fontWeight: '800', fontSize: 14 },
  stableSub: { color: '#444', fontSize: 12, marginTop: 4, textAlign: 'center' },
  inspectorCard: { backgroundColor: CARD, borderRadius: 16, padding: 16, marginTop: 8 },
  inspectRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#1C1C1C' },
  inspectLabel: { color: '#555', fontSize: 12, fontWeight: '600' },
  inspectValue: { fontSize: 12, fontWeight: '800', fontMono: true },
});
