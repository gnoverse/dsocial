import { test } from "node:test";
import assert from "node:assert/strict";
import { createWorld, type Scheduler } from "../world.ts";
import { createFakeGno } from "../fake-gno.ts";
import { createFakeIndexer } from "../fake-indexer.ts";
import { createWalletRequests } from "../wallet.ts";
import { GUIDE_POSTS, SEED_ACCOUNTS } from "../seed.ts";
import { buildQuery, DEFAULT_AVATAR, PROFILE_REALM, USERS_REALM, type RealmQuery } from "../../utils/realm-queries.ts";

const REALM = "gno.land/r/berty/social";

test("the guide's actions run without the network", async () => {
  const realFetch = globalThis.fetch;
  let fetched = 0;
  globalThis.fetch = (() => {
    fetched++;
    throw new Error("network in demo mode");
  }) as typeof fetch;
  try {
    const pending: (() => void)[] = [];
    const scheduler: Scheduler = { after: (_, f) => void pending.push(f), cancelAll: () => (pending.length = 0) };
    const world = createWorld({ now: () => new Date(), scheduler, realm: REALM });
    const gno = createFakeGno(world);
    const indexer = createFakeIndexer(world);
    const wallet = createWalletRequests();
    const sign = (packagePath: string, fnc: string, args: [string, string][]) => {
      const state = wallet.open({ packagePath, fnc, args }, world.me, 1);
      const request = wallet.current()!;
      world.apply(request.call, request.signer);
      wallet.done(state);
    };
    const q = (pkg: string, query: RealmQuery) => gno.qEval(pkg, buildQuery(query));
    const gnodPost = world.seedPost(GUIDE_POSTS.gnod)!;
    const thread = world.seedPost(GUIDE_POSTS.thread)!;
    const kenji = SEED_ACCOUNTS.find((a) => a.name === "kenji_m")!.address;

    // The feed, a gnod, a reply, a post and its scripted reply, a follow, a hashtag, the profile, an avatar.
    const [, ids] = await indexer.getHomePosts(world.me, 0n, 9n);
    await gno.qEval(REALM, `GetJsonTopPostsByID(${ids})`);
    sign(REALM, "AddReaction", [
      ["userPostsAddr", gnodPost.userPostAddr],
      ["threadid", String(gnodPost.postID)],
      ["postid", String(gnodPost.postID)],
      ["reaction", "0"],
    ]);
    await q(REALM, {
      fn: "GetThreadPosts",
      address: thread.userPostAddr,
      threadId: thread.postID,
      replyId: 0,
      start: 0,
      end: 100,
    });
    sign(REALM, "PostReply", [
      ["userPostsAddr", thread.userPostAddr],
      ["threadid", String(thread.postID)],
      ["postid", String(thread.postID)],
      ["body", "I'll be there"],
    ]);
    sign(REALM, "PostMessage", [["body", "Hello #gnoland"]]);
    pending.splice(0).forEach((f) => f());
    await q(REALM, { fn: "ListJsonUsersByPrefix", prefix: "ke", max: 10 });
    await q(REALM, { fn: "GetJsonUserByName", name: "kenji_m" });
    sign(REALM, "Follow", [["followedAddr", kenji]]);
    await q(REALM, { fn: "GetHashtagPosts", hashtag: "gnoland", start: 0, end: 9 });
    await q(REALM, { fn: "GetJsonFollowers", address: world.me, start: 0, end: 1000 });
    await q(USERS_REALM, { fn: "ResolveAddressName", address: world.me });
    sign(PROFILE_REALM, "SetStringField", [
      ["field", "Avatar"],
      ["value", "data:image/webp;base64,AAAA"],
    ]);
    await q(PROFILE_REALM, { fn: "GetAvatar", address: world.me, fallback: DEFAULT_AVATAR });
    await gno.queryAccount(new Uint8Array(20));

    assert.equal(fetched, 0);
    assert.equal(world.hashtagPosts("gnoland", 0, 0).n_threads >= 5, true);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test("demo modules import no network client", async () => {
  const { readdirSync, readFileSync } = await import("node:fs");
  const dir = new URL("../", import.meta.url);
  const files = readdirSync(dir, { recursive: true })
    .map(String)
    .filter((f) => /\.tsx?$/.test(f) && !f.includes("__tests__"));
  for (const f of files) {
    const text = readFileSync(new URL(f, dir), "utf8");
    assert.doesNotMatch(
      text,
      /fetch\(|tm2-rpc|@connectrpc|grpc\/client|Linking\.openURL|requestPermissionsAsync|scheduleNotificationAsync/,
      f
    );
  }
});

test("providers under DemoProvider that reach the network stand down in demo mode", async () => {
  const { readFileSync } = await import("node:fs");
  // They remount on each switch (DemoProvider's key): their mount effects run inside the demo too.
  for (const f of ["network-provider.tsx", "linking-provider.tsx", "notification-provider.tsx"]) {
    const text = readFileSync(new URL(`../../provider/${f}`, import.meta.url), "utf8");
    assert.match(text, /isDemo\(\)/, f);
  }
});
