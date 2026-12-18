import { createSelector, createSlice } from "@reduxjs/toolkit";
import { ErrCode, errDetailOf, GnoNativeApi, GnoValue } from "@gnolang/gnonative";
import { createAppAsyncThunk } from "../utils/async-thunk";
import { makeCallTx } from "./linkingSlice";
import { browsedAsGuest, logedOut, loggedIn } from "./accountSlice";
import { RootState, ThunkExtra } from "redux/redux-provider";
import { getActiveNetwork } from "@gno/utils/network-store";
import { buildQuery, parseQEvalString } from "@gno/utils/realm-queries";
import { EMBEDDED_TERMS } from "@gno/constants/terms";
import { ModerationState } from "@gno/moderation/state";
import { EMPTY_VIEWER, Viewer } from "@gno/moderation/filter";
import type { ReasonKey } from "@gno/moderation/reasons";
import type { ReportTarget } from "@gno/moderation/report-email";
import { chooseTerms, Terms } from "@gno/moderation/terms";

export type ModerationSupport = "unknown" | "supported" | "unsupported";

export interface ModerationSliceState {
  /** Whether the network's realm has the moderation functions (an old dev network doesn't). */
  support: ModerationSupport;
  /** The signed-in account's state; undefined for a guest, or until loaded. */
  me?: ModerationState;
  /** The terms the realm enforces, to show and sign. */
  terms: Terms;
}

const initialState: ModerationSliceState = {
  support: "unknown",
  me: undefined,
  terms: EMBEDDED_TERMS,
};

type Loaded =
  | { support: "supported"; terms: Terms; me?: ModerationState }
  | { support: "unsupported" }
  // The account changed during the queries: the answer is someone else's.
  | { stale: true };

/**
 * Load the current terms and the signed-in account's moderation state. A realm without the moderation functions
 * makes the support "unsupported"; any other failure leaves the state as it was (and isn't reported, see SILENT).
 */
export const loadModeration = createAppAsyncThunk<Loaded, void, ThunkExtra>("moderation/load", async (_, thunkAPI) => {
  const gnonative = thunkAPI.extra.gnonative as GnoNativeApi;
  const realm = getActiveNetwork().realm;
  const accountOf = () => (thunkAPI.getState() as RootState).account;
  const { account, guest } = accountOf();
  const bech32 = account && !guest ? account.bech32 : undefined;

  try {
    const hash = parseQEvalString(await gnonative.qEval(realm, buildQuery({ fn: "GetTermsHash" })));
    const terms = await chooseTerms(EMBEDDED_TERMS, hash, async () =>
      parseQEvalString(await gnonative.qEval(realm, buildQuery({ fn: "GetTermsText" })))
    );
    const me = bech32
      ? convertGnoValue(
          (await gnonative.qEvalJSONValues(realm, buildQuery({ fn: "GetModerationState", address: bech32 })))!.results[0]
        )
      : undefined;
    const now = accountOf();
    if ((now.account && !now.guest ? now.account.bech32 : undefined) !== bech32) return { stale: true };
    return { support: "supported", terms, me };
  } catch (error) {
    if (errDetailOf(error)?.code === ErrCode.ErrChainRejected) return { support: "unsupported" };
    throw error;
  }
});

// convertGnoValue converts the GnoValue into a TypeScript value.
// If value.kind is 'struct' then the fields is an array of GnoValue, so
// construct a TypeScript object using the field name (uncapitalized) and
// (recursively) converting the value.
// If value.kind is a scalar, then return the TypeScript version.
// If value.kind is 'list', then return a list by (recursively) converting each element.
// If value.kind is not recognized, return null.
function convertGnoValue(value: GnoValue): any {
  if (value.kind === 'string') return value.scalar
  else if (value.kind === 'number') return Number(value.scalar)
  else if (value.kind === 'bool') return value.scalar === 'true'
  else if (value.kind === 'list') {
    let v = []
    for (const e of value.elems) {
      v.push(convertGnoValue(e))
    }
    return v
  }
  else if (value.kind === 'struct') {
    const v: Record<string, any> = {}
    for (const e of value.fields) {
      // Uncapiltalize the name.
      const name = e.name.charAt(0).toLowerCase() + e.name.slice(1)
      v[name] = convertGnoValue(e)
    }
    return v
  }
  else return null
}

interface AcceptTermsTxParams {
  hash: string;
  callerAddressBech32: string;
}

