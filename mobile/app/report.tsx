import { useState } from "react";
import { KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { reportAccountTx, reportFeedback, reportPostTx, selectAccount, selectIsGuest, useAppDispatch, useAppSelector } from "@gno/redux";
import { useWalletTx } from "@gno/hooks/use-wallet-tx";
import { SheetHeader } from "@gno/components/ui/sheet-header";
import { useActiveNetwork } from "@gno/utils/network-store";
import { checkReport, REASONS, type ReasonKey } from "@gno/moderation/reasons";
import { reportEmailUrl, type ReportTarget } from "@gno/moderation/report-email";
import { theme } from "@gno/styles/theme";
import { REPORT_EMAIL } from "@gno/constants/contact";

export default function Page() {
  const params = useLocalSearchParams<{
    kind?: string;
    userPostsAddr?: string;
    threadId?: string;
    postId?: string;
    address?: string;
    name?: string;
  }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const network = useActiveNetwork();
  const dispatch = useAppDispatch();
  const account = useAppSelector(selectAccount);
  const guest = useAppSelector(selectIsGuest);

  const [reason, setReason] = useState<ReasonKey | undefined>(undefined);
  const [comment, setComment] = useState("");

  const target: ReportTarget | undefined =
    params.kind === "post" && params.userPostsAddr && Number.isFinite(parseInt(params.threadId ?? "", 10)) && Number.isFinite(parseInt(params.postId ?? "", 10))
      ? {
          kind: "post",
          userPostsAddr: params.userPostsAddr,
          threadId: Number(params.threadId),
          postId: Number(params.postId),
          authorName: params.name ?? "",
        }
      : params.kind === "account" && params.address
        ? { kind: "account", address: params.address, name: params.name ?? "" }
        : undefined;

  const reportTx = useWalletTx(() => router.back());
  const error = checkReport(reason, comment);
  // "Choose a reason." says nothing the list doesn't, but a comment too long is worth saying at once.
  const commentError = reason ? error : checkReport("spam", comment);

  const onAction = async () => {
    if (!target || !reason || error) return;
    if (guest) {
      try {
        await Linking.openURL(reportEmailUrl({ target, reason, comment, network }));
      } catch {
        dispatch(reportFeedback("error", `No mail app found. Write to ${REPORT_EMAIL}.`));
        return;
      }
      router.back();
      return;
    }
    if (!account) return;
    const args = { reason, comment, callerAddressBech32: account.bech32 };
    await reportTx.send(target.kind === "post" ? reportPostTx({ target, ...args }) : reportAccountTx({ target, ...args }), "safety");
  };

  const title = target?.kind === "account" ? `Report @${target.name}` : "Report post";

  return (
    <View style={styles.screen}>
      <SheetHeader
        title={title}
        onCancel={() => router.back()}
        actionLabel={guest ? "Email" : "Report"}
        onAction={onAction}
        actionLoading={reportTx.pending}
        actionDisabled={!target || !!error}
      />
      <KeyboardAvoidingView style={styles.screen} behavior="height" enabled={Platform.OS === "android"}>
        <ScrollView
          style={styles.screen}
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 16 }]}
          keyboardShouldPersistTaps="handled"
        >
          <View accessibilityRole="radiogroup">
            {REASONS.map((r) => (
              <Pressable
                key={r.key}
                onPress={() => setReason(r.key)}
                accessibilityRole="radio"
                accessibilityState={{ selected: reason === r.key }}
                style={styles.reason}
              >
                <Text style={styles.reasonLabel}>{r.label}</Text>
                <Ionicons
                  name={reason === r.key ? "radio-button-on" : "radio-button-off"}
                  size={22}
                  color={reason === r.key ? theme.colors.action : theme.colors.textMuted}
                />
              </Pressable>
            ))}
          </View>
          <TextInput
            value={comment}
            onChangeText={setComment}
            placeholder={reason === "other" ? "Comment (required)" : "Comment (optional)"}
            placeholderTextColor={theme.colors.textMuted}
            multiline
            accessibilityLabel="Comment"
            style={styles.input}
          />
          {commentError ? <Text style={styles.error}>{commentError}</Text> : null}
          <Text style={styles.note}>
            {guest
              ? "Guests report by email."
              : "Your report and its comment are public on chain. Reporting is a transaction you sign in Gnokey Mobile."}
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.white },
  content: { padding: 16, gap: 12 },
  reason: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 48,
    borderBottomWidth: StyleSheet.hairlineWidth * 2,
    borderBottomColor: theme.colors.line,
  },
  reasonLabel: { fontFamily: theme.fonts.regular, fontSize: 16, color: theme.colors.text, flex: 1 },
  input: {
    minHeight: 96,
    borderWidth: 1,
    borderColor: theme.colors.line,
    borderRadius: 12,
    padding: 12,
    fontFamily: theme.fonts.regular,
    fontSize: 16,
    color: theme.colors.text,
    textAlignVertical: "top",
  },
  error: { fontFamily: theme.fonts.regular, fontSize: 14, color: theme.colors.destructive },
  note: { ...theme.type.meta, color: theme.colors.textMuted },
});
