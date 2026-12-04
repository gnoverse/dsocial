import React, { Children, Fragment, ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { theme } from "@gno/styles/theme";

// A white rounded card of rows, with an optional section label above.
export function SettingsGroup({ title, children }: { title?: string; children: ReactNode }) {
  const rows = Children.toArray(children).filter(Boolean);
  return (
    <View style={styles.group}>
      {title ? <Text style={styles.groupTitle}>{title}</Text> : null}
      <View style={styles.card}>
        {rows.map((row, i) => (
          <Fragment key={i}>
            {i > 0 ? <View style={styles.separator} /> : null}
            {row}
          </Fragment>
        ))}
      </View>
    </View>
  );
}

type RowProps = {
  icon?: ReactNode;
  tint?: { background: string; foreground: string };
  title: string;
  subtitle?: string;
  onPress?: () => void;
  trailing?: ReactNode;
  destructive?: boolean;
  /** Shown greyed out, does nothing. */
  disabled?: boolean;
};

export function SettingsRow({ icon, tint, title, subtitle, onPress, trailing, destructive = false, disabled = false }: RowProps) {
  const content = (
    <>
      {icon ? <View style={[styles.tile, tint && { backgroundColor: tint.background }]}>{icon}</View> : null}
      <View style={styles.texts}>
        <Text style={[styles.title, destructive && styles.destructive, disabled && styles.disabled]} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={styles.subtitle} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {trailing ?? (onPress && !destructive && !disabled ? <Ionicons name="chevron-forward" size={18} color={theme.colors.textMuted} /> : null)}
    </>
  );

  if (disabled) {
    return (
      <View style={styles.row} accessible accessibilityRole="button" accessibilityState={{ disabled: true }}>
        {content}
      </View>
    );
  }
  if (!onPress) return <View style={styles.row}>{content}</View>;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  group: {
    gap: 8,
  },
  groupTitle: {
    ...theme.type.sectionLabel,
    color: theme.colors.textMuted,
    marginHorizontal: 4,
  },
  card: {
    backgroundColor: theme.colors.white,
    borderRadius: theme.radius.card,
    overflow: "hidden",
  },
  separator: {
    height: 1,
    backgroundColor: theme.colors.rowLine,
  },
  row: {
    minHeight: 58,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  pressed: {
    backgroundColor: theme.colors.fill,
  },
  tile: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: theme.colors.fill,
  },
  texts: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    fontFamily: theme.fonts.semibold,
    fontSize: 15,
    color: theme.colors.text,
  },
  destructive: {
    color: theme.colors.destructive,
  },
  disabled: {
    color: theme.colors.textMuted,
    opacity: 0.6,
  },
  subtitle: {
    fontFamily: theme.fonts.regular,
    fontSize: 12,
    color: theme.colors.textMuted,
  },
});
