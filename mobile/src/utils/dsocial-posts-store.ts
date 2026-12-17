import { useSyncExternalStore } from "react";
import { jsonStore } from "./json-store";
import { createDsocialPostsSwitch } from "./dsocial-posts";
import { demoStore } from "@gno/demo/use-demo";

/** The "Posts from dSocial" switch (see dsocial-posts.ts): per device, and apart in demo mode. */
const store = jsonStore<{ show?: boolean }>("dsocial-posts.json");
const sw = createDsocialPostsSwitch({
  read: store.read,
  write: store.write,
  session: () => demoStore.get().world,
});

const listeners = new Set<() => void>();

export const getShowDsocialPosts = (): boolean => sw.get();

export const setShowDsocialPosts = (value: boolean): void => {
  sw.set(value);
  listeners.forEach((listener) => listener());
};

// Entering or leaving demo mode changes the value too.
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  const unsubscribeDemo = demoStore.subscribe(listener);
  return () => {
    listeners.delete(listener);
    unsubscribeDemo();
  };
};

export const useShowDsocialPosts = (): boolean => useSyncExternalStore(subscribe, getShowDsocialPosts);
