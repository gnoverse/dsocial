import { test } from "node:test";
import assert from "node:assert/strict";
import { guideScreen, type GuideScreen } from "../guide/screen.ts";

test("guideScreen: the focused screen; one that leaves clears only itself", () => {
  assert.equal(guideScreen.get(), undefined);
  const a: GuideScreen = { kind: "account", name: "kenji_m" };
  const b: GuideScreen = { kind: "composer", text: "hi" };
  guideScreen.set(a);
  guideScreen.set(b); // b focused before a blurred
  guideScreen.leave(a);
  assert.equal(guideScreen.get(), b);
  guideScreen.leave(b);
  assert.equal(guideScreen.get(), undefined);
});
