// The realm queries the app makes with gnonative's qEval and qEvalJSONValues, and how their results are read. One place
// for both, used by the hooks and by demo mode's fake gnonative (which parses the expressions back). Imports only types,
// for Node's test runner.

import type { GnoValue } from "@gnolang/gnonative";

export const USERS_REALM = "gno.land/r/sys/users";
export const PROFILE_REALM = "gno.land/r/demo/profile";
/** What the profile realm returns for an account without an avatar (see isDefaultAvatar). */
export const DEFAULT_AVATAR = "https://www.gravatar.com/avatar/tmp";

export type UserAndPostID = { userPostAddr: string; postID: number };

export type RealmQuery =
  | { fn: "GetThreadPosts"; address: string; threadId: number; replyId: number; start: number; end: number }
  | { fn: "GetHashtagPosts"; hashtag: string; start: number; end: number }
  | { fn: "GetJsonTopPostsByID"; items: UserAndPostID[] }
  | { fn: "GetJsonUserByAddress"; address: string }
  | { fn: "GetJsonUserByName"; name: string }
  | { fn: "ListJsonUsersByPrefix"; prefix: string; max: number }
  | { fn: "GetJsonFollowers" | "GetJsonFollowing"; address: string; start: number; end: number }
  | { fn: "GetTermsText" }
  | { fn: "GetTermsHash" }
  | { fn: "GetModerationState"; address: string }
  /** On USERS_REALM: the name registered for the address, "" if none. */
  | { fn: "ResolveAddressName"; address: string }
  /** On PROFILE_REALM. */
  | { fn: "GetAvatar"; address: string; fallback: string };

/** A Go slice literal of UserAndPostID, the argument of GetJsonTopPostsByID. */
export const formatUserAndPostIDs = (items: UserAndPostID[]): string =>
  `[]UserAndPostID{${items.map((i) => `{"${i.userPostAddr}", ${i.postID}},`).join("")}}`;

export const buildQuery = (q: RealmQuery): string => {
  switch (q.fn) {
    case "GetThreadPosts":
      return `GetThreadPosts("${q.address}",${q.threadId}, ${q.replyId}, ${q.start}, ${q.end})`;
    case "GetHashtagPosts":
      // JSON.stringify quotes the hashtag as a string literal which is also valid in Gno.
      return `GetHashtagPosts(${JSON.stringify(q.hashtag)}, ${q.start}, ${q.end})`;
    case "GetJsonTopPostsByID":
      return `GetJsonTopPostsByID(${formatUserAndPostIDs(q.items)})`;
    case "GetJsonUserByAddress":
      return `GetJsonUserByAddress("${q.address}")`;
    case "GetJsonUserByName":
      // A name or a prefix comes from the user: quoted as a JSON string literal, also valid in Gno.
      return `GetJsonUserByName(${JSON.stringify(q.name)})`;
    case "ListJsonUsersByPrefix":
      return `ListJsonUsersByPrefix(${JSON.stringify(q.prefix)}, ${q.max})`;
    case "GetJsonFollowers":
    case "GetJsonFollowing":
      return `${q.fn}("${q.address}", ${q.start}, ${q.end})`;
    case "GetTermsText":
    case "GetTermsHash":
      return `${q.fn}()`;
    case "GetModerationState":
      return `GetModerationState("${q.address}")`;
    case "ResolveAddressName":
      // ResolveAddress is nil for an address without a registered name, where Name() would fail the query.
      return `func() string { if u := ResolveAddress("${q.address}"); u != nil { return u.Name() }; return "" }()`;
    case "GetAvatar":
      return `GetStringField("${q.address}","Avatar", "${q.fallback}")`;
  }
};

const STR = `"([^"]*)"`;
const INT = `\\s*(\\d+)\\s*`;
/** A JSON string literal, quotes included. */
const JSTR = `("(?:[^"\\\\]|\\\\.)*")`;
const int = (s: string) => Number(s);

