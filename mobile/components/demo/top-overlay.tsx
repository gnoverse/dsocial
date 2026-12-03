import { Platform, StyleSheet, View } from "react-native";
import { FullWindowOverlay } from "react-native-screens";

/**
 * Above every screen, modal screens included: on iOS a modal screen is its own view controller, over the root view
 * (and a React Native Modal can't be presented over it), so this uses a full-window overlay; on Android the screens are
 * in the root view, so an absolute view after the navigator is enough. Touches outside its children go through.
 */
export function TopOverlay({ children }: { children: React.ReactNode }) {
  if (Platform.OS === "ios") return <FullWindowOverlay>{children}</FullWindowOverlay>;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      {children}
    </View>
  );
}
