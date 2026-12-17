import React, { useEffect, useState } from "react";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import { accountSlice, profileSlice, replySlice, linkingSlice, feedbackSlice, moderationSlice, switchNetwork } from "./features";
import { feedbackReporter } from "./middleware/feedback-reporter";
import { moderationReloader } from "./middleware/moderation-reloader";
import { GnoNativeApi } from "@gnolang/gnonative";
import { useGno } from "@gno/provider/gno-provider";
import { useSearch, UseSearchReturnType } from "@gno/hooks/use-search";
import { useUserCache } from "@gno/hooks/use-user-cache";
import { demoStore } from "@gno/demo/use-demo";
import { DEMO_NAME } from "@gno/demo/seed";
import { bech32Decode } from "@gno/demo/bech32";
import { DEFAULT_AVATAR } from "@gno/utils/realm-queries";

interface Props {
  children: React.ReactNode;
}


export interface ThunkExtra {
  extra: { gnonative: GnoNativeApi; search: UseSearchReturnType; userCache: ReturnType<typeof useUserCache> };
}

// Reset the slice on switchNetwork, since it has data from the previous chain.
const resetOnNetworkSwitch = <R extends (state: any, action: any) => any>(sliceReducer: R): R =>
  ((state, action) => sliceReducer(action.type === switchNetwork.fulfilled.type ? undefined : state, action)) as R;

const reducer = {
  [accountSlice.reducerPath]: resetOnNetworkSwitch(accountSlice.reducer),
  [profileSlice.reducerPath]: resetOnNetworkSwitch(profileSlice.reducer),
  [replySlice.reducerPath]: resetOnNetworkSwitch(replySlice.reducer),
  [linkingSlice.reducerPath]: resetOnNetworkSwitch(linkingSlice.reducer),
  [moderationSlice.reducerPath]: resetOnNetworkSwitch(moderationSlice.reducer),
  [feedbackSlice.reducerPath]: feedbackSlice.reducer,
}

export type RootState = { [K in keyof typeof reducer]: ReturnType<(typeof reducer)[K]> };

/**
 * The account to start with: the demo's user in demo mode; after leaving it, who the user was before (see
 * DemoProvider, which remounts this provider); else nobody.
 */
const initialAccountState = () => {
  const demo = demoStore.get();
  if (demo.on && demo.world) {
    const me = demo.world.me;
    return { account: { name: DEMO_NAME, bech32: me, address: bech32Decode(me).bytes, avatar: DEFAULT_AVATAR }, guest: false, loading: false };
  }
  const previous = demoStore.takePrevious();
  return previous ? { account: previous.account, guest: previous.guest, loading: false } : undefined;
};

const ReduxProvider: React.FC<Props> = ({ children }) => {
  // Exposing GnoNative API to reduxjs/toolkit
  const { gnonative } = useGno();
  const search = useSearch();
  const userCache = useUserCache();
  const [store, setStore] = useState<any>(null)

  useEffect(() => {
    if (store) return; // Prevent re-initialization

    const account = initialAccountState();
    const storeInstance = configureStore({
      reducer,
      preloadedState: account ? ({ [accountSlice.reducerPath]: account } as Partial<RootState>) : undefined,
      middleware: (getDefaultMiddleware) =>
        getDefaultMiddleware({
          serializableCheck: false,

          thunk: {
            // To make Thunk inject gnonative in all Thunk objects.
            // https://redux.js.org/tutorials/essentials/part-6-performance-normalization#thunk-arguments
            extraArgument: {
              gnonative,
              search,
              userCache,
            },
          },
        }).concat(feedbackReporter, moderationReloader),
    });
    setStore(storeInstance)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store]);

  if (!store) return null

  return <Provider store={store}>{children}</Provider>;
};

export { ReduxProvider };
