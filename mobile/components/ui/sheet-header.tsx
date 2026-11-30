import React from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { theme } from "@gno/styles/theme";
import { PillButton } from "./pill-button";

type Props = {
  title: string;
  cancelLabel?: string;
  onCancel: () => void;
  actionLabel?: string;
  onAction?: () => void;
  actionLoading?: boolean;
  actionDisabled?: boolean;
};

// The header of a sheet (modal screen): grabber, then Cancel / title / action.
export function SheetHeader({
  title,
  cancelLabel = "Cancel",
  onCancel,
  actionLabel,
  onAction,
  actionLoading = false,
  actionDisabled = false,
}: Props) {
  const insets = useSafeAreaInsets();
  // On iOS a modal sheet starts below the status bar; on Android it is full screen (edge to edge).
  const top = Platform.OS === "android" ? insets.top + 8 : 8;
  return (
    <View style={[styles.container, { paddingTop: top }]}>
      <View style={styles.grabber} />
      <View style={styles.row}>
        <View style={[styles.side, styles.left]}>
          <Pressable onPress={onCancel} accessibilityRole="button" style={styles.cancel} hitSlop={6}>
            <Text style={styles.cancelText}>{cancelLabel}</Text>
          </Pressable>
        </View>
        <Text style={styles.title} numberOfLines={1} accessibilityRole="header">
          {title}
        </Text>
        <View style={[styles.side, styles.right]}>
          {actionLabel && onAction ? (
            <PillButton
              title={actionLabel}
              onPress={onAction}
              variant="primary"
              size="sm"
              loading={actionLoading}
              disabled={actionDisabled}
            />
          ) : null}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: theme.colors.white,
  },
  grabber: {
    alignSelf: "center",
    width: 40,
    height: 5,
    borderRadius: 3,
    backgroundColor: theme.colors.line,
  },
  row: {
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
  },
  side: {
    width: 96,
    flexDirection: "row",
  },
  left: { justifyContent: "flex-start" },
  right: { justifyContent: "flex-end" },
  cancel: {
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 4,
  },
  cancelText: {
    fontFamily: theme.fonts.medium,
    fontSize: 16,
    color: theme.colors.textSecondary,
  },
  title: {
    flex: 1,
    textAlign: "center",
    fontFamily: theme.fonts.bold,
    fontSize: 16,
    color: theme.colors.text,
  },
});
