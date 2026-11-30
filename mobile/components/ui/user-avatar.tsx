import React, { useEffect, useState } from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import { avatarInitial, avatarTint, isDefaultAvatar } from "@gno/utils/avatar";
import { theme } from "@gno/styles/theme";

type Props = {
  name?: string;
  uri?: string;
  size: number;
};

// The user's avatar image, or their initial on a tint when they have none (or it fails to load).
export function UserAvatar({ name, uri, size }: Props) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [uri]);

  const round = { width: size, height: size, borderRadius: size / 2 };

  if (!isDefaultAvatar(uri) && !failed) {
    return <Image source={{ uri }} style={round} onError={() => setFailed(true)} accessibilityIgnoresInvertColors />;
  }

  const tint = avatarTint(name ?? "");
  return (
    <View style={[styles.initialBox, round, { backgroundColor: tint.background }]}>
      <Text style={[styles.initial, { color: tint.foreground, fontSize: Math.round(size * 0.4) }]}>{avatarInitial(name)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  initialBox: {
    alignItems: "center",
    justifyContent: "center",
  },
  initial: {
    fontFamily: theme.fonts.bold,
  },
});
