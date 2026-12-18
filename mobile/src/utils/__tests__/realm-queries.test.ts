import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildQuery,
  convertGnoValue,
  parseQEvalJson,
  parseQEvalString,
  parseQuery,
  DEFAULT_AVATAR,
  type RealmQuery,
} from "../realm-queries.ts";

const ADDR = "g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5";

const samples: RealmQuery[] = [
  { fn: "GetThreadPosts", address: ADDR, threadId: 3, replyId: 7, start: 0, end: 100 },
  { fn: "GetHashtagPosts", hashtag: 'café"x', start: 2, end: 11 },
  {
    fn: "GetJsonTopPostsByID",
    items: [
      { userPostAddr: ADDR, postID: 3 },
      { userPostAddr: "g1other", postID: 12 },
    ],
  },
  { fn: "GetJsonUserByAddress", address: ADDR },
  { fn: "GetJsonUserByName", name: "kenji_m" },
  { fn: "ListJsonUsersByPrefix", prefix: "ke", max: 10 },
  { fn: "GetJsonFollowers", address: ADDR, start: 0, end: 1000 },
  { fn: "GetJsonFollowing", address: ADDR, start: 0, end: 1000 },
  { fn: "ResolveAddressName", address: ADDR },
  { fn: "GetAvatar", address: ADDR, fallback: DEFAULT_AVATAR },
  { fn: "GetTermsText" },
  { fn: "GetTermsHash" },
  { fn: "GetModerationState", address: ADDR },
];

test("round-trips every query", () => {
  for (const q of samples) assert.deepEqual(parseQuery(buildQuery(q)), q, buildQuery(q));
});

test("builds the moderation reads", () => {
  assert.equal(buildQuery({ fn: "GetTermsText" }), "GetTermsText()");
  assert.equal(buildQuery({ fn: "GetTermsHash" }), "GetTermsHash()");
  assert.equal(buildQuery({ fn: "GetModerationState", address: ADDR }), `GetModerationState("${ADDR}")`);
});

test("builds today's exact strings", () => {
  assert.equal(
    buildQuery({ fn: "GetThreadPosts", address: "g1x", threadId: 0, replyId: 0, start: 0, end: 9 }),
    'GetThreadPosts("g1x",0, 0, 0, 9)'
  );
  assert.equal(
    buildQuery({ fn: "GetJsonTopPostsByID", items: [{ userPostAddr: "g1x", postID: 3 }] }),
    'GetJsonTopPostsByID([]UserAndPostID{{"g1x", 3},})'
  );
  // ResolveAddress is nil for an address without a registered name: Name() on it would fail the query.
  assert.equal(
    buildQuery({ fn: "ResolveAddressName", address: "g1x" }),
    'func() string { if u := ResolveAddress("g1x"); u != nil { return u.Name() }; return "" }()'
  );
  assert.equal(
    buildQuery({ fn: "GetAvatar", address: "g1x", fallback: DEFAULT_AVATAR }),
    `GetStringField("g1x","Avatar", "${DEFAULT_AVATAR}")`
  );
});

test("parses qEval results", () => {
  assert.deepEqual(parseQEvalJson('("{\\"a\\": 1}" string)'), { a: 1 });
  assert.equal(parseQEvalJson('("" string)'), undefined);
  assert.throws(() => parseQEvalJson("oops"));
  assert.equal(parseQEvalString('("maya_lin" string)'), "maya_lin");
});

test("convertGnoValue needs a struct's field names", () => {
  const struct = (name: string) =>
    ({ type: "pkg.S", kind: "struct", fields: [{ name, type: "bool", kind: "bool", scalar: "true" }] }) as any;
  assert.deepEqual(convertGnoValue(struct("Accepted")), { accepted: true });
  assert.throws(() => convertGnoValue(struct("")), /has no name/);
});

test("rejects other expressions", () => {
  assert.equal(parseQuery('Render("")'), undefined);
});

test("user input is quoted", () => {
  for (const q of [
    { fn: "ListJsonUsersByPrefix", prefix: 'a"b\\c', max: 10 },
    { fn: "GetJsonUserByName", name: 'x"y' },
  ] as RealmQuery[]) {
    assert.deepEqual(parseQuery(buildQuery(q)), q);
  }
  // Plain names are written as before.
  assert.equal(buildQuery({ fn: "ListJsonUsersByPrefix", prefix: "ke", max: 10 }), 'ListJsonUsersByPrefix("ke", 10)');
});
