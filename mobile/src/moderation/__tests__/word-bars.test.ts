import assert from "node:assert/strict";
import { test } from "node:test";
import { wordBars } from "../word-bars.ts";

// 10 px a character, so that widths read as characters.
const opts = { width: 100, charWidth: 10, maxLines: 3 };

test("a bar per word, as long as the word, a space apart", () => {
  assert.deepEqual(wordBars("ab cde", opts), { lines: 1, bars: [{ line: 0, x: 0, width: 20 }, { line: 0, x: 30, width: 30 }] });
});

test("words wrap at the width, and at line breaks", () => {
  assert.deepEqual(wordBars("abcdef ghijk", opts).bars, [{ line: 0, x: 0, width: 60 }, { line: 1, x: 0, width: 50 }]);
  assert.deepEqual(wordBars("a\nb", opts).bars.map((b) => b.line), [0, 1]);
});

test("a word longer than a line is cut to it", () => {
  assert.deepEqual(wordBars("a".repeat(40), opts).bars, [{ line: 0, x: 0, width: 100 }]);
});

test("at most maxLines lines", () => {
  const r = wordBars("abcdefgh ".repeat(20), opts);
  assert.equal(r.lines, 3);
  assert.ok(r.bars.every((b) => b.line < 3));
});

test("no text, or no width yet: one empty line", () => {
  assert.deepEqual(wordBars("  ", opts), { lines: 1, bars: [] });
  assert.deepEqual(wordBars("abc", { ...opts, width: 0 }), { lines: 1, bars: [] });
});
