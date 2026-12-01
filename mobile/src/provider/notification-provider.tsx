import { createContext, useContext, useEffect, useRef, useState } from "react";
import { AppState, Linking, Platform } from "react-native";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import Constants from "expo-constants";
import { useRouter } from "expo-router";

import * as Grpc from "@gno/grpc/client";
import { reportFeedback, selectAccount, selectIsGuest, setPostToReply, useAppDispatch, useAppSelector } from "@gno/redux";
import { useFeed } from "@gno/hooks/use-feed";
import { describeError } from "@gno/utils/describe-error";
import { jsonStore } from "@gno/utils/json-store";
import { useActiveNetwork } from "@gno/utils/network-store";
import {
  permissionMatters,
  PushInputs,
  PushPermission,
  PushState,
  pushState,
  shouldOfferPush,
  threadOfNotification,
} from "@gno/utils/push";

// Push notifications of replies. See docs/superpowers/specs/2026-12-01-push-notifications-design.md.

/** The device registered with a notification service, to unregister it on log out. */
type Registration = { service: string; address: string; token: string };

type Stored = {
  choice?: "on" | "off";
  registered?: Registration;
};

const store = jsonStore<Stored>("dsocial-push.json");
let stored: Stored | undefined;
const getStored = (): Stored => (stored ??= store.read());
const save = (changes: Stored) => {
  stored = { ...getStored(), ...changes };
  store.write(stored);
};

type Thread = { address: string; threadId: number };

export interface NotificationContextProps {
  /** undefined until known. */
  state: PushState | undefined;
  /** Ask for the OS permission if needed, then register the signed-in account. */
  turnOn: () => Promise<void>;
  /** Unregister, and don't register again until turned on. */
  turnOff: () => Promise<void>;
  /** "Not now" on the opt-in screen. */
  decline: () => void;
  openSettings: () => void;
  /** Called once the feed is shown: open the thread of a tapped notification, or offer notifications once. */
  onFeedShown: () => Promise<void>;
}

const NotificationContext = createContext<NotificationContextProps | null>(null);

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

const UNREAD_PERMISSION: PushPermission = { status: "undetermined", canAskAgain: true };

const readPermission = async (): Promise<PushPermission> => {
  const { status, canAskAgain } = await Notifications.getPermissionsAsync();
  return { status, canAskAgain };
};

const getPushToken = async (): Promise<string> => {
  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("default", {
      name: "default",
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: "#FF231F7C",
    });
  }
  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  if (!projectId) throw new Error("The EAS project ID is missing from the app config");
  return (await Notifications.getExpoPushTokenAsync({ projectId })).data;
};

/** Unregister the device, if registered. A failure is only logged: it must not prevent logging out. */
const unregister = async () => {
  const registered = getStored().registered;
  if (!registered) return;
  save({ registered: undefined });
  try {
    await Grpc.createNotificationClient(registered.service).unregisterDevice({
      address: registered.address,
      token: registered.token,
    });
  } catch (error) {
    console.log("Can't unregister the device", error);
  }
};

/** Register the device for address with the service, unless it already is. */
const register = async (service: string, address: string) => {
  const token = await getPushToken();
  const registered = getStored().registered;
  if (registered?.service === service && registered.address === address && registered.token === token) return;
  // Another account, network or token: stop the previous one's notifications.
  await unregister();
  await Grpc.createNotificationClient(service).registerDevice({ address, token });
  save({ registered: { service, address, token } });
};

