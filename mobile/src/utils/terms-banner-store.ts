import { useSyncExternalStore } from "react";
import { jsonStore } from "./json-store";

/** The hash of the terms whose banner the user dismissed. A new hash (SetTerms) brings the banner back. */
type Stored = { dismissedHash?: string };

const store = jsonStore<Stored>("dsocial-terms-banner.json");

let dismissed: string | undefined;
let loaded = false;
const listeners = new Set<() => void>();

export const getDismissedTermsHash = (): string | undefined => {
  if (!loaded) {
    dismissed = store.read().dismissedHash;
    loaded = true;
  }
  return dismissed;
};

export const dismissTermsBanner = (hash: string): void => {
  dismissed = hash;
  loaded = true;
  store.write({ dismissedHash: hash });
  listeners.forEach((listener) => listener());
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const useDismissedTermsHash = (): string | undefined => useSyncExternalStore(subscribe, getDismissedTermsHash);
