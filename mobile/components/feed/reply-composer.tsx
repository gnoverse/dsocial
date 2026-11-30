import React, { RefObject } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useKeyboardVisible } from "@gno/hooks/use-keyboard-visible";
import Ionicons from "@expo/vector-icons/Ionicons";
import { User } from "@gno/types";
import { UserAvatar } from "@gno/components/ui/user-avatar";
import { RichTextInput, RichTextInputRef } from "@gno/components/ui/rich-text-input";
import { theme } from "@gno/styles/theme";

type Props = {
  replyToName: string;
  value: string;
  onChangeText: (text: string) => void;
  onSend: () => void;
  sending: boolean;
  author?: User;
  inputRef?: RefObject<RichTextInputRef | null>;
};

// The reply field pinned at the bottom of a thread.
export function ReplyComposer({ replyToName, value, onChangeText, onSend, sending, author, inputRef }: Props) {
  const insets = useSafeAreaInsets();
  const keyboardVisible = useKeyboardVisible();
  const canSend = value.trim() !== "" && !sending;

  return (
    <View style={[styles.container, { paddingBottom: keyboardVisible ? 8 : insets.bottom + 8 }]}>
      <UserAvatar name={author?.name} uri={author?.avatar} size={34} />
      <RichTextInput
        ref={inputRef}
        value={value}
        onChangeText={onChangeText}
        placeholder={`Reply to ${replyToName}…`}
        placeholderTextColor={theme.colors.textMuted}
        multiline
        autoCapitalize="none"
        accessibilityLabel="Reply"
        style={styles.input}
      />
      <Pressable
        onPress={onSend}
        disabled={!canSend}
        accessibilityRole="button"
        accessibilityLabel="Send reply"
        accessibilityState={{ disabled: !canSend, busy: sending }}
        style={[styles.send, !canSend && !sending && styles.sendDisabled]}
      >
        {sending ? <ActivityIndicator color={theme.colors.white} /> : <Ionicons name="arrow-up" size={22} color={theme.colors.white} />}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 10,
    paddingHorizontal: 12,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth * 2,
    borderTopColor: theme.colors.line,
    backgroundColor: theme.colors.white,
  },
  input: {
    flex: 1,
    minHeight: 42,
    // About four lines, then it scrolls.
    maxHeight: 112,
    borderRadius: 21,
    backgroundColor: theme.colors.fill,
    paddingHorizontal: 16,
    paddingTop: 11,
    paddingBottom: 11,
    fontFamily: theme.fonts.regular,
    fontSize: 15,
    color: theme.colors.text,
  },
  send: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: theme.colors.action,
    alignItems: "center",
    justifyContent: "center",
  },
  sendDisabled: {
    opacity: 0.4,
  },
});
