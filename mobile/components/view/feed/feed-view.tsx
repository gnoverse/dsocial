import React, { RefObject, useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, FlatList, StyleSheet, View, RefreshControl } from "react-native";
import { useFocusEffect } from "expo-router";
import { useFeed } from "@gno/hooks/use-feed";
import Alert from "@gno/components/alert";
import { reportFeedback, useAppDispatch } from "@gno/redux";
import { describeCaught } from "@gno/utils/describe-error";
import { newerRange, newestRange, olderRange, postKey, withoutDuplicates, type Range } from "@gno/utils/feed-pages";
import { Post } from "@gno/types";
import { theme } from "@gno/styles/theme";
import EmptyFeedList from "@gno/components/feed/empty-feed-list";
import { PostCard } from "@gno/components/feed/post-card";
import { useDemo } from "@gno/demo/use-demo";
import { guidePostTargets } from "@gno/demo/guide/targets";

/** What a screen can ask of its feed. */
export type FeedController = {
  /** Fetch the posts shown again, in place (e.g. their gnods, after a gnod). */
  refresh: () => Promise<void>;
};

type Props = {
  onPress: (item: Post) => void;
  onGnod: (item: Post) => void;
  // The user's address, for type "userPosts" or "userFeed".
  bech32?: string;
  // The hashtag (without the '#'), for type "hashtagPosts".
  hashtag?: string;
  type: "userPosts" | "userFeed" | "hashtagPosts";
  // To scroll the list from outside (e.g. tapping the feed's logo scrolls to the top).
  listRef?: RefObject<FlatList<Post> | null>;
  controllerRef?: RefObject<FeedController | null>;
};

const PAGE_SIZE = 9;

/**
 * A feed, newest first, loaded a page at a time as it scrolls. Coming back to the screen adds the posts made since, on
 * top, without moving what is being read; pulling down starts over from the newest.
 */
export default function FeedView({ onPress, onGnod, bech32 = "", hashtag = "", type, listRef, controllerRef }: Props) {
  const feed = useFeed();
  // In demo mode, the cards the guide points at.
  const world = useDemo((s) => s.world);
  const dispatch = useAppDispatch();
  const ownRef = useRef<FlatList<Post>>(null);
  const ref = listRef ?? ownRef;

  const [data, setData] = useState<Post[]>([]);
  const [error, setError] = useState<string | undefined>(undefined);
  const [loading, setLoading] = useState<"first" | "older" | undefined>(undefined);
  const [refreshing, setRefreshing] = useState(false);

  // The loaded range [bottom, top) of the feed's indexes, and its posts. Refs: the callbacks below outlive renders.
  const loaded = useRef<{ feed: string; top: number; bottom: number; posts: Post[] } | undefined>(undefined);
  const feedId = `${type}:${bech32}:${hashtag}`;
  // One operation at a time: each one reads what the previous one left.
  const queue = useRef<Promise<void>>(Promise.resolve());

  const fetchRange = async ({ start, end }: Range) => {
    if (type === "hashtagPosts") return feed.fetchHashtagPosts(hashtag, start, end);
    if (type === "userPosts") return feed.fetchThreadPosts(bech32, start, end);
    return feed.fetchFeed(bech32, start, end);
  };

  const count = async (): Promise<number> => {
    if (type === "userFeed") return feed.fetchCount(bech32);
    return (await fetchRange({ start: 0, end: 0 })).n_posts;
  };

  const show = (next: { feed: string; top: number; bottom: number; posts: Post[] }) => {
    loaded.current = { ...next, posts: withoutDuplicates(next.posts) };
    setData(loaded.current.posts);
  };

  /** Run an operation after the others. A failure shows in place of the feed if nothing is shown yet, else in a snackbar. */
  const run = (operation: () => Promise<void>) => {
    queue.current = queue.current.then(async () => {
      try {
        await operation();
        setError(undefined);
      } catch (e) {
        console.error(e);
        if (loaded.current?.feed === feedId && loaded.current.posts.length > 0) {
          dispatch(reportFeedback("error", `Can't load the posts. ${describeCaught(e)}`));
        } else {
          setError(describeCaught(e));
        }
      }
    });
    return queue.current;
  };

  const loadNewest = async () => {
    const range = newestRange(await count(), PAGE_SIZE);
    const page = await fetchRange(range);
    show({ feed: feedId, top: range.end, bottom: range.start, posts: page.data });
  };

  const loadNewer = async () => {
    const current = loaded.current;
    if (!current || current.feed !== feedId) return loadNewest();
    const next = newerRange(current.top, await count(), PAGE_SIZE);
    if (next.kind === "none") return;
    if (next.kind === "reset") return loadNewest();
    const page = await fetchRange(next);
    show({ ...current, top: next.end, posts: [...page.data, ...current.posts] });
  };

  const loadOlder = async () => {
    const current = loaded.current;
    if (!current || current.feed !== feedId) return;
    const range = olderRange(current.bottom, PAGE_SIZE);
    if (!range) return;
    const page = await fetchRange(range);
    show({ ...current, bottom: range.start, posts: [...current.posts, ...page.data] });
  };

  const reloadShown = async () => {
    const current = loaded.current;
    if (!current || current.feed !== feedId || current.bottom >= current.top) return;
    const page = await fetchRange({ start: current.bottom, end: current.top });
    show({ ...current, posts: page.data });
  };

  // On showing the screen: the first page, or the posts made since.
  useFocusEffect(
    useCallback(() => {
      if (loaded.current?.feed === feedId) {
        run(loadNewer);
        return;
      }
      loaded.current = undefined;
      setData([]);
      setLoading("first");
      run(loadNewest).then(() => setLoading(undefined));
    }, [feedId])
  );

  useEffect(() => {
    if (!controllerRef) return;
    controllerRef.current = { refresh: () => run(reloadShown) };
    return () => {
      controllerRef.current = null;
    };
  });

  const onRefresh = async () => {
    setRefreshing(true);
    await run(loadNewest);
    setRefreshing(false);
  };

  const onEndReached = () => {
    const current = loaded.current;
    if (loading || !current || current.bottom <= 0) return;
    setLoading("older");
    run(loadOlder).then(() => setLoading(undefined));
  };

  if (error && data.length === 0) {
    return (
      <View style={styles.fill}>
        <View style={styles.errorBox}>
          <Alert severity="error" message={`Can't load the posts. ${error}`} />
        </View>
      </View>
    );
  }

  if (loading === "first") {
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
      ListFooterComponent={
        loading === "older" ? (
          <View style={styles.footer}>
            <ActivityIndicator size="large" color={theme.colors.action} />
          </View>
        ) : undefined
      }
      ListEmptyComponent={<EmptyFeedList />}
      keyExtractor={postKey}
      contentContainerStyle={styles.flatListContent}
      renderItem={({ item }) => (
        <PostCard post={item} onPress={onPress} onGnod={onGnod} guide={world ? guidePostTargets(item, world) : undefined} />
      )}
      onEndReached={onEndReached}
      onEndReachedThreshold={0.1}
      // Posts added on top leave the ones being read where they are; at the top, the new ones show.
      maintainVisibleContentPosition={{ minIndexForVisible: 0, autoscrollToTopThreshold: 40 }}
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
