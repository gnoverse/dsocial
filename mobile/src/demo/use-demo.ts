import { useSyncExternalStore } from "react";
import { getActiveNetwork } from "@gno/utils/network-store";
import { createDemoStore, type DemoState } from "./store";
import { createWorld, timeoutScheduler } from "./world";

/** The app's demo store. Each demo gets a new world on the active network's realm path. */
export const demoStore = createDemoStore(() =>
  createWorld({ now: () => new Date(), scheduler: timeoutScheduler(), realm: getActiveNetwork().realm })
);

export const useDemo = <T>(select: (s: DemoState) => T): T =>
  useSyncExternalStore(demoStore.subscribe, () => select(demoStore.get()));

/** For code outside React. */
export const isDemo = (): boolean => demoStore.get().on;
