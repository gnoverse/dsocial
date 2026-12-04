import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Keyboard,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { usePathname } from "expo-router";
import { demoStore, useDemo } from "@gno/demo/use-demo";
import { STEPS } from "@gno/demo/guide/steps";
import { pickAnchor, targetsStore, type Rect } from "@gno/demo/guide/targets";
import { clampDrag, FRAME_HALO, placeBubble } from "@gno/demo/guide/place";
import { useKeyboardHeight } from "@gno/hooks/use-keyboard-visible";
import { theme } from "@gno/styles/theme";
import { confirmLeave } from "./confirm";
import { TopOverlay } from "./top-overlay";
import { sheetTopNow } from "./guide-sheet";
import { useGuideControls } from "./use-guide-controls";

const MAX_WIDTH = 360;
const YELLOW = "#ffcc00";
/** The least room between a dragged bubble and the free area's edges. */
const MARGIN = 8;

/**
 * The guide's step in a white bubble and a blinking yellow frame around what it is about; the app around stays usable,
 * and the bubble keeps clear of the keyboard and of the field it is about. The user can drag it away by its handle (or
 * anywhere on it) when it is in the way; it goes back to its place at the next step. Next does the step (see
 * useGuideControls), Back goes to the previous one, Skip asks whether to leave the demo (Stay closes the guide).
 * Nothing outside demo mode or once the guide is over.
 */
export function GuideBubble() {
  const on = useDemo((s) => s.on);
  const stepIndex = useDemo((s) => s.guideStep);
  const rects = useSyncExternalStore(targetsStore.subscribe, targetsStore.get);
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardHeight();
  const controls = useGuideControls();
  // The notification opt-in is a decision of its own: the guide waits until it's answered.
  const hidden = usePathname() === "/push-notifications";
  // Only while the bubble shows: the bubble is mounted in the real app too.
  const focused = useFocusedField(on && stepIndex !== null && !hidden && keyboard > 0);

  // Where the bubble was laid out, in the window, for its drag to stay in the free area.
  const [box, setBox] = useState<Rect | undefined>(undefined);
  const area = {
    top: insets.top + MARGIN,
    bottom: height - Math.max(insets.bottom, keyboard) - MARGIN,
    left: MARGIN,
    right: width - MARGIN,
  };
  const bound = (o: { x: number; y: number }) => (box ? clampDrag(o, box, area) : o);
  const drag = useDrag(stepIndex, bound);

  const step = on && stepIndex !== null && !hidden ? STEPS[stepIndex] : undefined;
  const anchor = step ? pickAnchor(step, rects) : undefined;

  // VoiceOver hears a new step, or new words for it (Android's live region on the body speaks there).
  const spoken = step && anchor ? `${step.title}. ${anchor.body}` : "";
  useEffect(() => {
    if (spoken && Platform.OS === "ios") AccessibilityInfo.announceForAccessibility(spoken);
  }, [spoken]);

  if (!step || !anchor || stepIndex === null) return null;

  const target = anchor.id ? rects[anchor.id] : undefined;
  // A target can be laid out but scrolled out of view (a card lower in the feed): no frame then, say where it is.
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

  const { bubble: place, frame, compact } = placeBubble({
    rect,
    width,
    height,
    insets,
    keyboard,
    focused,
    bubbleWidth: bw,
  });

  const onSkip = async () => {
    if (await confirmLeave()) demoStore.leave();
    else demoStore.closeGuide();
  };

  return (
    <TopOverlay>
      {/* The frame, then the bubble over it, each in its own layer: a dragged bubble covers the frame. */}
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        {frame ? <Frame at={frame} /> : null}
      </View>
      <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
        <View
          style={[styles.bubble, compact && styles.compact, { width: bw }, place, { transform: translate(bound(drag)) }]}
          onLayout={(e) => setBox(rectOf(e.nativeEvent.layout))}
          {...drag.panHandlers}
        >
          <View style={styles.handle} importantForAccessibility="no" accessibilityElementsHidden />
          {/* Compact where the full bubble would cover the field being typed in (a small phone). */}
          {compact ? null : <Text style={styles.title}>{step.title}</Text>}
          <Text style={styles.body} accessibilityLiveRegion="polite">
            {body}
          </Text>
          <View style={[styles.foot, compact && styles.footCompact]}>
            <Pressable accessibilityRole="button" accessibilityLabel="Skip" hitSlop={8} onPress={onSkip}>
              <Text style={styles.skip}>Skip</Text>
            </Pressable>
            <View style={styles.dots} accessible accessibilityLabel={`Step ${stepIndex + 1} of ${STEPS.length}`}>
              {STEPS.map((_, i) => (
                <View key={i} style={[styles.dotStep, i === stepIndex && styles.dotNow]} />
              ))}
            </View>
            <View style={styles.moves}>
              {stepIndex > 0 ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Back"
                  accessibilityState={{ disabled: controls.busy }}
                  disabled={controls.busy}
                  hitSlop={8}
                  onPress={controls.back}
                >
                  <Text style={[styles.skip, controls.busy && styles.busy]}>Back</Text>
                </Pressable>
              ) : null}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={last ? "Done" : "Next"}
                accessibilityState={{ disabled: controls.busy }}
                disabled={controls.busy}
                hitSlop={8}
                style={[styles.next, controls.busy && styles.busy]}
                onPress={controls.next}
              >
                <Text style={styles.nextText}>{last ? "Done" : "Next"}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </View>
    </TopOverlay>
  );
}

