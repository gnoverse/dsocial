import React, { ComponentRef, forwardRef } from "react";
import { StyleSheet, Text, TextInput, TextInputProps } from "react-native";
import { splitRichText } from "@gno/utils/rich-text";
import { theme } from "@gno/styles/theme";

type Props = Omit<TextInputProps, "value" | "children"> & {
  value: string;
  onChangeText: (text: string) => void;
};

export type RichTextInputRef = ComponentRef<typeof TextInput>;

// A TextInput that shows mentions and hashtags in color while typing. The text is passed as Text
// children (not as `value`), which keeps it exactly as typed: only its style changes.
export const RichTextInput = forwardRef<RichTextInputRef, Props>(function RichTextInput({ value, onChangeText, ...rest }, ref) {
  return (
    <TextInput ref={ref} onChangeText={onChangeText} {...rest}>
      {splitRichText(value).map((segment, i) => (
        <Text key={i} style={segment.kind === "text" ? undefined : styles.link}>
          {segment.text}
        </Text>
      ))}
    </TextInput>
  );
});

const styles = StyleSheet.create({
  link: {
    color: theme.colors.action,
    fontFamily: theme.fonts.medium,
  },
});
