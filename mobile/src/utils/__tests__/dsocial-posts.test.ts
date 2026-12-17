import assert from "node:assert/strict";
import { test } from "node:test";
import { createDsocialPostsSwitch } from "../dsocial-posts.ts";

const setup = (stored?: boolean) => {
  let file: { show?: boolean } = stored === undefined ? {} : { show: stored };
  let session: object | undefined;
  const sw = createDsocialPostsSwitch({
    read: () => file,
    write: (v) => void (file = v),
    session: () => session,
  });
  return { sw, file: () => file, setSession: (s: object | undefined) => void (session = s) };
};

test("on until turned off, and kept", () => {
  const { sw, file } = setup();
  assert.equal(sw.get(), true);
  sw.set(false);
  assert.equal(sw.get(), false);
  assert.deepEqual(file(), { show: false });
});

test("a stored value is read", () => {
  assert.equal(setup(false).sw.get(), false);
});

test("demo mode has its own value, on at each demo, never stored", () => {
  const { sw, file, setSession } = setup(true);
  const demo1 = {};
  setSession(demo1);
  assert.equal(sw.get(), true);
  sw.set(false);
  assert.equal(sw.get(), false);
  assert.deepEqual(file(), { show: true });
  // Leaving the demo: the real value again.
  setSession(undefined);
  assert.equal(sw.get(), true);
  // A new demo starts on.
  setSession({});
  assert.equal(sw.get(), true);
});
