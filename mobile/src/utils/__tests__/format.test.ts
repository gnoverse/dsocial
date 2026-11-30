import { test } from "node:test";
import assert from "node:assert/strict";
import { formatCoin, plural, shortAddress, shortTimeAgo } from "../format.ts";

test("shortAddress", () => {
  assert.equal(shortAddress("g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5"), "g1jg8m…fvsqf5");
  assert.equal(shortAddress("g1short"), "g1short");
});

test("shortTimeAgo", () => {
  const now = new Date("2026-11-30T12:00:00Z");
  const ago = (ms: number) => shortTimeAgo(new Date(now.getTime() - ms), now);
  assert.equal(ago(20_000), "now");
  assert.equal(ago(12 * 60_000), "12m");
  assert.equal(ago(3 * 3_600_000), "3h");
  assert.equal(ago(2 * 86_400_000), "2d");
  assert.equal(shortTimeAgo(new Date("2026-11-03T12:00:00Z"), now), "Nov 3");
  assert.equal(shortTimeAgo(new Date("2025-11-03T12:00:00Z"), now), "Nov 3, 2025");
  assert.equal(ago(-60_000), "now"); // clock skew: a date in the future
});

test("formatCoin shows ugnot as GNOT", () => {
  assert.equal(formatCoin("9979525908292", "ugnot"), "9,979,525.908292 GNOT");
  assert.equal(formatCoin(12500000n, "ugnot"), "12.5 GNOT");
  assert.equal(formatCoin("1000000", "ugnot"), "1 GNOT");
  assert.equal(formatCoin("0", "ugnot"), "0 GNOT");
  assert.equal(formatCoin("1", "ugnot"), "0.000001 GNOT");
  assert.equal(formatCoin("42", "foo"), "42 foo");
});

test("plural", () => {
  assert.equal(plural(1, "reply", "replies"), "reply");
  assert.equal(plural(0, "reply", "replies"), "replies");
  assert.equal(plural(2, "gnod", "gnods"), "gnods");
});
