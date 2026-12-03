import { useCallback, useEffect, useRef, useState } from "react";
import { router, useLocalSearchParams, useNavigation } from "expo-router";
import { HashtagView } from "@gno/components/view";
import type { FeedController } from "@gno/components/view/feed/feed-view";
import { Post } from "@gno/types";
import {
  gnodTxAndRedirectToSign,
  selectAccount,
  setPostToReply,
  useAppDispatch,
  useAppSelector,
} from "@gno/redux";
import { useFeed } from "@gno/hooks/use-feed";
import { useWalletTx } from "@gno/hooks/use-wallet-tx";
import ErrorView from "@gno/components/view/account/no-account-view";
import { StyleSheet, View } from "react-native";
import { ScreenHeader, HeaderBackButton } from "@gno/components/ui/screen-header";
import { theme } from "@gno/styles/theme";
import { demoStore } from "@gno/demo/use-demo";

// Show the posts with the hashtag. Navigate here with
// router.navigate({ pathname: "/hashtag/[hashtag]", params: { hashtag } }) where hashtag is without the '#'.
export default function Page() {
  // Demo mode's guide: the user opened a hashtag (a no-op outside demo mode).
  useEffect(() => demoStore.emit("hashtag.opened"), []);
  const { hashtag } = useLocalSearchParams<{ hashtag: string }>();

  const [error, setError] = useState<string | undefined>(undefined);
  const [totalPosts, setTotalPosts] = useState<number | undefined>(undefined);

  const navigation = useNavigation();
  const feed = useFeed();
  const dispatch = useAppDispatch();

  const currentUser = useAppSelector(selectAccount);
  const feedController = useRef<FeedController>(null);

  useEffect(() => {
    const unsubscribe = navigation.addListener("focus", async () => {
      await fetchData();
    });
    return unsubscribe;
  }, [hashtag]);

  const fetchData = useCallback(async () => {
    if (!hashtag) return;

    try {
      setError(undefined);
      // Set startIndex and endIndex to 0 to just get the n_posts.
      const r = await feed.fetchHashtagPosts(hashtag, 0, 0);
      setTotalPosts(r.n_posts);
    } catch (error: unknown | Error) {
      console.error(error);
      setError("" + error);
    }
  }, [hashtag]);

  const gnodTx = useWalletTx(() => {
    feedController.current?.refresh();
  });

  const onGnod = async (post: Post) => {
    console.log("gnodding post: ", post);
    if (!currentUser) throw new Error("No active account");

    await gnodTx.send(gnodTxAndRedirectToSign({ post, callerAddressBech32: currentUser.bech32 }));
  };

  const onPressPost = async (item: Post) => {
    await dispatch(setPostToReply(item));
    // The post may be a reply, so use the owner of its thread, not its creator.
    router.navigate({ pathname: "/post/[post_id]", params: { post_id: item.id, address: item.user_posts_addr } });
  };

  return (
    <View style={styles.screen}>
      <ScreenHeader title={hashtag ? `#${hashtag}` : ""} left={<HeaderBackButton />} />
      {/* Only until the first count: counting again (coming back here) leaves the feed where it is. */}
      {error || !hashtag || totalPosts === undefined ? (
        <ErrorView message={error} />
      ) : (
        <HashtagView hashtag={hashtag} totalPosts={totalPosts} onGnod={onGnod} onPressPost={onPressPost} feedController={feedController} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: theme.colors.white,
  },
});
