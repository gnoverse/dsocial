import { useEffect } from "react";
import { useIsFocused } from "expo-router";
import { guideScreen, type GuideScreen } from "@gno/demo/guide/screen";

/** Tells the demo guide's Next what this screen is while it is focused (see guide/screen.ts). */
export function useGuideScreen(screen: GuideScreen | undefined) {
  const focused = useIsFocused();
  const key = JSON.stringify(screen);
  useEffect(() => {
    if (!focused || !screen) return;
    guideScreen.set(screen);
    return () => guideScreen.leave(screen);
    // The screen as a value: a new object with the same content changes nothing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focused, key]);
}
