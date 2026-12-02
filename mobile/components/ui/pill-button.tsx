import React, { ReactNode } from "react";
import { ActivityIndicator, Pressable, StyleProp, StyleSheet, Text, ViewStyle } from "react-native";
import { theme } from "@gno/styles/theme";

export type PillButtonVariant = "primary" | "outline" | "neutral" | "destructive" | "onDark";

type Props = {
  title: string;
  onPress: () => void;
  variant: PillButtonVariant;
  size?: "sm" | "md" | "lg";
  loading?: boolean;
  disabled?: boolean;
  icon?: ReactNode;
  style?: StyleProp<ViewStyle>;
};

const HEIGHTS = { sm: 36, md: 44, lg: 52 };

const VARIANTS: Record<PillButtonVariant, { box: ViewStyle; text: string }> = {
  primary: { box: { backgroundColor: theme.colors.action }, text: theme.colors.white },
  outline: { box: { borderWidth: 1.5, borderColor: theme.colors.action }, text: theme.colors.action },
  neutral: { box: { backgroundColor: theme.colors.fill }, text: theme.colors.text },
  destructive: { box: {}, text: theme.colors.destructive },
  onDark: { box: { borderWidth: 1.5, borderColor: "rgba(255,255,255,0.25)" }, text: theme.colors.white },
};

export function PillButton({ title, onPress, variant, size = "md", loading = false, disabled = false, icon, style }: Props) {
  const v = VARIANTS[variant];
  const inactive = disabled || loading;
  return (
    <Pressable
      onPress={onPress}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: inactive, busy: loading }}
      hitSlop={size === "sm" ? 4 : 0}
      style={({ pressed }) => [
        styles.base,
        { height: HEIGHTS[size], paddingHorizontal: size === "sm" ? 16 : 22 },
        v.box,
        disabled && !loading && styles.disabled,
        pressed && styles.pressed,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={v.text} />
      ) : (
        <>
          {icon}
          <Text style={[styles.title, { color: v.text, fontSize: size === "lg" ? 16 : 15 }]} numberOfLines={1}>
            {title}
          </Text>
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: theme.radius.pill,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  title: {
    ...theme.type.button,
    flexShrink: 1,
  },
  disabled: {
    opacity: 0.4,
  },
  pressed: {
    opacity: 0.8,
  },
});
