import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useKeyboardHeight } from "@gno/hooks/use-keyboard-visible";
import { repostTxAndRedirectToSign, selectAccount, selectPostToReply, useAppSelector } from "@gno/redux";
import { useWalletTx } from "@gno/hooks/use-wallet-tx";
import { SheetHeader } from "@gno/components/ui/sheet-header";
import { RichTextInput } from "@gno/components/ui/rich-text-input";
import { QuotedPost } from "@gno/components/feed/post-card";
import { useReportCover } from "@gno/components/moderation/reported-post";
import { SigningNote } from "@gno/components/feed/signing-note";
import { useActiveNetwork } from "@gno/utils/network-store";
import { theme } from "@gno/styles/theme";

export default function Page() {
  const post = useAppSelector(selectPostToReply);
  const cover = useReportCover(post);
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const keyboardHeight = useKeyboardHeight();
  const keyboardVisible = keyboardHeight > 0;
  const network = useActiveNetwork();

  const [replyContent, setReplyContent] = useState("");
  // True while waiting for the indexer.
  const [indexing, setIndexing] = useState(false);

  const account = useAppSelector(selectAccount);

  const repostTx = useWalletTx(() => {
    setIndexing(true);
    // Let the indexer see the repost before showing the feed.
    setTimeout(() => router.dismissTo("/home/feed"), 3000);
  });

  const onPressRepost = async () => {
    if (!post) return;

    if (!account) throw new Error("No active account");

    await repostTx.send(repostTxAndRedirectToSign({ post, replyContent, callerAddressBech32: account.bech32 }));
  };

  return (
    <View style={styles.screen}>
      <SheetHeader
        title="Repost"
        onCancel={() => router.back()}
        actionLabel="Repost"
        onAction={onPressRepost}
        actionLoading={repostTx.pending || indexing}
        actionDisabled={!post}
      />
      {/* On iOS the sheet sits at the bottom of the screen, so the keyboard covers exactly its own height. */}
      <KeyboardAvoidingView
        style={[styles.screen, Platform.OS === "ios" && { paddingBottom: keyboardHeight }]}
        behavior="height"
        enabled={Platform.OS === "android"}
      >
        <ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <RichTextInput
            value={replyContent}
            onChangeText={setReplyContent}
            placeholder="Add a comment"
            placeholderTextColor={theme.colors.textMuted}
            multiline
            autoCapitalize="none"
            autoFocus
            accessibilityLabel="Comment"
            style={styles.input}
          />
          {post ? <QuotedPost post={post} cover={cover} /> : null}
        </ScrollView>
        <View style={[styles.footer, { paddingBottom: keyboardVisible ? 12 : insets.bottom + 12 }]}>
          <SigningNote networkLabel={network.label} />
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: theme.colors.white,
  },
  content: {
    padding: 16,
    gap: 16,
  },
  input: {
    minHeight: 96,
    fontFamily: theme.fonts.regular,
    fontSize: 18,
    lineHeight: 26,
    color: theme.colors.text,
    textAlignVertical: "top",
    padding: 0,
  },
  footer: {
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth * 2,
    borderTopColor: theme.colors.line,
  },
});
