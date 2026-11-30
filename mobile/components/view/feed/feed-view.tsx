import React, { RefObject, useRef, useState } from "react";
import { ActivityIndicator, FlatList, StyleSheet, View, RefreshControl } from "react-native";
import { useFeed } from "@gno/hooks/use-feed";
import Alert from "@gno/components/alert";
import { Post } from "@gno/types";
import { ScreenHeader, HeaderBackButton } from "@gno/components/ui/screen-header";
import { theme } from "@gno/styles/theme";
import EmptyFeedList from "@gno/components/feed/empty-feed-list";
import { PostCard } from "@gno/components/feed/post-card";

type Props = {
  totalPosts: number;
  onPress: (item: Post) => void;
  onGnod: (item: Post) => void;
  // The user's address, for type "userPosts" or "userFeed".
  bech32?: string;
  // The hashtag (without the '#'), for type "hashtagPosts".
  hashtag?: string;
  type: "userPosts" | "userFeed" | "hashtagPosts";
  // To scroll the list from outside (e.g. tapping the feed's logo scrolls to the top).
  listRef?: RefObject<FlatList<Post> | null>;
};

const subtractOrZero = (a: number, b: number) => Math.max(0, a - b);

export default function FeedView({ totalPosts, onPress, onGnod, bech32 = "", hashtag = "", type, listRef }: Props) {
  const pageSize = 9;
  const [startIndex, setStartIndex] = useState(subtractOrZero(totalPosts, pageSize));
  const [endIndex, setEndIndex] = useState(totalPosts);
  const [limit, setLimit] = useState(pageSize + 1);
  const [data, setData] = useState<Post[]>([]);
  const [error, setError] = useState<unknown | Error | undefined>(undefined);
  const [isLoading, setIsLoading] = useState(false);
  const [isEndReached, setIsEndReached] = useState(false);

  const feed = useFeed();
  const ownRef = useRef<FlatList<Post>>(null);
  const ref = listRef ?? ownRef;

  const [refreshing, setRefreshing] = React.useState(false);

  const onRefresh = React.useCallback(async () => {
    setRefreshing(true);

    await fetchData(bech32);

    setRefreshing(false);
  }, []);

  const handleEndReached = async () => {
    console.log("end reached", isEndReached);
    if (!isEndReached) {
      setIsEndReached(true);
      fetchData(bech32);
    }
  };

  const fetchData = async (bech32: string) => {
    setIsLoading(true);
    try {
      console.log("fetching data from %d to %d", startIndex, endIndex);
      let result;
      if (type === "hashtagPosts") {
        result = await feed.fetchHashtagPosts(hashtag, startIndex, endIndex);
      } else if (type === "userPosts") {
        result = await feed.fetchThreadPosts(bech32, startIndex, endIndex);
      } else {
        result = await feed.fetchFeed(bech32, startIndex, endIndex);
      }
      setLimit(result.n_posts);
      setStartIndex(subtractOrZero(startIndex, pageSize));
      setEndIndex(startIndex);
      setData([...data, ...result.data]);
      console.log("startIndex: %s, limit: %s", startIndex, limit);
      setIsEndReached(endIndex <= 0);
    } catch (error) {
      console.error(error);
      setError("" + error);
    } finally {
      setIsLoading(false);
    }
  };

  const renderFooter = () => {
    if (!isLoading) return null;
    return (
      <View style={styles.footer}>
        <ActivityIndicator size="large" color={theme.colors.action} />
      </View>
    );
  };

  if (error) {
    return (
      <View style={styles.fill}>
        <ScreenHeader title="Post" left={<HeaderBackButton />} />
        <View style={styles.errorBox}>
          <Alert severity="error" message="Error while fetching posts, please, check the logs." />
        </View>
      </View>
    );
  }

  if (isLoading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={theme.colors.action} />
      </View>
    );
  }

  return (
    <FlatList
      ref={ref}
      scrollToOverflowEnabled
      data={data}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      ListFooterComponent={renderFooter}
      ListEmptyComponent={<EmptyFeedList />}
      keyExtractor={(item) => `${item.id}`}
      contentContainerStyle={styles.flatListContent}
      renderItem={({ item }) => <PostCard post={item} onPress={onPress} onGnod={onGnod} />}
      onEndReached={handleEndReached}
      onEndReachedThreshold={0.1}
    />
  );
}

const styles = StyleSheet.create({
  flatListContent: {
    // Room for the new-post button.
    paddingBottom: 96,
  },
  fill: { flex: 1 },
  errorBox: { padding: 16 },
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  footer: {
    paddingVertical: 20,
    alignItems: "center",
  },
});
