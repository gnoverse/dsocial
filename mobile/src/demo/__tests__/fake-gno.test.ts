import { test } from "node:test";
import assert from "node:assert/strict";
import { createWorld, type Scheduler } from "../world.ts";
import { createFakeGno } from "../fake-gno.ts";
import { createFakeIndexer } from "../fake-indexer.ts";
import { EMBEDDED_TERMS } from "../../constants/terms.ts";
import { SEED_ACCOUNTS, SEED_POSTS, DEMO_NAME } from "../seed.ts";
import {
  buildQuery,
  convertGnoValue,
  DEFAULT_AVATAR,
  parseQEvalJson,
  parseQEvalString,
  PROFILE_REALM,
  USERS_REALM,
} from "../../utils/realm-queries.ts";

const REALM = "gno.land/r/berty/social";
const noScheduler: Scheduler = { after: () => {}, cancelAll: () => {} };

const setup = () => {
  const world = createWorld({ now: () => new Date("2026-12-03T12:00:00Z"), scheduler: noScheduler, realm: REALM });
  return { world, gno: createFakeGno(world), indexer: createFakeIndexer(world) };
};
const addr = (name: string) => SEED_ACCOUNTS.find((a) => a.name === name)!.address;

test("thread posts in the realm format", async () => {
  const { world, gno } = setup();
  const r = parseQEvalJson(
    await gno.qEval(REALM, buildQuery({ fn: "GetThreadPosts", address: world.me, threadId: 0, replyId: 0, start: 0, end: 0 }))
  );
  assert.equal(r.n_threads, SEED_POSTS.filter((p) => p.author === DEMO_NAME && !p.replyTo).length);
  await assert.rejects(
    gno.qEval(REALM, buildQuery({ fn: "GetThreadPosts", address: "g1nobody", threadId: 0, replyId: 0, start: 0, end: 0 })),
    /posts for userPostsAddr do not exist/
  );
});

test("home feed via the indexer then TopPostsByID", async () => {
  const { world, gno, indexer } = setup();
  const [n, ids] = await indexer.getHomePosts(world.me, 0n, 3n);
  assert.equal(n, world.homePosts(world.me, 0, 0).n);
  const posts = parseQEvalJson(await gno.qEval(REALM, `GetJsonTopPostsByID(${ids})`));
  assert.equal(posts.length, 3);
  for (const p of posts) {
    assert.deepEqual(
      Object.keys(p).filter((k) => k !== "repost_user"),
      ["id", "createdAt", "creator", "user_posts_addr", "thread_id", "n_gnods", "n_replies", "n_replies_all", "parent_id", "body"]
    );
  }
});

test("users", async () => {
  const { world, gno } = setup();
  assert.deepEqual(parseQEvalJson(await gno.qEval(REALM, buildQuery({ fn: "GetJsonUserByName", name: "kenji_m" }))), {
    address: addr("kenji_m"),
    name: "kenji_m",
    deleted: false,
  });
  assert.equal(parseQEvalJson(await gno.qEval(REALM, buildQuery({ fn: "GetJsonUserByName", name: "nobody" }))), undefined);
  assert.deepEqual(parseQEvalJson(await gno.qEval(REALM, buildQuery({ fn: "ListJsonUsersByPrefix", prefix: "k", max: 10 }))), [
    "kenji_m",
  ]);
  assert.equal(
    parseQEvalString(await gno.qEval(USERS_REALM, buildQuery({ fn: "ResolveAddressName", address: world.me }))),
    "demo_you"
  );
  // An address without a registered name: "", as the realm gives.
  assert.equal(parseQEvalString(await gno.qEval(USERS_REALM, buildQuery({ fn: "ResolveAddressName", address: "g1nobody" }))), "");
  const followers = parseQEvalJson(
    await gno.qEval(REALM, buildQuery({ fn: "GetJsonFollowers", address: world.me, start: 0, end: 1000 }))
  );
  assert.equal(followers.n_followers, 2);
  assert.deepEqual([...(await gno.addressFromBech32(world.me))].length, 20);
  assert.equal(await gno.getChainID(), "demo");
});

test("avatar query returns the stored data URI", async () => {
  const { world, gno } = setup();
  const uri = "data:image/webp;base64," + "A".repeat(100);
  world.apply(
    {
      packagePath: PROFILE_REALM,
      fnc: "SetStringField",
      args: [
        ["field", "Avatar"],
        ["value", uri],
      ],
    },
    world.me
  );
  const q = (address: string) => buildQuery({ fn: "GetAvatar", address, fallback: DEFAULT_AVATAR });
  assert.equal(parseQEvalString(await gno.qEval(PROFILE_REALM, q(world.me))), uri);
  assert.equal(parseQEvalString(await gno.qEval(PROFILE_REALM, q(addr("maya_lin")))), DEFAULT_AVATAR);
});

test("bodies with quotes and newlines survive", async () => {
  const { world, gno } = setup();
  const body = 'He said "hi"\nand left \\ #gnoland';
  world.apply({ packagePath: REALM, fnc: "PostMessage", args: [["body", body]] }, world.me);
  const r = parseQEvalJson(
    await gno.qEval(REALM, buildQuery({ fn: "GetThreadPosts", address: world.me, threadId: 0, replyId: 0, start: 0, end: 100 }))
  );
  assert.equal(r.posts[r.posts.length - 1].post.body, body);
});

test("balance", async () => {
  const { world, gno } = setup();
  const r = await gno.queryAccount(new Uint8Array(20));
  assert.deepEqual(
    r.accountInfo?.coins?.map((c) => [c.denom, String(c.amount)]),
    [["ugnot", "100000000"]]
  );
  assert.ok(world);
});

test("other methods reject", async () => {
  const { gno } = setup();
  await assert.rejects(gno.render("x", ""), /not available in demo mode: render/);
  await assert.rejects(gno.qEval(REALM, 'Render("")'), /not available in demo mode: Render/);
});

test("the fake is not a thenable", async () => {
  const { gno } = setup();
  assert.equal((gno as any).then, undefined);
  assert.equal(await Promise.resolve(gno), gno);
});

test("moderation reads in the realm format", async () => {
  const { gno } = setup();
  assert.equal(parseQEvalString(await gno.qEval(REALM, buildQuery({ fn: "GetTermsHash" }))), EMBEDDED_TERMS.hash);
  assert.equal(parseQEvalString(await gno.qEval(REALM, buildQuery({ fn: "GetTermsText" }))), EMBEDDED_TERMS.text);
});

test("the moderation state as qEvalJSONValues gives it", async () => {
  const { world, gno } = setup();
  const other = SEED_ACCOUNTS.find((a) => a.address !== world.me)!.address;
  world.apply({ packagePath: REALM, fnc: "Block", args: [["addr", other]] }, world.me);
  world.apply({ packagePath: REALM, fnc: "Mute", args: [["word", "spam"]] }, world.me);
  const res = await gno.qEvalJSONValues(REALM, buildQuery({ fn: "GetModerationState", address: world.me }));
  const state = convertGnoValue(res.results[0]);
  assert.equal(state.accepted, true);
  assert.equal(state.termsEnabled, true);
  assert.deepEqual(state.blocks, [other]);
  assert.deepEqual(state.muted, ["spam"]);
  // Every field of the world's state.
  assert.deepEqual(state, world.moderationState(world.me));
  await assert.rejects(gno.qEval(REALM, buildQuery({ fn: "GetModerationState", address: world.me })), /not available/);
});
