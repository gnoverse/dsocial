import { User } from "@gno/types";
import { getActiveNetwork } from "@gno/utils/network-store";
import { useGno } from "@gno/provider/gno-provider";
import { buildQuery, DEFAULT_AVATAR, parseQEvalJson, parseQEvalString, PROFILE_REALM } from "@gno/utils/realm-queries";

import { createGenerationCache } from "@gno/utils/generation-cache";

// A clear (demo mode switching worlds) also drops the users that are still being fetched.
const usersCache = createGenerationCache<string, User>();

/** Forget every user: demo mode does it on entering and leaving, so that no user crosses worlds. */
export const clearUserCache = () => usersCache.clear();

export const useUserCache = () => {
  const { gnonative } = useGno();

  async function getUser(bech32: string): Promise<User> {
    const generation = usersCache.generation();
    if (usersCache.has(bech32)) {
      // Cached user
      return usersCache.get(bech32) as User;
    }

    const result = await gnonative.qEval(getActiveNetwork().realm, buildQuery({ fn: "GetJsonUserByAddress", address: bech32 }));
    const userJson = parseQEvalJson(result);
    const username: string = userJson ? userJson.name : bech32;

    let bech32Image = DEFAULT_AVATAR;
    try {
      const response = await gnonative.qEval(PROFILE_REALM, buildQuery({ fn: "GetAvatar", address: bech32, fallback: DEFAULT_AVATAR }));
      bech32Image = parseQEvalString(response);
    } catch (error) {
      // The profile realm isn't deployed on every network.
      console.log("No avatar for %s", bech32, error);
    }

    const user = {
      name: username,
      password: "",
      pubKey: "",
      // The app uses a cached user's address as the bech32 string (see String(post.user.address)
      // in linkingSlice), not the Uint8Array of the User type.
      address: bech32 as any,
      avatar: bech32Image,
      bech32: "",
    };

    usersCache.set(bech32, user, generation);

    return user;
  }

  function invalidateCache() {
    usersCache.clear();
  }
  return { getUser, invalidateCache };
};
