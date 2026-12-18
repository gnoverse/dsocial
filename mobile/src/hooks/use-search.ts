import { GetJsonFollowersResult, GetJsonFollowingResult, User } from "@gno/types";
import { getActiveNetwork } from "@gno/utils/network-store";
import { useGno } from "@gno/provider/gno-provider";
import { buildQuery, convertGnoValue, parseQEvalJson } from "@gno/utils/realm-queries";
import { lookUpAccount } from "@gno/utils/account-lookup";
import { toModerationState } from "@gno/moderation/state";

const MAX_RESULT = 10;

export const useSearch = () => {
  const { gnonative } = useGno();

  async function GetJsonFollowersCount(address: string) {

    const { n_followers } = await GetJsonFollowers(address);
    const { n_following } = await GetJsonFollowing(address);

    return { n_followers, n_following };
  }

  async function GetJsonFollowers(address: string) {

    const result = await gnonative.qEval(getActiveNetwork().realm, buildQuery({ fn: "GetJsonFollowers", address, start: 0, end: 1000 }));
    const json = (await convertToJson(result)) as GetJsonFollowersResult | undefined;

    // The realm returns "" for a user who never posted or followed.
    return json ?? { n_followers: 0, followers: [] };
  }

  async function GetJsonFollowing(address: string) {

    const result = await gnonative.qEval(getActiveNetwork().realm, buildQuery({ fn: "GetJsonFollowing", address, start: 0, end: 1000 }));
    const json = (await convertToJson(result)) as GetJsonFollowingResult | undefined;

    return json ?? { n_following: 0, following: [] };
  }

  // The account of a name as search lists it: a registered name, or the address of an account without one (see
  // lookUpAccount). ownAddress is the signed-in account's, if any.
  async function getJsonUserByName(username: string, ownAddress?: string): Promise<User | undefined> {
    const userOf = async (fn: "GetJsonUserByName" | "GetJsonUserByAddress", key: string) => {
      const q = fn === "GetJsonUserByName" ? buildQuery({ fn, name: key }) : buildQuery({ fn, address: key });
      // The realm returns "" for no such user, or a hidden one; the address in bech32.
      const json = await convertToJson(await gnonative.qEval(getActiveNetwork().realm, q));
      return json ? { name: json.name as string, bech32: json.address as string } : undefined;
    };
    const found = await lookUpAccount(username, {
      byName: (name) => userOf("GetJsonUserByName", name),
      byAddress: (address) => userOf("GetJsonUserByAddress", address),
      // GetJsonFollowers returns "" for an address the realm has no posts or follows for.
      known: async (address) =>
        !!(await convertToJson(
          await gnonative.qEval(getActiveNetwork().realm, buildQuery({ fn: "GetJsonFollowers", address, start: 0, end: 0 }))
        )),
      hidden: async (address) => {
        const res = await gnonative.qEvalJSONValues(getActiveNetwork().realm, buildQuery({ fn: "GetModerationState", address }));
        return toModerationState(convertGnoValue(res.results[0])).accountHidden;
      },
    }, ownAddress);
    if (!found) return undefined;
    // To keep consistency with the rest of the app, address is the account's bytes, bech32 its bech32.
    return { name: found.name, bech32: found.bech32, address: await gnonative.addressFromBech32(found.bech32) } as User;
  }

  async function searchUser(q: string, accountToExclude?: User) {

    const result = await gnonative.qEval(getActiveNetwork().realm, buildQuery({ fn: "ListJsonUsersByPrefix", prefix: q, max: MAX_RESULT }));
    const usernames = await convertToJson(result);
    if (accountToExclude) {
      // Remove the active account's own username.
      const i = usernames.indexOf(accountToExclude.name, 0);
      if (i >= 0) {
        usernames.splice(i, 1);
      }
    }

    return usernames;
  }

  async function convertToJson(result: string | undefined) {
    return parseQEvalJson(result ?? "");
  }

  return {
    searchUser,
    getJsonUserByName,
    GetJsonFollowersCount,
    GetJsonFollowing,
    GetJsonFollowers,
  };
};

export type UseSearchReturnType = ReturnType<typeof useSearch>;
