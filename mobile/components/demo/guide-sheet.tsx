import { createContext, useContext, useEffect, useState } from "react";
import { Platform, View, useWindowDimensions, type StyleProp, type ViewStyle } from "react-native";
import { useDemo } from "@gno/demo/use-demo";

// Inside an iOS modal sheet, measureInWindow gives points from the sheet's top (it measures in the React tree, which
// doesn't know UIKit lowered the sheet), while the guide's bubble is drawn over the whole window. What the guide
// measures in a sheet is moved down by the sheet's top. Android's modal screens fill the window: nothing to move.

const SheetTopContext = createContext(0);
let shownSheetTop = 0;

/** How far down the sheet this sits in is (0 outside a sheet): for a GuideTarget. */
export const useSheetTop = (): number => useContext(SheetTopContext);

/** The same for the sheet shown now: for what is measured outside a GuideTarget (the field being typed in). */
export const sheetTopNow = (): number => shownSheetTop;

/** A modal sheet screen's root view. Outside demo mode, a View with its style. */
export function GuideSheet({ style, children }: { style?: StyleProp<ViewStyle>; children: React.ReactNode }) {
  const on = useDemo((s) => s.on);
  const { height } = useWindowDimensions();
  const [top, setTop] = useState(0);

  useEffect(() => {
    shownSheetTop = top;
    return () => {
      if (shownSheetTop === top) shownSheetTop = 0;
    };
  }, [top]);

  // The sheet goes down to the window's bottom: its top is what the window has over it.
  const onLayout =
    on && Platform.OS === "ios"
      ? (e: { nativeEvent: { layout: { height: number } } }) => setTop(Math.max(0, height - e.nativeEvent.layout.height))
      : undefined;

  return (
    <SheetTopContext.Provider value={top}>
      <View style={style} onLayout={onLayout}>
        {children}
      </View>
    </SheetTopContext.Provider>
  );
}
