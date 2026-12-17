import { RefObject, useMemo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import * as Clipboard from "expo-clipboard";
import Ionicons from "@expo/vector-icons/Ionicons";
import { Following, Post, User } from "@gno/types";
import { reportFeedback, selectIsGuest, selectViewer, useAppDispatch, useAppSelector } from "@gno/redux";
import { plural, shortAddress } from "@gno/utils/format";
import { UserAvatar } from "@gno/components/ui/user-avatar";
import { PillButton } from "@gno/components/ui/pill-button";
import { theme } from "@gno/styles/theme";
import FeedView, { FeedController } from "../feed/feed-view";
import { GuideTarget } from "@gno/components/demo/guide-target";

interface Props {
  onPressFollowing: () => void;
  onPressFollowers: () => void;
  onPressFollow: (address: string) => void;
  onPressUnfollow: (address: string) => void;
  onPressUnblock: (address: string) => void;
  unblocking?: boolean;
  onPressPost: (post: Post) => void;
  onGnod: (post: Post) => void;
  user: User;
  currentUser: User;
  followers: Following[];
  following: Following[];
  totalPosts: number;
  feedController?: RefObject<FeedController | null>;
}

function AccountView(props: Props) {
  const {
    onPressFollowing,
    onPressFollowers,
    onPressFollow,
    onPressUnfollow,
    onPressUnblock,
    unblocking,
    onPressPost,
    onGnod,
    user,
    following,
    followers,
    currentUser,
    totalPosts,
    feedController,
  } = props;
  const dispatch = useAppDispatch();
  const guest = useAppSelector(selectIsGuest);

  const isFollowed = useMemo(() => followers.find((f) => f.address.toString() === currentUser.bech32) != null, [user, followers]);
  const blocked = useAppSelector(selectViewer).blocks.includes(user.bech32);
  const isSelf = user.bech32 === currentUser.bech32;

  const copyAddress = async () => {
    await Clipboard.setStringAsync(user.bech32);
    dispatch(reportFeedback("success", "Address copied"));
  };

  return (
    <View style={styles.container}>
      <View style={styles.block}>
        <View style={styles.identity}>
          <UserAvatar name={user.name} uri={user.avatar} size={72} />
          <View style={styles.identityTexts}>
            <Text style={styles.name} numberOfLines={1}>
              {user.name}
            </Text>
            <Pressable onPress={copyAddress} accessibilityRole="button" accessibilityLabel="Copy address" style={styles.address} hitSlop={8}>
              <Text style={styles.addressText}>{shortAddress(user.bech32)}</Text>
              <Ionicons name="copy-outline" size={14} color={theme.colors.textMuted} />
            </Pressable>
          </View>
        </View>

        <View style={styles.counts}>
          <Text style={styles.count}>
            <Text style={styles.countNumber}>{totalPosts}</Text> {plural(totalPosts, "post", "posts")}
          </Text>
          <Pressable onPress={onPressFollowers} accessibilityRole="button" hitSlop={8}>
            <Text style={styles.count}>
              <Text style={styles.countNumber}>{followers.length}</Text> {plural(followers.length, "follower", "followers")}
            </Text>
          </Pressable>
          <Pressable onPress={onPressFollowing} accessibilityRole="button" hitSlop={8}>
            <Text style={styles.count}>
              <Text style={styles.countNumber}>{following.length}</Text> following
            </Text>
          </Pressable>
        </View>

        {isSelf || guest ? null : blocked ? (
          <>
            <Text style={styles.blockedNote}>You blocked this account. Their posts are hidden.</Text>
            <PillButton title="Unblock" variant="outline" loading={unblocking} onPress={() => onPressUnblock(user.bech32)} />
          </>
        ) : isFollowed ? (
          <PillButton title="Unfollow" variant="outline" onPress={() => onPressUnfollow(user.bech32)} />
        ) : (
          <GuideTarget id="account.follow">
            <PillButton
              title="Follow"
              variant="primary"
              onPress={() => onPressFollow(user.bech32)}
              icon={<Ionicons name="add" size={18} color={theme.colors.white} />}
            />
          </GuideTarget>
        )}
      </View>

      {/* Every post of a blocked account would be filtered out: don't fetch them. */}
      <View style={styles.posts}>
        {blocked ? null : (
          <FeedView onPress={onPressPost} onGnod={onGnod} bech32={user.bech32} type="userPosts" controllerRef={feedController} />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.white,
  },
  block: {
    padding: 16,
    gap: 14,
    borderBottomWidth: StyleSheet.hairlineWidth * 2,
    borderBottomColor: theme.colors.line,
  },
  identity: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  identityTexts: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  name: {
    ...theme.type.name,
    color: theme.colors.text,
  },
  address: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    alignSelf: "flex-start",
  },
  addressText: {
    ...theme.type.meta,
    color: theme.colors.textMuted,
  },
  blockedNote: {
    ...theme.type.meta,
    color: theme.colors.textMuted,
  },
  counts: {
    flexDirection: "row",
    gap: 20,
  },
  count: {
    fontFamily: theme.fonts.regular,
    fontSize: 14,
    color: theme.colors.textMuted,
  },
  countNumber: {
    fontFamily: theme.fonts.bold,
    color: theme.colors.text,
  },
  posts: {
    flex: 1,
  },
});

export default AccountView;
