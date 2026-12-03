import { test } from "node:test";
import assert from "node:assert/strict";
import { createWalletRequests, describeCall, isCurrentEpoch } from "../wallet.ts";

const call = (fnc: string, args: [string, string][] = []) => ({ packagePath: "gno.land/r/berty/social", fnc, args });

test("requests queue up, oldest first", () => {
  const w = createWalletRequests();
  let heard = 0;
  w.subscribe(() => heard++);
  const a = w.open(call("PostMessage", [["body", "a"]]), "g1me", 1);
  const b = w.open(call("AddReaction"), "g1me", 1);
  assert.notEqual(a, b);
  assert.match(a, /^demo-\d+$/);
  assert.equal(w.current()?.state, a);
  assert.equal(w.current()?.signer, "g1me");
  assert.equal(w.current()?.epoch, 1);
  w.done(a);
  assert.equal(w.current()?.state, b);
  w.done(b);
  assert.equal(w.current(), undefined);
  assert.equal(heard, 4);
});

test("describeCall abbreviates data URIs", () => {
  const d = describeCall({
    packagePath: "gno.land/r/demo/profile",
    fnc: "SetStringField",
    args: [
      ["field", "Avatar"],
      ["value", "data:image/webp;base64," + "A".repeat(30000)],
    ],
  });
  assert.deepEqual(d, {
    path: "gno.land/r/demo/profile",
    fn: "SetStringField",
    args: [
      ["field", "Avatar"],
      ["value", "data:image/webp… (22 KB)"],
    ],
  });
  assert.deepEqual(describeCall(call("PostMessage", [["body", "Hello #gnoland"]])).args, [["body", "Hello #gnoland"]]);
});

test("a request from an older epoch is dropped", () => {
  const w = createWalletRequests();
  w.open(call("PostMessage"), "g1me", 1);
  assert.equal(isCurrentEpoch(w.current()!, 2), false);
  assert.equal(isCurrentEpoch(w.current()!, 1), true);
});

test("clear drops every request", () => {
  const w = createWalletRequests();
  w.open(call("PostMessage"), "g1me", 1);
  w.open(call("PostMessage"), "g1me", 1);
  w.clear();
  assert.equal(w.current(), undefined);
});

test("a request is signed once, however many taps", () => {
  const w = createWalletRequests();
  const state = w.open(call("PostMessage"), "g1me", 1);
  assert.equal(w.startSigning(state), true);
  assert.equal(w.startSigning(state), false);
  assert.equal(w.startSigning("demo-404"), false);
});
