import { test } from "node:test";
import assert from "node:assert/strict";
import { newerRange, newestRange, olderRange, postKey, withoutDuplicates } from "../feed-pages.ts";

// Indexes count from the oldest post (0): the newest are at the top of the range.

test("newestRange: the last page", () => {
  assert.deepEqual(newestRange(22, 9), { start: 13, end: 22 });
  assert.deepEqual(newestRange(5, 9), { start: 0, end: 5 });
  assert.deepEqual(newestRange(0, 9), { start: 0, end: 0 });
});

test("olderRange: the page under the oldest loaded, none at the bottom", () => {
  assert.deepEqual(olderRange(13, 9), { start: 4, end: 13 });
  assert.deepEqual(olderRange(4, 9), { start: 0, end: 4 });
  assert.equal(olderRange(0, 9), undefined);
});

test("newerRange: the posts since the last count, or start over", () => {
  assert.deepEqual(newerRange(22, 22, 9), { kind: "none" });
  assert.deepEqual(newerRange(22, 23, 9), { kind: "prepend", start: 22, end: 23 });
  assert.deepEqual(newerRange(22, 49, 9), { kind: "prepend", start: 22, end: 49 });
  // too many to add on top: show the newest page instead
  assert.deepEqual(newerRange(22, 50, 9), { kind: "reset" });
  // fewer than before (another network, an indexer starting over)
  assert.deepEqual(newerRange(22, 21, 9), { kind: "reset" });
});

const post = (owner: string, id: string, text = "") => ({ user_posts_addr: owner, id, post: text });

test("postKey: ids are per user, so the owner is part of the key", () => {
  assert.notEqual(postKey(post("g1bob", "5")), postKey(post("g1carol", "5")));
  assert.equal(postKey(post("g1bob", "5")), postKey(post("g1bob", "5")));
});

test("withoutDuplicates keeps the first of each post", () => {
  const list = [post("g1bob", "5", "new"), post("g1carol", "5"), post("g1bob", "5", "old")];
  assert.deepEqual(withoutDuplicates(list), [post("g1bob", "5", "new"), post("g1carol", "5")]);
});