/** The query of an expression made by buildQuery, or undefined for any other expression. */
export const parseQuery = (expression: string): RealmQuery | undefined => {
  const e = expression.trim();
  let m: RegExpMatchArray | null;

  if ((m = e.match(new RegExp(`^GetThreadPosts\\(${STR},${INT},${INT},${INT},${INT}\\)$`)))) {
    return { fn: "GetThreadPosts", address: m[1], threadId: int(m[2]), replyId: int(m[3]), start: int(m[4]), end: int(m[5]) };
  }
  if ((m = e.match(new RegExp(`^GetHashtagPosts\\(${JSTR},${INT},${INT}\\)$`)))) {
    return { fn: "GetHashtagPosts", hashtag: JSON.parse(m[1]), start: int(m[2]), end: int(m[3]) };
  }
  if ((m = e.match(/^GetJsonTopPostsByID\(\[\]UserAndPostID\{(.*)\}\)$/s))) {
    const items = [...m[1].matchAll(/\{"([^"]*)",\s*(\d+)\},/g)].map((i) => ({ userPostAddr: i[1], postID: int(i[2]) }));
    return { fn: "GetJsonTopPostsByID", items };
  }
  if ((m = e.match(new RegExp(`^GetJsonUserByAddress\\(${STR}\\)$`)))) return { fn: "GetJsonUserByAddress", address: m[1] };
  if ((m = e.match(new RegExp(`^GetJsonUserByName\\(${JSTR}\\)$`)))) return { fn: "GetJsonUserByName", name: JSON.parse(m[1]) };
  if ((m = e.match(new RegExp(`^ListJsonUsersByPrefix\\(${JSTR},${INT}\\)$`)))) {
    return { fn: "ListJsonUsersByPrefix", prefix: JSON.parse(m[1]), max: int(m[2]) };
  }
  if ((m = e.match(new RegExp(`^(GetJsonFollowers|GetJsonFollowing)\\(${STR},${INT},${INT}\\)$`)))) {
    return { fn: m[1] as "GetJsonFollowers" | "GetJsonFollowing", address: m[2], start: int(m[3]), end: int(m[4]) };
  }
  if (e === "GetTermsText()") return { fn: "GetTermsText" };
  if (e === "GetTermsHash()") return { fn: "GetTermsHash" };
  if ((m = e.match(new RegExp(`^GetModerationState\\(${STR}\\)$`)))) return { fn: "GetModerationState", address: m[1] };
  if (
    (m = e.match(
      new RegExp(`^func\\(\\) string \\{ if u := ResolveAddress\\(${STR}\\); u != nil \\{ return u\\.Name\\(\\) \\}; return "" \\}\\(\\)$`)
    ))
  ) {
    return { fn: "ResolveAddressName", address: m[1] };
  }
  if ((m = e.match(new RegExp(`^GetStringField\\(${STR},\\s*"Avatar",\\s*${STR}\\)$`)))) {
    return { fn: "GetAvatar", address: m[1], fallback: m[2] };
  }
  return undefined;
};

/** The string of a qEval result `("…" string)`, unquoted. */
export const parseQEvalString = (result: string): string => {
  if (!result || !(result.startsWith("(") && result.endsWith(" string)"))) throw new Error("Malformed realm response");
  return JSON.parse(result.substring(1, result.length - " string)".length));
};

/** The JSON value in a qEval result `("<json>" string)`, or undefined if the realm returned "". */
export const parseQEvalJson = (result: string): any => {
  const json = parseQEvalString(result);
  return json === "" ? undefined : JSON.parse(json);
};

// convertGnoValue converts the GnoValue into a TypeScript value.
// If value.kind is 'struct' then the fields is an array of GnoValue, so
// construct a TypeScript object using the field name (uncapitalized) and
// (recursively) converting the value.
// If value.kind is a scalar, then return the TypeScript version.
// If value.kind is 'number', return a JavaScript number, which rounds an integer above 2^53 (an int64, uint64 or
// bigint). To keep its precision, you can read value.scalar instead.
// If value.kind is 'list', then return a list by (recursively) converting each element.
// Any other kind returns null: bytes, map, pointer, func, type, ref, backref, nil and unknown. A ref is a non-empty
// slice still stored in the realm, so a realm function read with this should return a new slice, not a stored one.
// Throw if a struct field has no name: gnonative couldn't get the struct type.
export function convertGnoValue(value: GnoValue): any {
  if (value.kind === "string") return value.scalar;
  else if (value.kind === "number") return Number(value.scalar);
  else if (value.kind === "bool") return value.scalar === "true";
  else if (value.kind === "list") return value.elems.map(convertGnoValue);
  else if (value.kind === "struct") {
    const v: Record<string, any> = {};
    for (const e of value.fields) {
      if (!e.name) throw new Error(`convertGnoValue: a field of ${value.type} has no name`);
      // Uncapitalize the name.
      const name = e.name.charAt(0).toLowerCase() + e.name.slice(1);
      v[name] = convertGnoValue(e);
    }
    return v;
  } else return null;
}
