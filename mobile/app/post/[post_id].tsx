import { useEffect, useMemo, useRef, useState } from "react";
import { useLocalSearchParams, useNavigation, useRouter } from "expo-router";
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Platform, StyleSheet, View } from "react-native";
import {
  gnodTxAndRedirectToSign,
  replyTxAndRedirectToSign,
  selectAccount,
  selectIsGuest,
  selectPostToReply,
  selectViewer,
  setPostToReply,
  useAppDispatch,
  useAppSelector,
} from "@gno/redux";
import { isVisibleTo } from "@gno/moderation/filter";
import { isRoutePost, postRoute } from "@gno/utils/post-route";
import Alert from "@gno/components/alert";
import { describeCaught } from "@gno/utils/describe-error";
import { orderReplies } from "@gno/utils/reply-order";
import { PostCard, usePostNavigation } from "@gno/components/feed/post-card";
import { OpenedPost } from "@gno/components/feed/opened-post";
import { usePostCover } from "@gno/components/moderation/covered-post";
import { ReplyComposer } from "@gno/components/feed/reply-composer";
import { ScreenHeader, HeaderBackButton } from "@gno/components/ui/screen-header";
import { Post } from "@gno/types";
import { useFeed } from "@gno/hooks/use-feed";
import { useWalletTx } from "@gno/hooks/use-wallet-tx";
import { useWorldChanged } from "@gno/demo/demo-provider";
import { demoStore, isDemo } from "@gno/demo/use-demo";
import { composerTarget, opensRepliedFirstPost, replyCardTarget } from "@gno/demo/guide/targets";
import { GuideTarget } from "@gno/components/demo/guide-target";
import { useGuideScreen } from "@gno/components/demo/use-guide-screen";
import { theme } from "@gno/styles/theme";
import { RichTextInputRef } from "@gno/components/ui/rich-text-input";
import { useSafeAreaInsets } from "react-native-safe-area-context";

