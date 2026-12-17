import { FlatList, Pressable, StyleSheet, Text as RNText, View } from "react-native";
import React, { useEffect, useRef } from "react";
import { useRouter } from "expo-router";
import Layout from "@gno/components/layout";
import { Post } from "@gno/types";
import { postRoute } from "@gno/utils/post-route";
import { gnodTxAndRedirectToSign, selectAccount, selectIsGuest, setPostToReply, useAppDispatch, useAppSelector } from "@gno/redux";
import Alert from "@gno/components/alert";
import Text from "@gno/components/text";
import { FeedView } from "@gno/components/view";
import type { FeedController } from "@gno/components/view/feed/feed-view";
import { useWalletTx } from "@gno/hooks/use-wallet-tx";
import { isDemo, useDemo } from "@gno/demo/use-demo";
import { useWorldChanged } from "@gno/demo/demo-provider";
import { GuideTarget } from "@gno/components/demo/guide-target";
import { useActiveNetwork } from "@gno/utils/network-store";
import Ionicons from "@expo/vector-icons/Ionicons";
import { ScreenHeader } from "@gno/components/ui/screen-header";
import { UserAvatar } from "@gno/components/ui/user-avatar";
import { Fab } from "@gno/components/ui/fab";
import { PillButton } from "@gno/components/ui/pill-button";
import { theme } from "@gno/styles/theme";
import { TermsBanner } from "@gno/components/moderation/terms-banner";
import { useNotificationContext } from "@gno/provider/notification-provider";
import { useShowDsocialPosts } from "@gno/utils/dsocial-posts-store";

export default function Page() {
  const router = useRouter();
  const listRef = useRef<FlatList<Post>>(null);
  const feedController = useRef<FeedController>(null);
  const dispatch = useAppDispatch();

  const account = useAppSelector(selectAccount);
  const guest = useAppSelector(selectIsGuest);
  const push = useNotificationContext();

  // Open the thread of a tapped notification, or offer notifications once.
  useEffect(() => {
    if (account) push.onFeedShown();
  }, [account?.bech32]);
  const network = useActiveNetwork();
  const demo = useDemo((s) => s.on);
  const showDsocialPosts = useShowDsocialPosts();

  // The gnod shows on the post where it is, without moving the feed.
  // In demo mode the world's change refreshes instead, own actions included.
  const gnodTx = useWalletTx(() => {
    if (!isDemo()) feedController.current?.refresh();
  });
  // In demo mode, what changes by itself (a scripted reply, a gnod) shows without pulling.
  useWorldChanged(() => feedController.current?.refresh());

  const onPressPost = () => {
    router.navigate({ pathname: "/post" });
  };

  const onPress = async (p: Post) => {
    await dispatch(setPostToReply(p));
    router.navigate(postRoute(p));
  };

  const onGnod = async (post: Post) => {
    if (!account) throw new Error("No active account");
    await gnodTx.send(gnodTxAndRedirectToSign({ post, callerAddressBech32: account.bech32 }));
  };

  if (!account) {
    return (
      <Layout.Container>
        <Layout.Body>
          <Alert severity="error" message="No user found." />
        </Layout.Body>
      </Layout.Container>
    );
  }

  return (
    <View style={styles.screen}>
      <ScreenHeader
        left={
          <GuideTarget id="feed.profile">
            <Pressable
              onPress={() => router.navigate("/home/profile")}
              accessibilityRole="button"
              accessibilityLabel={guest ? "Guest" : "My profile"}
              style={styles.headerButton}
            >
              {guest ? (
                <View style={styles.searchCircle}>
                  <Ionicons name="person-outline" size={18} color={theme.colors.text} />
                </View>
              ) : (
                <UserAvatar name={account.name} uri={account.avatar} size={34} />
              )}
            </Pressable>
          </GuideTarget>
        }
        center={
          <Pressable
            onPress={() => listRef.current?.scrollToOffset({ offset: 0, animated: true })}
            accessibilityRole="button"
            accessibilityLabel="dSocial, scroll to top"
            style={styles.logo}
          >
            <View style={styles.logoTile}>
              <RNText style={styles.logoLetter}>d</RNText>
            </View>
            <RNText style={styles.logoText}>dSocial</RNText>
          </Pressable>
        }
        right={
          <GuideTarget id="feed.search">
            <Pressable
              onPress={() => router.navigate("/home/search")}
              accessibilityRole="button"
              accessibilityLabel="Search"
              style={styles.headerButton}
            >
              <View style={styles.searchCircle}>
                <Ionicons name="search" size={18} color={theme.colors.text} />
              </View>
            </Pressable>
          </GuideTarget>
        }
      />
      <TermsBanner />
      {network.indexer || demo ? (
        <FeedView
          onPress={onPress}
          onGnod={onGnod}
          // A guest reads the editorial account's posts alone (the indexer's feed of "").
          bech32={guest ? "" : account.bech32}
          type="userFeed"
          excludeDsocialPosts={!guest && !showDsocialPosts}
          listRef={listRef}
          controllerRef={feedController}
        />
      ) : (
        <View style={styles.noIndexer}>
          <Text.Body>The feed needs an indexer, and none is set for the network "{network.label}".</Text.Body>
          <PillButton title="Network settings" onPress={() => router.navigate("/network")} variant="primary" />
        </View>
      )}
      {guest ? null : <Fab onPress={onPressPost} accessibilityLabel="New post" guideId="feed.newPost" />}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: theme.colors.white,
  },
  headerButton: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  searchCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: theme.colors.fill,
    alignItems: "center",
    justifyContent: "center",
  },
  logo: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 44,
  },
  logoTile: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: theme.colors.action,
    alignItems: "center",
    justifyContent: "center",
  },
  logoLetter: {
    fontFamily: theme.fonts.extrabold,
    fontSize: 15,
    color: theme.colors.white,
  },
  logoText: {
    fontFamily: theme.fonts.bold,
    fontSize: 18,
    letterSpacing: -0.3,
    color: theme.colors.text,
  },
  noIndexer: {
    flex: 1,
    justifyContent: "center",
    padding: 24,
    gap: 16,
  },
});
