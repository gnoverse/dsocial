import { StyleProp, StyleSheet, Text, View, ViewStyle } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { theme } from "@gno/styles/theme";
import { plural } from "@gno/utils/format";

interface Props {
  replyCount: number;
  style?: StyleProp<ViewStyle>;
}

function RepliesLabel({ replyCount, style }: Props) {
  return (
    <View style={[styles.row, style]} accessible accessibilityLabel={`${replyCount} ${plural(replyCount, "reply", "replies")}`}>
      <Ionicons name="chatbubble-outline" size={18} color={theme.colors.textMuted} />
      <Text style={styles.count}>{replyCount}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 32 },
  count: { ...theme.type.meta, color: theme.colors.textMuted },
});

export default RepliesLabel;
