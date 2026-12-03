import { test } from "node:test";
import assert from "node:assert/strict";
import { guidePostTargets, pickAnchor, placeTarget, dropTarget, targetsStore, type Rect } from "../guide/targets.ts";
import { OFF_SCREEN_BODY, STEPS } from "../guide/steps.ts";
import { createWorld } from "../world.ts";
import { GUIDE_POSTS } from "../seed.ts";

const R: Rect = { x: 1, y: 2, w: 3, h: 4 };
const rects = (...ids: string[]) => Object.fromEntries(ids.map((id) => [id, R]));
const step = (title: string) => STEPS.find((s) => s.title === title)!;

test("the first target on screen wins", () => {
  assert.deepEqual(pickAnchor(step("Reply"), rects("feed.thread", "thread.composer")), {
    id: "thread.composer",
    body: step("Reply").body,
  });
  assert.deepEqual(pickAnchor(step("Reply"), rects("feed.thread")).id, "feed.thread");
});

test("no target on screen: go back to the feed", () => {
  assert.deepEqual(pickAnchor(step("Reply"), rects()), { body: OFF_SCREEN_BODY });
});

test("a step without targets is centred with its own body", () => {
  assert.deepEqual(pickAnchor(STEPS[0], rects("feed.gnod")), { body: STEPS[0].body });
});

test("a target's own body", () => {
  assert.deepEqual(pickAnchor(step("Write a post"), rects("post.input")), {
    id: "post.input",
    body: "Write something with a hashtag, like #gnoland, then tap Post.",
  });
  assert.deepEqual(pickAnchor(step("Follow someone"), rects("search.input")), {
    id: "search.input",
    body: "Type kenji to find kenji_m.",
  });
  assert.equal(pickAnchor(step("Follow someone"), rects("search.input", "search.kenji")).id, "search.kenji");
  assert.equal(pickAnchor(step("Write a post"), rects("feed.newPost")).body, step("Write a post").body);
});

test("guidePostTargets maps the guide's posts and the user's first post", () => {
  const world = createWorld({ now: () => new Date(), scheduler: { after: () => {}, cancelAll: () => {} }, realm: "r" });
  const at = (key: string) => {
    const r = world.seedPost(key)!;
    return { user_posts_addr: r.userPostAddr, id: String(r.postID) };
  };
  assert.deepEqual(guidePostTargets(at(GUIDE_POSTS.gnod), world), { gnod: "feed.gnod" });
  assert.deepEqual(guidePostTargets(at(GUIDE_POSTS.thread), world), { card: "feed.thread" });
  assert.deepEqual(guidePostTargets(at(GUIDE_POSTS.hashtag), world), { card: "feed.hashtagPost" });
  assert.deepEqual(guidePostTargets(at("m3"), world), {});
  world.apply({ packagePath: "r", fnc: "PostMessage", args: [["body", "hi"]] }, world.me);
  assert.deepEqual(guidePostTargets({ user_posts_addr: world.me, id: String(world.firstThreadId()) }, world), {
    replies: "feed.myReplies",
  });
});

test("targets are placed and dropped", () => {
  let heard = 0;
  const off = targetsStore.subscribe(() => heard++);
  placeTarget("a", R);
  placeTarget("a", { ...R }); // same place: nothing
  assert.deepEqual(targetsStore.get().a, R);
  dropTarget("a", { ...R, x: 9 }); // another one's place: kept
  assert.deepEqual(targetsStore.get().a, R);
  dropTarget("a", R);
  assert.equal(targetsStore.get().a, undefined);
  off();
  assert.equal(heard, 2);
});

test("signed calls move the guide on", async () => {
  const { eventOfCall } = await import("../guide/steps.ts");
  assert.equal(eventOfCall("AddReaction"), "post.gnoded");
  assert.equal(eventOfCall("PostReply"), "thread.replied");
  assert.equal(eventOfCall("PostMessage"), "post.posted");
  assert.equal(eventOfCall("Follow"), "account.followed");
  assert.equal(eventOfCall("Unfollow"), undefined);
});

test("opening the first post moves the guide on only once someone replied", async () => {
  const { opensRepliedFirstPost } = await import("../guide/targets.ts");
  const pending: (() => void)[] = [];
  const world = createWorld({
    now: () => new Date(),
    scheduler: { after: (_, f) => void pending.push(f), cancelAll: () => {} },
    realm: "r",
  });
  world.apply({ packagePath: "r", fnc: "PostMessage", args: [["body", "hi"]] }, world.me);
  const mine = { user_posts_addr: world.me, id: String(world.firstThreadId()) };
  assert.equal(opensRepliedFirstPost(mine, world), false);
  pending.splice(0).forEach((f) => f());
  assert.equal(opensRepliedFirstPost(mine, world), true);
  assert.equal(opensRepliedFirstPost({ user_posts_addr: world.me, id: "999" }, world), false);
});
