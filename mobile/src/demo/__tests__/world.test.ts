import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createWorld, HASHTAG_PATTERN, type Scheduler, type World, type WorldEvent } from "../world.ts";
import { DEMO_NAME, GUIDE_POSTS, SEED_ACCOUNTS, SEED_FOLLOWS, SEED_POSTS } from "../seed.ts";
import { bech32Decode } from "../bech32.ts";
import { PROFILE_REALM } from "../../utils/realm-queries.ts";

const REALM = "gno.land/r/berty/social";

export function fakeScheduler() {
  const tasks: { ms: number; f: () => void }[] = [];
  let cancelled = 0;
  const scheduler: Scheduler = {
    after: (ms, f) => void tasks.push({ ms, f }),
    cancelAll: () => {
      cancelled++;
      tasks.length = 0;
    },
  };
  return {
    scheduler,
    tasks,
    cancelled: () => cancelled,
    run: () => tasks.splice(0).forEach((t) => t.f()),
  };
}

const setup = () => {
  const clock = fakeScheduler();
  const world = createWorld({ now: () => new Date("2026-12-03T12:00:00Z"), scheduler: clock.scheduler, realm: REALM });
  const events: WorldEvent[] = [];
  world.subscribe((e) => events.push(e));
  return { world, clock, events };
};

const addr = (name: string) => SEED_ACCOUNTS.find((a) => a.name === name)!.address;
const call = (fnc: string, args: [string, string][], packagePath = REALM) => ({ packagePath, fnc, args });
const post = (world: World, body: string) => world.apply(call("PostMessage", [["body", body]]), world.me);
const lastThread = (world: World, address: string) => {
  const r = world.threadPosts(address, 0, 0, 0, 1000);
  return r.posts[r.posts.length - 1].post;
};

test("seed is coherent", () => {
  const { world } = setup();
  assert.equal(SEED_ACCOUNTS[0].name, DEMO_NAME);
  assert.equal(world.me, SEED_ACCOUNTS[0].address);
  for (const a of SEED_ACCOUNTS) {
    assert.equal(bech32Decode(a.address).hrp, "g");
    assert.match(a.name, /^[a-z]+[_a-z0-9]{5,}$/);
  }
  const followed = SEED_FOLLOWS.filter(([from]) => from === DEMO_NAME).map(([, to]) => to);
  const threadsOf = (name: string) => SEED_POSTS.filter((p) => p.author === name && !p.replyTo).length;
  const expected = threadsOf(DEMO_NAME) + followed.reduce((n, name) => n + threadsOf(name), 0);
  assert.equal(world.homePosts(world.me, 0, 0).n, expected);
  for (const key of Object.values(GUIDE_POSTS))
    assert.ok(
      SEED_POSTS.some((p) => p.key === key),
      key
    );
  assert.ok(SEED_POSTS.length >= 18);
});

test("hashtags are lower-cased and follow HASHTAG_PATTERN", () => {
  const { world } = setup();
  const before = world.hashtagPosts("gnoland", 0, 0).n_threads;
  post(world, "Hi #GnoLand and a#b");
  const after = world.hashtagPosts("gnoland", 0, 1000);
  assert.equal(after.n_threads, before + 1);
  assert.equal(after.posts[after.posts.length - 1].post.body, "Hi #GnoLand and a#b");
  assert.equal(world.hashtagPosts("b", 0, 0).n_threads, 0);
  const richText = readFileSync(new URL("../../utils/rich-text.ts", import.meta.url), "utf8");
  assert.ok(richText.includes(`HASHTAG_PATTERN = ${HASHTAG_PATTERN.toString()}`));
});

