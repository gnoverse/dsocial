// Mentions and hashtags in post text. This file imports nothing so that Node's test runner can run its tests.

// A mention: '@' then a user name.
export const MENTION_PATTERN = /@([a-z]+[_a-z0-9]{5,})/g;

// A hashtag, with the same rules as forEachHashtag in the realm: a '#' followed by letters (with
// combining marks), digits or '_', with at least one letter. The '#' must not follow one of these
// or '&', '/' or '#' (to skip "a#b", "&#39;", "/#anchor" and "##a"). Group 1 is the hashtag without the '#'.
export const HASHTAG_PATTERN = /(?<![\p{L}\p{M}\p{Nd}_&\/#])#([\p{L}\p{M}\p{Nd}_]*\p{L}[\p{L}\p{M}\p{Nd}_]*)/gu;

export type RichSegment = { kind: "text" | "hashtag" | "mention"; text: string };

type Match = { kind: "hashtag" | "mention"; start: number; end: number };

function matchesOf(pattern: RegExp, kind: Match["kind"], text: string): Match[] {
  // A fresh copy, so that no lastIndex state is shared between calls.
  const re = new RegExp(pattern.source, pattern.flags);
  return Array.from(text.matchAll(re), (m) => ({ kind, start: m.index!, end: m.index! + m[0].length }));
}

// Split text into plain, hashtag and mention segments. Joining the segments' text gives the input back.
export function splitRichText(text: string): RichSegment[] {
  const matches = [...matchesOf(MENTION_PATTERN, "mention", text), ...matchesOf(HASHTAG_PATTERN, "hashtag", text)].sort(
    (a, b) => a.start - b.start,
  );

  const segments: RichSegment[] = [];
  let pos = 0;
  for (const m of matches) {
    if (m.start < pos) continue; // Overlaps an earlier match.
    if (m.start > pos) segments.push({ kind: "text", text: text.slice(pos, m.start) });
    segments.push({ kind: m.kind, text: text.slice(m.start, m.end) });
    pos = m.end;
  }
  if (pos < text.length) segments.push({ kind: "text", text: text.slice(pos) });
  return segments;
}
