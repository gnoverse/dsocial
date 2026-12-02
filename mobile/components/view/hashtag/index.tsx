import { StyleSheet, Text, View } from "react-native";
import { Post } from "@gno/types";
import { theme } from "@gno/styles/theme";
import { RefObject } from "react";
import FeedView, { FeedController } from "../feed/feed-view";

interface Props {
  onPressPost: (post: Post) => void;
  onGnod: (post: Post) => void;
  // The hashtag without the '#'.
  hashtag: string;
  totalPosts: number;
  feedController?: RefObject<FeedController | null>;
}

// Show the posts from all users with the hashtag. The screen's header shows the hashtag.
function HashtagView(props: Props) {
  const { onPressPost, onGnod, hashtag, totalPosts, feedController } = props;

  return (
    <View style={styles.container}>
      <Text style={styles.count}>
        <Text style={styles.countNumber}>{totalPosts}</Text> {totalPosts === 1 ? "post" : "posts"}
      </Text>
      <FeedView onPress={onPressPost} onGnod={onGnod} hashtag={hashtag} type="hashtagPosts" controllerRef={feedController} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.white,
  },
  count: {
    fontFamily: theme.fonts.regular,
    fontSize: 14,
    color: theme.colors.textMuted,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth * 2,
    borderBottomColor: theme.colors.line,
  },
  countNumber: {
    fontFamily: theme.fonts.bold,
    color: theme.colors.text,
  },
});

export default HashtagView;
