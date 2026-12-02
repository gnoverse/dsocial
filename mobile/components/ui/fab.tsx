import React from "react";
import { Pressable, StyleSheet } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { theme } from "@gno/styles/theme";

type Props = {
  onPress: () => void;
  accessibilityLabel: string;
};

// The round "new post" button, bottom right above the home indicator.
export function Fab({ onPress, accessibilityLabel }: Props) {
  const insets = useSafeAreaInsets();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [styles.fab, { bottom: insets.bottom + 16, opacity: pressed ? 0.85 : 1 }]}
    >
      <Ionicons name="create-outline" size={26} color={theme.colors.white} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: "absolute",
    right: 18,
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: theme.colors.action,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: theme.colors.action,
    shadowOpacity: 0.35,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
});
