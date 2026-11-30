import { test } from "node:test";
import assert from "node:assert/strict";
import { AVATAR_TINTS, DEFAULT_AVATAR_URI, avatarInitial, avatarTint, isDefaultAvatar } from "../avatar.ts";

test("isDefaultAvatar", () => {
  assert.equal(isDefaultAvatar(undefined), true);
  assert.equal(isDefaultAvatar(""), true);
  assert.equal(isDefaultAvatar(DEFAULT_AVATAR_URI), true);
  assert.equal(isDefaultAvatar("data:image/webp;base64,AAAA"), false);
});

test("avatarInitial", () => {
  assert.equal(avatarInitial("alice"), "A");
  assert.equal(avatarInitial("@bob"), "B");
  assert.equal(avatarInitial("g1jg8mtutu"), "G");
  assert.equal(avatarInitial(""), "?");
  assert.equal(avatarInitial(undefined), "?");
});

test("avatarTint is stable and spread", () => {
  assert.deepEqual(avatarTint("alice"), avatarTint("alice"));
  assert.ok(AVATAR_TINTS.includes(avatarTint("alice")));
  assert.ok(new Set(["alice", "bob", "carol", "dave", "eve"].map(avatarTint)).size >= 2);
});
