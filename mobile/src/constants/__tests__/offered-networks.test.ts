import assert from "node:assert/strict";
import { test } from "node:test";
import { offeredNetworks, resolveActiveId } from "../offered-networks.ts";

const presets = [{ id: "onyx" }, { id: "berty" }, { id: "local" }];

test("a release build offers only onyx, no custom network, default onyx", () => {
  const offered = offeredNetworks(presets, true);
  assert.deepEqual(offered.presets, [{ id: "onyx" }]);
  assert.equal(offered.custom, false);
  assert.equal(offered.defaultId, "onyx");
});

test("a dev build offers everything, a custom network, default berty", () => {
  const offered = offeredNetworks(presets, false);
  assert.deepEqual(offered.presets, presets);
  assert.equal(offered.custom, true);
  assert.equal(offered.defaultId, "berty");
});

test("in release, a stored id which is not offered resolves to the default", () => {
  const offered = offeredNetworks(presets, true);
  for (const stored of ["berty", "latest-testnet", "custom", "local"]) {
    assert.equal(resolveActiveId(stored, offered), "onyx");
  }
  assert.equal(resolveActiveId(undefined, offered), "onyx");
  assert.equal(resolveActiveId("onyx", offered), "onyx");
});

test("in dev, presets and custom are kept, anything else resolves to the default", () => {
  const offered = offeredNetworks(presets, false);
  assert.equal(resolveActiveId("local", offered), "local");
  assert.equal(resolveActiveId("custom", offered), "custom");
  assert.equal(resolveActiveId("gone", offered), "berty");
  assert.equal(resolveActiveId(undefined, offered), "berty");
});
