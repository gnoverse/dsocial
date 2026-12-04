import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { PillButton } from "@gno/components/ui/pill-button";
import { theme } from "@gno/styles/theme";

type Props = { visible: boolean; onTry: () => void; onClose: () => void };

/** The offer to try demo mode: once at first launch, and from Profile › Demo mode. */
export function OfferSheet({ visible, onTry, onClose }: Props) {
  const insets = useSafeAreaInsets();
  return (
    <Modal transparent animationType="slide" visible={visible} onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Not now" />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]}>
          <View style={styles.grabber} />
          <View style={styles.icon}>
            <Ionicons name="flask-outline" size={28} color={theme.colors.action} />
          </View>
          <Text style={styles.title} accessibilityRole="header">
            Try dSocial in demo mode?
          </Text>
          <Text style={styles.text}>
            Post, reply, gnod and follow without a wallet. Everything is simulated: nothing is sent, nothing is kept.
          </Text>
          <View style={styles.actions}>
            <PillButton title="Try the demo" variant="primary" size="lg" onPress={onTry} />
            <PillButton title="Not now" variant="neutral" size="lg" onPress={onClose} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(4,13,32,0.45)" },
  sheet: {
    backgroundColor: theme.colors.white,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: 20,
    paddingTop: 10,
    alignItems: "center",
    gap: 10,
  },
  grabber: { width: 36, height: 5, borderRadius: 3, backgroundColor: theme.colors.line, marginBottom: 6 },
  icon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: theme.colors.actionTint,
    alignItems: "center",
    justifyContent: "center",
  },
  title: { ...theme.type.name, color: theme.colors.text, textAlign: "center" },
  text: { ...theme.type.body, color: theme.colors.textSecondary, textAlign: "center", maxWidth: 340 },
  actions: { alignSelf: "stretch", gap: 10, paddingTop: 8 },
});
