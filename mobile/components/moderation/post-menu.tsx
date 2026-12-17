import { useState } from "react";
import { Pressable, StyleSheet } from "react-native";
import { useRouter } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { Post } from "@gno/types";
import { selectAccount, selectIsGuest, selectModerationSupported, selectViewer, useAppSelector } from "@gno/redux";
import { contentKey } from "@gno/moderation/filter";
import { theme } from "@gno/styles/theme";
import { useBlock } from "@gno/hooks/use-block";
import { ActionSheet } from "./action-sheet";

/**
 * The "…" button of a post, and its menu. Nothing on one's own post, on a stub, or (for a signed-in user)
 * on a realm without moderation. A guest reports by email, and has no own post (the account which provides their
 * feed isn't theirs).
 */
export function PostMenuButton({ post }: { post: Post }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const account = useAppSelector(selectAccount);
  const guest = useAppSelector(selectIsGuest);
  const supported = useAppSelector(selectModerationSupported);
  const viewer = useAppSelector(selectViewer);
  const reported = viewer.reported.includes(contentKey(post));
  const blockTx = useBlock();

  if (post.hidden || (!guest && (post.creator === account?.bech32 || !supported))) return null;

  const report = () =>
    router.navigate({
      pathname: "/report",
      params: {
        kind: "post",
        userPostsAddr: post.user_posts_addr,
        threadId: String(post.thread_id),
        postId: String(post.id),
        name: post.user.name,
      },
    });

  const item = guest
    ? { label: "Report by email", icon: "mail-outline" as const, onPress: report }
    : reported
      ? { label: "Reported", icon: "flag" as const, disabled: true, onPress: () => {} }
      : { label: "Report post", icon: "flag-outline" as const, destructive: true, onPress: report };

  const blocked = viewer.blocks.includes(post.creator);
  const blockItem = blocked
    ? { label: `Unblock @${post.user.name}`, disabled: blockTx.pending, icon: "checkmark-circle-outline" as const, onPress: () => void blockTx.unblock(post.creator) }
    : { label: `Block @${post.user.name}`, disabled: blockTx.pending, icon: "ban-outline" as const, destructive: true, onPress: () => void blockTx.block(post.creator, post.user.name) };
  // A realm with moderation only (a guest is asked to sign in).
  const items = supported ? [item, blockItem] : [item];

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel="More"
        style={styles.button}
        hitSlop={4}
      >
        <Ionicons name="ellipsis-horizontal" size={18} color={theme.colors.textMuted} />
      </Pressable>
      <ActionSheet visible={open} items={items} onClose={() => setOpen(false)} />
    </>
  );
}

const styles = StyleSheet.create({
  // A 44 pt hit area which doesn't make the row taller.
  button: { width: 44, height: 44, marginVertical: -14, marginRight: -12, alignItems: "center", justifyContent: "center", marginLeft: "auto" },
});
