// The pure decisions about push notifications. See docs/superpowers/specs/2026-12-01-push-notifications-design.md.

/** The user's answer, kept on the device: undefined until asked. */
export type PushChoice = "on" | "off" | undefined;

/** The OS permission, as expo-notifications reports it. */
export type PushPermission = {
  status: "granted" | "denied" | "undetermined";
  canAskAgain: boolean;
};

export type PushInputs = {
  /** False on a simulator or an emulator, which can't get a push token. */
  isDevice: boolean;
  /** The active network has a notification service. */
  hasService: boolean;
  guest: boolean;
  choice: PushChoice;
  permission: PushPermission;
};

/**
 * - unavailable: no notification service on this network, or a guest;
 * - simulator: no push on a simulator;
 * - blocked: the OS permission is denied and can't be asked again (only the OS settings can change it);
 * - on: the user turned them on and the permission is granted;
 * - off: otherwise, and turning them on is possible.
 */
export type PushState = "simulator" | "unavailable" | "blocked" | "on" | "off";

export const pushState = ({ isDevice, hasService, guest, choice, permission }: PushInputs): PushState => {
  if (!hasService || guest) return "unavailable";
  if (!isDevice) return "simulator";
  if (permission.status === "denied" && !permission.canAskAgain) return "blocked";
  if (choice === "on" && permission.status === "granted") return "on";
  return "off";
};

/**
 * Whether the OS permission can change pushState or shouldOfferPush: when not, don't read it. Reading it blocks the
 * queue that every Expo module's async functions share (gnonative's included) until iOS answers, which can take tens
 * of seconds on a freshly booted simulator — and the sign-in waits behind it.
 */
export const permissionMatters = ({ isDevice, hasService, guest }: Omit<PushInputs, "permission">): boolean =>
  isDevice && hasService && !guest;

/** Whether to show the opt-in screen after signing in: never asked, and the OS permission is undecided. */
export const shouldOfferPush = (inputs: PushInputs): boolean =>
  pushState(inputs) === "off" && inputs.choice === undefined && inputs.permission.status === "undetermined";

/**
 * The thread which a reply notification is about, from its data (see the notification service's
 * sendPushNotification), or undefined if the data isn't one.
 */
export const threadOfNotification = (
  data: Record<string, unknown> | undefined
): { address: string; threadId: number } | undefined => {
  const address = data?.UserPostAddr;
  const threadId = Number(data?.ThreadID);
  // The address goes into a realm query: accept only a bech32 address.
  if (typeof address !== "string" || !/^g1[02-9ac-hj-np-z]{38}$/.test(address)) return undefined;
  if (!Number.isInteger(threadId) || threadId <= 0) return undefined;
  return { address, threadId };
};
