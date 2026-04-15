/**
 * App.tsx — Custom Tab Navigation (NO @react-navigation/bottom-tabs)
 *
 * Uses a single Stack.Navigator with a custom bottom tab bar rendered
 * inside a shared wrapper. This eliminates ALL version-compatibility
 * crashes from bottom-tabs v7 vs React Navigation v6.
 */

import React, { useState } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';

import SetupScreen    from './src/screens/SetupScreen';
import HomeScreen     from './src/screens/HomeScreen';
import WorkoutScreen  from './src/screens/WorkoutScreen';
import ProgressScreen from './src/screens/ProgressScreen';
import WeekScreen     from './src/screens/WeekScreen';
import ProfileScreen  from './src/screens/ProfileScreen';
import CoachHub       from './src/screens/CoachHub';

const Stack = createNativeStackNavigator();

const GOLD = '#F5C518';
const BG   = '#0A0A0A';

// ── Tab definitions ───────────────────────────────────────────────────────────

type TabKey = 'Dashboard' | 'Progress' | 'Week' | 'Profile';

const TABS: { key: TabKey; icon: string; label: string }[] = [
  { key: 'Dashboard', icon: '🏠', label: 'Home'     },
  { key: 'Progress',  icon: '📊', label: 'Progress' },
  { key: 'Week',      icon: '📅', label: 'Week'     },
  { key: 'Profile',   icon: '👤', label: 'Profile'  },
];

// ── Custom bottom bar ─────────────────────────────────────────────────────────

function CustomTabBar({
  active,
  onChange,
}: {
  active: TabKey;
  onChange: (key: TabKey) => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[bar.wrap, { paddingBottom: Math.max(insets.bottom, 8) }]}>
      {TABS.map((tab) => {
        const focused = active === tab.key;
        return (
          <TouchableOpacity
            key={tab.key}
            style={bar.btn}
            onPress={() => onChange(tab.key)}
            activeOpacity={0.7}
          >
            <Text style={[bar.icon, focused && bar.iconOn]}>{tab.icon}</Text>
            <Text style={[bar.label, focused && bar.labelOn]}>{tab.label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const bar = StyleSheet.create({
  wrap:    {
    flexDirection: 'row', backgroundColor: '#111',
    borderTopWidth: 1, borderTopColor: '#1C1C1C',
    paddingTop: 10,
  },
  btn:     { flex: 1, alignItems: 'center', gap: 3 },
  icon:    { fontSize: 22, opacity: 0.35 },
  iconOn:  { opacity: 1 },
  label:   { fontSize: 10, fontWeight: '700', color: '#444', letterSpacing: 0.5 },
  labelOn: { color: GOLD },
});

// ── Tab content map ───────────────────────────────────────────────────────────

const TAB_SCREENS: Record<TabKey, React.ComponentType<any>> = {
  Dashboard: HomeScreen,
  Progress:  ProgressScreen,
  Week:      WeekScreen,
  Profile:   ProfileScreen,
};

// ── Main tabs wrapper (renders active screen + custom tab bar) ────────────────

function MainTabs({ navigation }: any) {
  const [activeTab, setActiveTab] = useState<TabKey>('Dashboard');
  const ActiveScreen = TAB_SCREENS[activeTab];

  return (
    <View style={{ flex: 1, backgroundColor: BG }}>
      {/* Pass navigation down so screens can push Workout */}
      <ActiveScreen navigation={navigation} />
      <CustomTabBar active={activeTab} onChange={setActiveTab} />
    </View>
  );
}

// ── Root navigator ────────────────────────────────────────────────────────────

export default function App() {
  return (
    <SafeAreaProvider>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <NavigationContainer>
          <StatusBar style="light" />
          <Stack.Navigator
            initialRouteName="Home"
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: BG },
            }}
          >
            <Stack.Screen name="Setup"   component={SetupScreen}  />
            <Stack.Screen name="Home"    component={MainTabs}      />
            <Stack.Screen name="Workout" component={WorkoutScreen} />
            <Stack.Screen name="CoachHub" component={CoachHub} />
          </Stack.Navigator>
        </NavigationContainer>
      </GestureHandlerRootView>
    </SafeAreaProvider>
  );
}
