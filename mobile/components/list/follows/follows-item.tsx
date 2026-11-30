import { Pressable, StyleSheet, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { Following } from "@gno/types";
import { shortAddress } from "@gno/utils/format";
import { UserAvatar } from "@gno/components/ui/user-avatar";
import { theme } from "@gno/styles/theme";

type Props = {
  item: Following;
  onPress: (item: Following) => void;
};

function FollowsItem({ item, onPress }: Props) {
  const name = item.user?.name ?? item.address;
  return (
    <Pressable
      onPress={() => onPress(item)}
      accessibilityRole="button"
      accessibilityLabel={name}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <UserAvatar name={item.user?.name} uri={item.user?.avatar} size={44} />
      <View style={styles.texts}>
        <Text style={styles.name} numberOfLines={1}>
          {name}
        </Text>
        <Text style={styles.address} numberOfLines={1}>
          {shortAddress(item.address)}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={theme.colors.textMuted} />
    </Pressable>
  );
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
    minWidth: 0,
    gap: 2,
  },
  name: {
    fontFamily: theme.fonts.bold,
    fontSize: 15,
    color: theme.colors.text,
  },
  address: {
    ...theme.type.meta,
    color: theme.colors.textMuted,
  },
});

export default FollowsItem;
