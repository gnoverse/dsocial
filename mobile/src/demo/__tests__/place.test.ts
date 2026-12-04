import { test } from "node:test";
import assert from "node:assert/strict";
import { clampDrag, COMPACT_HEIGHT, EDGE, FRAME_PAD, GAP, placeBubble } from "../guide/place.ts";

// An iPhone 15's window.
const W = 390;
const H = 844;
const insets = { top: 47, bottom: 34 };
const base = { width: W, height: H, insets, bubbleWidth: 358 };

test("a field at the top with the keyboard up: the bubble right above the keyboard", () => {
  const p = placeBubble({ ...base, rect: { x: 60, y: 55, w: 310, h: 40 }, keyboard: 336 });
  assert.equal(p.bubble.bottom, 336 + 8);
  assert.equal(p.bubble.top, undefined);
});

test("a field just above the keyboard: the bubble above it", () => {
  const p = placeBubble({ ...base, rect: { x: 0, y: 440, w: 390, h: 60 }, keyboard: 336 });
  assert.equal(p.bubble.bottom, H - 440 + GAP);
});

test("a target in the upper half with the keyboard up but more room above: above it", () => {
  // The free area ends at 844 - 336 = 508: 260 above the target, 168 below.
  const p = placeBubble({ ...base, rect: { x: 0, y: 300, w: 390, h: 40 }, keyboard: 336 });
  assert.equal(p.bubble.bottom, H - 300 + GAP);
});

test("no target with the keyboard up: just above the keyboard", () => {
  assert.deepEqual(placeBubble({ ...base, keyboard: 336 }).bubble, { left: 16, bottom: 336 + 8 });
});

test("no target with the keyboard up: clear of the field being typed in", () => {
  // The thread's reply field, right above the keyboard: the bubble above it.
  const composer = { x: 0, y: 450, w: 402, h: 56 };
  assert.deepEqual(placeBubble({ ...base, keyboard: 336, focused: composer }).bubble, { left: 16, bottom: H - 450 + GAP });
  // A field at the top: the bubble stays right above the keyboard.
  const top = { x: 60, y: 55, w: 310, h: 40 };
  assert.deepEqual(placeBubble({ ...base, keyboard: 336, focused: top }).bubble, { left: 16, bottom: 336 + 8 });
});

test("a tall field on a small phone with the keyboard up: a compact bubble between the field and the keyboard", () => {
  // An iPhone SE's window, the New post field (min 160 tall) and the keyboard: 111 points free under the field.
  const se = { width: 375, height: 667, insets: { top: 20, bottom: 0 }, bubbleWidth: 343, keyboard: 260 };
  const p = placeBubble({ ...se, rect: { x: 72, y: 126, w: 287, h: 160 } });
  assert.equal(p.compact, true);
  assert.ok(p.bubble.top! >= 126 + 160, `top ${p.bubble.top} on the field`);
  assert.ok(p.bubble.top! + COMPACT_HEIGHT <= 667 - 260, `top ${p.bubble.top} under the keyboard`);
});

test("the New post field as measured on an iPhone SE: the bubble under it, never over the Cancel / Post bar", () => {
  // The field 145-305, the keyboard 261 tall: 109 points above the field, 85 under it.
  const se = { width: 375, height: 667, insets: { top: 20, bottom: 0 }, bubbleWidth: 343, keyboard: 261 };
  const p = placeBubble({ ...se, rect: { x: 72, y: 145, w: 287, h: 160 } });
  assert.equal(p.compact, true);
  assert.notEqual(p.bubble.top, undefined, "under the field");
  assert.ok(p.bubble.top! + COMPACT_HEIGHT <= 667 - 261, `top ${p.bubble.top} under the keyboard`);
});

test("above a target, the bubble keeps off the screen's top bar", () => {
  // A short target high on the screen, the keyboard taking the room under it.
  const p = placeBubble({ ...base, rect: { x: 0, y: 250, w: 390, h: 200 }, keyboard: 336 });
  if (p.bubble.bottom !== undefined) assert.ok(H - p.bubble.bottom - COMPACT_HEIGHT >= insets.top + 44, "over the top bar");
});

test("with room, the bubble is not compact", () => {
  assert.equal(placeBubble({ ...base, rect: { x: 60, y: 55, w: 310, h: 40 }, keyboard: 336 }).compact, false);
  assert.equal(placeBubble({ ...base, rect: { x: 0, y: 300, w: 390, h: 40 }, keyboard: 336 }).compact, false);
  assert.equal(placeBubble({ ...base, keyboard: 0 }).compact, false);
});