function Page() {
  // `text`: an answer to start from (the demo guide's Next opens a reply with one).
  const params = useLocalSearchParams<{ post_id?: string; address?: string; text?: string }>();
  const [replyContent, setReplyContent] = useState(params.text ?? "");
  const [error, setError] = useState<string | undefined>(undefined);
  const [loading, setLoading] = useState(false);
  const [thread, setThread] = useState<Post[]>([]);
  const viewer = useAppSelector(selectViewer);
  // Hidden stubs stay (isVisibleTo keeps them): the thread shows "Hidden by moderation".
  const replies = useMemo(() => thread.filter((p) => isVisibleTo(p, viewer)), [thread, viewer]);

  // The opened post is one global: keep this screen's own when a reply opened above it takes the global.
  const opened = useAppSelector(selectPostToReply);
  const own = useRef(opened);
  if (opened && isRoutePost(params, opened)) own.current = opened;
  const post = own.current;
  const cover = usePostCover(post);
  // This screen's post with the counts fetched again with its replies (fetchData).
  const [refreshed, setRefreshed] = useState<Post | undefined>(undefined);
  const fresh = (p: Post): Post =>
    refreshed && String(refreshed.id) === String(p.id) && refreshed.user_posts_addr === p.user_posts_addr ? refreshed : p;
  const router = useRouter();
  const dispatch = useAppDispatch();
  // For the demo guide's Next, which answers with what the field holds.
  useGuideScreen(
    post
      ? {
          kind: "post",
          post: { user_posts_addr: post.user_posts_addr, thread_id: post.thread_id, id: post.id },
          text: replyContent,
          sent: () => setReplyContent(""),
        }
      : undefined
  );
  const account = useAppSelector(selectAccount);
  const guest = useAppSelector(selectIsGuest);
  const navigation = useNavigation();
  const replyInputRef = useRef<RichTextInputRef>(null);
  const insets = useSafeAreaInsets();

  const feed = useFeed();
  const { openRepost } = usePostNavigation();

  useEffect(() => {
    const unsubscribe = navigation.addListener("focus", async () => {
      await fetchData();
    });
    return unsubscribe;
  }, [navigation]);

  useEffect(() => {
    fetchData();
    openedRepliedFirstPost();
  }, [post]);

  // Demo mode's guide: the user reads the reply to their first post (now, or when it arrives while they are here).
  const openedRepliedFirstPost = () => {
    const world = demoStore.get().world;
    if (post && world && opensRepliedFirstPost(post, world)) demoStore.emit("reply.opened");
  };

  const fetchData = async () => {
    if (!post) return;

    console.log("fetching post: ", post.user_posts_addr, post.thread_id, post.id);
    setLoading(true);
    try {
      const [thread, fresh] = await Promise.all([feed.fetchThread(post), feed.refreshPost(post)]);
      setThread(orderReplies(thread.data, String(post.user.address)));
      setRefreshed(fresh);
    } catch (error) {
      console.error("failed on [post_id].tsx screen", error);
      setError(describeCaught(error));
    } finally {
      setLoading(false);
    }
  };

  // In demo mode the world's change refetches, own actions included (so onCommitted doesn't too).
  useWorldChanged(() => {
    fetchData();
    openedRepliedFirstPost();
  });

  // Demo mode's guide: the reply field (inert outside demo mode). Re-read when the world changes (fetchData renders).
  const world = demoStore.get().world;
  const composerId = world && post ? composerTarget(post, world) : "thread.composer";

  const replyTx = useWalletTx(() => {
    setReplyContent("");
    if (!isDemo()) fetchData();
  });

  const gnodTx = useWalletTx(() => {
    if (!isDemo()) fetchData();
  });

  const onPressReply = async () => {
    if (!post) return;

    setError(undefined);

    if (!account) throw new Error("No active account"); // never happens, but just in case

    await replyTx.send(replyTxAndRedirectToSign({ post, replyContent, callerAddressBech32: account.bech32 }));
  };

  // A reply opens on its own screen, above this one: its replies, and a field that answers it.
  const onPressPost = async (reply: Post) => {
    await dispatch(setPostToReply(reply));
    router.push(postRoute(reply));
  };

  const onGnod = async (post: Post) => {
    if (!account) throw new Error("No active account");
    await gnodTx.send(gnodTxAndRedirectToSign({ post, callerAddressBech32: account.bech32 }));
  };

  if (!post || !post.user) {
    return (
      <View style={styles.screen}>
        <ScreenHeader title="Post" left={<HeaderBackButton />} />
        <View style={styles.errorBox}>
          <Alert severity="error" message={`Can't load the posts. ${error}`} />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <ScreenHeader title="Post" left={<HeaderBackButton />} />
      <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === "ios" ? "padding" : "height"}>
        <FlatList
          style={styles.screen}
          data={loading ? [] : replies}
          keyExtractor={(item) => `${item.id}`}
          keyboardShouldPersistTaps="handled"
          // Without the reply field (guest), keep the last reply above the home indicator.
          contentContainerStyle={guest || cover.covered ? { paddingBottom: insets.bottom } : undefined}
          ListHeaderComponent={
            <OpenedPost post={fresh(post)} cover={cover} onGnod={onGnod} onPressRepost={openRepost} onPressReply={() => replyInputRef.current?.focus()} />
          }
          ListFooterComponent={loading ? <ActivityIndicator style={styles.loading} color={theme.colors.action} /> : undefined}
          renderItem={({ item }) => {
            const welcome = world ? replyCardTarget(item, world) : undefined;
            return <PostCard post={item} variant="reply" onPress={onPressPost} onGnod={onGnod} guide={welcome ? { card: welcome } : undefined} />;
          }}
        />
        {error ? (
          <View style={styles.errorBox}>
            <Alert severity="error" message={error} />
          </View>
        ) : null}
        {/* A covered post (reported, or with a muted word) has no actions until Unhide. */}
        {guest || cover.covered ? null : (
          <GuideTarget id={composerId}>
            <ReplyComposer
              replyToName={post.user.name}
              value={replyContent}
              onChangeText={setReplyContent}
              onSend={onPressReply}
              sending={replyTx.pending}
              author={account}
              inputRef={replyInputRef}
            />
          </GuideTarget>
        )}
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: theme.colors.white,
  },
  loading: {
    paddingTop: 32,
  },
  errorBox: {
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
});

export default Page;
