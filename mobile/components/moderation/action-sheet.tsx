import { type ComponentProps, useEffect, useRef } from "react";
import { Modal, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { theme } from "@gno/styles/theme";

export type ActionSheetItem = {
  label: string;
  icon: ComponentProps<typeof Ionicons>["name"];
  destructive?: boolean;
  disabled?: boolean;
  onPress: () => void;
};

type Props = { visible: boolean; items: ActionSheetItem[]; onClose: () => void };

/** A bottom sheet of actions, e.g. the menu of a post or of an account. The chosen action runs once the sheet is closed (an Alert raised while a Modal dismisses may not show on iOS). */
export function ActionSheet({ visible, items, onClose }: Props) {
  const insets = useSafeAreaInsets();
  const chosen = useRef<(() => void) | undefined>(undefined);
  const runChosen = () => {
    const run = chosen.current;
    chosen.current = undefined;
    run?.();
  };
  // Android doesn't call the Modal's onDismiss.
  useEffect(() => {
    if (!visible && Platform.OS !== "ios") runChosen();
  }, [visible]);

  return (
    <Modal transparent animationType="slide" visible={visible} onRequestClose={onClose} onDismiss={runChosen}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + 12 }]}>
          <View style={styles.grabber} />
          {items.map((item) => {
            const color = item.disabled ? theme.colors.textMuted : item.destructive ? theme.colors.destructive : theme.colors.text;
            return (
              <Pressable
                key={item.label}
                disabled={item.disabled}
                onPress={() => {
                  chosen.current = item.onPress;
                  onClose();
                }}
                accessibilityRole="button"
                accessibilityState={{ disabled: !!item.disabled }}
                style={({ pressed }) => [styles.item, pressed && styles.pressed]}
              >
                <Ionicons name={item.icon} size={22} color={color} />
                <Text style={[styles.label, { color }]}>{item.label}</Text>
              </Pressable>
            );
          })}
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
    paddingTop: 10,
  },
  grabber: { alignSelf: "center", width: 36, height: 5, borderRadius: 3, backgroundColor: theme.colors.line, marginBottom: 6 },
  item: { flexDirection: "row", alignItems: "center", gap: 14, minHeight: 52, paddingHorizontal: 20 },
  pressed: { backgroundColor: theme.colors.fill },
  label: { fontFamily: theme.fonts.medium, fontSize: 16 },
});
