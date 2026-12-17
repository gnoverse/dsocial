import { StyleSheet, Text, View } from "react-native";
import { theme } from "@gno/styles/theme";

/** Above a post of the editorial account in the home feed: why it is there though the user may not follow it. */
function DsocialLabel() {
  return (
    <View style={styles.row}>
      <View style={styles.tile}>
        <Text style={styles.letter}>d</Text>
      </View>
      <Text style={styles.text} numberOfLines={1}>
        From dSocial
      </Text>
    </View>
  );
}

// The row of RepostLabel (repost-label.tsx), with dSocial's tile in place of the repeat icon.
const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 6, paddingLeft: 26, paddingBottom: 6 },
  tile: {
    width: 14,
    height: 14,
    borderRadius: 4,
    backgroundColor: theme.colors.action,
    alignItems: "center",
    justifyContent: "center",
  },
  letter: { fontFamily: theme.fonts.extrabold, fontSize: 9, lineHeight: 11, color: theme.colors.white },
  text: { ...theme.type.meta, fontSize: 12, fontFamily: theme.fonts.semibold, color: theme.colors.textMuted, flexShrink: 1 },
});

export default DsocialLabel;
