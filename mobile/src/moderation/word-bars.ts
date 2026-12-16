// The shape of a text without the text: what stands, blurred, for a covered post (see coverReason). Imports nothing, for
// Node's test runner.

export type WordBar = { line: number; x: number; width: number };

type Options = {
  /** The width available, in px. */
  width: number;
  /** The average width of a character, in px. */
  charWidth: number;
  maxLines: number;
};

/** One bar per word, wrapped like the text about would be, on at most maxLines lines (at least one). */
export function wordBars(text: string, { width, charWidth, maxLines }: Options): { lines: number; bars: WordBar[] } {
  const bars: WordBar[] = [];
  if (width <= 0) return { lines: 1, bars };
  let line = 0;
  for (const paragraph of text.trim().split("\n")) {
    let x = 0;
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const w = Math.min([...word].length * charWidth, width);
      if (x > 0 && x + w > width) {
        line++;
        x = 0;
      }
      if (line >= maxLines) return { lines: maxLines, bars };
      bars.push({ line, x, width: w });
      x += w + charWidth;
    }
    line++;
    if (line >= maxLines) break;
  }
  return { lines: Math.max(1, Math.min(line, maxLines)), bars };
}
