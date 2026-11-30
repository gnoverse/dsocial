import { ComponentRef, useCallback, useRef, useState } from "react";
import { View } from "react-native";

// The top of a view in window coordinates. Pass it as keyboardVerticalOffset to a KeyboardAvoidingView
// inside an iOS modal sheet: the sheet starts below the top of the screen, and KeyboardAvoidingView
// compares its own (parent-relative) frame with the keyboard's screen position.
export function useWindowOffsetY() {
  const ref = useRef<ComponentRef<typeof View>>(null);
  const [offsetY, setOffsetY] = useState(0);
  const onLayout = useCallback(() => {
    ref.current?.measureInWindow((_x: number, y: number) => setOffsetY(y));
  }, []);
  return { ref, offsetY, onLayout };
}
