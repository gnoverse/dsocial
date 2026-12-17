import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { checkReport, normalizeWord, REASONS, reasonLabel } from "../reasons.ts";

describe("reasons", () => {
  it("nine reasons in the realm's order", () => {
    assert.deepEqual(
      REASONS.map((r) => r.key),
      ["illegal", "violence", "harassment", "hate", "sexual", "privacy", "spam", "copyright", "other"],
    );
    assert.equal(reasonLabel("spam"), "Spam or scam");
    assert.equal(reasonLabel("zzz"), "zzz");
  });

  it("other needs a comment", () => {
    assert.equal(typeof checkReport("other", "  "), "string");
    assert.equal(checkReport("spam", ""), undefined);
    assert.equal(typeof checkReport(undefined, "x"), "string");
  });

  it("comment capped in bytes, not characters", () => {
    assert.equal(checkReport("spam", "a".repeat(500)), undefined);
    assert.equal(checkReport("spam", "é".repeat(167)), undefined);
    assert.equal(typeof checkReport("spam", "é".repeat(251)), "string");
  });

  it("words", () => {
    assert.deepEqual(normalizeWord("  Cat ", []), { word: "cat" });
    assert.ok("error" in normalizeWord("", []));
    assert.ok("error" in normalizeWord("a".repeat(51), []));
    assert.ok("error" in normalizeWord("cat", ["cat"]));
    assert.ok("error" in normalizeWord("dog", Array.from({ length: 100 }, (_, i) => `w${i}`)));
    assert.deepEqual(normalizeWord("bad day", []), { word: "bad day" });
  });
});
