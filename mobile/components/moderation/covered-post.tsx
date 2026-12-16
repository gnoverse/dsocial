import { useCallback, useId, useMemo, useState } from "react";
import { Pressable, StyleProp, StyleSheet, Text, View, ViewStyle } from "react-native";
import { useFocusEffect } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import Svg, { Defs, FeGaussianBlur, Filter, G, Rect } from "react-native-svg";
import { selectViewer, useAppSelector } from "@gno/redux";
import { coverReason, type CoverReason, type FilterablePost } from "@gno/moderation/filter";
import { wordBars } from "@gno/moderation/word-bars";
import { PillButton } from "@gno/components/ui/pill-button";
import { theme } from "@gno/styles/theme";

export type PostCover = {
  /** The viewer reported the post and no moderator handled it yet, or it has one of their muted words. */
  reason?: CoverReason;
  /** There is a reason, and the post is not shown with Unhide: its text is blurred, and it has no actions. */
  covered: boolean;
  unhide: () => void;
  hideAgain: () => void;
};

/** Whether a post is covered for the viewer, and why. Unhide shows it until the viewer leaves the screen. */
export function usePostCover(post: FilterablePost | undefined): PostCover {
  const viewer = useAppSelector(selectViewer);
  const [unhidden, setUnhidden] = useState(false);
  const hideAgain = useCallback(() => setUnhidden(false), []);
  const unhide = useCallback(() => setUnhidden(true), []);
  useFocusEffect(useCallback(() => hideAgain, [hideAgain]));
  const reason = post && coverReason(post, viewer);
  return { reason, covered: !!reason && !unhidden, unhide, hideAgain };
}

const PILLS = {
  reported: { label: "Report pending", icon: "flag", color: theme.colors.pending, background: theme.colors.pendingTint },
  muted: { label: "Muted word", icon: "eye-off", color: theme.colors.textSecondary, background: theme.colors.fill },
} as const;

/** Beside the time of a post covered for the viewer, or shown with Unhide: why. */
export function CoverPill({ reason }: { reason: CoverReason }) {
  const { label, icon, color, background } = PILLS[reason];
  return (
    <View style={[styles.pill, { backgroundColor: background }]}>
      <Ionicons name={icon} size={12} color={color} />
      <Text style={[styles.pillText, { color }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

const PADDING = { x: 12, y: 10 };
const BLUR = 3.5;
const MAX_LINES = 8;
const SIZES = {
  normal: { charWidth: 7.4, lineHeight: theme.type.body.lineHeight, bar: 10 },
  large: { charWidth: 9.4, lineHeight: theme.type.bodyLarge.lineHeight, bar: 13 },
};

type CoveredTextProps = {
  text: string;
  onUnhide: () => void;
  size?: keyof typeof SIZES;
};

/**
 * The text of a covered post, blurred, under its Unhide button. The blur is drawn from the length of the words, not
 * from the words: nothing to make out, and nothing for a screen reader to read.
 */
export function CoveredText({ text, onUnhide, size = "normal" }: CoveredTextProps) {
  const [width, setWidth] = useState(0);
  const filterId = `blur${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const { charWidth, lineHeight, bar } = SIZES[size];
  const { lines, bars } = useMemo(
    () => wordBars(text, { width: width - 2 * PADDING.x, charWidth, maxLines: MAX_LINES }),
    [text, width, charWidth]
  );
  const height = Math.max(lines * lineHeight + 2 * PADDING.y, 64);
  const top = (height - lines * lineHeight) / 2;

  return (
    <View style={[styles.cover, { height }]} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {width > 0 ? (
        <View style={StyleSheet.absoluteFill} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Svg width={width} height={height}>
            <Defs>
              <Filter id={filterId} x="-10%" y="-10%" width="120%" height="120%">
                <FeGaussianBlur stdDeviation={BLUR} />
              </Filter>
            </Defs>
            <G filter={`url(#${filterId})`}>
              {bars.map((b, i) => (
                <Rect
                  key={i}
                  x={PADDING.x + b.x}
                  y={top + b.line * lineHeight + (lineHeight - bar) / 2}
                  width={b.width}
                  height={bar}
                  rx={bar / 2}
                  fill={theme.colors.textMuted}
                />
              ))}
            </G>
          </Svg>
        </View>
      ) : null}
      <PillButton
        title="Unhide"
        onPress={onUnhide}
        variant="neutral"
        icon={<Ionicons name="eye-outline" size={18} color={theme.colors.text} />}
        style={styles.unhide}
      />
    </View>
  );
}

/** Covers again a post shown with Unhide. */
export function HideAgainButton({ onPress, style }: { onPress: () => void; style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" hitSlop={6} style={[styles.hideAgain, style]}>
      <Ionicons name="eye-off-outline" size={17} color={theme.colors.action} />
      <Text style={styles.hideAgainText}>Hide again</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    height: 24,
    paddingLeft: 7,
    paddingRight: 9,
    borderRadius: theme.radius.pill,
  },
  pillText: {
    fontFamily: theme.fonts.semibold,
    fontSize: 12,
  },
  cover: {
    alignItems: "center",
    justifyContent: "center",
    borderRadius: theme.radius.chip,
    backgroundColor: theme.colors.screenAlt,
    overflow: "hidden",
  },
  unhide: {
    backgroundColor: theme.colors.white,
    borderWidth: 1,
    borderColor: theme.colors.line,
  },
  hideAgain: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 32,
  },
  hideAgainText: {
    fontFamily: theme.fonts.semibold,
    fontSize: 14,
    color: theme.colors.action,
  },
});
