import { useMemo } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaInsetsContext, useSafeAreaInsets } from "react-native-safe-area-context";
import { usePathname } from "expo-router";
import { demoStore, useDemo } from "@gno/demo/use-demo";
import { theme } from "@gno/styles/theme";
import { confirmLeave } from "./confirm";
import { DEMO_AMBER } from "./demo-pill";
import { TopOverlay } from "./top-overlay";
import { GuideTarget } from "./guide-target";

/** The band's height: the screens under it move down by as much in demo mode (DemoInsets). */
export const DEMO_BAND = 20;

/** iOS modal sheets start under the status bar, where the band would cover their grabber and Cancel. */
const IOS_SHEETS = ["/post", "/repost", "/push-notifications"];

/**
 * In demo mode, the top safe area of everything inside grows by the band's height: every screen's header, the guide's
 * bubble and the banner keep clear of the band without each knowing about it.
 */
export function DemoInsets({ children }: { children: React.ReactNode }) {
  const on = useDemo((s) => s.on);
  const insets = useSafeAreaInsets();
  const value = useMemo(() => (on ? { ...insets, top: insets.top + DEMO_BAND } : insets), [on, insets]);
  return <SafeAreaInsetsContext.Provider value={value}>{children}</SafeAreaInsetsContext.Provider>;
}

/** "DEMO · tap to leave", an amber band right under the top safe area of every screen in demo mode; a tap offers to leave. */
export function DemoBadge() {
  const on = useDemo((s) => s.on);
  // The real insets: this sits outside DemoInsets.
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  if (!on || (Platform.OS === "ios" && IOS_SHEETS.includes(pathname))) return null;
  return (
    <TopOverlay>
      <View style={[styles.row, { top: insets.top }]} pointerEvents="box-none">
        <GuideTarget id="demo.badge" style={styles.target}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Demo mode. Tap to leave"
            hitSlop={{ top: 12, bottom: 12 }}
            style={styles.band}
            onPress={async () => {
              if (await confirmLeave()) demoStore.leave();
            }}
          >
            <Text style={styles.text} allowFontScaling={false}>
              <Text style={styles.demo}>DEMO</Text> · tap to leave
            </Text>
          </Pressable>
        </GuideTarget>
      </View>
    </TopOverlay>
  );
}

const styles = StyleSheet.create({
  row: { position: "absolute", left: 0, right: 0 },
  target: { alignSelf: "stretch" },
  band: { height: DEMO_BAND, justifyContent: "center", alignItems: "center", backgroundColor: DEMO_AMBER },
  text: { fontFamily: theme.fonts.semibold, fontSize: 12, color: "#3a2500" },
  demo: { fontFamily: theme.fonts.extrabold, letterSpacing: 1 },
});
