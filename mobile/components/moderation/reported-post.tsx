import { useCallback, useId, useMemo, useState } from "react";
import { Pressable, StyleProp, StyleSheet, Text, View, ViewStyle } from "react-native";
import { useFocusEffect } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import Svg, { Defs, FeGaussianBlur, Filter, G, Rect } from "react-native-svg";
import { selectViewer, useAppSelector } from "@gno/redux";
import { isReportedBy, type FilterablePost } from "@gno/moderation/filter";
import { wordBars } from "@gno/moderation/word-bars";
import { PillButton } from "@gno/components/ui/pill-button";
import { theme } from "@gno/styles/theme";

export type ReportCover = {
  /** The viewer reported the post, and no moderator handled it yet. */
  reported: boolean;
  /** Reported, and not shown again with Unhide: its text is blurred, and it has no actions. */
  covered: boolean;
  unhide: () => void;
  hideAgain: () => void;
};

/** Whether a post the viewer reported is covered. Unhide shows it until the viewer leaves the screen. */
export function useReportCover(post: FilterablePost | undefined): ReportCover {
  const viewer = useAppSelector(selectViewer);
  const [unhidden, setUnhidden] = useState(false);
  const hideAgain = useCallback(() => setUnhidden(false), []);
  const unhide = useCallback(() => setUnhidden(true), []);
  useFocusEffect(useCallback(() => hideAgain, [hideAgain]));
  const reported = !!post && isReportedBy(post, viewer);
  return { reported, covered: reported && !unhidden, unhide, hideAgain };
}

/** Beside the time of a post the viewer reported. */
export function ReportPendingPill() {
  return (
    <View style={styles.pill}>
      <Ionicons name="flag" size={12} color={theme.colors.pending} />
      <Text style={styles.pillText} numberOfLines={1}>
        Report pending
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
 * The text of a reported post, blurred, under its Unhide button. The blur is drawn from the length of the words, not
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

/** Covers again a reported post shown with Unhide. */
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
    backgroundColor: theme.colors.pendingTint,
  },
  pillText: {
    fontFamily: theme.fonts.semibold,
    fontSize: 12,
    color: theme.colors.pending,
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
