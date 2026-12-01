import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text as RNText, View, Alert as RNAlert } from "react-native";
import React, { useEffect, useRef, useState } from "react";
import { useNavigation, useRouter } from "expo-router";
import { useFeed } from "@gno/hooks/use-feed";
import Layout from "@gno/components/layout";
import { Post } from "@gno/types";
import { gnodTxAndRedirectToSign, selectAccount, selectIsGuest, setPostToReply, useAppDispatch, useAppSelector } from "@gno/redux";
import Alert from "@gno/components/alert";
import Text from "@gno/components/text";
import { FeedView } from "@gno/components/view";
import { useWalletTx } from "@gno/hooks/use-wallet-tx";
import { useActiveNetwork } from "@gno/utils/network-store";
import Ionicons from "@expo/vector-icons/Ionicons";
import { ScreenHeader } from "@gno/components/ui/screen-header";
import { UserAvatar } from "@gno/components/ui/user-avatar";
import { Fab } from "@gno/components/ui/fab";
import { PillButton } from "@gno/components/ui/pill-button";
import { theme } from "@gno/styles/theme";
import { useNotificationContext } from "@gno/provider/notification-provider";

export default function Page() {
  const [totalPosts, setTotalPosts] = useState(0);
  const [error, setError] = useState<unknown | Error | undefined>(undefined);
  const [isLoading, setIsLoading] = useState(true);

  const router = useRouter();
  const navigation = useNavigation();
  const feed = useFeed();
  const listRef = useRef<FlatList<Post>>(null);
  const dispatch = useAppDispatch();

  const account = useAppSelector(selectAccount);
  const guest = useAppSelector(selectIsGuest);
  const push = useNotificationContext();

  // Open the thread of a tapped notification, or offer notifications once.
  useEffect(() => {
    if (account) push.onFeedShown();
  }, [account?.bech32]);
  const network = useActiveNetwork();

  const fetchData = async () => {
    if (!account) return;
    setError(undefined);
    setIsLoading(true);
    try {
      // Without an indexer, there is no feed to fetch. See below.
      if (network.indexer) {
        const total = await feed.fetchCount(account.bech32);
        setTotalPosts(total);
      }
    } catch (error) {
      RNAlert.alert("Error while fetching posts.", " " + error);
      console.error(error);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    return navigation.addListener("focus", fetchData);
  }, [navigation, account, network]);

  const gnodTx = useWalletTx(fetchData);

  const onPressPost = () => {
    router.navigate({ pathname: "/post" });
  };

  const onPress = async (p: Post) => {
    await dispatch(setPostToReply(p));
    router.navigate({ pathname: "/post/[post_id]" });
  };

  const onGnod = async (post: Post) => {
    if (!account) throw new Error("No active account");
    await gnodTx.send(gnodTxAndRedirectToSign({ post, callerAddressBech32: account.bech32 }));
  };

  if (isLoading)
    return (
      <Layout.Container>
        <Layout.Body>
          <ActivityIndicator size="large" color={theme.colors.action} />
        </Layout.Body>
      </Layout.Container>
    );

  if (error)
    return (
      <Layout.Container>
        <Layout.Body>
          <Alert severity="error" message="Error while fetching posts, please, check the logs." />
        </Layout.Body>
      </Layout.Container>
    );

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
        }
      />
      {network.indexer ? (
        <FeedView totalPosts={totalPosts} onPress={onPress} onGnod={onGnod} bech32={account.bech32} type="userFeed" listRef={listRef} />
      ) : (
        <View style={styles.noIndexer}>
          <Text.Body>The feed needs an indexer, and none is set for the network "{network.label}".</Text.Body>
          <PillButton title="Network settings" onPress={() => router.navigate("/network")} variant="primary" />
        </View>
      )}
      {guest ? null : <Fab onPress={onPressPost} accessibilityLabel="New post" />}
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
