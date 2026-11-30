import { StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import FollowsList from "@gno/components/list/follows/follows-list";
import { SheetHeader } from "@gno/components/ui/sheet-header";
import { Following } from "@gno/types";
import { theme } from "@gno/styles/theme";

interface Props {
  title: string;
  data: Following[];
  onPress: (item: Following) => void;
}

function FollowModalContent({ title, data, onPress }: Props) {
  const router = useRouter();
  return (
    <View style={styles.container}>
      <SheetHeader title={title} cancelLabel="Close" onCancel={() => router.back()} />
      <FollowsList data={data} onPress={onPress} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.white,
  },
});

export default FollowModalContent;