test("a reply to a reply nests and counts", () => {
  const { world } = setup();
  const theo = addr("theo_dev");
  const thread = lastThread(world, theo);
  world.apply(
    call("PostReply", [
      ["userPostsAddr", theo],
      ["threadid", String(thread.id)],
      ["postid", String(thread.id)],
      ["body", "one"],
    ]),
    world.me
  );
  const first = world
    .threadPosts(theo, thread.id, 0, 0, 1000)
    .posts.map((p) => p.post)
    .find((p) => p.body === "one")!;
  assert.equal(first.user_posts_addr, theo);
  assert.equal(first.thread_id, thread.id);
  assert.equal(first.creator, world.me);
  world.apply(
    call("PostReply", [
      ["userPostsAddr", theo],
      ["threadid", String(thread.id)],
      ["postid", String(first.id)],
      ["body", "two"],
    ]),
    world.me
  );
  const nested = world.threadPosts(theo, thread.id, first.id, 0, 10).posts.map((p) => p.post);
  assert.deepEqual(
    nested.map((p) => [p.body, p.parent_id]),
    [["two", first.id]]
  );
  const updated = world.topPostsById([{ userPostAddr: theo, postID: thread.id }])[0] as {
    n_replies: number;
    n_replies_all: number;
  };
  assert.equal(updated.n_replies, thread.n_replies + 1);
  assert.equal(updated.n_replies_all, thread.n_replies_all + 2);
});

test("gnod counts once per user", () => {
  const { world } = setup();
  const maya = addr("maya_lin");
  const thread = lastThread(world, maya);
  const gnod = () =>
    world.apply(
      call("AddReaction", [
        ["userPostsAddr", maya],
        ["threadid", String(thread.id)],
        ["postid", String(thread.id)],
        ["reaction", "0"],
      ]),
      world.me
    );
  gnod();
  gnod();
  const after = world.topPostsById([{ userPostAddr: maya, postID: thread.id }])[0] as { n_gnods: number };
  assert.equal(after.n_gnods, thread.n_gnods + 1);
});

test("following brings earlier posts", () => {
  const { world } = setup();
  const kenji = addr("kenji_m");
  const kenjiThreads = world.threadPosts(kenji, 0, 0, 0, 0).n_threads;
  const home = world.homePosts(world.me, 0, 0).n;
  const followers = world.followers(world.me, 0, 1000)!.n_followers;
  world.apply(call("Follow", [["followedAddr", kenji]]), world.me);
  assert.equal(world.homePosts(world.me, 0, 0).n, home + kenjiThreads);
  assert.equal(world.followers(world.me, 0, 1000)!.n_followers, followers + 1);
  assert.ok(world.following(world.me, 0, 1000)!.following.some((f) => f.address === kenji));
  world.apply(call("Unfollow", [["followedAddr", kenji]]), world.me);
  assert.equal(world.homePosts(world.me, 0, 0).n, home);
  assert.equal(world.followers(world.me, 0, 1000)!.n_followers, followers + 1);
});

test("home posts keep their indexes: the seed oldest first, then what arrives", () => {
  const { world } = setup();
  const { n, items } = world.homePosts(world.me, 0, 1000);
  assert.equal(items.length, n);
  const dates = world.topPostsById(items).map((p) => Date.parse((p as { createdAt: string }).createdAt));
  assert.deepEqual(
    dates,
    [...dates].sort((a, b) => a - b)
  );
  // The feed pages by index (see feed-pages.ts): what was there keeps its index, newcomers go after it.
  const kenji = addr("kenji_m");
  world.apply(call("Follow", [["followedAddr", kenji]]), world.me);
  post(world, "mine");
  const after = world.homePosts(world.me, 0, 1000).items;
  assert.deepEqual(after.slice(0, n), items);
  const added = world.topPostsById(after.slice(n)) as { creator: string; body: string }[];
  assert.deepEqual(
    added.map((p) => p.creator),
    [kenji, kenji, world.me]
  );
  assert.equal(added[2].body, "mine");
});

