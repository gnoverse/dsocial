import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { useNavigation, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { postTxAndRedirectToSign, selectAccount, useAppSelector } from "@gno/redux";
import { useWalletTx } from "@gno/hooks/use-wallet-tx";
import { SessionCountDown } from "@gno/components/counter/session-countdown";
import { SheetHeader } from "@gno/components/ui/sheet-header";
import { RichTextInput } from "@gno/components/ui/rich-text-input";
import { UserAvatar } from "@gno/components/ui/user-avatar";
import { SigningNote } from "@gno/components/feed/signing-note";
import { useActiveNetwork } from "@gno/utils/network-store";
import { theme } from "@gno/styles/theme";
import { useWindowOffsetY } from "@gno/hooks/use-window-offset";

export default function Search() {
  const [postContent, setPostContent] = useState("");
  // True while waiting for the indexer.
  const [indexing, setIndexing] = useState(false);

  const navigation = useNavigation();
  const router = useRouter();
  const account = useAppSelector(selectAccount);
  const network = useActiveNetwork();
  const insets = useSafeAreaInsets();
  const sheet = useWindowOffsetY();
  // const sessionInMinutes = useAppSelector(selectSessionValidUntil);

  const postTx = useWalletTx(() => {
    setIndexing(true);
    // Let the indexer see the post before showing the feed.
    setTimeout(() => router.dismissTo("/home/feed"), 3000);
  });

  useEffect(() => {
    const unsubscribe = navigation.addListener("focus", async () => {
      setPostContent("");
      setIndexing(false);
      if (!account) throw new Error("No active account");
    });
    return unsubscribe;
  }, [navigation]);

  const onPressPost = async () => {
    if (!account || !account.bech32) throw new Error("No active account: " + JSON.stringify(account));
    await postTx.send(postTxAndRedirectToSign({ callerAddressBech32: account.bech32, postContent }));
  }

  const canPost = postContent.trim() !== "";

  return (
    <View style={styles.screen} ref={sheet.ref} onLayout={sheet.onLayout}>
      <SheetHeader
        title="New post"
        onCancel={() => router.back()}
        actionLabel="Post"
        onAction={onPressPost}
        actionLoading={postTx.pending || indexing}
        actionDisabled={!canPost}
      />
      <KeyboardAvoidingView
        style={styles.screen}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={Platform.OS === "ios" ? sheet.offsetY : 0}
      >
        <ScrollView style={styles.screen} contentContainerStyle={styles.editor} keyboardShouldPersistTaps="handled">
          <UserAvatar name={account?.name} uri={account?.avatar} size={40} />
          <View style={styles.editorColumn}>
            <Text style={styles.postingAs}>
              Posting as <Text style={styles.postingAsName}>{account?.name}</Text>
            </Text>
            <RichTextInput
              value={postContent}
              onChangeText={setPostContent}
              placeholder="What's happening?"
              placeholderTextColor={theme.colors.textMuted}
              multiline
              autoCapitalize="none"
              autoCorrect={false}
              autoFocus
              accessibilityLabel="Post"
              style={styles.input}
            />
          </View>
        </ScrollView>
        <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
          <SessionCountDown time={undefined} />
          <SigningNote networkLabel={network.label} />
          <Text style={styles.notice}>Posts are stored on-chain and public.</Text>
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
  editor: {
    flexDirection: "row",
    gap: 12,
    padding: 16,
  },
  editorColumn: {
    flex: 1,
    gap: 8,
  },
  postingAs: {
    fontFamily: theme.fonts.semibold,
    fontSize: 13,
    color: theme.colors.textMuted,
  },
  postingAsName: {
    color: theme.colors.text,
  },
  input: {
    minHeight: 160,
    fontFamily: theme.fonts.regular,
    fontSize: 18,
    lineHeight: 26,
    color: theme.colors.text,
    textAlignVertical: "top",
    padding: 0,
  },
  footer: {
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth * 2,
    borderTopColor: theme.colors.line,
  },
  notice: {
    ...theme.type.meta,
    fontSize: 12,
    color: theme.colors.textMuted,
  },
});
