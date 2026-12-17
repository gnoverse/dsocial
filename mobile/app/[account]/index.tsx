import { useCallback, useEffect, useRef, useState } from "react";
import { router, useNavigation } from "expo-router";
import { AccountView } from "@gno/components/view";
import type { FeedController } from "@gno/components/view/feed/feed-view";
import { useSearch } from "@gno/hooks/use-search";
import { Following, Post, User } from "@gno/types";
import { postRoute } from "@gno/utils/post-route";
import { useGuideScreen } from "@gno/components/demo/use-guide-screen";
import {
  setPostToReply,
  useAppDispatch,
  useAppSelector,
  selectAccount,
  gnodTxAndRedirectToSign,
  selectIsGuest,
  selectModerationSupported,
  selectViewer,
} from "@gno/redux";
import { followTxAndRedirectToSign, selectProfileAccountName, setFollows, unfollowTxAndRedirectToSign } from "redux/features/profileSlice";
import { usePostsCount } from "@gno/hooks/use-posts-count";
import { useUserCache } from "@gno/hooks/use-user-cache";
import { useWalletTx } from "@gno/hooks/use-wallet-tx";
import ErrorView from "@gno/components/view/account/no-account-view";
import { Pressable, StyleSheet, View } from "react-native";
import { ScreenHeader, HeaderBackButton } from "@gno/components/ui/screen-header";
import { theme } from "@gno/styles/theme";
import Ionicons from "@expo/vector-icons/Ionicons";
import { ActionSheet } from "@gno/components/moderation/action-sheet";
import { accountKey } from "@gno/moderation/filter";
import { useBlock } from "@gno/hooks/use-block";
import { useWorldChanged } from "@gno/demo/demo-provider";

