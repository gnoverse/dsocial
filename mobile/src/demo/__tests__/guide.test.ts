import { test } from "node:test";
import assert from "node:assert/strict";
import { composerTarget, guidePostTargets, replyCardTarget, openedPostTarget, pickAnchor, placeTarget, dropTarget, targetsStore, type Rect } from "../guide/targets.ts";
import { OFF_SCREEN_HINT, STEPS } from "../guide/steps.ts";
import { createWorld } from "../world.ts";
import { GUIDE_POSTS, WELCOME_REPLY } from "../seed.ts";

const R: Rect = { x: 1, y: 2, w: 3, h: 4 };
const rects = (...ids: string[]) => Object.fromEntries(ids.map((id) => [id, R]));
const step = (title: string) => STEPS.find((s) => s.title === title)!;

test("the first target on screen wins", () => {
  assert.deepEqual(pickAnchor(step("Reply"), rects("feed.myReplies", "thread.composer")), {
    id: "thread.composer",
    body: step("Reply").body,
  });
  assert.deepEqual(pickAnchor(step("Reply"), rects("feed.myReplies")).id, "feed.myReplies");
});

test("no target on screen: the step's feature, and Next shows it", () => {
  assert.equal(OFF_SCREEN_HINT, "Tap Next to see it.");
  assert.deepEqual(pickAnchor(step("Reply"), rects()), {
    body: "Reply to a post to start a conversation under it. Tap Next to see it.",
  });
  assert.deepEqual(pickAnchor(step("Your profile"), rects("account.follow")), {
    body: "Your profile shows your posts and who follows you. Tap Next to see it.",
  });
});

test("every step with targets says its feature, and none says go back", () => {
  for (const s of STEPS) {
    if (s.targets.length) assert.ok(s.about, s.id);
    for (const text of [s.body, s.about ?? "", ...Object.values(s.targetBodies ?? {})])
      assert.doesNotMatch(text, /go back/i, s.id);
  }
});

test("each step's targets are where the previous Next leaves the user", () => {
  const targets = (id: string) => STEPS.find((s) => s.id === id)!.targets;
  assert.equal(targets("reply")[0], "thread.composer"); // replied's Next opens the user's post
  assert.equal(targets("hashtag")[0], "thread.hashtag"); // reply's Next stays on it
  assert.ok(targets("hashtag").includes("feed.hashtagPost")); // a post written without a hashtag
  assert.deepEqual(targets("follow").slice(0, 2), ["account.follow", "post.kenji"]); // hashtag's Next opens #gnoland
});

test("the new targets' bodies", () => {
  // The field says "Reply to demo_you…" (the reply goes in the user's thread): the bubble names whom it answers.
  assert.equal(pickAnchor(step("Reply"), rects("thread.composer")).body, "Answer maya_lin in the field below.");
  assert.equal(pickAnchor(step("Reply"), rects("feed.myReplies")).body, "Open your post and reply to maya_lin.");
  assert.equal(
    pickAnchor(step("Hashtags"), rects("thread.hashtag")).body,
    "Tap a hashtag in this post to see every post with it."
  );
  assert.equal(pickAnchor(step("Hashtags"), rects("feed.hashtagPost")).body, "Tap #gnoland to see every post with it.");
  assert.equal(
    pickAnchor(step("Follow someone"), rects("post.kenji", "search.input")).body,
    "Tap kenji_m to open the profile, then follow. Their posts join your feed."
  );
  // Already on the profile: no "search for" there.
  assert.equal(pickAnchor(step("Follow someone"), rects("account.follow")).body, "Tap Follow: kenji_m's posts join your feed.");
  // The feed's avatar opens the profile; the profile's own avatar changes it.
  assert.equal(pickAnchor(step("Your profile"), rects("feed.profile")).body, "Tap your avatar to open your profile.");
  assert.equal(pickAnchor(step("Your profile"), rects("profile.counts")).body, step("Your profile").body);
  assert.match(pickAnchor(step("That's the tour"), rects("demo.badge")).body, /tap the DEMO band/);
});

