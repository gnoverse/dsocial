// What the search screen looks up for a query. Imports nothing, for Node's test runner.

// The same rules as HASHTAG_PATTERN in rich-text.ts, for a whole string (the hashtag without its '#').
const WHOLE_HASHTAG = /^[\p{L}\p{M}\p{Nd}_]*\p{L}[\p{L}\p{M}\p{Nd}_]*$/u;

// The hashtag to offer for a query (without '#', lowercased like the realm), or undefined if the query isn't one.
export function hashtagFromQuery(query: string): string | undefined {
  let q = query.trim();
  if (q.startsWith("#")) q = q.slice(1);
  q = q.toLowerCase();
  return WHOLE_HASHTAG.test(q) ? q : undefined;
}

// The name prefix to search people with, or undefined when there is none (empty, or a hashtag search).
export function peopleQueryFrom(query: string): string | undefined {
  const q = query.trim();
  if (q === "" || q.startsWith("#")) return undefined;
  return q;
}