export default function Page() {
  const accountName = useAppSelector(selectProfileAccountName)
  // For the demo guide's Next, which follows kenji_m from his profile.
  useGuideScreen(accountName ? { kind: "account", name: accountName } : undefined);

  const [error, setError] = useState<string | undefined>(undefined);
  const [user, setUser] = useState<User | undefined>(undefined);
  const [following, setFollowing] = useState<Following[]>([]);
  const [followers, setFollowers] = useState<Following[]>([]);
  const [totalPosts, setTotalPosts] = useState<number>(0);

  const navigation = useNavigation();
  const postsCount = usePostsCount();
  const search = useSearch();
  const userCache = useUserCache();
  const dispatch = useAppDispatch();

  const currentUser = useAppSelector(selectAccount);
  const guest = useAppSelector(selectIsGuest);
  // A guest's account isn't theirs: it only provides their feed.
  const ownAddress = guest ? undefined : currentUser?.bech32;
  const supported = useAppSelector(selectModerationSupported);
  const viewer = useAppSelector(selectViewer);
  const [menuOpen, setMenuOpen] = useState(false);
  const feedController = useRef<FeedController>(null);
  const blockTx = useBlock();

  useEffect(() => {
    const unsubscribe = navigation.addListener("focus", async () => {
      await fetchData();
    });
    return unsubscribe;
  }, [accountName, ownAddress]);

  const fetchData = useCallback(async () => {
    console.log("fetchData", accountName);
    if (!accountName) return;

    try {
      // A registered name, or the address of an account without one (as search lists it).
      const response = await search.getJsonUserByName(accountName, ownAddress);

      if (!response) {
        setUser(undefined);
        setError(`The account '${accountName}' does not exist or was hidden by moderation.`);
        return;
      } else {
        // TODO: add avatar to indexer and avoid querying on chain
        const user = await userCache.getUser(response.bech32);
        response.avatar = user.avatar;
        setUser(response);
      }

      const { followers } = await search.GetJsonFollowers(response.bech32);
      setFollowers(followers);

      const { following } = await search.GetJsonFollowing(response.bech32);
      setFollowing(following);

      setTotalPosts(await postsCount.fetchPostsCount(response.bech32));

      const enrichFollows = async (follows: Following[]) => {
        for await (const item of follows) {
          item.user = await userCache.getUser(item.address);
        }
      };

      await enrichFollows(following);
      await enrichFollows(followers);

      dispatch(setFollows({ followers, following }));
    } catch (error: unknown | Error) {
      console.log(error);
    }
  }, [accountName, ownAddress]);

  useWorldChanged(() => fetchData());

  const walletTx = useWalletTx(() => {
    fetchData();
    // A gnod shows on its post, without moving the feed.
    feedController.current?.refresh();
  });

  const onPressFollowing = () => {
    router.navigate({ pathname: "account/following" });
  };

  const onPressFollowers = async () => {
    router.navigate({ pathname: "account/followers" });
  };

  const onPressFollow = async (address: string) => {
    if (!currentUser) throw new Error("No active account");
    await walletTx.send(followTxAndRedirectToSign({ address, callerAddressBech32: currentUser.bech32 }));
  };

  const onPressUnfollow = async (address: string) => {
    if (!currentUser) throw new Error("No active account");
    await walletTx.send(unfollowTxAndRedirectToSign({ address, callerAddressBech32: currentUser.bech32 }));
  };

  const onGnod = async (post: Post) => {
    console.log("gnodding post: ", post);
    if (!currentUser) throw new Error("No active account");

    await walletTx.send(gnodTxAndRedirectToSign({ post, callerAddressBech32: currentUser.bech32 }));
  };

  const onPressPost = async (item: Post) => {
    await dispatch(setPostToReply(item));
    router.navigate(postRoute(item));
  };

  // A guest reports by email (the account which provides their feed isn't theirs). A signed-in user: not on their
  // own profile, and on a realm with moderation.
  const canReport = !!user && (guest || (user.bech32 !== currentUser?.bech32 && supported));
  const blocked = !!user && viewer.blocks.includes(user.bech32);
  const reported = !!user && viewer.reported.includes(accountKey(user.bech32));
  const onPressReport = () => {
    if (!user) return;
    router.navigate({ pathname: "/report", params: { kind: "account", address: user.bech32, name: user.name } });
  };
  const menuItem = guest
    ? { label: "Report by email", icon: "mail-outline" as const, onPress: onPressReport }
    : reported
      ? { label: "Reported", icon: "flag" as const, disabled: true, onPress: () => {} }
      : { label: `Report @${user?.name ?? ""}`, icon: "flag-outline" as const, destructive: true, onPress: onPressReport };

  const blockItem = blocked
    ? { label: `Unblock @${user?.name ?? ""}`, disabled: blockTx.pending, icon: "checkmark-circle-outline" as const, onPress: () => user && void blockTx.unblock(user.bech32) }
    : {
        label: `Block @${user?.name ?? ""}`,
        disabled: blockTx.pending,
        icon: "ban-outline" as const,
        destructive: true,
        onPress: () => user && void blockTx.block(user.bech32, user.name),
      };
  // A realm with moderation only (a guest is asked to sign in).
  const menuItems = supported ? [menuItem, blockItem] : [menuItem];

  return (
    <View style={styles.screen}>
      <ScreenHeader
        title={user?.name ?? accountName ?? ""}
        left={<HeaderBackButton />}
        right={
          canReport ? (
            <Pressable onPress={() => setMenuOpen(true)} accessibilityRole="button" accessibilityLabel="More" style={styles.more}>
              <Ionicons name="ellipsis-horizontal" size={22} color={theme.colors.text} />
            </Pressable>
          ) : undefined
        }
      />
      <ActionSheet visible={menuOpen} items={menuItems} onClose={() => setMenuOpen(false)} />
      {/* The loading screen only until the account is known: loading again (coming back here) leaves the feed where it is. */}
      {error || !user || !currentUser ? (
        <ErrorView message={error} />
      ) : (
        <AccountView
          user={user}
          currentUser={currentUser}
          totalPosts={totalPosts}
          feedController={feedController}
          following={following}
          followers={followers}
          onGnod={onGnod}
          onPressPost={onPressPost}
          onPressFollowing={onPressFollowing}
          onPressFollowers={onPressFollowers}
          onPressFollow={onPressFollow}
          onPressUnfollow={onPressUnfollow}
          unblocking={blockTx.pending}
          onPressUnblock={(address) => void blockTx.unblock(address)}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  more: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  screen: {
    flex: 1,
    backgroundColor: theme.colors.white,
  },
});
