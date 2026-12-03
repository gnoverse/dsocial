import { Fragment, useEffect, useRef } from "react";
import { router } from "expo-router";
import { clearUserCache } from "@gno/hooks/use-user-cache";
import { useDemo } from "./use-demo";
import { walletRequests } from "./wallet";

/**
 * Remounts everything under it when demo mode is entered, restarted or left (each bumps the epoch): no screen state,
 * redux store or cache crosses from one world to the other. Then shows the root screen, which goes on to the feed when
 * there is an account.
 */
export function DemoProvider({ children }: { children: React.ReactNode }) {
  const epoch = useDemo((s) => s.epoch);
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    clearUserCache();
    walletRequests.clear();
    // The remount already reset the navigation to the root stack's first screen.
    router.replace("/");
  }, [epoch]);

  return <Fragment key={epoch}>{children}</Fragment>;
}

/** Calls f each time the demo world changes (a scripted reaction too). A no-op outside demo mode. */
export function useWorldChanged(f: () => void) {
  const world = useDemo((s) => s.world);
  const latest = useRef(f);
  latest.current = f;
  useEffect(() => {
    if (!world) return;
    return world.subscribe((e) => {
      if (e.kind === "changed") latest.current();
    });
  }, [world]);
}
