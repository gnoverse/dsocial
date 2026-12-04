// An opened post's counts, kept fresh: the screen got the post when it opened, and replies and gnods change them.
// Imports nothing from React Native, for Node's test runner.
import type { ParentPost, Post } from "../../types.ts";

type Counts = Pick<ParentPost, "n_replies" | "n_gnods" | "n_replies_all">;
const counts = (p: Counts): Counts => ({ n_replies: p.n_replies, n_gnods: p.n_gnods, n_replies_all: p.n_replies_all });

/** The GetThreadPosts list that holds the reply `post`: its parent's replies (replyId 0: the thread's). */
export const repliesHolding = (post: Pick<ParentPost, "thread_id" | "parent_id">): { threadId: number; replyId: number } => ({
  threadId: Number(post.thread_id),
  replyId: Number(post.parent_id) === Number(post.thread_id) ? 0 : Number(post.parent_id),
});

/**
 * `post` with the counts of `fresh` (the same post fetched again) and, for a repost, of `freshParent` (its quoted post
 * fetched again). Keeps the rest: a post fetched alone has no repost_parent.
 */
export function withCounts(post: Post, fresh?: Counts, freshParent?: Counts): Post {
  if (!fresh && !freshParent) return post;
  return {
    ...post,
    ...(fresh ? counts(fresh) : {}),
    ...(post.repost_parent && freshParent ? { repost_parent: { ...post.repost_parent, ...counts(freshParent) } } : {}),
  };
}
