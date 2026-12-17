import { DefaultTheme, Stack, ThemeProvider } from "expo-router";

import { Guard } from "@gno/components/auth/guard";
import { GnoNativeProvider } from "@gnolang/gnonative";
import { IndexerProvider } from "@gno/provider/indexer-provider";
import { DemoProvider } from "@gno/demo/demo-provider";
import { NotificationProvider } from "@gno/provider/notification-provider";
import { ReduxProvider } from "redux/redux-provider";
import { LinkingProvider } from "@gno/provider/linking-provider";
import { NetworkProvider } from "@gno/provider/network-provider";
import { getActiveNetwork } from "@gno/utils/network-store";
import FeedbackSnackbar from "@gno/components/feedback/feedback-snackbar";
import { WalletSheet } from "@gno/components/demo/wallet-sheet";
import { TermsSheet } from "@gno/components/moderation/terms-sheet";
import { DemoBanner, DemoEffects } from "@gno/components/demo/demo-banner";
import { DemoBadge, DemoInsets } from "@gno/components/demo/demo-badge";
import { GuideBubble } from "@gno/components/demo/guide-bubble";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import {
  useFonts,
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  Inter_800ExtraBold,
} from "@expo-google-fonts/inter";

// Keep the splash screen until the fonts are loaded, to avoid a flash of the system font.
SplashScreen.preventAutoHideAsync();

// The network is also set in gnonative by switchNetwork.
const activeNetwork = getActiveNetwork();

const gnoDefaultConfig = {
  // @ts-ignore
  remote: activeNetwork.rpc,
  // @ts-ignore
  chain_id: activeNetwork.chainId,
};

export default function AppLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    Inter_800ExtraBold,
  });
  const fontsReady = fontsLoaded || fontError != null;

  useEffect(() => {
    if (fontsReady) SplashScreen.hideAsync();
  }, [fontsReady]);

  if (!fontsReady) return null;

  return (
    <GnoNativeProvider config={gnoDefaultConfig}>
      <DemoProvider>
        <IndexerProvider>
          <ReduxProvider>
            <NetworkProvider>
              <LinkingProvider>
                <ThemeProvider value={DefaultTheme}>
                  <Guard>
                    <NotificationProvider>
                      <DemoInsets>
                        <Stack
                          screenOptions={{
                            headerShown: false,
                            headerLargeTitle: true,
                            headerBackVisible: false,
                          }}
                        >
                          <Stack.Screen name="post/index" options={{ presentation: "modal" }} />
                          <Stack.Screen name="repost/index" options={{ presentation: "modal" }} />
                          <Stack.Screen name="report" options={{ presentation: "modal" }} />
                          <Stack.Screen name="push-notifications" options={{ presentation: "modal" }} />
                          <Stack.Screen name="terms" options={{ presentation: "modal" }} />
                        </Stack>
                        <DemoEffects />
                        <DemoBanner />
                        <GuideBubble />
                      </DemoInsets>
                    </NotificationProvider>
                    <DemoInsets>
                      <FeedbackSnackbar />
                      {/* Before WalletSheet: in demo mode, the simulated wallet opens over it. */}
                      <TermsSheet />
                      <WalletSheet />
                    </DemoInsets>
                    {/* Outside DemoInsets: it sits in the room DemoInsets makes. */}
                    <DemoBadge />
                    {/* Dark icons on the app's light screens; the welcome screen sets light ones while it is shown. */}
                    <StatusBar style="dark" />
                  </Guard>
                </ThemeProvider>
              </LinkingProvider>
            </NetworkProvider>
          </ReduxProvider>
        </IndexerProvider>
      </DemoProvider>
    </GnoNativeProvider>
  );
}
