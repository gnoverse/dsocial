import Constants from "expo-constants";
import { Platform } from "react-native";
import { offeredNetworks } from "./offered-networks.ts";

/**
 * A network is one unit: an RPC endpoint, the chain ID it serves, the path of the dSocial realm on
 * that chain and the dSocial indexer which follows it. Pairing an endpoint with another chain's ID
 * would make the wallet sign for one chain while we broadcast to a second one.
 */
export type Network = {
  /** Stable key, and what gets persisted. */
  id: string;
  label: string;
  /** May be scheme-less (`host:port`), in which case http:// is assumed. */
  rpc: string;
  chainId: string;
  /** The dSocial realm, which is deployed under a namespace that its deployer owns on each chain. */
  realm: string;
  /** The dSocial indexer (not a tx-indexer), or "" if there is none for this network. */
  indexer: string;
  /** The dSocial notification service, or "" if there is none for this network. */
  notification: string;
  /** The gnoweb base URL (no trailing slash) which shows the realm's pages, or "" if there is none. */
  gnoweb: string;
};

/** A preset without chainId serves a chain which changes over time. Its ID is read from the node. */
export type NetworkPreset = Omit<Network, "chainId"> & { chainId?: string };

// Loopback is relative to the device: the Android emulator reaches its host at 10.0.2.2.
const LOCAL_HOST = Platform.OS === "android" ? "10.0.2.2" : "127.0.0.1";

/**
 * The dSocial realm path, the same on every network (onyx-1, the Berty server, a local gnodev: see
 * realm/gnomod.toml), and the default for a custom network.
 */
export const DEFAULT_REALM = "gno.land/r/nym-berty000/social";

export const BERTY_NETWORK: Network = {
  id: "berty",
  label: "Berty",
  rpc: "https://api.gno.berty.io",
  chainId: "dev",
  realm: DEFAULT_REALM,
  indexer: "https://indexer.gno.berty.io",
  notification: "https://notification.gno.berty.io",
  gnoweb: "",
};

// In the order of the Network screen, where Custom comes last.
const ALL_PRESETS: readonly NetworkPreset[] = [
  // Onyx, chain onyx-1. Its services run on the Berty server.
  {
    id: "onyx",
    label: "Onyx testnet",
    rpc: "https://rpc.onyx.testnets.gno.land",
    chainId: "onyx-1",
    realm: DEFAULT_REALM,
    indexer: "https://indexer-onyx.gno.berty.io",
    notification: "https://notification-onyx.gno.berty.io",
    gnoweb: "https://onyx.testnets.gno.land",
  },
  BERTY_NETWORK,
  {
    id: "local",
    label: "Local gnodev",
    rpc: `${LOCAL_HOST}:26657`,
    chainId: "dev",
    realm: DEFAULT_REALM,
    indexer: "",
    notification: "",
    gnoweb: `http://${LOCAL_HOST}:8888`,
  },
];

/** Release builds (app.config.js: MY_ENVIRONMENT=production) offer onyx-1 only. */
export const OFFERED_NETWORKS = offeredNetworks(ALL_PRESETS, Constants.expoConfig?.extra?.releaseNetworks === true);

export const NETWORK_PRESETS: readonly NetworkPreset[] = OFFERED_NETWORKS.presets;

export const DEFAULT_NETWORK: Network = {
  ...(ALL_PRESETS.find((preset) => preset.id === OFFERED_NETWORKS.defaultId) as Network),
};

/** Marks the user-entered network, which is restored verbatim instead of from a preset. */
export const CUSTOM_NETWORK_ID = "custom";

export const findPreset = (id: string) => NETWORK_PRESETS.find((preset) => preset.id === id);
