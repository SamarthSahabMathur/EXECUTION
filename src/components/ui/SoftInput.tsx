import React from "react";
import { TextInput, StyleSheet, View, TextInputProps } from "react-native";
import { Colors, Radius, Spacing } from "../../theme";

interface Props extends TextInputProps {
  value: string;
  onChangeText: (t: string) => void;
}

const SoftInput: React.FC<Props> = ({ value, onChangeText, ...rest }) => {
  return (
    <View style={styles.wrapper}>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholderTextColor={Colors.textSecondary}
        style={styles.input}
        keyboardType="numeric"
        {...rest}
      />
    </View>
  );
};

export default SoftInput;

const styles = StyleSheet.create({ // @allow-raw-styles
  wrapper: {
    backgroundColor: Colors.card,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
    height: 52,

    // very subtle depth (keep this light)
    shadowColor: "#000",
    shadowOpacity: 0.03,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  input: {
    flex: 1,
    color: Colors.textPrimary,
    fontSize: 16,
  },
});
