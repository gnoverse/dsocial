import { StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { Following, User } from "@gno/types";
import { selectAccount, useAppSelector } from "@gno/redux";
import { SheetHeader } from "@gno/components/ui/sheet-header";
import { PillButton } from "@gno/components/ui/pill-button";
import { theme } from "@gno/styles/theme";

interface Props {
  data: Following[];
  onConfirm: (account: User) => void;
}

function RemoveAccountContent({ data, onConfirm }: Props) {
  const account = useAppSelector(selectAccount);
  const router = useRouter();

  if (!account) {
    return null;
  }

  return (
    <View style={styles.screen}>
      <SheetHeader title="Remove account" onCancel={() => router.back()} />
      <View style={styles.body}>
        <Text style={styles.text}>Do you want to remove the account {account.name} from your list?</Text>
        <PillButton
          title={`Remove ${account.name}`}
          variant="primary"
          size="lg"
          onPress={() => onConfirm(account)}
          style={styles.danger}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: theme.colors.white,
  },
  body: {
    padding: 24,
    gap: 32,
  },
  text: {
    ...theme.type.body,
    fontSize: 16,
    color: theme.colors.text,
  },
  danger: {
    backgroundColor: theme.colors.destructive,
  },
});

export default RemoveAccountContent;
