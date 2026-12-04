// Where the guide's bubble goes, and the frame around its target, for a target's rect, the window and the keyboard. The
// bubble rests at the bottom, and never sits on its target nor under the keyboard. Imports nothing from React Native, for Node's test runner.
import type { Rect } from "./targets.ts";

/** How far the blinking frame stands out around its target, its halo included (FRAME_HALO of it). */
export const FRAME_PAD = 9;
export const FRAME_HALO = 4;
/** The frame's least distance from the window's sides. */
export const EDGE = 2;
/** Between a target and the bubble against it: the frame and its halo, then a little room. */
export const GAP = 16;
/** Room kept for the bubble when its target sits near an edge of the free area: about its height, generously. */
const ROOM = 170;
/** Every screen's top bar (its title, Back, Cancel / Post), under the top safe area: the bubble keeps off it. */
const TOP_BAR = 44;
/** The same for the compact bubble (no title, tighter padding), used where the full one doesn't fit. */
export const COMPACT_HEIGHT = 104;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(v, Math.max(lo, hi)));

type At = { left: number; top?: number; bottom?: number };

/** `compact`: the bubble drops its title and tightens, to fit where the full one wouldn't. */
export type Placement = { bubble: At; frame: Rect | null; compact: boolean };

/**
 * The bubble rests at the bottom: above the feed's + button and the buttons screens have at the bottom, or right above
 * the keyboard while it is up. It leaves that spot only when its target (or, with no target, the field being typed in)
 * is down there: it goes then right against it, under it if it fits there, else on its roomier side.
 *
 * `rect`: the target in view, if any. `keyboard`: its height, 0 when hidden. `focused`: the field being typed in, while
 * the keyboard is up.
 */
export function placeBubble(p: {
  rect?: Rect;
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

  // Under r when the full bubble fits there (the bubble belongs low on the screen), else on its roomier side; compact
  // when the full bubble fits on neither.
  const side = (r: Rect, left: number): { below: boolean; at: At; compact: boolean } => {
    const roomBelow = height - freeBottom - (r.y + r.h) - GAP;
    const roomAbove = r.y - insets.top - TOP_BAR - GAP;
    const below = roomBelow >= ROOM || roomBelow >= roomAbove;
    const compact = Math.max(roomBelow, roomAbove) < ROOM;
    const size = compact ? COMPACT_HEIGHT : ROOM;
    const at = below
      ? { left, top: clamp(r.y + r.h + GAP, insets.top + 8, height - freeBottom - size) }
      : { left, bottom: clamp(height - r.y + GAP, freeBottom + 8, height - insets.top - TOP_BAR - size) };
    return { below, at, compact };
  };

  // The resting spot, measured from the window's bottom, and whether r is clear above the bubble there.
  const rest = keyboard > 0 ? keyboard + 8 : insets.bottom + 96;
  const clearAbove = (r: Rect) => r.y + r.h + GAP <= height - rest - ROOM;

  if (!rect) {
    // With the keyboard up, the field being typed in may be down there (the thread's reply field sits on the keyboard).
    const field = keyboard > 0 && p.focused ? lift(p.focused) : undefined;
    if (field && !clearAbove(field)) {
      const { at, compact } = side(field, centredLeft);
      return { bubble: at, frame: null, compact };
    }
    return { bubble: { left: centredLeft, bottom: rest }, frame: null, compact: false };
  }

  rect = lift(rect);
  const cx = rect.x + rect.w / 2;
  // Around the target, over nothing of it: taps go through, and what it shows stays readable.
  // Within the window's sides: a full-width card keeps its frame's sides on screen.
  const fx = Math.max(EDGE, rect.x - FRAME_PAD);
  const fw = Math.min(width - EDGE, rect.x + rect.w + FRAME_PAD) - fx;
  const frame = { x: fx, y: rect.y - FRAME_PAD, w: fw, h: rect.h + 2 * FRAME_PAD };
  // The frame alone shows the target. At rest, away from the target: centred.
  if (clearAbove(rect)) return { bubble: { left: centredLeft, bottom: rest }, frame, compact: false };
  // Against the target: shifted toward it.
  const left = clamp(cx - bw / 2, 16, width - 16 - bw);
  const { at: bubble, compact } = side(rect, left);
  return { bubble, frame, compact };
}

/**
 * The user's drag of the bubble, `o` from where placeBubble put it (`box`, as laid out), kept so that the bubble stays
 * in `area` (the free area: under the status bar, above the keyboard or the home indicator).
 */
export function clampDrag(
  o: { x: number; y: number },
  box: Rect,
  area: { top: number; bottom: number; left: number; right: number }
): { x: number; y: number } {
  return {
    x: clamp(o.x, area.left - box.x, area.right - (box.x + box.w)),
    y: clamp(o.y, area.top - box.y, area.bottom - (box.y + box.h)),
  };
}
