import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { ParentPost, Post } from "@gno/types";
import { setPostToReply, useAppDispatch, setProfileAccountName } from "@gno/redux";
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
import { CoveredText, CoverPill, HideAgainButton, usePostCover, type PostCover } from "@gno/components/moderation/covered-post";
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
  const cover = usePostCover(post);
  const quoteCover = usePostCover(post.repost_parent);
  const reply = variant === "reply";
  // The quoted post is hidden, or covered: nothing to repost or gnod.
  const quoteHidden = !!post.repost_parent?.hidden || quoteCover.covered;
  const avatarSize = reply ? 36 : 42;
  const name = (
    <Pressable onPress={() => openAccount(post.user.name)} style={styles.nameBox} hitSlop={6}>
      <Text style={[styles.name, reply && styles.nameReply]} numberOfLines={1}>
        {post.user.name}
      </Text>
    </Pressable>
  );

  if (post.hidden) {
    return (
      <View style={styles.card}>
        <HiddenPost variant="reply" />
      </View>
    );
  }

  const card = (
    <Pressable
      onPress={() => onPress(post)}
      disabled={cover.covered}
      // Read piece by piece when covered or unhidden, for a screen reader to reach Unhide and Hide again.
      accessible={!cover.reason && !quoteCover.reason}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      {fromDsocial ? <DsocialLabel /> : <RepostLabel post={post} />}
      <View style={styles.body}>
        <Pressable onPress={() => openAccount(post.user.name)} accessibilityRole="button" accessibilityLabel={`${post.user.name}'s profile`}>
          <UserAvatar name={post.user.name} uri={post.user.avatar} size={avatarSize} />
        </Pressable>
        <View style={styles.content}>
          <View style={styles.meta}>
            {guide?.name ? <GuideTarget id={guide.name} style={styles.nameBox}>{name}</GuideTarget> : name}
            <TimeStampLabel timestamp={post.date} />
            {cover.reason ? <CoverPill reason={cover.reason} /> : null}
            <PostMenuButton post={post} />
          </View>
          {cover.covered ? (
            <CoveredText text={post.post} onUnhide={cover.unhide} />
          ) : (
            <PostContentLabel onMentionPress={openAccount} onHashtagPress={openHashtag}>
              {post.post}
            </PostContentLabel>
          )}
          {post.repost_parent && !cover.covered ? (
            <QuotedPost post={post.repost_parent} cover={quoteCover} onPress={onPress} />
          ) : null}
          {showActions && !cover.covered ? (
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
              {cover.reason ? <HideAgainButton onPress={cover.hideAgain} style={styles.hideAgain} /> : null}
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
  /** usePostCover of this post: the card around it needs it too. */
  cover: PostCover;
  onPress?: (post: Post) => void;
};

// A reposted post, framed inside the card of the repost.
export function QuotedPost({ post, cover, onPress = noop }: QuotedPostProps) {
  const { openAccount, openHashtag } = usePostNavigation();
  if (post.hidden) {
    return (
      <View style={styles.quote}>
        <HiddenPost variant="quote" />
      </View>
    );
  }
  return (
    <Pressable onPress={() => onPress(post)} disabled={cover.covered} accessible={!cover.reason} style={styles.quote}>
      <View style={styles.meta}>
        <UserAvatar name={post.user.name} uri={post.user.avatar} size={20} />
        <Text style={styles.quoteName} numberOfLines={1}>
          {post.user.name}
        </Text>
        <TimeStampLabel timestamp={post.date} />
        {cover.reason ? <CoverPill reason={cover.reason} /> : null}
      </View>
      {cover.covered ? (
        <CoveredText text={post.post} onUnhide={cover.unhide} />
      ) : (
        <PostContentLabel onMentionPress={openAccount} onHashtagPress={openHashtag}>
          {post.post}
        </PostContentLabel>
      )}
      {cover.reason && !cover.covered ? <HideAgainButton onPress={cover.hideAgain} style={styles.hideAgain} /> : null}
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
    flexWrap: "wrap",
    columnGap: 28,
    paddingTop: 6,
  },
  hideAgain: {
    marginLeft: "auto",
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
