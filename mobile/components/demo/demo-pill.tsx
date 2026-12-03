import { StyleSheet, Text, View } from "react-native";
import { theme } from "@gno/styles/theme";

/** Demo mode's mark: an amber "DEMO" pill. */
export const DEMO_AMBER = "#ffb300";

export function DemoPill() {
  return (
    <View style={styles.pill}>
      <Text style={styles.text} allowFontScaling={false}>
        DEMO
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    backgroundColor: DEMO_AMBER,
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  text: {
    fontFamily: theme.fonts.extrabold,
    fontSize: 10,
    letterSpacing: 0.6,
    color: "#3a2500",
  },
});
