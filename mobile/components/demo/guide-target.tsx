import { NavigationContext } from "expo-router/react-navigation";
import { useContext, useEffect, useRef, useState } from "react";
import { View, type StyleProp, type ViewInstance, type ViewStyle } from "react-native";
import { useDemo } from "@gno/demo/use-demo";
import { STEPS } from "@gno/demo/guide/steps";
import { dropTarget, placeTarget, type Rect } from "@gno/demo/guide/targets";
import { useSheetTop } from "./guide-sheet";

/** Whether the screen this sits in is the one shown (true outside a navigator), read on focus and blur. */
function useShown() {
  const nav = useContext(NavigationContext);
  const [shown, setShown] = useState(!nav);
  useEffect(() => {
    if (!nav) return;
    const update = () => setShown(nav.isFocused());
    update();
    const offs = [nav.addListener("focus", update), nav.addListener("blur", update)];
    return () => offs.forEach((off) => off());
  }, [nav]);
  return !nav || shown;
}

/**
 * Something the guide can point at. While the guide's step wants `id` and the screen is shown, where it is goes to
 * targetsStore, measured again as it moves (a scroll moves it without a layout). Outside demo mode it renders its
 * children alone (in a View with its style, if it has one).
 */
export function GuideTarget({ id, children, style }: { id: string; children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const on = useDemo((s) => s.on);
  const wanted = useDemo((s) => {
    const step = s.on && s.guideStep !== null ? STEPS[s.guideStep] : undefined;
    return !!step && step.targets.includes(id);
  });
  const shown = useShown();
  const sheetTop = useSheetTop();
  const view = useRef<ViewInstance>(null);
  const remeasure = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (!wanted || !shown) return;
    let live = true;
    let placed: Rect | undefined;
    const measure = () =>
      view.current?.measureInWindow((x, y, w, h) => {
        if (!live || (!w && !h)) return;
        placed = { x, y: y + sheetTop, w, h };
        placeTarget(id, placed);
      });
    remeasure.current = measure;
    measure();
    const timer = setInterval(measure, 300);
    return () => {
      live = false;
      remeasure.current = null;
      clearInterval(timer);
      dropTarget(id, placed);
    };
  }, [wanted, shown, id, sheetTop]);

  // Outside demo mode only its style stays (some targets carry their place, see Fab).
  if (!on) return style ? <View style={style}>{children}</View> : <>{children}</>;
  return (
    <View ref={view} collapsable={false} style={style} onLayout={() => remeasure.current?.()}>
      {children}
    </View>
  );
}
