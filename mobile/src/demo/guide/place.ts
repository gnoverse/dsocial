// Where the guide's bubble goes, with its arrow and its dot, for a target's rect, the window and the keyboard. The
// bubble never sits on its target nor under the keyboard. Imports nothing from React Native, for Node's test runner.
import type { Rect } from "./targets.ts";

export const DOT = 14;
export const ARROW = 12;
const GAP = 10;
/** Room kept for the bubble when its target sits near an edge of the free area: about its height, generously. */
const ROOM = 170;
/** The same for the compact bubble (no title, tighter padding), used where the full one doesn't fit. */
export const COMPACT_HEIGHT = 104;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(v, Math.max(lo, hi)));

type At = { left: number; top?: number; bottom?: number };

/** `compact`: the bubble drops its title and tightens, to fit where the full one wouldn't. */
export type Placement = { bubble: At; arrow: At | null; dot: { left: number; top: number } | null; compact: boolean };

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
  let { rect } = p;
  const { width, height, insets, keyboard, bubbleWidth: bw } = p;
  // The free area: from under the status bar to the keyboard or the home indicator, measured from the window's bottom.
  const freeBottom = Math.max(insets.bottom, keyboard);
  const centredLeft = (width - bw) / 2;

  // A rect under the keyboard while it is up is on its way above it (a KeyboardAvoidingView lifts it once the keyboard
  // is announced): place the bubble where it will be, rather than jump when it gets there.
  const lift = (r: Rect): Rect => (keyboard > 0 && r.y + r.h > height - keyboard ? { ...r, y: height - keyboard - r.h } : r);

  // On the roomier side of r, compact when the full bubble doesn't fit there.
  const side = (r: Rect, left: number): { below: boolean; at: At; compact: boolean } => {
    const roomBelow = height - freeBottom - (r.y + r.h) - GAP;
    const roomAbove = r.y - insets.top - GAP;
    const below = roomBelow >= roomAbove;
    const compact = Math.max(roomBelow, roomAbove) < ROOM;
    const size = compact ? COMPACT_HEIGHT : ROOM;
    const at = below
      ? { left, top: clamp(r.y + r.h + GAP, insets.top + 8, height - freeBottom - size) }
      : { left, bottom: clamp(height - r.y + GAP, freeBottom + 8, height - insets.top - size) };
    return { below, at, compact };
  };

  if (!rect) {
    // With the keyboard up: on the roomier side of the field being typed in, else just above the keyboard.
    if (keyboard > 0) {
      if (p.focused) {
        const { at, compact } = side(lift(p.focused), centredLeft);
        return { bubble: at, arrow: null, dot: null, compact };
      }
      return { bubble: { left: centredLeft, bottom: keyboard + 8 }, arrow: null, dot: null, compact: false };
    }
    // Centred: above the feed's + button. Off the path ("Go back to the feed"): at the top, clear of the buttons
    // screens and sheets have at the bottom.
    const bubble = p.centred ? { left: centredLeft, bottom: insets.bottom + 96 } : { left: centredLeft, top: insets.top + 52 };
    return { bubble, arrow: null, dot: null, compact: false };
  }

  rect = lift(rect);
  const cx = rect.x + rect.w / 2;
  const cy = rect.y + rect.h / 2;
  const left = clamp(cx - bw / 2, 16, width - 16 - bw);
  const { below, at: bubble, compact } = side(rect, left);
  const ax = clamp(cx - left - ARROW / 2, 14, bw - 14 - ARROW);
  const arrow = below ? { left: ax, top: -ARROW / 2 } : { left: ax, bottom: -ARROW / 2 };
  // On a big target (a post card), the dot goes near its right edge: its centre may be a link (a mention).
  const dx = rect.h > 90 ? rect.x + rect.w - 36 : cx;
  return { bubble, arrow, dot: { left: dx - DOT / 2, top: cy - DOT / 2 }, compact };
}
