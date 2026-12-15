import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { theme } from "@gno/styles/theme";

type HiddenPostProps = {
  /** "reply": a line in a thread. "quote": inside the frame of a repost. */
  variant: "reply" | "quote";
  /** Why the post is not shown: hidden by moderation, or reported by the viewer. */
  reason?: "moderation" | "reported";
};

// What stands for a post hidden by moderation, or one the viewer reported. No actions, and it cannot be pressed.
export function HiddenPost({ variant, reason = "moderation" }: HiddenPostProps) {
  return (
    <View style={variant === "reply" ? styles.reply : styles.quote}>
      <Text style={styles.text}>{reason === "reported" ? "You reported this post" : "Hidden by moderation"}</Text>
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