test("first post triggers one scripted reply", () => {
  const { world, clock, events } = setup();
  post(world, "Hello dSocial! #gnoland");
  const mine = lastThread(world, world.me);
  assert.deepEqual(events.slice(0, 2), [{ kind: "firstPost", threadId: mine.id }, { kind: "changed" }]);
  assert.equal(world.firstThreadId(), mine.id);
  assert.equal(world.welcomeReplyId(), undefined);
  assert.deepEqual(
    clock.tasks.map((t) => t.ms),
    [5000]
  );
  clock.run();
  const replies = world.threadPosts(world.me, mine.id, 0, 0, 10).posts.map((p) => p.post);
  assert.equal(replies.length, 1);
  assert.equal(world.welcomeReplyId(), replies[0].id);
  assert.equal(replies[0].creator, addr("maya_lin"));
  assert.ok(replies[0].body.startsWith("Welcome to dSocial!"));
  const replied = events.find((e) => e.kind === "replied");
  assert.deepEqual(replied, {
    kind: "replied",
    from: "maya_lin",
    body: replies[0].body,
    thread: { address: world.me, threadId: mine.id },
  });
  post(world, "second");
  assert.equal(clock.tasks.length, 0);
  assert.equal(world.firstThreadId(), mine.id);
});

test("a reply in someone else's thread gets gnodded", () => {
  const { world, clock } = setup();
  const nadia = addr("nadia_r");
  const thread = lastThread(world, nadia);
  const reply = (body: string) =>
    world.apply(
      call("PostReply", [
        ["userPostsAddr", nadia],
        ["threadid", String(thread.id)],
        ["postid", String(thread.id)],
        ["body", body],
      ]),
      world.me
    );
  reply("nice");
  assert.deepEqual(
    clock.tasks.map((t) => t.ms),
    [3000]
  );
  clock.run();
  const mine = world
    .threadPosts(nadia, thread.id, 0, 0, 100)
    .posts.map((p) => p.post)
    .find((p) => p.body === "nice")!;
  assert.equal(mine.n_gnods, 1);
  reply("again");
  assert.equal(clock.tasks.length, 0);
});

test("pending reactions are cancelled by dispose", () => {
  const { world, clock, events } = setup();
  post(world, "hi");
  const seen = events.length;
  world.dispose();
  assert.equal(clock.cancelled(), 1);
  assert.equal(clock.tasks.length, 0);
  assert.throws(() => post(world, "after"));
  assert.equal(events.length, seen);
});

test("avatar is stored", () => {
  const { world } = setup();
  assert.equal(world.avatar(world.me), undefined);
  const uri = "data:image/webp;base64,AAAA";
  world.apply(
    call(
      "SetStringField",
      [
        ["field", "Avatar"],
        ["value", uri],
      ],
      PROFILE_REALM
    ),
    world.me
  );
  assert.equal(world.avatar(world.me), uri);
});

test("repost keeps the realm's fields", () => {
  const { world } = setup();
  const kenji = addr("kenji_m");
  const thread = lastThread(world, kenji);
  world.apply(
    call("RepostThread", [
      ["userPostsAddr", kenji],
      ["threadid", String(thread.id)],
      ["comment", "look"],
    ]),
    world.me
  );
  const repost = lastThread(world, world.me);
  assert.equal(repost.body, "look");
  assert.equal(repost.repost_user, kenji);
  assert.equal(repost.parent_id, thread.id);
  assert.equal(repost.thread_id, repost.id);
});

test("users and prefixes", () => {
  const { world } = setup();
  assert.deepEqual(world.userByName("kenji_m"), { address: addr("kenji_m"), name: "kenji_m", deleted: false });
  assert.equal(world.userByName("nobody"), undefined);
  assert.equal(world.userByAddress(world.me)!.name, DEMO_NAME);
  assert.deepEqual(world.usersByPrefix("k", 10), ["kenji_m"]);
  assert.throws(() => world.threadPosts("g1nobody", 0, 0, 0, 0), /posts for userPostsAddr do not exist/);
});

test("unknown function throws", () => {
  const { world } = setup();
  assert.throws(() => world.apply(call("Nope", []), world.me), /unknown function Nope/);
});
