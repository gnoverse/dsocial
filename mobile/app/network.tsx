import { KeyboardAvoidingView, Platform, ScrollView } from "react-native";
import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { ScreenHeader, HeaderBackButton } from "@gno/components/ui/screen-header";
import { theme } from "@gno/styles/theme";
import NetworkForm from "@gno/components/settings/network/network-form";

export default function Page() {
  const router = useRouter();

  const onClose = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/");
  };

  return (
    <View style={styles.screen}>
      <StatusBar style="dark" />
      <ScreenHeader title="Network" left={<HeaderBackButton onPress={onClose} />} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
        <ScrollView keyboardShouldPersistTaps="handled">
          {/* Switching signs the user out, so go to the sign-in screen. */}
          <NetworkForm onSwitched={() => router.dismissTo("/")} />
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: theme.colors.white,
  },
});
