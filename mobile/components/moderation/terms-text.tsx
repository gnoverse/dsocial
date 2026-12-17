import { StyleProp, StyleSheet, ViewStyle } from "react-native";
import Markdown from "react-native-marked";
import { theme } from "@gno/styles/theme";

type Props = { text: string; style?: StyleProp<ViewStyle> };

/**
 * The terms of use (markdown), in the app's fonts and colors. It scrolls by itself (a FlatList): don't put it in a
 * vertical ScrollView, give it the room instead.
 */
export function TermsText({ text, style }: Props) {
  return (
    <Markdown
      value={text}
      theme={{ colors: { text: theme.colors.text, link: theme.colors.action, code: theme.colors.fill, border: theme.colors.line } }}
      styles={markdownStyles}
      flatListProps={{ style: [styles.list, style], contentContainerStyle: styles.content }}
    />
  );
}

const styles = StyleSheet.create({
  list: { backgroundColor: theme.colors.white },
  content: { paddingHorizontal: 20, paddingBottom: 16 },
});

// fontWeight "normal": the weight is in the font family (a synthetic bold would be drawn over it).
const markdownStyles = {
  text: { ...theme.type.body, color: theme.colors.text },
  paragraph: { paddingVertical: 6 },
  strong: { ...theme.type.body, fontFamily: theme.fonts.bold, fontWeight: "normal" as const, color: theme.colors.text },
  em: { ...theme.type.body, color: theme.colors.text },
  link: { ...theme.type.body, fontStyle: "normal" as const, color: theme.colors.action },
  li: { ...theme.type.body, color: theme.colors.text },
  h1: { ...theme.type.name, fontWeight: "normal" as const, color: theme.colors.text, marginVertical: 8, paddingBottom: 0, borderBottomWidth: 0 },
  h2: {
    fontFamily: theme.fonts.bold,
    fontWeight: "normal" as const,
    fontSize: 17,
    lineHeight: 24,
    color: theme.colors.text,
    marginTop: 14,
    marginBottom: 2,
    paddingBottom: 0,
    borderBottomWidth: 0,
  },
  h3: { fontFamily: theme.fonts.semibold, fontWeight: "normal" as const, fontSize: 15, lineHeight: 22, color: theme.colors.text, marginTop: 10, marginBottom: 2 },
};
