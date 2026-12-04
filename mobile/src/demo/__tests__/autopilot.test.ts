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

test("reply: PostReply to maya_lin's reply under the user's first post (brought now if late), which opens", () => {
  const world = newWorld(); // its scheduler never fires: the reply is late
  world.apply({ packagePath: "r", fnc: "PostMessage", args: [["body", "hi #gnoland"]] }, world.me);
  const first = world.firstThreadId()!;
  const a = nextAction(step("reply"), world);
  const welcome = world.welcomeReplyId()!;
  assert.notEqual(welcome, undefined);
  assert.deepEqual(a.call, {
    packagePath: "r",
    fnc: "PostReply",
    args: [
      ["userPostsAddr", world.me],
      ["threadid", String(first)],
      ["postid", String(welcome)],
      ["body", NEXT_REPLY],
    ],
  });
  assert.deepEqual(a.show, { kind: "reply", address: world.me, threadId: first, replyId: welcome });
  world.apply(a.call!, world.me); // the world takes it
  const under = world.threadPosts(world.me, first, welcome, 0, 10).posts.map((p) => p.post.body);
  assert.deepEqual(under, [NEXT_REPLY]);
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

test("post, from anywhere but the composer: opens the composer with a post to send, the guide stays", () => {
  assert.deepEqual(nextAction(step("post"), newWorld()), { show: { kind: "composer", text: NEXT_POST }, stay: true });
});

test("post, in the composer: posts what it holds (the guide's post if empty), then the feed", () => {
  assert.deepEqual(nextAction(step("post"), newWorld(), { composer: " Hi there #gno " }), {
    call: { packagePath: "r", fnc: "PostMessage", args: [["body", "Hi there #gno"]] },
    show: { kind: "feed" },
  });
  assert.deepEqual(nextAction(step("post"), newWorld(), { composer: "  " }).call, {
    packagePath: "r",
    fnc: "PostMessage",
    args: [["body", NEXT_POST]],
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

test("replied: Next brings maya_lin's reply now if it has not come, once", () => {
  const pending: (() => void)[] = [];
  const world = createWorld({ now: () => new Date(), scheduler: { after: (_, f) => void pending.push(f), cancelAll: () => {} }, realm: "r" });
  let replies = 0;
  world.subscribe((e) => void (e.kind === "replied" && replies++));
  nextAction(step("replied"), world); // nothing posted, nothing to bring
  assert.equal(replies, 0);
  world.apply({ packagePath: "r", fnc: "PostMessage", args: [["body", "hi"]] }, world.me);
  nextAction(step("replied"), world);
  assert.equal(world.firstThreadReplied(), true);
  assert.equal(replies, 1);
  pending.splice(0).forEach((f) => f()); // the timer, when it fires, does not reply again
  nextAction(step("replied"), world);
  assert.equal(replies, 1);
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