test("openedPostTarget: a post with a hashtag", () => {
  assert.equal(openedPostTarget({ post: "Hello dSocial! #gnoland" }), "thread.hashtag");
  assert.equal(openedPostTarget({ post: "Hello! 👋" }), undefined);
});

test("openedPostTarget: a hashtag as the realm sees it", () => {
  assert.equal(openedPostTarget({ post: "Day #1 of the hackathon" }), undefined); // no letter
  assert.equal(openedPostTarget({ post: "issue#gnoland" }), undefined); // glued to a word
  assert.equal(openedPostTarget({ post: "see /#gnoland" }), undefined);
  assert.equal(openedPostTarget({ post: "Grüße #über" }), "thread.hashtag");
  assert.equal(openedPostTarget({ post: "#1st" }), "thread.hashtag");
  // Called again (a global pattern keeps its lastIndex): the same answer.
  assert.equal(openedPostTarget({ post: "#gnoland" }), "thread.hashtag");
  assert.equal(openedPostTarget({ post: "#gnoland" }), "thread.hashtag");
});

test("the reply field and maya_lin's reply: what step 5 points at", () => {
  const pending: (() => void)[] = [];
  const world = createWorld({
    now: () => new Date(),
    scheduler: { after: (_, f) => void pending.push(f), cancelAll: () => {} },
    realm: "r",
  });
  world.apply({ packagePath: "r", fnc: "PostMessage", args: [["body", "hi"]] }, world.me);
  const first = world.firstThreadId()!;
  const mine = { user_posts_addr: world.me, thread_id: first, id: String(first) };
  pending.splice(0).forEach((f) => f());
  const welcome = { user_posts_addr: world.me, thread_id: first, id: String(world.welcomeReplyId()) };
  assert.equal(composerTarget(welcome, world), "thread.composer"); // maya_lin's reply opened: answer her
  assert.equal(composerTarget(mine, world), "thread.reply");
  const t1 = world.seedPost(GUIDE_POSTS.thread)!;
  const theirs = { user_posts_addr: t1.userPostAddr, thread_id: t1.postID, id: t1.postID };
  assert.equal(composerTarget(theirs, world), "thread.reply");
  assert.equal(replyCardTarget(welcome, world), "thread.welcome");
  assert.equal(replyCardTarget(mine, world), undefined);
  assert.equal(replyCardTarget(theirs, world), undefined);
});

test("Reply: on the user's post, the bubble points at maya_lin's reply, not the field", () => {
  const a = pickAnchor(step("Reply"), rects("thread.welcome", "thread.reply"));
  assert.equal(a.id, "thread.welcome");
  assert.match(a.body, /maya_lin/);
});

test("maya_lin's reply holds a hashtag: step 6 can be done where step 5's Next leaves the user", () => {
  assert.equal(openedPostTarget({ post: WELCOME_REPLY.body }), "thread.hashtag");
});

test("Reply: the field of a thread without maya_lin's reply says nothing of her", () => {
  const a = pickAnchor(step("Reply"), rects("thread.reply"));
  assert.equal(a.id, "thread.reply");
  assert.doesNotMatch(a.body, /maya_lin/);
  assert.equal(pickAnchor(step("Reply"), rects("thread.composer")).body, "Answer maya_lin in the field below.");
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
  assert.deepEqual(guidePostTargets(at(GUIDE_POSTS.thread), world), {});
  assert.deepEqual(guidePostTargets(at(GUIDE_POSTS.hashtag), world), { card: "feed.hashtagPost" });
  assert.deepEqual(guidePostTargets(at("k1"), world), { name: "post.kenji" });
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

test("Write a post: the bubble names no '+', the button is a pen", () => {
  const a = pickAnchor(step("Write a post"), rects("feed.newPost"));
  assert.equal(a.body, "Tap this button to write a post.");
});
