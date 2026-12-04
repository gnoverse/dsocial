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

test("reply, away from maya_lin's reply: brings it if late, opens it with an answer to send, the guide stays", () => {
  const world = newWorld(); // its scheduler never fires: the reply is late
  world.apply({ packagePath: "r", fnc: "PostMessage", args: [["body", "hi #gnoland"]] }, world.me);
  const first = world.firstThreadId()!;
  const a = nextAction(step("reply"), world, { kind: "post", post: { user_posts_addr: world.me, thread_id: first, id: String(first) }, text: "" });
  const welcome = world.welcomeReplyId()!;
  assert.notEqual(welcome, undefined);
  assert.deepEqual(a, { show: { kind: "reply", address: world.me, threadId: first, replyId: welcome, text: NEXT_REPLY }, stay: true });
});

test("reply, on maya_lin's reply: answers it with what the field holds (the guide's answer if empty), stays there", () => {
  const world = newWorld();
  world.apply({ packagePath: "r", fnc: "PostMessage", args: [["body", "hi"]] }, world.me);
  world.hurryWelcomeReply();
  const first = world.firstThreadId()!;
  const welcome = world.welcomeReplyId()!;
  const on = (text: string) =>
    nextAction(step("reply"), world, { kind: "post", post: { user_posts_addr: world.me, thread_id: first, id: String(welcome) }, text });
  const a = on(" Thanks! ");
  assert.deepEqual(a, {
    call: {
      packagePath: "r",
      fnc: "PostReply",
      args: [
        ["userPostsAddr", world.me],
        ["threadid", String(first)],
        ["postid", String(welcome)],
        ["body", "Thanks!"],
      ],
    },
    show: { kind: "stay" },
  });
  assert.deepEqual(on("").call!.args.at(-1), ["body", NEXT_REPLY]);
  world.apply(a.call!, world.me); // the world takes it: under her reply
  assert.deepEqual(world.threadPosts(world.me, first, welcome, 0, 10).posts.map((p) => p.post.body), ["Thanks!"]);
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
  assert.deepEqual(nextAction(step("post"), newWorld(), { kind: "composer", text: " Hi there #gno " }), {
    call: { packagePath: "r", fnc: "PostMessage", args: [["body", "Hi there #gno"]] },
    show: { kind: "feed" },
  });
  assert.deepEqual(nextAction(step("post"), newWorld(), { kind: "composer", text: "  " }).call, {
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

test("follow: opens kenji_m's profile (the guide stays); there, follows; once followed, the profile and on", () => {
  const world = newWorld();
  const kenji = world.userByName("kenji_m")!.address;
  assert.deepEqual(nextAction(step("follow"), world), { show: { kind: "account", name: "kenji_m" }, stay: true });
  assert.deepEqual(nextAction(step("follow"), world, { kind: "account", name: "theo_dev" }), {
    show: { kind: "account", name: "kenji_m" },
    stay: true,
  });
  const a = nextAction(step("follow"), world, { kind: "account", name: "kenji_m" });
  assert.deepEqual(a, { call: { packagePath: "r", fnc: "Follow", args: [["followedAddr", kenji]] }, show: { kind: "stay" } });
  world.apply(a.call!, world.me);
  assert.deepEqual(nextAction(step("follow"), world), { show: { kind: "account", name: "kenji_m" } });
  assert.deepEqual(nextAction(step("follow"), world, { kind: "account", name: "kenji_m" }), { show: { kind: "stay" } });
});

test("hashtag, profile, end", () => {
  const world = newWorld();
  assert.deepEqual(nextAction(step("hashtag"), world), { show: { kind: "hashtag", tag: "gnoland" } });
  assert.deepEqual(nextAction(step("profile"), world), { show: { kind: "profile" } });
  assert.deepEqual(nextAction(step("end"), world), { show: { kind: "stay" } });
});