const rectOf = (l: { x: number; y: number; width: number; height: number }): Rect => ({ x: l.x, y: l.y, w: l.width, h: l.height });
const translate = (o: { x: number; y: number }) => [{ translateX: o.x }, { translateY: o.y }];

/**
 * The user's drag of the bubble, from where it is placed, kept in bounds by `bound`; back to its place when `reset`
 * changes (a new step). A tap stays a tap (Next, Back, Skip): only a move drags.
 */
function useDrag(reset: unknown, bound: (o: { x: number; y: number }) => { x: number; y: number }) {
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const latest = useRef({ offset, bound });
  latest.current = { offset: bound(offset), bound };
  const start = useRef(offset);
  useEffect(() => setOffset({ x: 0, y: 0 }), [reset]);
  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponderCapture: (_, g) => Math.abs(g.dx) + Math.abs(g.dy) > 6,
        onPanResponderGrant: () => {
          start.current = latest.current.offset;
        },
        onPanResponderMove: (_, g) => setOffset(latest.current.bound({ x: start.current.x + g.dx, y: start.current.y + g.dy })),
        onPanResponderTerminationRequest: () => false,
      }),
    []
  );
  return { ...offset, panHandlers: pan.panHandlers };
}

/** Where the text field being typed in is, while `active` (the keyboard is up), measured again as it moves. */
function useFocusedField(active: boolean): Rect | undefined {
  const [rect, setRect] = useState<Rect>();
  useEffect(() => {
    if (!active) {
      setRect(undefined);
      return;
    }
    let live = true;
    const measure = () =>
      TextInput.State.currentlyFocusedInput()?.measureInWindow((x, y, w, h) => {
        if (!live) return;
        y += sheetTopNow();
        setRect((r) => (r && r.x === x && r.y === y && r.w === w && r.h === h ? r : { x, y, w, h }));
      });
    measure();
    const timer = setInterval(measure, 300);
    // Once the keyboard is in place, where a KeyboardAvoidingView has put the field.
    const shown = Keyboard.addListener("keyboardDidShow", measure);
    return () => {
      live = false;
      clearInterval(timer);
      shown.remove();
    };
  }, [active]);
  return rect;
}

/**
 * A yellow frame around the target, over nothing of it: it blinks, shadowed dark to stand out on white screens too, and
 * a soft halo around it brightens as it fades. Taps go through to the target.
 */
function Frame({ at }: { at: Rect }) {
  const [{ t, frame, halo }] = useState(() => {
    const v = new Animated.Value(0);
    return {
      t: v,
      frame: { opacity: v.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 0.3, 1] }) },
      halo: { opacity: v.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.15, 0.6, 0.15] }) },
    };
  });
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(t, { toValue: 1, duration: 1100, easing: Easing.inOut(Easing.ease), useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [t]);
  // Rounded like the controls it surrounds, a pill on small ones, never more than its half height.
  const radius = Math.min(16, at.h / 2);
  return (
    <View style={[styles.frameBox, { left: at.x, top: at.y, width: at.w, height: at.h }]} pointerEvents="none">
      <Animated.View style={[styles.halo, { borderRadius: radius }, halo]} />
      <Animated.View style={[styles.frame, { borderRadius: radius - FRAME_HALO }, frame]} />
    </View>
  );
}

const styles = StyleSheet.create({
  frameBox: { position: "absolute" },
  halo: { ...StyleSheet.absoluteFill, borderWidth: FRAME_HALO, borderColor: YELLOW },
  frame: {
    position: "absolute",
    left: FRAME_HALO,
    top: FRAME_HALO,
    right: FRAME_HALO,
    bottom: FRAME_HALO,
    borderWidth: 3,
    borderColor: YELLOW,
    // A dark shadow: the yellow reads on white screens too.
    shadowColor: "#040D20",
    shadowOpacity: 0.35,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 0 },
  },
  bubble: {
    position: "absolute",
    backgroundColor: theme.colors.white,
    borderRadius: 14,
    padding: 14,
    paddingTop: 8,
    gap: 4,
    shadowColor: "#040D20",
    shadowOpacity: 0.28,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
    elevation: 12,
  },
  // Like an iOS sheet's grabber: the bubble can be dragged.
  handle: { alignSelf: "center", width: 36, height: 4, borderRadius: 2, backgroundColor: theme.colors.line, marginBottom: 4 },
  title: { ...theme.type.sectionLabel, fontSize: 11, color: theme.colors.textMuted },
  body: { ...theme.type.body, fontSize: 14, lineHeight: 20, color: theme.colors.text },
  compact: { paddingTop: 6, paddingBottom: 10 },
  foot: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 8, gap: 8 },
  footCompact: { marginTop: 4 },
  skip: { ...theme.type.button, fontSize: 14, color: theme.colors.textMuted },
  dots: { flexDirection: "row", gap: 4, flexShrink: 1 },
  dotStep: { width: 5, height: 5, borderRadius: 3, backgroundColor: theme.colors.line },
  dotNow: { backgroundColor: theme.colors.action },
  moves: { flexDirection: "row", alignItems: "center", gap: 14 },
  busy: { opacity: 0.5 },
  next: { backgroundColor: theme.colors.action, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 6 },
  nextText: { ...theme.type.button, fontSize: 14, color: theme.colors.white },
});
