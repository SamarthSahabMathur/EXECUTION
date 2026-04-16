import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Animated, Dimensions } from 'react-native';
import Svg, { Circle, G } from 'react-native-svg';

const { width } = Dimensions.get('window');
const SIZE = width * 0.45;
const STROKE = 12;
const RADIUS = (SIZE - STROKE) / 2;
const CIRCUM = 2 * Math.PI * RADIUS;

const GOLD = '#F5C518';
const GREEN = '#4CD964';
const YELLOW = '#FFCC00';
const RED = '#FF3B30';
const BLUE = '#5AC8FA'; // Recovery Mode

interface Props {
  score: number; // 0.0 to 1.0
  label: string;
  blockWeek: number;
}

export default function ReadinessDashboard({ score, label, blockWeek }: Props) {
  const animatedValue = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(animatedValue, {
      toValue: score,
      duration: 1500,
      useNativeDriver: false, // strokeDashoffset is not a native-supported property
    }).start();
  }, [score]);

  const getColor = () => {
    if (label === 'Recovery Mode') return BLUE;
    if (score > 0.75) return GREEN;
    if (score > 0.45) return YELLOW;
    return RED;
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
          <G rotation="-90" origin={`${SIZE / 2}, ${SIZE / 2}`}>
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
