import { useEffect, useRef, useState } from "react";
import { Animated, PanResponder, Pressable, StyleSheet, Text, View } from "react-native";
import { router, usePathname } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNotificationContext } from "@gno/provider/notification-provider";
import { theme } from "@gno/styles/theme";
import { demoStore, useDemo } from "@gno/demo/use-demo";
import type { Banner } from "@gno/demo/store";
import { DemoPill } from "./demo-pill";
import { TopOverlay } from "./top-overlay";
import { GuideTarget } from "./guide-target";

/** How long the banner stays (spec §6.4). */
const BANNER_MS = 6000;
const FEED = "/home/feed";

/**
 * The demo's scripted side effects on screen: after the first post, the notification opt-in (once the feed is back, so
 * that closing the New post screen doesn't close it too); when the scripted reply comes, the in-app banner if the
 * demo's notifications are on — or as soon as they are turned on, if the opt-in is still open.
 */
export function DemoEffects() {
  const world = useDemo((s) => s.world);
  const choice = useDemo((s) => s.pushChoice);
  const pathname = usePathname();
  const [offer, setOffer] = useState(false);
  const waitingBanner = useRef<Banner | undefined>(undefined);

  useEffect(() => {
    if (!world) return;
    return world.subscribe((e) => {
      if (e.kind === "firstPost" && demoStore.get().pushChoice === undefined) setOffer(true);
      if (e.kind === "replied") {
        const banner = { from: e.from, body: e.body, thread: e.thread };
        const now = demoStore.get().pushChoice;
        if (now === "on") demoStore.showBanner(banner);
        else if (now === undefined) waitingBanner.current = banner;
      }
    });
  }, [world]);

  useEffect(() => {
    if (offer && pathname === FEED) {
      setOffer(false);
      router.push("/push-notifications");
    }
  }, [offer, pathname]);

  useEffect(() => {
    const banner = waitingBanner.current;
    if (!banner || choice === undefined) return;
    waitingBanner.current = undefined;
    if (choice === "on") demoStore.showBanner(banner);
  }, [choice]);

  return null;
}

/** The demo's notification, drawn by the app (the demo never asks the OS): tap to open the thread, swipe up to hide. */
export function DemoBanner() {
  const banner = useDemo((s) => s.banner);
  const insets = useSafeAreaInsets();
  const push = useNotificationContext();
  const [y] = useState(() => new Animated.Value(-160));

  useEffect(() => {
    if (!banner) return;
    y.setValue(-160);
    Animated.spring(y, { toValue: 0, useNativeDriver: true, bounciness: 4 }).start();
    const timer = setTimeout(() => demoStore.hideBanner(), BANNER_MS);
    return () => clearTimeout(timer);
  }, [banner]);

  const [pan] = useState(() =>
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => g.dy < -8,
      onPanResponderRelease: (_, g) => {
        if (g.dy < -20) demoStore.hideBanner();
      },
    })
  );

  if (!banner) return null;

  const onPress = () => {
    demoStore.hideBanner();
    push.openThread(banner.thread);
  };

  return (
    <TopOverlay>
      <Animated.View style={[styles.wrap, { top: insets.top + 4, transform: [{ translateY: y }] }]} {...pan.panHandlers}>
        <GuideTarget id="demo.banner">
          <Pressable
            onPress={onPress}
            accessibilityRole="button"
            accessibilityLabel={`${banner.from} replied: ${banner.body} Opens the thread.`}
            style={styles.banner}
          >
            <View style={styles.logo}>
              <Text style={styles.logoLetter}>d</Text>
            </View>
            <View style={styles.texts}>
              <View style={styles.head}>
                <Text style={styles.app}>dSocial · now</Text>
                <DemoPill />
              </View>
              <Text style={styles.body} numberOfLines={2}>
                <Text style={styles.from}>{banner.from}</Text> replied: {banner.body}
              </Text>
            </View>
          </Pressable>
        </GuideTarget>
      </Animated.View>
    </TopOverlay>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: "absolute",
    left: 8,
    right: 8,
  },
  banner: {
    flexDirection: "row",
    gap: 10,
    padding: 12,
    borderRadius: 18,
    backgroundColor: "rgba(245,247,250,0.98)",
    shadowColor: "#000",
    shadowOpacity: 0.18,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  logo: {
    width: 36,
    height: 36,
    borderRadius: 9,
    backgroundColor: theme.colors.action,
    alignItems: "center",
    justifyContent: "center",
  },
  logoLetter: {
    fontFamily: theme.fonts.extrabold,
    fontSize: 18,
    color: theme.colors.white,
  },
  texts: {
    flex: 1,
    gap: 2,
  },
  head: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  app: {
    ...theme.type.meta,
    fontFamily: theme.fonts.semibold,
    color: theme.colors.text,
  },
  body: {
    ...theme.type.meta,
    color: theme.colors.text,
  },
  from: {
    fontFamily: theme.fonts.bold,
  },
});
