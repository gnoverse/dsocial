import { useEffect, useState, useSyncExternalStore } from "react";
import { AccessibilityInfo, Animated, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { usePathname } from "expo-router";
import { demoStore, useDemo } from "@gno/demo/use-demo";
import { STEPS } from "@gno/demo/guide/steps";
import { pickAnchor, targetsStore } from "@gno/demo/guide/targets";
import { theme } from "@gno/styles/theme";
import { confirmLeave } from "./confirm";
import { TopOverlay } from "./top-overlay";

const DOT = 14;
const ARROW = 12;
const GAP = 10;
const MAX_WIDTH = 360;
/** Room kept for the bubble when its target sits near an edge. */
const ROOM = 170;
const YELLOW = "#ffcc00";

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(v, Math.max(lo, hi)));

/**
 * The guide's step in a white bubble with an arrow at what it is about and a pulsing yellow dot on it; the app around
 * stays usable. Skip asks whether to leave the demo (Stay closes the guide). Nothing outside demo mode or once the
 * guide is over.
 */
export function GuideBubble() {
  const on = useDemo((s) => s.on);
  const stepIndex = useDemo((s) => s.guideStep);
  const postedOnce = useDemo((s) => s.postedOnce);
  const rects = useSyncExternalStore(targetsStore.subscribe, targetsStore.get);
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  // The notification opt-in is a decision of its own: the guide waits until it's answered.
  const hidden = usePathname() === "/push-notifications";

  const step = on && stepIndex !== null && !hidden ? STEPS[stepIndex] : undefined;
  const anchor = step ? pickAnchor(step, rects, postedOnce) : undefined;

  // VoiceOver hears a new step, or new words for it (Android's live region on the body speaks there).
  const spoken = step && anchor ? `${step.title}. ${anchor.body}` : "";
  useEffect(() => {
    if (spoken && Platform.OS === "ios") AccessibilityInfo.announceForAccessibility(spoken);
  }, [spoken]);

  if (!step || !anchor || stepIndex === null) return null;

  const target = anchor.id ? rects[anchor.id] : undefined;
  // A target can be laid out but scrolled out of view (a card lower in the feed): no arrow then, say where it is.
  // The demo's own badge and banner are fixed over the screens: never scrolled.
  const scrolls = !!target && !anchor.id?.startsWith("demo.");
  const above = scrolls && target.y + target.h < insets.top + 44;
  const belowView = scrolls && target.y > height - insets.bottom - 40;
  const rect = above || belowView ? undefined : target;
  const body = above
    ? `${anchor.body} Scroll up to find it.`
    : belowView
      ? `${anchor.body} Scroll down to find it.`
      : anchor.body;
  const last = stepIndex === STEPS.length - 1;
  const bw = Math.min(width - 32, MAX_WIDTH);

  let place: { left: number; top?: number; bottom?: number };
  let arrow: { left: number; top?: number; bottom?: number } | null = null;
  let dot: { left: number; top: number } | null = null;
  if (rect) {
    const cx = rect.x + rect.w / 2;
    const cy = rect.y + rect.h / 2;
    const left = clamp(cx - bw / 2, 16, width - 16 - bw);
    const below = cy < height / 2;
    place = below
      ? { left, top: clamp(rect.y + rect.h + GAP, insets.top + 8, height - insets.bottom - ROOM) }
      : { left, bottom: clamp(height - rect.y + GAP, insets.bottom + 8, height - insets.top - ROOM) };
    const ax = clamp(cx - left - ARROW / 2, 14, bw - 14 - ARROW);
    arrow = below ? { left: ax, top: -ARROW / 2 } : { left: ax, bottom: -ARROW / 2 };
    // On a big target (a post card), the dot goes near its right edge: its centre may be a link (a mention).
    const dx = rect.h > 90 ? rect.x + rect.w - 36 : cx;
    dot = { left: dx - DOT / 2, top: cy - DOT / 2 };
  } else if (step.targets.length === 0 || belowView) {
    // Above the feed's + button.
    place = { left: (width - bw) / 2, bottom: insets.bottom + 96 };
  } else {
    // "Go back to the feed": at the top, clear of the buttons screens and sheets have at the bottom.
    place = { left: (width - bw) / 2, top: insets.top + 52 };
  }

  const onSkip = async () => {
    if (await confirmLeave()) demoStore.leave();
    else demoStore.closeGuide();
  };

  return (
    <TopOverlay>
      <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
        {dot ? <Pulse at={dot} /> : null}
        <View style={[styles.bubble, { width: bw }, place]}>
          {arrow ? <View style={[styles.arrow, arrow]} /> : null}
          <Text style={styles.title}>{step.title}</Text>
          <Text style={styles.body} accessibilityLiveRegion="polite">
            {body}
          </Text>
          <View style={styles.foot}>
            <Pressable accessibilityRole="button" accessibilityLabel="Skip" hitSlop={8} onPress={onSkip}>
              <Text style={styles.skip}>Skip</Text>
            </Pressable>
            <View style={styles.dots} accessible accessibilityLabel={`Step ${stepIndex + 1} of ${STEPS.length}`}>
              {STEPS.map((_, i) => (
                <View key={i} style={[styles.dotStep, i === stepIndex && styles.dotNow]} />
              ))}
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={last ? "Done" : "Next"}
              hitSlop={8}
              style={styles.next}
              onPress={() => demoStore.next()}
            >
              <Text style={styles.nextText}>{last ? "Done" : "Next"}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </TopOverlay>
  );
}

/** The yellow dot on the target, a ring growing out of it; taps go through to the target. */
function Pulse({ at }: { at: { left: number; top: number } }) {
  const [{ t, ring }] = useState(() => {
    const v = new Animated.Value(0);
    const opacity = v.interpolate({ inputRange: [0, 1], outputRange: [0.6, 0] });
    const scale = v.interpolate({ inputRange: [0, 1], outputRange: [1, 2.6] });
    return { t: v, ring: { opacity, transform: [{ scale }] } };
  });
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(t, { toValue: 1, duration: 1200, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [t]);
  return (
    <View style={[styles.dot, at]} pointerEvents="none">
      <Animated.View style={[styles.ring, ring]} />
    </View>
  );
}

const styles = StyleSheet.create({
  dot: { position: "absolute", width: DOT, height: DOT, borderRadius: DOT / 2, backgroundColor: YELLOW },
  ring: { ...StyleSheet.absoluteFill, borderRadius: DOT / 2, backgroundColor: YELLOW },
  bubble: {
    position: "absolute",
    backgroundColor: theme.colors.white,
    borderRadius: 14,
    padding: 14,
    gap: 4,
    shadowColor: "#040D20",
    shadowOpacity: 0.28,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
    elevation: 12,
  },
  arrow: {
    position: "absolute",
    width: ARROW,
    height: ARROW,
    backgroundColor: theme.colors.white,
    transform: [{ rotate: "45deg" }],
  },
  title: { ...theme.type.sectionLabel, fontSize: 11, color: theme.colors.textMuted },
  body: { ...theme.type.body, fontSize: 14, lineHeight: 20, color: theme.colors.text },
  foot: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 8, gap: 8 },
  skip: { ...theme.type.button, fontSize: 14, color: theme.colors.textMuted },
  dots: { flexDirection: "row", gap: 4, flexShrink: 1 },
  dotStep: { width: 5, height: 5, borderRadius: 3, backgroundColor: theme.colors.line },
  dotNow: { backgroundColor: theme.colors.action },
  next: { backgroundColor: theme.colors.action, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 6 },
  nextText: { ...theme.type.button, fontSize: 14, color: theme.colors.white },
});
