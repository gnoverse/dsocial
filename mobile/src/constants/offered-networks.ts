// Pure: no React Native or Expo import, so that its test runs under Node.

/** The id of the user-entered network. */
const CUSTOM_ID = "custom";

export type OfferedNetworks<P> = {
  presets: P[];
  /** Whether the user may enter a custom network. */
  custom: boolean;
  defaultId: string;
};

/** A release build offers onyx-1 only. Any other build offers every preset and a custom network. */
export const offeredNetworks = <P extends { id: string }>(presets: readonly P[], release: boolean): OfferedNetworks<P> =>
  release
    ? { presets: presets.filter((preset) => preset.id === "onyx"), custom: false, defaultId: "onyx" }
    : { presets: [...presets], custom: true, defaultId: "berty" };

/** The network to use for a stored id: the id if it is offered, the default otherwise. */
export const resolveActiveId = (storedId: string | undefined, offered: OfferedNetworks<{ id: string }>): string => {
  if (storedId === CUSTOM_ID && offered.custom) return storedId;
  if (storedId !== undefined && offered.presets.some((preset) => preset.id === storedId)) return storedId;
  return offered.defaultId;
};
