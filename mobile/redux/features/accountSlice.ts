import { createSlice } from "@reduxjs/toolkit";
import { createAppAsyncThunk } from "../utils/async-thunk";
import { makeCallTx } from "./linkingSlice";
import { User } from "@gno/types";
import { GnoNativeApi } from "@gnolang/gnonative";
import { RootState, ThunkExtra } from "redux/redux-provider";
import { getActiveNetwork } from "@gno/utils/network-store";

export interface CounterState {
  account?: User;
  /** Browsing without signing in: `account` only provides a feed to read, nothing can be sent. */
  guest: boolean;
  loading: boolean;
}

const initialState: CounterState = {
  account: undefined,
  guest: false,
  loading: false,
};

/** The account whose home feed a guest reads (gnodev's test1, which the dSocial networks use for demo posts). */
export const GUEST_FEED_ADDRESS = "g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5";

export const loggedIn = createAppAsyncThunk<User, void, ThunkExtra>("account/loggedIn", async (param, thunkAPI) => {
  console.log("Logging in", param);

  const { bech32AddressSelected: bech32, chainId } = (thunkAPI.getState() as RootState).linking;

  if (!bech32) {
    throw new Error("No bech32 address found for login");
  }

  // Our connect request names the chain. If the wallet answers for another one, don't sign in.
  const network = getActiveNetwork();
  if (chainId && chainId !== network.chainId) {
    throw new Error(`The wallet is on chain "${chainId}" but the network selected here is "${network.chainId}".`);
  }

  return loadUser(bech32, thunkAPI);
});

/** Browse without an account. No wallet is involved, see GUEST_FEED_ADDRESS. */
export const browsedAsGuest = createAppAsyncThunk<User, void, ThunkExtra>("account/browsedAsGuest", (param, thunkAPI) =>
  loadUser(GUEST_FEED_ADDRESS, thunkAPI)
);

async function loadUser(bech32: string, thunkAPI: ThunkExtra): Promise<User> {
  const gnonative = thunkAPI.extra.gnonative as GnoNativeApi;

  return {
    name: (await getAccountName(bech32, gnonative)) || "Unknown",
    address: await gnonative.addressFromBech32(bech32),
    bech32,
    avatar: await loadBech32AvatarFromChain(bech32, thunkAPI),
  };
}

async function getAccountName(bech32: string, gnonative: GnoNativeApi) {
  try {
    console.log("GetUserByAddress request:", bech32);
    const accountNameStr = await gnonative.qEval("gno.land/r/sys/users", `ResolveAddress("${bech32}").Name()`);
    console.log("GetUserByAddress result:", accountNameStr);
    const accountName = accountNameStr.match(/\("(\w+)"/)?.[1];
    console.log("GetUserByAddress after regex", accountName);
    return accountName;
  } catch (error) {
    console.error("Error getting account name", error);
  }
  return undefined;
}

interface AvatarCallTxParams {
  dataUri: string;
  callerAddressBech32: string;
}

export const avatarTxAndRedirectToSign = createAppAsyncThunk<string, AvatarCallTxParams, ThunkExtra>(
  "account/avatarTxAndRedirectToSign",
  ({ dataUri, callerAddressBech32 }) =>
    makeCallTx({
      packagePath: "gno.land/r/demo/profile",
      fnc: "SetStringField",
      args: [
        ["field", "Avatar"],
        ["value", dataUri],
      ],
      callerAddressBech32,
    })
);

export const reloadAvatar = createAppAsyncThunk<string | undefined, void, ThunkExtra>(
  "account/reloadAvatar",
  async (param, thunkAPI) => {
    const state = (await thunkAPI.getState()) as CounterState;
    // @ts-ignore
    const bech32 = state.account?.account?.bech32;
    if (bech32) {
      return await loadBech32AvatarFromChain(bech32, thunkAPI);
    }
    return undefined;
  }
);

const loadBech32AvatarFromChain = async (bech32: string, thunkAPI: ThunkExtra) => {
  const gnonative = thunkAPI.extra.gnonative as GnoNativeApi;
  const DEFAULT_AVATAR = "https://www.gravatar.com/avatar/tmp";

  try {
    console.log("Loading avatar for", bech32);
    const response = await gnonative.qEval(
      "gno.land/r/demo/profile",
      `GetStringField("${bech32}","Avatar", "${DEFAULT_AVATAR}")`
    );
    return response.substring(2, response.length - '" string)'.length);
  } catch (error) {
    console.error("Error loading avatar", error);
  }
  return DEFAULT_AVATAR;
};

export const accountSlice = createSlice({
  name: "account",
  initialState,
  reducers: {
    logedOut: (state) => {
      state.account = undefined;
      state.guest = false;
    },
  },

  extraReducers(builder) {
    builder.addCase(loggedIn.pending, (state) => {
      state.loading = true;
      console.log("loggedIn.pending");
    });
    builder.addCase(loggedIn.fulfilled, (state, action) => {
      state.account = action.payload;
      state.guest = false;
      state.loading = false;
      console.log("Logged in", action.payload);
    });
    builder.addCase(loggedIn.rejected, (state, action) => {
      state.loading = false;
      console.error("loggedIn.rejected", action);
    });
    builder.addCase(browsedAsGuest.pending, (state) => {
      state.loading = true;
    });
    builder.addCase(browsedAsGuest.fulfilled, (state, action) => {
      state.account = action.payload;
      state.guest = true;
      state.loading = false;
    });
    builder.addCase(browsedAsGuest.rejected, (state, action) => {
      state.loading = false;
      console.error("browsedAsGuest.rejected", action);
    });
    builder.addCase(reloadAvatar.fulfilled, (state, action) => {
      if (state.account) {
        console.log("Reloading avatar", action.payload);
        state.account.avatar = action.payload;
      } else {
        console.error("No account to set avatar");
      }
    });
  },

  selectors: {
    selectAccount: (state) => state.account,
    selectAvatar: (state) => state.account?.avatar,
    selectLoginLoading: (state) => state.loading,
    selectIsGuest: (state) => state.guest,
  },
});

export const { logedOut } = accountSlice.actions;

export const { selectAccount, selectAvatar, selectLoginLoading, selectIsGuest } = accountSlice.selectors;
