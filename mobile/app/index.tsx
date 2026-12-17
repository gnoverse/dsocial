import { Pressable, StyleSheet, Text as RNText, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { PillButton } from "@gno/components/ui/pill-button";
import { theme } from "@gno/styles/theme";
import {
  browsedAsGuest,
  clearLinking,
  loggedIn,
  requestLoginForGnokeyMobile,
  selectAccount,
  selectBech32AddressSelected,
  selectLoginLoading,
  useAppDispatch,
  useAppSelector,
} from "@gno/redux";
import * as Application from "expo-application";
import { useEffect, useState } from "react";
import { OfferSheet } from "@gno/components/demo/offer-sheet";
import { demoStore, useDemo } from "@gno/demo/use-demo";
import { markOffered, wasOffered } from "@gno/demo/offered";
import { useRouter } from "expo-router";
import { useActiveNetwork } from "@gno/utils/network-store";

export default function Root() {
  const dispatch = useAppDispatch();
  const route = useRouter();
  const bech32AddressSelected = useAppSelector(selectBech32AddressSelected);
  const account = useAppSelector(selectAccount);
  const loading = useAppSelector(selectLoginLoading);

  const network = useActiveNetwork();
  const insets = useSafeAreaInsets();

  const appVersion = Application.nativeApplicationVersion;

  // Demo mode is offered once, at first launch (see the demo mode spec §3).
  const demo = useDemo((s) => s.on);
  const [offer, setOffer] = useState(() => !wasOffered());
  const showOffer = offer && !demo && !account && !loading;
  useEffect(() => {
    if (showOffer) markOffered();
  }, [showOffer]);

  const tryDemo = () => {
    setOffer(false);
    demoStore.enter(undefined);
  };

  useEffect(() => {
    if (loading || !bech32AddressSelected) return;
    console.log("bech32AddressSelected on index", bech32AddressSelected);
    (async () => {
      try {
        await dispatch(loggedIn()).unwrap();
      } catch {
        // Already reported. Clear the address so that the same one can be selected again.
        dispatch(clearLinking());
      }
    })();
  }, [bech32AddressSelected]);

  useEffect(() => {
    if (loading) return
    if (account) {
      dispatch(clearLinking());
      route.replace("/home");
    }
  }, [account]);

  const signinUsingGnokey = async () => {
    await dispatch(requestLoginForGnokeyMobile());
  };

  const browseAsGuest = () => {
    dispatch(browsedAsGuest());
  };

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 16 }]}>
      <StatusBar style="light" />
      <View style={styles.ringLarge} />
      <View style={styles.ringSmall} />
      <View style={styles.dot} />

      <View style={styles.brandRow}>
        <View style={styles.logoTile}>
          <RNText style={styles.logoLetter}>d</RNText>
        </View>
        <RNText style={styles.brandName}>dSocial</RNText>
      </View>

      <View style={styles.hero}>
        <RNText style={styles.title} accessibilityRole="header">
          Say what you think.{"\n"}
          <RNText style={styles.titleAccent}>Own what you say.</RNText>
        </RNText>
        <RNText style={styles.subtitle}>
          The decentralized social network on gno.land, where your posts are safe on the blockchain.
        </RNText>
      </View>

      <View style={styles.actions}>
        <PillButton
          title="Sign in with Gnokey Mobile"
          variant="primary"
          size="lg"
          onPress={signinUsingGnokey}
          loading={loading}
          icon={<Ionicons name="key-outline" size={18} color={theme.colors.white} />}
        />
        <PillButton title="Browse as guest" variant="onDark" size="lg" onPress={browseAsGuest} />
        <RNText style={styles.terms}>
          By continuing, you accept the{" "}
          <RNText
            style={styles.termsLink}
            accessibilityRole="link"
            onPress={() => route.navigate("/terms")}
          >
            Terms of use
          </RNText>
        </RNText>
        <View style={styles.footer}>
          <Pressable
            onPress={() => route.navigate("/network")}
            accessibilityRole="button"
            accessibilityLabel={`Network: ${network.label}. Change network`}
            style={styles.networkPill}
          >
            <View style={styles.networkDot} />
            <RNText style={styles.networkText} numberOfLines={1}>
              Network: {network.label}
            </RNText>
            <Ionicons name="chevron-down" size={14} color={theme.colors.onBrandMuted} />
          </Pressable>
          <RNText style={styles.version}>v{appVersion}</RNText>
        </View>
      </View>
      <OfferSheet visible={showOffer} onTry={tryDemo} onClose={() => setOffer(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: theme.colors.brand,
    paddingHorizontal: 24,
    overflow: "hidden",
  },
  ringLarge: {
    position: "absolute",
    right: -120,
    top: 120,
    width: 340,
    height: 340,
    borderRadius: 170,
    borderWidth: 1,
    borderColor: "rgba(0,110,255,0.35)",
  },
  ringSmall: {
    position: "absolute",
    right: -60,
    top: 180,
    width: 220,
    height: 220,
    borderRadius: 110,
    borderWidth: 1,
    borderColor: "rgba(0,110,255,0.5)",
  },
  dot: {
    position: "absolute",
    right: 40,
    top: 280,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: theme.colors.gnod,
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  logoTile: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: theme.colors.action,
    alignItems: "center",
    justifyContent: "center",
  },
  logoLetter: {
    fontFamily: theme.fonts.extrabold,
    fontSize: 20,
    color: theme.colors.white,
  },
  brandName: {
    fontFamily: theme.fonts.bold,
    fontSize: 20,
    letterSpacing: -0.3,
    color: theme.colors.white,
  },
  hero: {
    flex: 1,
    justifyContent: "center",
    gap: 16,
  },
  title: {
    ...theme.type.welcome,
    color: theme.colors.white,
  },
  titleAccent: {
    color: theme.colors.onBrandAccent,
  },
  subtitle: {
    fontFamily: theme.fonts.regular,
    fontSize: 16,
    lineHeight: 24,
    color: theme.colors.onBrandMuted,
    maxWidth: 320,
  },
  actions: {
    gap: 12,
  },
  terms: {
    fontFamily: theme.fonts.regular,
    fontSize: 13,
    lineHeight: 18,
    color: theme.colors.onBrandMuted,
    textAlign: "center",
  },
  termsLink: {
    color: theme.colors.onBrandAccent,
  },
  footer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 12,
  },
  networkPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 18,
    backgroundColor: "rgba(255,255,255,0.08)",
    maxWidth: "75%",
  },
  networkDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: theme.colors.online,
  },
  networkText: {
    fontFamily: theme.fonts.medium,
    fontSize: 13,
    color: theme.colors.white,
    flexShrink: 1,
  },
  version: {
    fontFamily: theme.fonts.regular,
    fontSize: 12,
    color: theme.colors.onBrandMuted,
  },
});
