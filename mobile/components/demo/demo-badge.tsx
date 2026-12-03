import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { demoStore, useDemo } from "@gno/demo/use-demo";
import { theme } from "@gno/styles/theme";
import { confirmLeave } from "./confirm";
import { DEMO_AMBER } from "./demo-pill";
import { TopOverlay } from "./top-overlay";
import { GuideTarget } from "./guide-target";

/** The badge's height: small enough for the strip between the Dynamic Island (or the notch) and the header. */
const H = 14;

/**
 * Where the badge's top goes. iOS: in the top safe area, its bottom just above the inset, so it hides no header
 * control. Android: just below the inset, since the status bar takes every touch in its strip. (As gno.world found.)
 */
const badgeTop = (insetTop: number) => (Platform.OS === "android" ? insetTop + 1 : Math.max(0, insetTop - H - 1));

/** "DEMO", centred at the top of every screen in demo mode; a tap offers to leave. */
export function DemoBadge() {
  const on = useDemo((s) => s.on);
  const insets = useSafeAreaInsets();
  if (!on) return null;
  return (
    <TopOverlay>
      <View style={[styles.row, { top: badgeTop(insets.top) }]} pointerEvents="box-none">
        <GuideTarget id="demo.badge">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Demo mode. Tap to leave"
            hitSlop={{ top: 6, bottom: 6, left: 10, right: 10 }}
            style={styles.badge}
            onPress={async () => {
              if (await confirmLeave()) demoStore.leave();
            }}
          >
            <Text style={styles.text} allowFontScaling={false}>
              DEMO
            </Text>
          </Pressable>
        </GuideTarget>
      </View>
    </TopOverlay>
  );
}

const styles = StyleSheet.create({
  row: { position: "absolute", left: 0, right: 0, alignItems: "center" },
  badge: { height: H, justifyContent: "center", backgroundColor: DEMO_AMBER, borderRadius: 7, paddingHorizontal: 7 },
  text: { fontFamily: theme.fonts.extrabold, fontSize: 9, lineHeight: H, letterSpacing: 1, color: "#3a2500" },
});
