import { useEffect, useState } from "react";
import { Keyboard, Platform } from "react-native";

// The height of the software keyboard, 0 when it is hidden.
export function useKeyboardHeight(): number {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    const showEvent = Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent = Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";
    const show = Keyboard.addListener(showEvent, (e) => setHeight(e.endCoordinates.height));
    const hide = Keyboard.addListener(hideEvent, () => setHeight(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return height;
}

// True while the software keyboard is shown. Used to drop the home-indicator padding under a
// field that sits right above the keyboard (the keyboard already covers that area).
export function useKeyboardVisible(): boolean {
  return useKeyboardHeight() > 0;
}
