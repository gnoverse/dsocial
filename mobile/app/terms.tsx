import { StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { selectTerms, useAppSelector } from "@gno/redux";
import { SheetHeader } from "@gno/components/ui/sheet-header";
import { TermsText } from "@gno/components/moderation/terms-text";
import { theme } from "@gno/styles/theme";

/** The terms of use, to read (open before sign-in too). Accepting them is the terms sheet's, before an action. */
export default function TermsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const terms = useAppSelector(selectTerms);

  return (
    <View style={[styles.screen, { paddingBottom: insets.bottom }]}>
      <SheetHeader title="Terms of use" cancelLabel="Close" onCancel={() => router.back()} />
      <TermsText text={terms.text} style={styles.screen} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.white },
});
