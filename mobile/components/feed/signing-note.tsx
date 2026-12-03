import React from "react";
import { StyleSheet, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { theme } from "@gno/styles/theme";
import { useDemo } from "@gno/demo/use-demo";

// Tells the user that Gnokey Mobile signs what they send, and on which network.
export function SigningNote({ networkLabel }: { networkLabel: string }) {
  // In demo mode nothing goes to a network.
  const demo = useDemo((s) => s.on);
  return (
    <View style={styles.box}>
      <View style={styles.tile}>
        <Ionicons name="key-outline" size={16} color={theme.colors.white} />
      </View>
      <Text style={styles.title}>Signed by Gnokey Mobile</Text>
      <View style={styles.network}>
        <View style={styles.dot} />
        <Text style={styles.networkText} numberOfLines={1}>
          {demo ? "Demo" : networkLabel}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 12,
    borderRadius: 14,
    backgroundColor: theme.colors.screenAlt,
  },
  tile: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: theme.colors.brand,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    flex: 1,
    fontFamily: theme.fonts.semibold,
    fontSize: 13,
    color: theme.colors.text,
  },
  network: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    maxWidth: 140,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: theme.colors.online,
  },
  networkText: {
    fontFamily: theme.fonts.semibold,
    fontSize: 12,
    color: theme.colors.textSecondary,
  },
});
