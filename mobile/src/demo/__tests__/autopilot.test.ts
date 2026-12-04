import { test } from "node:test";
import assert from "node:assert/strict";
import { nextAction, NEXT_POST, NEXT_REPLY } from "../guide/autopilot.ts";
import { STEPS } from "../guide/steps.ts";
import { createWorld } from "../world.ts";
import { GUIDE_POSTS } from "../seed.ts";

const newWorld = () => createWorld({ now: () => new Date(), scheduler: { after: () => {}, cancelAll: () => {} }, realm: "r" });
const step = (id: string) => STEPS.find((s) => s.id === id)!;

test("every step has its id, in order", () => {
  assert.deepEqual(
    STEPS.map((s) => s.id),
    ["feed", "gnod", "post", "replied", "reply", "hashtag", "follow", "profile", "end"]
  );
});

test("feed: nothing, the feed", () => {
  assert.deepEqual(nextAction(step("feed"), newWorld()), { show: { kind: "feed" } });
});

test("gnod: AddReaction on the guide's gnod post, then not again", () => {
  const world = newWorld();
  const ref = world.seedPost(GUIDE_POSTS.gnod)!;
  const a = nextAction(step("gnod"), world);
  assert.deepEqual(a.call, {
    packagePath: "r",
    fnc: "AddReaction",
    args: [
      ["userPostsAddr", ref.userPostAddr],
      ["threadid", String(ref.postID)],
      ["postid", String(ref.postID)],
      ["reaction", "0"],
    ],
  });
  assert.deepEqual(a.show, { kind: "feed" });
  world.apply(a.call!, world.me);
  assert.equal(world.gnodded(ref, world.me), true);
  assert.deepEqual(nextAction(step("gnod"), world), { show: { kind: "feed" } });
});

test("reply: PostReply to the user's first post, which stays shown", () => {
  const world = newWorld();
  world.apply({ packagePath: "r", fnc: "PostMessage", args: [["body", "hi #gnoland"]] }, world.me);
  const first = world.firstThreadId()!;
  const a = nextAction(step("reply"), world);
  assert.deepEqual(a.call, {
    packagePath: "r",
    fnc: "PostReply",
    args: [
      ["userPostsAddr", world.me],
      ["threadid", String(first)],
      ["postid", String(first)],
      ["body", NEXT_REPLY],
    ],
  });
  assert.deepEqual(a.show, { kind: "thread", address: world.me, postId: first });
  world.apply(a.call!, world.me); // the world takes it
});

test("reply before the user posted anything: PostReply to the guide's thread, then that thread", () => {
  const world = newWorld();
  const ref = world.seedPost(GUIDE_POSTS.thread)!;
  const a = nextAction(step("reply"), world);
  assert.deepEqual(a.call, {
    packagePath: "r",
    fnc: "PostReply",
    args: [
      ["userPostsAddr", ref.userPostAddr],
      ["threadid", String(ref.postID)],
      ["postid", String(ref.postID)],
      ["body", NEXT_REPLY],
    ],
  });
  assert.deepEqual(a.show, { kind: "thread", address: ref.userPostAddr, postId: ref.postID });
  world.apply(a.call!, world.me); // the world takes it
});

test("post: PostMessage, then the feed", () => {
  assert.deepEqual(nextAction(step("post"), newWorld()), {
    call: { packagePath: "r", fnc: "PostMessage", args: [["body", NEXT_POST]] },
    show: { kind: "feed" },
  });
});

test("replied: nothing, the user's first post's thread; the feed before any post", () => {
  const world = newWorld();
  assert.deepEqual(nextAction(step("replied"), world), { show: { kind: "feed" } });
  world.apply({ packagePath: "r", fnc: "PostMessage", args: [["body", "hi"]] }, world.me);
  assert.deepEqual(nextAction(step("replied"), world), {
    show: { kind: "thread", address: world.me, postId: world.firstThreadId()! },
  });
});

test("follow: Follow kenji_m, then not again; kenji_m's profile", () => {
  const world = newWorld();
  const kenji = world.userByName("kenji_m")!.address;
  const a = nextAction(step("follow"), world);
  assert.deepEqual(a, {
    call: { packagePath: "r", fnc: "Follow", args: [["followedAddr", kenji]] },
    show: { kind: "account", name: "kenji_m" },
  });
  world.apply(a.call!, world.me);
  assert.equal(world.follows(world.me, kenji), true);
  assert.deepEqual(nextAction(step("follow"), world), { show: { kind: "account", name: "kenji_m" } });
});

test("hashtag, profile, end", () => {
  const world = newWorld();
  assert.deepEqual(nextAction(step("hashtag"), world), { show: { kind: "hashtag", tag: "gnoland" } });
  assert.deepEqual(nextAction(step("profile"), world), { show: { kind: "profile" } });
  assert.deepEqual(nextAction(step("end"), world), { show: { kind: "stay" } });
});
