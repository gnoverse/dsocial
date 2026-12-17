import { Pressable, StyleSheet, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { selectIsGuest, selectModerationSupported, selectMyModeration, selectTerms, useAppSelector } from "@gno/redux";
import { mustAcceptTerms } from "@gno/moderation/state";
import { termsGate } from "@gno/moderation/terms";
import { dismissTermsBanner, useDismissedTermsHash } from "@gno/utils/terms-banner-store";
import { theme } from "@gno/styles/theme";

/** Asks a signed-in user who has not accepted the terms to sign them. Dismissed per terms hash. */
export function TermsBanner() {
  const guest = useAppSelector(selectIsGuest);
  const supported = useAppSelector(selectModerationSupported);
  const me = useAppSelector(selectMyModeration);
  const terms = useAppSelector(selectTerms);
  const dismissedHash = useDismissedTermsHash();

  if (guest || !supported || !me || !mustAcceptTerms(me) || dismissedHash === terms.hash) return null;

  return (
    <View style={styles.banner}>
      <Pressable
        onPress={() => void termsGate.request()}
        accessibilityRole="button"
        style={styles.body}
      >
        <Text style={styles.text}>Sign the terms of use to post, reply and follow.</Text>
      </Pressable>
      <Pressable
        onPress={() => dismissTermsBanner(terms.hash)}
        accessibilityRole="button"
        accessibilityLabel="Dismiss"
        hitSlop={8}
        style={styles.close}
      >
        <Ionicons name="close" size={18} color={theme.colors.action} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: theme.colors.actionTint,
    paddingLeft: 16,
    paddingRight: 8,
  },
  body: { flex: 1, paddingVertical: 12 },
  text: { fontFamily: theme.fonts.medium, fontSize: 14, lineHeight: 20, color: theme.colors.action },
  close: { padding: 8 },
});