export const acceptTermsTx = createAppAsyncThunk<string, AcceptTermsTxParams, ThunkExtra>(
  "moderation/acceptTerms",
  ({ hash, callerAddressBech32 }) => makeCallTx({ fnc: "AcceptTerms", args: [["hash", hash]], callerAddressBech32 })
);

interface ReportPostTxParams {
  target: Extract<ReportTarget, { kind: "post" }>;
  reason: ReasonKey;
  comment: string;
  callerAddressBech32: string;
}

export const reportPostTx = createAppAsyncThunk<string, ReportPostTxParams, ThunkExtra>(
  "moderation/reportPost",
  ({ target, reason, comment, callerAddressBech32 }) =>
    makeCallTx({
      fnc: "ReportPost",
      args: [
        ["userPostsAddr", target.userPostsAddr],
        ["threadid", String(target.threadId)],
        ["postid", String(target.postId)],
        ["reason", reason],
        ["comment", comment],
      ],
      callerAddressBech32,
    })
);

interface ReportAccountTxParams {
  target: Extract<ReportTarget, { kind: "account" }>;
  reason: ReasonKey;
  comment: string;
  callerAddressBech32: string;
}

export const reportAccountTx = createAppAsyncThunk<string, ReportAccountTxParams, ThunkExtra>(
  "moderation/reportAccount",
  ({ target, reason, comment, callerAddressBech32 }) =>
    makeCallTx({
      fnc: "ReportAccount",
      args: [
        ["addr", target.address],
        ["reason", reason],
        ["comment", comment],
      ],
      callerAddressBech32,
    })
);

interface AddressTxParams {
  address: string;
  callerAddressBech32: string;
}

export const blockTx = createAppAsyncThunk<string, AddressTxParams, ThunkExtra>(
  "moderation/block",
  ({ address, callerAddressBech32 }) => makeCallTx({ fnc: "Block", args: [["addr", address]], callerAddressBech32 })
);

export const unblockTx = createAppAsyncThunk<string, AddressTxParams, ThunkExtra>(
  "moderation/unblock",
  ({ address, callerAddressBech32 }) => makeCallTx({ fnc: "Unblock", args: [["addr", address]], callerAddressBech32 })
);

interface WordTxParams {
  word: string;
  callerAddressBech32: string;
}

export const muteTx = createAppAsyncThunk<string, WordTxParams, ThunkExtra>(
  "moderation/mute",
  ({ word, callerAddressBech32 }) => makeCallTx({ fnc: "Mute", args: [["word", word]], callerAddressBech32 })
);

export const unmuteTx = createAppAsyncThunk<string, WordTxParams, ThunkExtra>(
  "moderation/unmute",
  ({ word, callerAddressBech32 }) => makeCallTx({ fnc: "Unmute", args: [["word", word]], callerAddressBech32 })
);

export const moderationSlice = createSlice({
  name: "moderation",
  initialState,
  reducers: {},
  extraReducers(builder) {
    builder.addCase(loadModeration.fulfilled, (state, action) => {
      const p = action.payload;
      if ("stale" in p) return;
      state.support = p.support;
      if (p.support === "supported") {
        state.terms = p.terms;
        state.me = p.me;
      } else {
        state.me = undefined;
      }
    });
    builder.addCase(loadModeration.rejected, (_, action) => {
      console.log("loadModeration failed: %s", action.error.message);
    });
    // Another account: its state is loaded again (see HomeLayout).
    const forget = (state: ModerationSliceState) => {
      state.me = undefined;
    };
    builder.addCase(loggedIn.fulfilled, forget);
    builder.addCase(browsedAsGuest.fulfilled, forget);
    builder.addCase(logedOut, forget);
  },
  selectors: {
    selectModerationSupported: (state) => state.support === "supported",
    selectMyModeration: (state) => state.me,
    selectTerms: (state) => state.terms,
  },
});

export const { selectModerationSupported, selectMyModeration, selectTerms } = moderationSlice.selectors;

/** What the signed-in viewer filters out. The same object while their state is unchanged (filter.ts memoizes on it). */
export const selectViewer: (state: RootState) => Viewer = createSelector(
  [
    (state: RootState) => state.moderation.me,
    (state: RootState) => state.moderation.support,
    (state: RootState) => state.account.guest,
    (state: RootState) => state.account.account?.bech32,
  ],
  (me, support, guest, bech32): Viewer =>
    guest || support !== "supported" || !me
      ? EMPTY_VIEWER
      : { me: bech32, blocks: me.blocks, muted: me.muted, reported: me.reported }
);
