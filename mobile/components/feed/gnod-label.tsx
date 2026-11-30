import { Pressable, StyleProp, StyleSheet, Text, ViewStyle } from "react-native";
import Icons from "../icons";
import { Post } from "@gno/types";
import { theme } from "@gno/styles/theme";

interface Props {
  onGnod: (post: Post) => void;
  post: Post;
  style?: StyleProp<ViewStyle>;
}

function GnodLabel({ post, style, onGnod }: Props) {
  const isRepost = post.repost_parent;
  const gnodsCount = (isRepost ? post.repost_parent?.n_gnods : post.n_gnods) ?? 0;

  const onPress = () => {
    if (post.repost_parent) {
      onGnod(post.repost_parent);
    } else {
      onGnod(post);
    }
  };

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Gnod, ${gnodsCount} gnods`}
      hitSlop={10}
      style={[styles.row, style]}
    >
      {gnodsCount > 0 ? <Icons.Gnoded color={theme.colors.gnod} /> : <Icons.Gnod color={theme.colors.textMuted} />}
      <Text style={gnodsCount > 0 ? styles.countActive : styles.count}>{gnodsCount}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 32 },
  count: { ...theme.type.meta, color: theme.colors.textMuted },
  countActive: { ...theme.type.meta, fontFamily: theme.fonts.semibold, color: theme.colors.gnodText },
});

export default GnodLabel;
