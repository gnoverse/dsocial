import { useEffect } from "react";
import { AppState } from "react-native";
import { Stack } from "expo-router";
import { loadModeration, selectAccount, selectIsGuest, useAppDispatch, useAppSelector } from "@gno/redux";

// The feed is the home screen; profile and search push on top of it (no tab bar).
export const unstable_settings = { anchor: "feed" };

export default function HomeLayout() {
  const dispatch = useAppDispatch();
  const bech32 = useAppSelector(selectAccount)?.bech32;
  const guest = useAppSelector(selectIsGuest);

  // The terms and the account's moderation state (blocks, muted words, reports, a ban) for whoever is signed in.
  useEffect(() => {
    if (bech32) dispatch(loadModeration());
  }, [bech32, guest]);

  // Again on each return to the app, for a signed-in account: the terms or a ban may have changed meanwhile.
  useEffect(() => {
    if (!bech32 || guest) return;
    let previous = AppState.currentState;
    const subscription = AppState.addEventListener("change", (appState) => {
      if (appState === "active" && previous !== "active") dispatch(loadModeration());
      previous = appState;
    });
    return () => subscription.remove();
  }, [bech32, guest]);

  return <Stack screenOptions={{ headerShown: false }} />;
}
