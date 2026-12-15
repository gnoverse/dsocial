import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { theme } from "@gno/styles/theme";

type HiddenPostProps = {
  /** "reply": a line in a thread. "quote": inside the frame of a repost. */
  variant: "reply" | "quote";
};

// What stands for a post hidden by moderation. No actions, and it cannot be pressed.
export function HiddenPost({ variant }: HiddenPostProps) {
  return (
    <View style={variant === "reply" ? styles.reply : styles.quote}>
      <Text style={styles.text}>Hidden by moderation</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  reply: {
    paddingVertical: theme.space.xs,
  },
  quote: {
    paddingVertical: theme.space.xs,
  },
  text: {
    ...theme.type.meta,
    color: theme.colors.textMuted,
    fontStyle: "italic",
  },
});
