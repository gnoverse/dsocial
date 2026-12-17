// The pages of a feed (FeedView). The realm and the indexer number a feed's posts from the oldest (0): a new post gets
// the next index. In a home feed the indexes of the posts already loaded can move: a Follow brings the followed
// account's latest posts at their place in time, and moderation hides posts. `overlaps` and `edgesMoved` tell when,
// and the feed starts over. A range is [start, end).

export type Range = { start: number; end: number };

/** The newest page of a feed of `count` posts. */
export const newestRange = (count: number, size: number): Range => ({ start: Math.max(0, count - size), end: count });

/** The page under the oldest post loaded (at index `bottom`), or undefined at the bottom of the feed. */
export const olderRange = (bottom: number, size: number): Range | undefined =>
  bottom <= 0 ? undefined : { start: Math.max(0, bottom - size), end: bottom };

/**
 * The posts since the last count (`top`), to add above those shown. Start over from the newest page if there are more
 * than a few pages of them, or if the feed has fewer posts than before.
 */
export const newerRange = (
  top: number,
  count: number,
  size: number
): { kind: "none" } | { kind: "reset" } | ({ kind: "prepend" } & Range) => {
  if (count === top) return { kind: "none" };
  if (count < top || count - top > 3 * size) return { kind: "reset" };
  return { kind: "prepend", start: top, end: count };
};

/** A post's key in a list: its id counts within its owner's posts. */
export const postKey = (post: { user_posts_addr: string; id: string }): string => `${post.user_posts_addr}:${post.id}`;

/** Drop the later copies of a post, e.g. when the feed moved between two fetches. */
export const withoutDuplicates = <T extends { user_posts_addr: string; id: string }>(posts: T[]): T[] => {
  const seen = new Set<string>();
  return posts.filter((p) => {
    const key = postKey(p);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

/**
 * Whether a page fetched as newer holds a post already loaded: posts were inserted below the newest (a Follow brings
 * the followed account's latest posts at their place in time), so the indexes moved and the feed must start over.
 */
export const overlaps = <T extends { user_posts_addr: string; id: string }>(page: T[], loaded: T[]): boolean => {
  const keys = new Set(loaded.map(postKey));
  return page.some((p) => keys.has(postKey(p)));
};

/**
 * Whether the posts at the edges of the loaded window [bottom, top) changed: `atTop` is the post now at index top - 1,
 * `atBottom` the one at index bottom (undefined if there is none). The feed's count alone can't tell: posts inserted
 * and as many hidden leave it as it was. The loaded posts are newest first.
 */
export const edgesMoved = <T extends { user_posts_addr: string; id: string }>(
  loaded: { top: number; bottom: number; posts: T[] },
  atTop: T | undefined,
  atBottom: T | undefined
): boolean => {
  const { posts } = loaded;
  if (posts.length === 0) return false;
  const same = (a: T | undefined, b: T) => a !== undefined && postKey(a) === postKey(b);
  return !same(atTop, posts[0]) || !same(atBottom, posts[posts.length - 1]);
};
