import React from "react";
import { View, Pressable, StyleSheet } from "react-native";
import { Colors } from "../../theme";

interface Props {
  checked: boolean;
  onPress: () => void;
  size?: number;
}

const CheckCircle: React.FC<Props> = ({ checked, onPress, size = 20 }) => {
  const sizeStyle = { width: size, height: size, borderRadius: size / 2 };
  return (
    <Pressable onPress={onPress} style={styles.container}>
      <View style={[styles.circle, sizeStyle, checked && styles.filled]} />
    </Pressable>
  );
};

export default CheckCircle;

const styles = StyleSheet.create({ // @allow-raw-styles
  container: {
    paddingRight: 8,
  },
  circle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: "#D1D1D6",
  },
  filled: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
});
