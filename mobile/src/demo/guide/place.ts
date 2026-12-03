// Where the guide's bubble goes, with its arrow and its dot, for a target's rect, the window and the keyboard. The
// bubble never sits on its target nor under the keyboard. Imports nothing from React Native, for Node's test runner.
import type { Rect } from "./targets.ts";

export const DOT = 14;
export const ARROW = 12;
const GAP = 10;
/** Room kept for the bubble when its target sits near an edge of the free area. */
const ROOM = 170;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(v, Math.max(lo, hi)));

type At = { left: number; top?: number; bottom?: number };

export type Placement = { bubble: At; arrow: At | null; dot: { left: number; top: number } | null };

/**
 * `rect`: the target in view, if any. `centred`: no target to point at (the step has none, or it is below the view),
 * as opposed to the user being off the step's path. `keyboard`: its height, 0 when hidden. `focused`: the field being
 * typed in, while the keyboard is up.
 */
export function placeBubble(p: {
  rect?: Rect;
  centred: boolean;
  width: number;
  height: number;
  insets: { top: number; bottom: number };
  keyboard: number;
  focused?: Rect;
  bubbleWidth: number;
}): Placement {
  const { rect, width, height, insets, keyboard, bubbleWidth: bw } = p;
  // The free area: from under the status bar to the keyboard or the home indicator, measured from the window's bottom.
  const freeBottom = Math.max(insets.bottom, keyboard);
  const centredLeft = (width - bw) / 2;

  const side = (r: Rect, left: number): { below: boolean; at: At } => {
    const below = height - freeBottom - (r.y + r.h) >= r.y - insets.top;
    const at = below
      ? { left, top: clamp(r.y + r.h + GAP, insets.top + 8, height - freeBottom - ROOM) }
      : { left, bottom: clamp(height - r.y + GAP, freeBottom + 8, height - insets.top - ROOM) };
    return { below, at };
  };

  if (!rect) {
    // With the keyboard up: on the roomier side of the field being typed in, else just above the keyboard.
    if (keyboard > 0) {
      const bubble = p.focused ? side(p.focused, centredLeft).at : { left: centredLeft, bottom: keyboard + 8 };
      return { bubble, arrow: null, dot: null };
    }
    // Centred: above the feed's + button. Off the path ("Go back to the feed"): at the top, clear of the buttons
    // screens and sheets have at the bottom.
    const bubble = p.centred ? { left: centredLeft, bottom: insets.bottom + 96 } : { left: centredLeft, top: insets.top + 52 };
    return { bubble, arrow: null, dot: null };
  }

  const cx = rect.x + rect.w / 2;
  const cy = rect.y + rect.h / 2;
  const left = clamp(cx - bw / 2, 16, width - 16 - bw);
  const { below, at: bubble } = side(rect, left);
  const ax = clamp(cx - left - ARROW / 2, 14, bw - 14 - ARROW);
  const arrow = below ? { left: ax, top: -ARROW / 2 } : { left: ax, bottom: -ARROW / 2 };
  // On a big target (a post card), the dot goes near its right edge: its centre may be a link (a mention).
  const dx = rect.h > 90 ? rect.x + rect.w - 36 : cx;
  return { bubble, arrow, dot: { left: dx - DOT / 2, top: cy - DOT / 2 } };
}
