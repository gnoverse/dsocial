import { test } from "node:test";
import assert from "node:assert/strict";
import { COMPACT_HEIGHT, placeBubble } from "../guide/place.ts";

// An iPhone 15's window.
const W = 390;
const H = 844;
const insets = { top: 47, bottom: 34 };
const base = { width: W, height: H, insets, bubbleWidth: 358 };

test("a field at the top with the keyboard up: the bubble below the field", () => {
  const p = placeBubble({ ...base, rect: { x: 60, y: 55, w: 310, h: 40 }, centred: false, keyboard: 336 });
  assert.ok(p.bubble.top! >= 95, `top ${p.bubble.top}`);
  assert.equal(p.bubble.bottom, undefined);
  assert.notEqual(p.arrow?.top, undefined);
});

test("a field just above the keyboard: the bubble above it", () => {
  const p = placeBubble({ ...base, rect: { x: 0, y: 440, w: 390, h: 60 }, centred: false, keyboard: 336 });
  assert.equal(p.bubble.bottom, H - 440 + 10);
  assert.notEqual(p.arrow?.bottom, undefined);
});

test("a target in the upper half with the keyboard up but more room above: above it", () => {
  // The free area ends at 844 - 336 = 508: 260 above the target, 168 below.
  const p = placeBubble({ ...base, rect: { x: 0, y: 300, w: 390, h: 40 }, centred: false, keyboard: 336 });
  assert.equal(p.bubble.bottom, H - 300 + 10);
});

test("no target with the keyboard up: just above the keyboard", () => {
  assert.deepEqual(placeBubble({ ...base, centred: true, keyboard: 336 }).bubble, { left: 16, bottom: 336 + 8 });
  assert.deepEqual(placeBubble({ ...base, centred: false, keyboard: 336 }).bubble, { left: 16, bottom: 336 + 8 });
});

test("no target with the keyboard up: clear of the field being typed in", () => {
  // The thread's reply field, right above the keyboard: the bubble above it.
  const composer = { x: 0, y: 450, w: 402, h: 56 };
  assert.deepEqual(placeBubble({ ...base, centred: false, keyboard: 336, focused: composer }).bubble, { left: 16, bottom: H - 450 + 10 });
  // A field at the top: the bubble below it.
  const top = { x: 60, y: 55, w: 310, h: 40 };
  assert.deepEqual(placeBubble({ ...base, centred: false, keyboard: 336, focused: top }).bubble, { left: 16, top: 105 });
});

test("a tall field on a small phone with the keyboard up: a compact bubble between the field and the keyboard", () => {
  // An iPhone SE's window, the New post field (min 160 tall) and the keyboard: 111 points free under the field.
  const se = { width: 375, height: 667, insets: { top: 20, bottom: 0 }, bubbleWidth: 343, keyboard: 260 };
  const p = placeBubble({ ...se, rect: { x: 72, y: 126, w: 287, h: 160 }, centred: false });
  assert.equal(p.compact, true);
  assert.ok(p.bubble.top! >= 126 + 160, `top ${p.bubble.top} on the field`);
  assert.ok(p.bubble.top! + COMPACT_HEIGHT <= 667 - 260, `top ${p.bubble.top} under the keyboard`);
});

test("with room, the bubble is not compact", () => {
  assert.equal(placeBubble({ ...base, rect: { x: 60, y: 55, w: 310, h: 40 }, centred: false, keyboard: 336 }).compact, false);
  assert.equal(placeBubble({ ...base, centred: true, keyboard: 0 }).compact, false);
});

test("a field still under the keyboard is placed as if right above it (a KeyboardAvoidingView is lifting it)", () => {
  // The thread's reply field at the bottom of the screen, the keyboard just announced.
  const composer = { x: 0, y: 788, w: 402, h: 56 };
  const lifted = H - 336 - 56;
  assert.equal(placeBubble({ ...base, centred: false, keyboard: 336, focused: composer }).bubble.bottom, H - lifted + 10);
  const target = placeBubble({ ...base, rect: composer, centred: false, keyboard: 336 });
  assert.equal(target.bubble.bottom, H - lifted + 10);
  assert.equal(target.dot?.top, lifted + 28 - 7);
});

test("no keyboard: as before", () => {
  // A target in the lower half (the + button): above it.
  const fab = placeBubble({ ...base, rect: { x: 318, y: 740, w: 56, h: 56 }, centred: false, keyboard: 0 });
  assert.equal(fab.bubble.bottom, H - 740 + 10);
  assert.deepEqual(fab.dot, { left: 318 + 28 - 7, top: 740 + 28 - 7 });
  // A target in the upper half: below it.
  assert.equal(placeBubble({ ...base, rect: { x: 0, y: 200, w: 390, h: 40 }, centred: false, keyboard: 0 }).bubble.top, 250);
  // A centred bubble: above the + button. Off the step's path: at the top.
  assert.deepEqual(placeBubble({ ...base, centred: true, keyboard: 0 }).bubble, { left: 16, bottom: 34 + 96 });
  assert.deepEqual(placeBubble({ ...base, centred: false, keyboard: 0 }).bubble, { left: 16, top: 47 + 52 });
});

test("a big target's dot sits near its right edge", () => {
  const card = placeBubble({ ...base, rect: { x: 0, y: 100, w: 390, h: 120 }, centred: false, keyboard: 0 });
  assert.deepEqual(card.dot, { left: 390 - 36 - 7, top: 160 - 7 });
});
