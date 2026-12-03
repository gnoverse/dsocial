import { useEffect, useSyncExternalStore } from "react";
import { Keyboard, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { PillButton } from "@gno/components/ui/pill-button";
import { demoSigned, selectLastTx, useAppDispatch, useAppSelector, walletFailed } from "@gno/redux";
import { theme } from "@gno/styles/theme";
import { describeCall, walletRequests } from "@gno/demo/wallet";
import { demoStore } from "@gno/demo/use-demo";
import { DEMO_NAME } from "@gno/demo/seed";
import { DemoPill } from "./demo-pill";
import { TopOverlay } from "./top-overlay";

/**
 * Demo mode's Gnokey Mobile: the transaction an action would have the wallet sign, with Reject and Sign. Sign shows
 * "Sending…" until the call is applied to the demo's world, then closes. See makeCallTx and demoSigned.
 */
export function WalletSheet() {
  const request = useSyncExternalStore(walletRequests.subscribe, walletRequests.current);
  const lastTx = useAppSelector(selectLastTx);
  const dispatch = useAppDispatch();
  const insets = useSafeAreaInsets();

  const mine = !!request && lastTx?.state === request.state;
  const sending = mine && lastTx?.status === "broadcasting";

  // The keyboard's window would cover the sheet.
  useEffect(() => {
    if (request) Keyboard.dismiss();
  }, [request?.state]);

  // Done once the outcome is known.
  useEffect(() => {
    if (request && mine && lastTx?.status !== "broadcasting") walletRequests.done(request.state);
  }, [request, mine, lastTx?.status]);

  if (!request) return null;
  const tx = describeCall(request.call);
  const signer = request.signer === demoStore.get().world?.me ? DEMO_NAME : request.signer;

  const onReject = () => dispatch(walletFailed({ state: request.state, status: "cancelled" }));
  const onSign = () => {
    if (walletRequests.startSigning(request.state)) dispatch(demoSigned(request));
  };

  return (
    <TopOverlay modal>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={sending ? undefined : onReject} accessibilityLabel="Reject" />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]}>
          <View style={styles.grabber} />
          <View style={styles.header}>
            <View style={styles.icon}>
              <Ionicons name="key" size={16} color={theme.colors.white} />
            </View>
            <Text style={styles.title}>Gnokey Mobile</Text>
            <DemoPill />
          </View>
          <Text style={styles.intro}>In the real app, your wallet opens and asks you to sign this transaction:</Text>
          <View style={styles.tx} accessible accessibilityLabel={`${tx.fn} on ${tx.path}`}>
            <Text style={styles.mono}>{tx.path}</Text>
            <Text style={[styles.mono, styles.fn]}>{tx.fn}</Text>
            {tx.args.map(([name, value]) => (
              <Text key={name} style={styles.mono} numberOfLines={4}>
                {name}: {value}
              </Text>
            ))}
            <Text style={styles.mono}>signer: {signer}</Text>
          </View>
          <View style={styles.actions}>
            <View style={styles.action}>
              <PillButton title="Reject" variant="neutral" size="lg" onPress={onReject} disabled={sending} />
            </View>
            <View style={styles.action}>
              <PillButton title={sending ? "Sending…" : "Sign"} variant="primary" size="lg" onPress={onSign} loading={sending} />
            </View>
          </View>
        </View>
      </View>
    </TopOverlay>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFill,
    justifyContent: "flex-end",
    backgroundColor: "rgba(4,13,32,0.45)",
  },
  sheet: {
    backgroundColor: theme.colors.white,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: 20,
    paddingTop: 10,
    gap: 12,
  },
  grabber: {
    alignSelf: "center",
    width: 36,
    height: 5,
    borderRadius: 3,
    backgroundColor: theme.colors.line,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  icon: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: theme.colors.brand,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    ...theme.type.headerTitle,
    color: theme.colors.text,
  },
  intro: {
    ...theme.type.body,
    color: theme.colors.textSecondary,
  },
  tx: {
    backgroundColor: theme.colors.screenAlt,
    borderRadius: 12,
    padding: 12,
    gap: 2,
  },
  mono: {
    fontFamily: Platform.select({ ios: "Menlo", default: "monospace" }),
    fontSize: 12,
    lineHeight: 18,
    color: theme.colors.text,
  },
  fn: {
    fontWeight: "700",
  },
  actions: {
    flexDirection: "row",
    gap: 10,
    paddingTop: 4,
  },
  action: {
    flex: 1,
  },
});
