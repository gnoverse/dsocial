import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { muteTx, selectAccount, selectMyModeration, unmuteTx, useAppSelector } from "@gno/redux";
import { useWalletTx } from "@gno/hooks/use-wallet-tx";
import { normalizeWord } from "@gno/moderation/reasons";
import { ScreenHeader, HeaderBackButton } from "@gno/components/ui/screen-header";
import { PillButton } from "@gno/components/ui/pill-button";
import { theme } from "@gno/styles/theme";

/** The words whose posts are blurred for the user. Each change is a transaction the user signs. */
export default function MutedWordsScreen() {
  const insets = useSafeAreaInsets();
  const account = useAppSelector(selectAccount);
  const muted = useAppSelector(selectMyModeration)?.muted ?? [];
  const [input, setInput] = useState("");
  const tx = useWalletTx(() => setInput(""));

  const checked = normalizeWord(input, muted);
  // No error shown for an empty field: the button is simply disabled.
  const error = "error" in checked && input.trim() !== "" ? checked.error : undefined;

  const add = () => {
    if (!account || "error" in checked) return;
    void tx.send(muteTx({ word: checked.word, callerAddressBech32: account.bech32 }), "safety");
  };
  const remove = (word: string) => {
    if (!account) return;
    void tx.send(unmuteTx({ word, callerAddressBech32: account.bech32 }), "safety");
  };

  return (
    <View style={styles.screen}>
      <ScreenHeader title="Muted words" left={<HeaderBackButton />} />
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]} keyboardShouldPersistTaps="handled">
        <Text style={styles.note}>
          Other people's posts with these words are blurred for you, until you tap Unhide. Your muted words are public on chain, and each change is a transaction you sign.
        </Text>
        <View style={styles.addRow}>
          <TextInput
            value={input}
            onChangeText={setInput}
            placeholder="Word or phrase"
            placeholderTextColor={theme.colors.textMuted}
            autoCapitalize="none"
            autoCorrect={false}
            editable={!tx.pending}
            accessibilityLabel="Word to mute"
            style={styles.input}
          />
          <PillButton title="Add" variant="primary" size="sm" onPress={add} disabled={"error" in checked || tx.pending} loading={tx.pending} />
        </View>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {muted.length === 0 ? <Text style={styles.empty}>No muted words yet.</Text> : null}
        <View style={styles.list}>
          {muted.map((word) => (
            <View key={word} style={styles.item}>
              <Text style={styles.word} numberOfLines={1}>
                {word}
              </Text>
              <Pressable
                onPress={() => remove(word)}
                disabled={tx.pending}
                accessibilityRole="button"
                accessibilityLabel={`Unmute ${word}`}
                accessibilityState={{ disabled: tx.pending }}
                hitSlop={8}
                style={[styles.remove, tx.pending && styles.disabled]}
              >
                <Ionicons name="close-circle" size={22} color={theme.colors.textMuted} />
              </Pressable>
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.screenAlt },
  content: { padding: 16, gap: 12 },
  note: { ...theme.type.meta, color: theme.colors.textMuted },
  addRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  input: {
    flex: 1,
    minHeight: 44,
    borderWidth: 1,
    borderColor: theme.colors.line,
    borderRadius: 12,
    paddingHorizontal: 12,
    backgroundColor: theme.colors.white,
    fontFamily: theme.fonts.regular,
    fontSize: 16,
    color: theme.colors.text,
  },
  empty: { ...theme.type.meta, color: theme.colors.textMuted },
  error: { ...theme.type.meta, color: theme.colors.destructive },
  list: { backgroundColor: theme.colors.white, borderRadius: theme.radius.card, overflow: "hidden" },
  item: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 48, paddingHorizontal: 16 },
  word: { flex: 1, fontFamily: theme.fonts.regular, fontSize: 16, color: theme.colors.text },
  remove: { width: 32, height: 32, alignItems: "center", justifyContent: "center" },
  disabled: { opacity: 0.4 },
});
