import { test } from "node:test";
import assert from "node:assert/strict";
import { repliesHolding, withCounts } from "../opened-post.ts";

const counts = (n_replies: number, n_gnods: number, n_replies_all = n_replies) => ({ n_replies, n_gnods, n_replies_all });
const post = (o: object = {}) =>
  ({ id: "5", thread_id: 2, parent_id: 2, user_posts_addr: "g1me", post: "hi", date: "d", user: { name: "me" }, ...counts(0, 0), ...o }) as any;

test("repliesHolding: a reply to the thread is among the thread's replies, a reply to a reply among that reply's", () => {
  assert.deepEqual(repliesHolding(post()), { threadId: 2, replyId: 0 });
  assert.deepEqual(repliesHolding(post({ parent_id: 4 })), { threadId: 2, replyId: 4 });
});

test("withCounts: the fresh counts, the rest kept", () => {
  const p = post({ repost_parent: post({ id: "9", thread_id: 9, parent_id: 0 }) });
  const out = withCounts(p, { ...post(), post: "other", ...counts(2, 3, 4) });
  assert.deepEqual([out.n_replies, out.n_gnods, out.n_replies_all], [2, 3, 4]);
  assert.equal(out.post, "hi");
  assert.equal(out.repost_parent, p.repost_parent);
});

test("withCounts: a repost's quoted post gets its fresh counts too", () => {
  const p = post({ repost_parent: post({ id: "9", thread_id: 9, parent_id: 0 }) });
  const out = withCounts(p, undefined, { ...post(), ...counts(1, 7) });
  assert.equal(out.n_gnods, 0);
  assert.equal(out.repost_parent!.n_gnods, 7);
  assert.equal(out.repost_parent!.n_replies, 1);
});

test("withCounts: nothing fresh, the same post", () => {
  const p = post();
  assert.equal(withCounts(p), p);
});
