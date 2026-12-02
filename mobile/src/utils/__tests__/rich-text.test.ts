import { test } from "node:test";
import assert from "node:assert/strict";
import { splitRichText } from "../rich-text.ts";

test("splits mentions and hashtags", () => {
  assert.deepEqual(splitRichText("Hi @alice123 see #gnoland!"), [
    { kind: "text", text: "Hi " },
    { kind: "mention", text: "@alice123" },
    { kind: "text", text: " see " },
    { kind: "hashtag", text: "#gnoland" },
    { kind: "text", text: "!" },
  ]);
});

test("follows the realm's hashtag rules", () => {
  assert.deepEqual(splitRichText("a#b &#39; /#x ##y #123"), [{ kind: "text", text: "a#b &#39; /#x ##y #123" }]);
  assert.deepEqual(splitRichText("#été"), [{ kind: "hashtag", text: "#été" }]);
});

test("empty text gives no segment", () => {
  assert.deepEqual(splitRichText(""), []);
});

test("segments join back to the input", () => {
  for (const s of ["#a #b", "x @bob_12345 y", "line1\n#tag\n", "@@alice123", "plain", "#gno#land"]) {
    assert.equal(
      splitRichText(s)
        .map((p) => p.text)
        .join(""),
      s,
    );
  }
});

test("calling twice gives the same result (no global-regex state)", () => {
  assert.deepEqual(splitRichText("#a #b"), splitRichText("#a #b"));
});
