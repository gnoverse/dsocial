import { User } from "@gno/types";
import { getActiveNetwork } from "@gno/utils/network-store";
import { useGnoNativeContext } from "@gnolang/gnonative";

const usersCache = new Map<string, User>();

const DEFAULT_AVATAR = "https://www.gravatar.com/avatar/tmp"

export const useUserCache = () => {
  const { gnonative } = useGnoNativeContext();

  async function getUser(bech32: string): Promise<User> {
    if (usersCache.has(bech32)) {
      // Cached user
      return usersCache.get(bech32) as User;
    }

    const result = await gnonative.qEval(getActiveNetwork().realm, `GetJsonUserByAddress("${bech32}")`);

    if (!result || !(result.startsWith("(") && result.endsWith(" string)")))
      throw new Error("Malformed GetJsonUserByAddress response");

    const quoted = result.substring(1, result.length - " string)".length);
    const jsonString = JSON.parse(quoted);
    let username = bech32;
    if (jsonString != "") {
      const userJson = JSON.parse(jsonString);
      username = userJson.name;
    }

    let bech32Image = DEFAULT_AVATAR;
    try {
      const response = await gnonative.qEval("gno.land/r/demo/profile", `GetStringField("${bech32}","Avatar", "${DEFAULT_AVATAR}")`);
      bech32Image = response.substring(2, response.length - "\" string)".length);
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

    usersCache.set(bech32, user);

    return user;
  }

  function invalidateCache() {
    usersCache.clear();
  }
  return { getUser, invalidateCache };
};
