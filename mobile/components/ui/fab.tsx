import React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { theme } from "@gno/styles/theme";
import { GuideTarget } from "@gno/components/demo/guide-target";

type Props = {
  onPress: () => void;
  accessibilityLabel: string;
  /** What demo mode's guide calls it. */
  guideId?: string;
};

// The round "new post" button, bottom right above the home indicator.
export function Fab({ onPress, accessibilityLabel, guideId }: Props) {
  const insets = useSafeAreaInsets();
  const button = (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [styles.fab, { opacity: pressed ? 0.85 : 1 }]}
    >
      <Ionicons name="create-outline" size={26} color={theme.colors.white} />
    </Pressable>
  );
  // The place is on the wrapper, which the guide measures (outside demo mode it is a plain View).
  const place = [styles.place, { bottom: insets.bottom + 16 }];
  return guideId ? (
    <GuideTarget id={guideId} style={place}>
      {button}
    </GuideTarget>
  ) : (
    <View style={place}>{button}</View>
  );
}

const styles = StyleSheet.create({
  place: {
    position: "absolute",
    right: 18,
  },
  fab: {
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
