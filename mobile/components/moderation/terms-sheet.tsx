import { useEffect, useSyncExternalStore } from "react";
import { Keyboard, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PillButton } from "@gno/components/ui/pill-button";
import { TopOverlay } from "@gno/components/demo/top-overlay";
import { acceptTermsTx, selectAccount, selectTerms, useAppSelector } from "@gno/redux";
import { useWalletTx } from "@gno/hooks/use-wallet-tx";
import { termsGate } from "@gno/moderation/terms";
import { theme } from "@gno/styles/theme";
import { TermsText } from "./terms-text";

/**
 * The terms to accept before an action, while an action waits on termsGate (see useWalletTx). "Accept and sign" has
 * the wallet sign AcceptTerms; once it is in a block, the waiting actions go on. Cancel, the backdrop or a failed
 * transaction drop them.
 *
 * Over every screen, modal screens included (an action can start in the composer), like the demo's WalletSheet.
 */
export function TermsSheet() {
  const open = useSyncExternalStore(termsGate.subscribe, termsGate.isOpen);
  const terms = useAppSelector(selectTerms);
  const account = useAppSelector(selectAccount);
  const insets = useSafeAreaInsets();

  // The waiting actions go on without checking the terms again; the state (the acceptance, or terms which changed
  // on chain after a refusal) is loaded again meanwhile, see moderationReloader.
  const acceptTx = useWalletTx(
    () => termsGate.answer(true),
    () => termsGate.answer(false)
  );

  // The keyboard's window would cover the sheet.
  useEffect(() => {
    if (open) Keyboard.dismiss();
  }, [open]);

  if (!open) return null;

  const onCancel = () => termsGate.answer(false);
  const onAccept = () => {
    if (!account) return;
    // The terms shown are the ones signed: the realm's hash when they changed on chain.
    acceptTx.send(acceptTermsTx({ hash: terms.hash, callerAddressBech32: account.bech32 }), "none");
  };

  return (
    <TopOverlay modal>
      <View style={styles.backdrop}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={acceptTx.pending ? undefined : onCancel}
          accessibilityLabel="Cancel"
        />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]}>
          <View style={styles.grabber} />
          <Text style={styles.title} accessibilityRole="header">
            Terms of use
          </Text>
          <TermsText text={terms.text} style={styles.text} />
          <View style={styles.footer}>
            <Text style={styles.note}>Accepting is a public transaction you sign in Gnokey Mobile.</Text>
            <PillButton title="Accept and sign" variant="primary" size="lg" onPress={onAccept} loading={acceptTx.pending} />
            <PillButton title="Cancel" variant="neutral" size="lg" onPress={onCancel} disabled={acceptTx.pending} />
          </View>
        </View>
      </View>
    </TopOverlay>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(4,13,32,0.45)" },
  sheet: {
    height: "88%",
    backgroundColor: theme.colors.white,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingTop: 10,
  },
  grabber: {
    alignSelf: "center",
    width: 36,
    height: 5,
    borderRadius: 3,
    backgroundColor: theme.colors.line,
    marginBottom: 12,
  },
  title: { ...theme.type.name, color: theme.colors.text, textAlign: "center", marginBottom: 8 },
  text: { flex: 1 },
  footer: {
    gap: 10,
    paddingHorizontal: 20,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth * 2,
    borderTopColor: theme.colors.line,
  },
  note: { ...theme.type.meta, color: theme.colors.textSecondary, textAlign: "center" },
});
