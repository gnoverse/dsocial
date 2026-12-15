import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { format } from "date-fns";
import { Post } from "@gno/types";
import { isReply } from "@gno/utils/post-utils";
import { plural, shortAddress } from "@gno/utils/format";
import { UserAvatar } from "@gno/components/ui/user-avatar";
import { theme } from "@gno/styles/theme";
import PostContentLabel from "./post-content-label";
import GnodLabel from "./gnod-label";
import RepostButton from "./repost-button";
import { QuotedPost, usePostNavigation } from "./post-card";
import { selectIsGuest, useAppSelector } from "@gno/redux";
import { CoveredText, HideAgainButton, ReportPendingPill, useReportCover, type ReportCover } from "@gno/components/moderation/reported-post";
import { PostMenuButton } from "@gno/components/moderation/post-menu";
import { GuideTarget } from "@gno/components/demo/guide-target";
import { openedPostTarget } from "@gno/demo/guide/targets";

type Props = {
  post: Post;
  /** useReportCover of this post: the screen needs it too, for its reply field. */
  cover: ReportCover;
  onGnod: (post: Post) => void;
  onPressRepost: (post: Post) => void;
  // The reply action, e.g. focus the reply field.
  onPressReply?: () => void;
};

// The post at the top of its thread: bigger text, full date, counts and an action bar.
export function OpenedPost({ post, cover, onGnod, onPressRepost, onPressReply }: Props) {
  const { openAccount, openHashtag } = usePostNavigation();
  const guest = useAppSelector(selectIsGuest);
  const quoteCover = useReportCover(post.repost_parent);
  const quoteHidden = !!post.repost_parent?.hidden || quoteCover.covered;
  const gnods = (post.repost_parent ? post.repost_parent.n_gnods : post.n_gnods) ?? 0;
  const content = cover.covered ? (
    <CoveredText text={post.post} size="large" onUnhide={cover.unhide} />
  ) : (
    <PostContentLabel size="large" onMentionPress={openAccount} onHashtagPress={openHashtag}>
      {post.post}
    </PostContentLabel>
  );
  // Demo mode's guide: the hashtag step points at a hashtag here (GuideTarget is inert outside demo mode).
  const hashtagTarget = openedPostTarget(post);

  return (
    <View style={styles.container}>
      <Pressable onPress={() => openAccount(post.user.name)} style={styles.author} accessibilityRole="button">
        <UserAvatar name={post.user.name} uri={post.user.avatar} size={46} />
        <View style={styles.authorTexts}>
          <Text style={styles.name} numberOfLines={1}>
            {post.user.name}
          </Text>
          {post.user.bech32 ? <Text style={styles.meta}>{shortAddress(post.user.bech32)}</Text> : null}
        </View>
        <PostMenuButton post={post} />
      </Pressable>

      {hashtagTarget ? <GuideTarget id={hashtagTarget}>{content}</GuideTarget> : content}
      {post.repost_parent && !cover.covered ? <QuotedPost post={post.repost_parent} cover={quoteCover} /> : null}

      <View style={styles.dateRow}>
        <Text style={styles.meta}>{format(new Date(post.date), "HH:mm · MMM d, yyyy")}</Text>
        {cover.reported ? <ReportPendingPill /> : null}
        {cover.reported && !cover.covered ? <HideAgainButton onPress={cover.hideAgain} style={styles.hideAgain} /> : null}
      </View>

      <View style={styles.counts}>
        <Text style={styles.countText}>
          <Text style={styles.countNumber}>{post.n_replies}</Text> {plural(post.n_replies, "reply", "replies")}
        </Text>
        {quoteHidden ? null : (
          <Text style={styles.countText}>
            <Text style={styles.countNumber}>{gnods}</Text> {plural(gnods, "gnod", "gnods")}
          </Text>
        )}
      </View>

      {/* A guest can't act: the counts above say it all. */}
      {guest || cover.covered ? null : (
        <View style={styles.actions}>
          <Pressable onPress={onPressReply} accessibilityRole="button" accessibilityLabel="Reply" style={styles.action}>
            <Ionicons name="chatbubble-outline" size={22} color={theme.colors.textMuted} />
          </Pressable>
          {isReply(post) || quoteHidden ? null : <RepostButton post={post} onPressRepost={onPressRepost} style={styles.action} />}
          {quoteHidden ? null : <GnodLabel post={post} onGnod={onGnod} style={styles.action} />}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 16,
    paddingTop: 16,
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth * 2,
    borderBottomColor: theme.colors.line,
  },
  author: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  authorTexts: {
    flex: 1,
    minWidth: 0,
  },
  name: {
    fontFamily: theme.fonts.bold,
    fontSize: 16,
    color: theme.colors.text,
  },
  meta: {
    ...theme.type.meta,
    color: theme.colors.textMuted,
  },
  dateRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
  },
  hideAgain: {
    marginLeft: "auto",
  },
  counts: {
    flexDirection: "row",
    gap: 16,
    paddingVertical: 12,
    borderTopWidth: StyleSheet.hairlineWidth * 2,
    borderBottomWidth: StyleSheet.hairlineWidth * 2,
    borderColor: theme.colors.line,
  },
  countText: {
    fontFamily: theme.fonts.regular,
    fontSize: 14,
    color: theme.colors.textMuted,
  },
  countNumber: {
    fontFamily: theme.fonts.bold,
    color: theme.colors.text,
  },
  actions: {
    flexDirection: "row",
    justifyContent: "space-around",
    paddingBottom: 6,
  },
  action: {
    minWidth: 44,
    minHeight: 40,
    alignItems: "center",
    justifyContent: "center",
  },
});
