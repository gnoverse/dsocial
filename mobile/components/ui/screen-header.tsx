import React, { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { theme } from "@gno/styles/theme";

type Props = {
  title?: string;
  // Replaces the title in the center (e.g. the logo).
  center?: ReactNode;
  left?: ReactNode;
  right?: ReactNode;
  background?: string;
};

// The header of every screen: the top safe area, then a 44pt row with left / center / right slots.
export function ScreenHeader({ title, center, left, right, background = theme.colors.white }: Props) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.container, { paddingTop: insets.top, backgroundColor: background }]}>
      <View style={styles.row}>
        <View style={[styles.side, styles.left]}>{left}</View>
        <View style={styles.center}>
          {center ??
            (title ? (
              <Text style={styles.title} numberOfLines={1} accessibilityRole="header">
                {title}
              </Text>
            ) : null)}
        </View>
        <View style={[styles.side, styles.right]}>{right}</View>
      </View>
    </View>
  );
}

// The back arrow. By default it goes back, or to the feed when there is nothing to go back to.
export function HeaderBackButton({ onPress }: { onPress?: () => void }) {
  const router = useRouter();
  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/home/feed");
  };
  return (
    <Pressable onPress={onPress ?? goBack} accessibilityRole="button" accessibilityLabel="Back" style={styles.back} hitSlop={4}>
      <Ionicons name="arrow-back" size={24} color={theme.colors.text} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    borderBottomWidth: StyleSheet.hairlineWidth * 2,
    borderBottomColor: theme.colors.line,
  },
  row: {
    height: theme.headerRowHeight,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: theme.space.sm,
  },
  side: {
    minWidth: 44,
    flexDirection: "row",
    alignItems: "center",
  },
  left: { justifyContent: "flex-start" },
  right: { justifyContent: "flex-end" },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: theme.space.sm,
  },
  title: {
    ...theme.type.headerTitle,
    color: theme.colors.text,
  },
  back: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
});