test("a field still under the keyboard is placed as if right above it (a KeyboardAvoidingView is lifting it)", () => {
  // The thread's reply field at the bottom of the screen, the keyboard just announced.
  const composer = { x: 0, y: 788, w: 402, h: 56 };
  const lifted = H - 336 - 56;
  assert.equal(placeBubble({ ...base, keyboard: 336, focused: composer }).bubble.bottom, H - lifted + GAP);
  const target = placeBubble({ ...base, rect: composer, keyboard: 336 });
  assert.equal(target.bubble.bottom, H - lifted + GAP);
  assert.equal(target.frame?.y, lifted - FRAME_PAD);
});

test("no keyboard: the bubble rests at the bottom, above the + button", () => {
  // No target (a step without one, or off the step's path).
  assert.deepEqual(placeBubble({ ...base, keyboard: 0 }).bubble, { left: 16, bottom: 34 + 96 });
  // A target in the upper part (a post's gnod, the search magnifier): still at the bottom, the frame on it.
  const gnod = placeBubble({ ...base, rect: { x: 0, y: 200, w: 390, h: 40 }, keyboard: 0 });
  assert.equal(gnod.bubble.bottom, 34 + 96);
  assert.equal(gnod.bubble.top, undefined);
  assert.deepEqual(gnod.frame, { x: EDGE, y: 200 - FRAME_PAD, w: 390 - 2 * EDGE, h: 40 + 2 * FRAME_PAD });
  // A target down where the bubble rests (the + button): right above it.
  const fab = placeBubble({ ...base, rect: { x: 318, y: 740, w: 56, h: 56 }, keyboard: 0 });
  assert.equal(fab.bubble.bottom, H - 740 + GAP);
  assert.deepEqual(fab.frame, { x: 318 - FRAME_PAD, y: 740 - FRAME_PAD, w: 56 + 2 * FRAME_PAD, h: 56 + 2 * FRAME_PAD });
  // A target a little higher, with room for the bubble under it (a post's gnod on an iPhone 17 Pro): right under it.
  const pro = placeBubble({ width: 402, height: 874, insets: { top: 62, bottom: 34 }, bubbleWidth: 370, rect: { x: 170, y: 545, w: 50, h: 45 }, keyboard: 0 });
  assert.equal(pro.bubble.top, 590 + GAP);
  // A target just above that spot without that room: right above it, never over it.
  const low = placeBubble({ ...base, rect: { x: 0, y: 600, w: 390, h: 40 }, keyboard: 0 });
  assert.equal(low.bubble.bottom, H - 600 + GAP);
});

test("the frame surrounds a target without covering it, its sides on screen", () => {
  const card = placeBubble({ ...base, rect: { x: 0, y: 100, w: 390, h: 120 }, keyboard: 0 });
  assert.deepEqual(card.frame, { x: EDGE, y: 100 - FRAME_PAD, w: 390 - 2 * EDGE, h: 120 + 2 * FRAME_PAD });
  assert.equal(placeBubble({ ...base, keyboard: 0 }).frame, null);
});

test("the bubble has no arrow: the frame alone shows the target", () => {
  const p = placeBubble({ ...base, rect: { x: 318, y: 740, w: 56, h: 56 }, keyboard: 0 });
  assert.equal("arrow" in p, false);
});

test("clampDrag: the bubble moves freely inside the free area, and stops at its edges", () => {
  const box = { x: 16, y: 600, w: 358, h: 120 };
  const area = { top: 47, bottom: 810, left: 0, right: 390 };
  assert.deepEqual(clampDrag({ x: 5, y: -200 }, box, area), { x: 5, y: -200 });
  assert.deepEqual(clampDrag({ x: 0, y: 500 }, box, area), { x: 0, y: 810 - 720 }); // its bottom on the area's
  assert.deepEqual(clampDrag({ x: 0, y: -900 }, box, area), { x: 0, y: 47 - 600 }); // its top on the area's
  assert.deepEqual(clampDrag({ x: -100, y: 0 }, box, area), { x: -16, y: 0 });
  assert.deepEqual(clampDrag({ x: 100, y: 0 }, box, area), { x: 390 - 374, y: 0 });
});
