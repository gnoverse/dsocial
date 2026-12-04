import { Pressable, StyleSheet, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { UserAvatar } from "@gno/components/ui/user-avatar";
import { theme } from "@gno/styles/theme";
import { GuideTarget } from "@gno/components/demo/guide-target";

type Props = {
  name: string;
  // The typed prefix, shown in color when the name starts with it.
  highlight?: string;
  onPress: (name: string) => void;
};

function SearchItem({ name, highlight, onPress }: Props) {
  const prefixLength = highlight && name.toLowerCase().startsWith(highlight.toLowerCase()) ? highlight.length : 0;

  const row = (
    <Pressable
      onPress={() => onPress(name)}
      accessibilityRole="button"
      accessibilityLabel={name}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <UserAvatar name={name} size={44} />
      <View style={styles.texts}>
        <Text style={styles.name} numberOfLines={1}>
          <Text style={styles.match}>{name.slice(0, prefixLength)}</Text>
          {name.slice(prefixLength)}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={theme.colors.textMuted} />
    </Pressable>
  );
  // Demo mode's guide has the user follow kenji_m.
  return name === "kenji_m" ? <GuideTarget id="search.kenji">{row}</GuideTarget> : row;
}

const styles = StyleSheet.create({
  row: {
    minHeight: 64,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 12,
  },
  pressed: {
    backgroundColor: theme.colors.fill,
  },
  texts: {
    flex: 1,
  },
  name: {
    fontFamily: theme.fonts.bold,
    fontSize: 15,
    color: theme.colors.text,
  },
  match: {
    color: theme.colors.action,
  },
});

export default SearchItem;
