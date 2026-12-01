import { Pressable, StyleProp, ViewStyle } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { Post } from "@gno/types";
import { theme } from "@gno/styles/theme";
import { selectIsGuest, useAppSelector } from "@gno/redux";

interface Props {
  style?: StyleProp<ViewStyle>;
  onPressRepost: (post: Post) => void;
  post: Post;
}

function RepostButton({ style, onPressRepost, post }: Props) {
  const guest = useAppSelector(selectIsGuest);

  const onPress = () => {
    if (post.repost_parent) {
      onPressRepost(post.repost_parent);
    } else {
      onPressRepost(post);
    }
  };

  if (guest) return null;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel="Repost"
      hitSlop={10}
      style={[{ minHeight: 32, justifyContent: "center" }, style]}
    >
      <Ionicons name="repeat" size={20} color={theme.colors.textMuted} />
    </Pressable>
  );
}

export default RepostButton;
