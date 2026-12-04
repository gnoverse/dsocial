import { test } from "node:test";
import assert from "node:assert/strict";
import { bech32Decode, bech32Encode } from "../bech32.ts";

test("round-trips 20 bytes", () => {
  const bytes = Uint8Array.from({ length: 20 }, (_, i) => i * 13);
  const s = bech32Encode("g", bytes);
  assert.match(s, /^g1[02-9ac-hj-np-z]{38}$/);
  const d = bech32Decode(s);
  assert.equal(d.hrp, "g");
  assert.deepEqual([...d.bytes], [...bytes]);
});

test("decodes gnodev's test1", () => {
  const d = bech32Decode("g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5");
  assert.equal(d.hrp, "g");
  assert.equal(d.bytes.length, 20);
  assert.equal(bech32Encode("g", d.bytes), "g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5");
});

test("rejects a bad checksum", () => {
  assert.throws(() => bech32Decode("g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf6"));
});
