import { StyleSheet, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { Post } from "@gno/types";
import { theme } from "@gno/styles/theme";

function RepostLabel({ post }: { post: Post }) {
  if (!post.repost_parent || post.repost_parent.hidden) return null;

  return (
    <View style={styles.row}>
      <Ionicons name="repeat" size={14} color={theme.colors.textMuted} />
      <Text style={styles.text} numberOfLines={1}>
        reposted from @{post.repost_parent?.user.name}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 6, paddingLeft: 26, paddingBottom: 6 },
  text: { ...theme.type.meta, fontSize: 12, fontFamily: theme.fonts.semibold, color: theme.colors.textMuted, flexShrink: 1 },
});

export default RepostLabel;
