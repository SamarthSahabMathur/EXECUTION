import React from "react";
import { StyleSheet } from "react-native";
import AppleText from "./AppleText";
import { Colors } from "../../theme";
import PressableCard from "./PressableCard";

interface Props {
  onPress: () => void;
}

const NewRoutineCard: React.FC<Props> = ({ onPress }) => {
  return (
    <PressableCard onPress={onPress} style={styles.card}>
      <AppleText 
        variant="title" 
        style={styles.title}
      >
        + New Routine
      </AppleText>

      <AppleText variant="caption" style={styles.subtitle}>
        Create a custom routine
      </AppleText>
    </PressableCard>
  );
};

export default NewRoutineCard;

const styles = StyleSheet.create({ // @allow-raw-styles
  card: {
    marginRight: 12,
    padding: 16,
    alignSelf: 'flex-start',
    justifyContent: "flex-start",
    width: 160,
  },
  title: {
    color: Colors.primary,
    fontSize: 16,
  },
  subtitle: {
    marginTop: 4,
  },
});
