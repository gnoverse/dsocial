import { FlatList, StyleSheet, Text } from "react-native";
import FollowsItem from "./follows-item";
import { Following } from "@gno/types";
import { theme } from "@gno/styles/theme";

interface Props {
  data: Following[];
  onPress: (item: Following) => void;
}

function FollowsList({ data, onPress }: Props) {
  return (
    <FlatList
      style={styles.flatList}
      data={data}
      keyExtractor={(item) => item.address}
      renderItem={({ item }) => <FollowsItem item={item} onPress={onPress} />}
      ListEmptyComponent={<Text style={styles.empty}>Nobody yet</Text>}
    />
  );
}

const styles = StyleSheet.create({
  flatList: {
    flex: 1,
  },
  empty: {
    ...theme.type.body,
    color: theme.colors.textMuted,
    textAlign: "center",
    padding: 24,
  },
});

export default FollowsList;
