// Demo mode's gnonative: answers the app's realm queries from the world, in the realm's own text format, so that the
// app's parsers and screens run unchanged. Any other method rejects: in demo mode nothing may reach the network.
// Imports nothing from React Native, for Node's test runner.
import type { GnoNativeApi, QueryAccountResponse } from "@gnolang/gnonative";
import type { World } from "./world.ts";
import { bech32Decode } from "./bech32.ts";
import { parseQuery, PROFILE_REALM, USERS_REALM, type RealmQuery } from "../utils/realm-queries.ts";

/** What a qEval of a function returning a string gives: ("<the string, quoted>" string). */
const asQEval = (s: string) => `(${JSON.stringify(s)} string)`;
const json = (value: unknown) => asQEval(value === undefined ? "" : JSON.stringify(value));

export const DEMO_CHAIN_ID = "demo";
/** 100 GNOT. */
export const DEMO_BALANCE_UGNOT = 100_000_000n;

const notAvailable = (what: string) => new Error(`not available in demo mode: ${what}`);

const answer = (world: World, pkg: string, q: RealmQuery): string => {
  if (q.fn === "ResolveAddressName") {
    if (pkg !== USERS_REALM) throw notAvailable(`${pkg} ResolveAddress`);
    return asQEval(world.userByAddress(q.address)?.name ?? "");
  }
  if (q.fn === "GetAvatar") {
    if (pkg !== PROFILE_REALM) throw notAvailable(`${pkg} GetStringField`);
    return asQEval(world.avatar(q.address) ?? q.fallback);
  }
  if (pkg !== world.realm) throw notAvailable(`${pkg} ${q.fn}`);
  switch (q.fn) {
    case "GetThreadPosts":
      return json(world.threadPosts(q.address, q.threadId, q.replyId, q.start, q.end));
    case "GetHashtagPosts":
      return json(world.hashtagPosts(q.hashtag, q.start, q.end));
    case "GetJsonTopPostsByID":
      return json(world.topPostsById(q.items));
    case "GetJsonUserByAddress":
      return json(world.userByAddress(q.address));
    case "GetJsonUserByName":
      return json(world.userByName(q.name));
    case "ListJsonUsersByPrefix":
      return json(world.usersByPrefix(q.prefix, q.max));
    case "GetJsonFollowers":
      return json(world.followers(q.address, q.start, q.end));
    case "GetJsonFollowing":
      return json(world.following(q.address, q.start, q.end));
    case "GetTermsText":
      return asQEval(world.termsText());
    case "GetTermsHash":
      return asQEval(world.termsHash());
    case "GetModerationState":
      return json(world.moderationState(q.address));
    case "GetJsonModerationState":
      return json(world.moderationState(q.address));
  }
};

export function createFakeGno(world: World): GnoNativeApi {
  const methods: Partial<Record<keyof GnoNativeApi, (...args: any[]) => Promise<unknown>>> = {
    qEval: async (pkg: string, expression: string) => {
      const q = parseQuery(expression);
      if (!q) throw notAvailable(expression);
      return answer(world, pkg, q);
    },
    getChainID: async () => DEMO_CHAIN_ID,
    addressFromBech32: async (bech32: string) => bech32Decode(bech32).bytes,
    queryAccount: async () =>
      ({ accountInfo: { coins: [{ denom: "ugnot", amount: DEMO_BALANCE_UGNOT }] } }) as unknown as QueryAccountResponse,
  };
  return new Proxy({} as GnoNativeApi, {
    get: (_, name) => {
      // Not a thenable, not serializable, not a React element: only the API's methods.
      if (typeof name !== "string" || name === "then" || name === "toJSON" || name === "$$typeof") return undefined;
      return methods[name as keyof GnoNativeApi] ?? (async () => Promise.reject(notAvailable(name)));
    },
  });
}
