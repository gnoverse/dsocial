import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { ParentPost, Post } from "@gno/types";
import { selectViewer, setPostToReply, useAppDispatch, useAppSelector, setProfileAccountName } from "@gno/redux";
import { isReportedBy } from "@gno/moderation/filter";
import { isReply } from "@gno/utils/post-utils";
import { UserAvatar } from "@gno/components/ui/user-avatar";
import { theme } from "@gno/styles/theme";
import RepliesLabel from "./replies-label";
import TimeStampLabel from "./timestamp-label";
import RepostButton from "./repost-button";
import RepostLabel from "./repost-label";
import DsocialLabel from "./dsocial-label";
import GnodLabel from "./gnod-label";
import PostContentLabel from "./post-content-label";
import { HiddenPost } from "@gno/components/moderation/hidden-post";
import { PostMenuButton } from "@gno/components/moderation/post-menu";
import { GuideTarget } from "@gno/components/demo/guide-target";

const noop = () => {};

// The navigation shared by post cards: author / mention → account, hashtag → hashtag screen, repost → repost sheet.
export function usePostNavigation() {
  const router = useRouter();
  const dispatch = useAppDispatch();

  const openAccount = async (accountName: string) => {
    await dispatch(setProfileAccountName(accountName));
    router.navigate({ pathname: "account" });
  };

  // Push (not navigate) so that tapping a hashtag on the hashtag screen opens a new screen.
  // The realm makes the hashtag lowercase.
  const openHashtag = (hashtag: string) => {
    router.push({ pathname: "/hashtag/[hashtag]", params: { hashtag } });
  };

  const openRepost = async (p: Post) => {
    await dispatch(setPostToReply(p));
    router.navigate({ pathname: "/repost" });
  };

  return { openAccount, openHashtag, openRepost };
}

type PostCardProps = {
  post: Post;
  variant?: "feed" | "reply";
  onPress?: (post: Post) => void;
  onGnod?: (post: Post) => void;
  showActions?: boolean;
  /** A post of the editorial account in the home feed: "From dSocial" in place of the repost label. */
  fromDsocial?: boolean;
  /** Demo mode's guide targets in this card (see guidePostTargets). */
  guide?: { card?: string; gnod?: string; replies?: string; name?: string };
};

export function PostCard({
  post,
  variant = "feed",
  onPress = noop,
  onGnod = noop,
  showActions = true,
  fromDsocial = false,
  guide,
}: PostCardProps) {
  const { openAccount, openHashtag, openRepost } = usePostNavigation();
  const reported = isReportedBy(post, useAppSelector(selectViewer));
  const reply = variant === "reply";
  // The quoted post is hidden: nothing to repost or gnod.
  const quoteHidden = !!post.repost_parent?.hidden;
  const avatarSize = reply ? 36 : 42;
  const name = (
    <Pressable onPress={() => openAccount(post.user.name)} style={styles.nameBox} hitSlop={6}>
      <Text style={[styles.name, reply && styles.nameReply]} numberOfLines={1}>
        {post.user.name}
      </Text>
    </Pressable>
  );

  if (post.hidden || reported) {
    return (
      <View style={styles.card}>
        <HiddenPost variant="reply" reason={reported ? "reported" : "moderation"} />
      </View>
    );
  }

  const card = (
    <Pressable onPress={() => onPress(post)} style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
      {fromDsocial ? <DsocialLabel /> : <RepostLabel post={post} />}
      <View style={styles.body}>
        <Pressable onPress={() => openAccount(post.user.name)} accessibilityRole="button" accessibilityLabel={`${post.user.name}'s profile`}>
          <UserAvatar name={post.user.name} uri={post.user.avatar} size={avatarSize} />
        </Pressable>
        <View style={styles.content}>
          <View style={styles.meta}>
            {guide?.name ? <GuideTarget id={guide.name} style={styles.nameBox}>{name}</GuideTarget> : name}
            <TimeStampLabel timestamp={post.date} />
            <PostMenuButton post={post} />
          </View>
          <PostContentLabel onMentionPress={openAccount} onHashtagPress={openHashtag}>
            {post.post}
          </PostContentLabel>
          {post.repost_parent ? <QuotedPost post={post.repost_parent} onPress={onPress} /> : null}
          {showActions ? (
            <View style={styles.actions}>
              {guide?.replies ? (
                <GuideTarget id={guide.replies}>
                  <RepliesLabel replyCount={post.n_replies} />
                </GuideTarget>
              ) : (
                <RepliesLabel replyCount={post.n_replies} />
              )}
              {isReply(post) || quoteHidden ? null : <RepostButton post={post} onPressRepost={openRepost} />}
              {quoteHidden ? null : guide?.gnod ? (
                <GuideTarget id={guide.gnod}>
                  <GnodLabel post={post} onGnod={onGnod} />
                </GuideTarget>
              ) : (
                <GnodLabel post={post} onGnod={onGnod} />
              )}
            </View>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
  return guide?.card ? <GuideTarget id={guide.card}>{card}</GuideTarget> : card;
}

type QuotedPostProps = {
  post: ParentPost;
  onPress?: (post: Post) => void;
};

// A reposted post, framed inside the card of the repost.
export function QuotedPost({ post, onPress = noop }: QuotedPostProps) {
  const { openAccount, openHashtag } = usePostNavigation();
  const reported = isReportedBy(post, useAppSelector(selectViewer));
  if (post.hidden || reported) {
    return (
      <View style={styles.quote}>
        <HiddenPost variant="quote" reason={reported ? "reported" : "moderation"} />
      </View>
    );
  }
  return (
    <Pressable onPress={() => onPress(post)} style={styles.quote}>
      <View style={styles.meta}>
        <UserAvatar name={post.user.name} uri={post.user.avatar} size={20} />
        <Text style={styles.quoteName} numberOfLines={1}>
          {post.user.name}
        </Text>
        <TimeStampLabel timestamp={post.date} />
      </View>
      <PostContentLabel onMentionPress={openAccount} onHashtagPress={openHashtag}>
        {post.post}
      </PostContentLabel>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth * 2,
    borderBottomColor: theme.colors.line,
    backgroundColor: theme.colors.white,
  },
  pressed: {
    backgroundColor: theme.colors.fill,
  },
  body: {
    flexDirection: "row",
    gap: 12,
  },
  content: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  meta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  nameBox: {
    flexShrink: 1,
  },
  name: {
    fontFamily: theme.fonts.bold,
    fontSize: 15,
    color: theme.colors.text,
  },
  nameReply: {
    fontSize: 14,
  },
  actions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 28,
    paddingTop: 6,
  },
  quote: {
    marginTop: 4,
    borderWidth: 1,
    borderColor: theme.colors.line,
    borderRadius: theme.radius.quote,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 6,
  },
  quoteName: {
    fontFamily: theme.fonts.bold,
    fontSize: 13,
    color: theme.colors.text,
    flexShrink: 1,
  },
});