const NotificationProvider = ({ children }: { children: React.ReactNode }) => {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const feed = useFeed();
  const account = useAppSelector(selectAccount);
  const guest = useAppSelector(selectIsGuest);
  const network = useActiveNetwork();
  const [state, setState] = useState<PushState | undefined>(undefined);

  // The listeners outlive renders: they read the current values from here.
  const current = useRef({ account, guest, network, feed });
  current.current = { account, guest, network, feed };
  const pendingThread = useRef<Thread | undefined>(undefined);
  const offered = useRef(false);

  const inputs = async (): Promise<PushInputs> => {
    const { guest, network } = current.current;
    const rest = { isDevice: Device.isDevice, hasService: network.notification !== "", guest, choice: getStored().choice };
    // Not read when it changes nothing: see permissionMatters. The placeholder is then never looked at.
    const permission = permissionMatters(rest) ? await readPermission() : UNREAD_PERMISSION;
    return { ...rest, permission };
  };

  const refresh = async () => setState(pushState(await inputs()));

  /** The signed-in account's address, or undefined for nobody or a guest. */
  const signedInAddress = () => {
    const { account, guest } = current.current;
    return account && !guest ? account.bech32 : undefined;
  };

  const openThread = async ({ address, threadId }: Thread) => {
    try {
      const post = await current.current.feed.fetchPost(address, threadId);
      await dispatch(setPostToReply(post));
      router.navigate({ pathname: "/post/[post_id]", params: { post_id: String(post.id), address } });
    } catch (error) {
      console.log("Can't open the thread of the notification", error);
    }
  };

  // State, again when the account, the network or the OS settings (when coming back to the app) change.
  useEffect(() => {
    refresh();
  }, [account, guest, network.notification]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (appState) => {
      if (appState === "active") refresh();
    });
    return () => subscription.remove();
  }, []);

  // Register on sign-in if turned on, unregister when signing out (log out, network switch).
  const lastAddress = useRef<string | undefined>(undefined);
  useEffect(() => {
    const address = signedInAddress();
    if (address === lastAddress.current) return;
    lastAddress.current = address;
    offered.current = false;
    (async () => {
      if (!address) {
        await unregister();
        return;
      }
      if (pushState(await inputs()) !== "on") return;
      try {
        await register(current.current.network.notification, address);
      } catch (error) {
        console.log("Can't register the device", error);
      }
    })();
  }, [account, guest]);

  // A tap on a notification: open its thread now if signed in, else once the feed is shown.
  useEffect(() => {
    const onResponse = (response: Notifications.NotificationResponse) => {
      const thread = threadOfNotification(response.notification.request.content.data);
      if (!thread) return;
      if (current.current.account) openThread(thread);
      else pendingThread.current = thread;
    };

    // The tap which launched the app.
    const launch = Notifications.getLastNotificationResponse();
    if (launch) {
      Notifications.clearLastNotificationResponse();
      onResponse(launch);
    }

    const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
      Notifications.clearLastNotificationResponse();
      onResponse(response);
    });
    return () => subscription.remove();
  }, []);

  const turnOn = async () => {
    const address = signedInAddress();
    if (!address) return;

    let permission = await readPermission();
    if (permission.status !== "granted" && permission.canAskAgain) {
      const { status, canAskAgain } = await Notifications.requestPermissionsAsync();
      permission = { status, canAskAgain };
    }
    if (permission.status !== "granted") {
      save({ choice: "off" });
      await refresh();
      return;
    }

    save({ choice: "on" });
    try {
      await register(current.current.network.notification, address);
    } catch (error) {
      dispatch(reportFeedback("error", `Can't turn on notifications: ${describeError(error as Error)}`));
    }
    await refresh();
  };

  const turnOff = async () => {
    save({ choice: "off" });
    await unregister();
    await refresh();
  };

  const decline = () => {
    save({ choice: "off" });
    refresh();
  };

  const onFeedShown = async () => {
    const thread = pendingThread.current;
    if (thread) {
      pendingThread.current = undefined;
      await openThread(thread);
      return;
    }
    if (offered.current || !signedInAddress()) return;
    offered.current = true;
    if (shouldOfferPush(await inputs())) router.push("/push-notifications");
  };

  const value = { state, turnOn, turnOff, decline, openSettings: () => Linking.openSettings(), onFeedShown };

  return <NotificationContext.Provider value={value}>{children}</NotificationContext.Provider>;
};

function useNotificationContext() {
  const context = useContext(NotificationContext);
  if (!context) {
    throw new Error("useNotificationContext must be used within a NotificationProvider");
  }
  return context;
}

export { NotificationProvider, useNotificationContext };
