import React from 'react';
import { View } from 'react-native';
import Svg, { Polyline, Defs, LinearGradient, Stop, Path } from 'react-native-svg';
import { Colors } from '../../theme';

interface Props {
  data: number[]; // Expects last 7 entries
  width?: number;
  height?: number;
  color?: string;
}

const WeightSparkline: React.FC<Props> = ({ 
  data, 
  width = 70, 
  height = 30, 
  color = Colors.primary 
}) => {
  if (data.length < 2) return null;

  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1; // Prevent div by zero
  const padding = height * 0.1; // 10% padding

  const points = data.map((val, i) => {
    const x = (i / (data.length - 1)) * width;
    // Invert Y because SVG Y increases downwards
    const y = padding + (height - 2 * padding) * (1 - (val - min) / range);
    return `${x},${y}`;
  }).join(' ');

  return (
    <View style={{ width, height }}>
      <Svg width={width} height={height}>
        <Polyline
          points={points}
          fill="none"
          stroke={color}
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    </View>
  );
};

export default WeightSparkline;
