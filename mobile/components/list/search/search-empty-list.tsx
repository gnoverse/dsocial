import { StyleSheet, Text, View } from "react-native";
import { theme } from "@gno/styles/theme";

function SearchEmptyList({ message }: { message: string }) {
  return (
    <View style={styles.box}>
      <Text style={styles.text}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    padding: 24,
    alignItems: "center",
  },
  text: {
    ...theme.type.body,
    color: theme.colors.textMuted,
    textAlign: "center",
  },
});

export default SearchEmptyList;
