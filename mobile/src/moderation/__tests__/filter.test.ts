import { test } from "node:test";
import assert from "node:assert/strict";
import {
  EMPTY_VIEWER,
  accountKey,
  containsMutedWord,
  contentKey,
  coverReason,
  isHiddenPostJson,
  isReportedBy,
  isVisibleTo,
  type FilterablePost,
  type Viewer,
} from "../filter.ts";

test("whole words, any case", () => {
  for (const t of ["Cat!", "I love CATS and cat.", "#cat"]) {
    assert.equal(containsMutedWord(t, ["cat"]), true, t);
  }
  assert.equal(containsMutedWord("category", ["cat"]), false);
  assert.equal(containsMutedWord("concat", ["cat"]), false);
  assert.equal(containsMutedWord("What a Bad day.", ["bad day"]), true);
  assert.equal(containsMutedWord("Un CAFÉ ?", ["café"]), true);
  assert.equal(containsMutedWord("cafés", ["café"]), false);
  assert.equal(containsMutedWord("anything", []), false);
  assert.equal(containsMutedWord("I like c++", ["c++"]), true);
  assert.equal(containsMutedWord("I like cc", ["c++"]), false);
});

test("content keys", () => {
  assert.equal(contentKey({ user_posts_addr: "g1a", thread_id: 3, id: "3" }), "content:g1a/3/3");
  assert.equal(contentKey({ user_posts_addr: "g1a", thread_id: 3, id: "7" }), "content:g1a/3/7");
  assert.equal(accountKey("g1x"), "account:g1x");
});

const post = (over: Partial<FilterablePost> = {}): FilterablePost => ({
  creator: "g1bob",
  post: "hello world",
  user_posts_addr: "g1a",
  thread_id: 3,
  id: "3",
  ...over,
});
const viewer = (over: Partial<Viewer> = {}): Viewer => ({ ...EMPTY_VIEWER, ...over });

test("visibility", () => {
  assert.equal(isVisibleTo(post(), EMPTY_VIEWER), true);
  assert.equal(isVisibleTo(post(), viewer({ blocks: ["g1bob"] })), false);
  // A post with a muted word, or a reported one, stays, its text covered: see coverReason.
  assert.equal(isVisibleTo(post({ post: "A Bad day" }), viewer({ muted: ["bad day"] })), true);
  assert.equal(isVisibleTo(post(), viewer({ reported: [contentKey(post())] })), true);
  const repost = post({ id: "9", repost_parent: post({ creator: "g1evil" }) });
  assert.equal(isVisibleTo(repost, viewer({ blocks: ["g1evil"] })), false);
  assert.equal(isVisibleTo(repost, EMPTY_VIEWER), true);
  const stub = post({ hidden: true, creator: "g1bob", post: "" });
  assert.equal(isVisibleTo(stub, viewer({ blocks: ["g1bob"] })), true);
});

test("reported posts", () => {
  assert.equal(isReportedBy(post(), viewer({ reported: [contentKey(post())] })), true);
  assert.equal(isReportedBy(post(), EMPTY_VIEWER), false);
  assert.equal(isReportedBy(post({ id: "7" }), viewer({ reported: [contentKey(post())] })), false);
  // Reporting an account does not stand for reporting its posts.
  assert.equal(isReportedBy(post(), viewer({ reported: [accountKey("g1bob")] })), false);
  // A post hidden by moderation shows as hidden, not as reported.
  assert.equal(isReportedBy(post({ hidden: true }), viewer({ reported: [contentKey(post())] })), false);
});

test("covered posts: reported, or with a muted word", () => {
  const bad = post({ post: "A Bad day" });
  const reported = [contentKey(bad)];
  assert.equal(coverReason(bad, EMPTY_VIEWER), undefined);
  assert.equal(coverReason(bad, viewer({ muted: ["bad day"] })), "muted");
  assert.equal(coverReason(bad, viewer({ muted: ["good"] })), undefined);
  assert.equal(coverReason(bad, viewer({ reported })), "reported");
  // Both: the report says more.
  assert.equal(coverReason(bad, viewer({ reported, muted: ["bad day"] })), "reported");
  // Hidden by moderation: its line in the thread, not a cover.
  assert.equal(coverReason(post({ post: "A Bad day", hidden: true }), viewer({ muted: ["bad day"] })), undefined);
});

test("in a repost, the comment and the quoted post are covered each for its own text", () => {
  const quoted = post({ creator: "g1evil", post: "A Bad day" });
  const repost = post({ id: "9", post: "look", repost_parent: quoted });
  const v = viewer({ muted: ["bad day"] });
  assert.equal(isVisibleTo(repost, v), true);
  assert.equal(coverReason(repost, v), undefined);
  assert.equal(coverReason(quoted, v), "muted");
});

test("one's own posts are not covered by one's muted words", () => {
  const mine = post({ creator: "g1me", post: "A Bad day" });
  assert.equal(coverReason(mine, viewer({ me: "g1me", muted: ["bad day"] })), undefined);
  assert.equal(coverReason(mine, viewer({ me: "g1other", muted: ["bad day"] })), "muted");
  assert.equal(coverReason(mine, viewer({ muted: ["bad day"] })), "muted");
});

test("hidden JSON", () => {
  assert.equal(isHiddenPostJson(undefined), true);
  assert.equal(isHiddenPostJson(null), true);
  assert.equal(isHiddenPostJson({}), true);
  assert.equal(
    isHiddenPostJson({ id: 4, thread_id: 4, parent_id: 0, user_posts_addr: "g1a", hidden: true }),
    true,
  );
  assert.equal(
    isHiddenPostJson({ id: 4, thread_id: 4, parent_id: 0, user_posts_addr: "g1a", creator: "g1b", post: "hi" }),
    false,
  );
});

test("words with hyphens and slashes do not break the matcher", () => {
  assert.equal(containsMutedWord("a well-known fact", ["well-known"]), true);
  assert.equal(containsMutedWord("and/or", ["and/or"]), true);
});
