import { Stack } from "expo-router";

// The feed is the home screen; profile and search push on top of it (no tab bar).
export const unstable_settings = { initialRouteName: "feed" };

export default function HomeLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
