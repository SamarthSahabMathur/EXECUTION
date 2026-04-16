import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Animated, Dimensions } from 'react-native';
import Svg, { Circle, G } from 'react-native-svg';

const { width } = Dimensions.get('window');
const SIZE = width * 0.45;
const STROKE = 12;
const RADIUS = (SIZE - STROKE) / 2;
const CIRCUM = 2 * Math.PI * RADIUS;

const GREEN = '#4CD964';
const YELLOW = '#FFCC00';
const RED = '#FF3B30';
const BLUE = '#5AC8FA';

interface Props {
  score: number; // 0.0 to 1.0
  label: string;
  blockWeek: number;
  recommendation?: {
      action: string;
      magnitude: number;
      reason: string;
      evidence: string;
  };
  stability?: {
      category: string;
      score: number;
      duration: number;
  };
  longTermDrift?: number;
}

export default function ReadinessDashboard({ 
    score, 
    label, 
    blockWeek, 
    recommendation, 
    stability,
    longTermDrift = 0
}: Props) {
  const animatedValue = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(animatedValue, {
      toValue: score,
      duration: 1500,
      useNativeDriver: false,
    }).start();
  }, [score]);

  const getColor = () => {
    if (label === 'Recovery Mode' || label === 'RECALIBRATING') return BLUE;
    if (score > 0.75) return GREEN;
    if (score > 0.45) return YELLOW;
    return RED;
  };

  const getActionLabel = () => {
      if (!recommendation) return 'Analyzing patterns...';
      const { action, magnitude } = recommendation;
      
      if (action === 'RECALIBRATE') return 'RECALIBRATING MODEL...';
      if (action === 'HOLD') {
          const dur = stability?.duration || 0;
          return `Maintain (Stable ${dur}s)${longTermDrift >= 0 ? ' ↑' : ' ↓'}`;
      }
      
      const magPrefix = magnitude > 0 ? '+' : '';
      const magStr = magnitude !== 0 ? ` (${magPrefix}${Math.round(magnitude * 100)}%)` : '';
      
      if (action === 'INCREASE_INTENSITY') return `Intensify${magStr}`;
      if (action === 'DELOAD') return `Recovery Phase${magStr}`;
      
      return action.replace('_', ' ');
  };

  const strokeDashoffset = animatedValue.interpolate({
    inputRange: [0, 1],
    outputRange: [CIRCUM, 0],
  });

  const AnimatedCircle = Animated.createAnimatedComponent(Circle);

  return (
    <View style={styles.container}>
      <View style={styles.chartWrapper}>
        <Svg width={SIZE} height={SIZE}>
          <G rotation={-90} originX={SIZE / 2} originY={SIZE / 2}>
            <Circle
              cx={SIZE / 2}
              cy={SIZE / 2}
              r={RADIUS}
              stroke="#222"
              strokeWidth={STROKE}
              fill="transparent"
            />
            <AnimatedCircle
              cx={SIZE / 2}
              cy={SIZE / 2}
              r={RADIUS}
              stroke={getColor()}
              strokeWidth={STROKE}
              fill="transparent"
              strokeDasharray={CIRCUM}
              strokeDashoffset={strokeDashoffset}
              strokeLinecap="round"
            />
          </G>
        </Svg>
        <View style={styles.labelWrapper}>
          <Text style={[styles.scoreText, { color: getColor() }]}>
            {Math.round(score * 100)}%
          </Text>
          <Text style={styles.statusLabel}>{label}</Text>
          <View style={styles.actionBadge}>
            <Text style={styles.actionText}>{getActionLabel()}</Text>
          </View>
        </View>
      </View>

      <View style={styles.infoRow}>
        <View style={styles.infoBlock}>
          <Text style={styles.infoTitle}>TRAINING BLOCK</Text>
          <Text style={styles.infoValue}>Block 1 | Week {blockWeek}</Text>
        </View>
        <View style={styles.divider} />
        <View style={styles.infoBlock}>
          <Text style={styles.infoTitle}>PHASE</Text>
          <Text style={styles.infoValue}>
            {blockWeek === 4 ? 'DELOAD' : blockWeek === 3 ? 'PEAK' : blockWeek === 1 ? 'ACCLIMATION' : 'PUSH'}
          </Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#111',
    borderRadius: 20,
    padding: 20,
    alignItems: 'center',
    marginHorizontal: 16,
    marginVertical: 10,
    borderWidth: 1,
    borderColor: '#222',
  },
  chartWrapper: {
    width: SIZE,
    height: SIZE,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
  },
  labelWrapper: {
    position: 'absolute',
    alignItems: 'center',
  },
  scoreText: {
    fontSize: 42,
    fontWeight: '900',
    letterSpacing: -1,
  },
  statusLabel: {
    color: '#888',
    fontSize: 12,
    fontWeight: '700',
    marginTop: -4,
    textTransform: 'uppercase',
  },
  actionBadge: {
    backgroundColor: '#1E1E1E',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    marginTop: 8,
    borderWidth: 1,
    borderColor: '#333'
  },
  actionText: {
    color: '#EEE',
    fontSize: 10,
    fontWeight: '800',
  },
  infoRow: {
    flexDirection: 'row',
    width: '100%',
    paddingTop: 15,
    borderTopWidth: 1,
    borderTopColor: '#222',
    justifyContent: 'space-around',
  },
  infoBlock: {
    alignItems: 'center',
  },
  infoTitle: {
    color: '#555',
    fontSize: 10,
    fontWeight: '800',
    marginBottom: 4,
  },
  infoValue: {
    color: '#EEE',
    fontSize: 14,
    fontWeight: '700',
  },
  divider: {
    width: 1,
    height: '100%',
    backgroundColor: '#222',
  },
});
