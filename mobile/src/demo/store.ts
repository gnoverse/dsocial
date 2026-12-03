// Demo mode's switch: on or off, which world (the epoch), where the guide is, and the demo's in-memory push choice
// and banner. In memory only: an app killed during the demo starts again in normal mode. Imports nothing from React
// Native, for Node's test runner; the app's instance is in use-demo.ts.
import type { User } from "../../types.ts";
import type { World } from "./world.ts";
import type { DemoPushChoice } from "./push.ts";
import { STEPS, type GuideEvent } from "./guide/steps.ts";

/** Who the user was before the demo, to restore when it's left. */
export type Previous = { account: User; guest: boolean } | undefined;

export type Banner = { from: string; body: string; thread: { address: string; threadId: number } };

export interface DemoState {
  on: boolean;
  /** Bumped by every switch and restart: a new world, a remounted tree. */
  epoch: number;
  /** The guide's step; null when it is over, closed or off. */
  guideStep: number | null;
  world?: World;
  previous: Previous;
  pushChoice: DemoPushChoice;
  banner?: Banner;
  /** The user posted in this demo. */
  postedOnce: boolean;
}

export type DemoStore = ReturnType<typeof createDemoStore>;

export function createDemoStore(makeWorld: () => World) {
  let state: DemoState = { on: false, epoch: 0, guideStep: null, previous: undefined, pushChoice: undefined, postedOnce: false };
  const listeners = new Set<() => void>();
  let unsubscribeWorld: (() => void) | undefined;
  /** The scripted reply, while the notification opt-in is still open. */
  let waitingBanner: Banner | undefined;

  const set = (changes: Partial<DemoState>) => {
    state = { ...state, ...changes };
    listeners.forEach((f) => f());
  };

  const freshWorld = (): Partial<DemoState> => {
    waitingBanner = undefined;
    state.world?.dispose();
    unsubscribeWorld?.();
    const world = makeWorld();
    unsubscribeWorld = world.subscribe((e) => {
      if (e.kind === "firstPost" && state.world === world) set({ postedOnce: true });
    });
    return { world, guideStep: 0, pushChoice: undefined, banner: undefined, postedOnce: false, epoch: state.epoch + 1 };
  };

  /** The demo's notifications on or off. Answering the opt-in shows the reply that waited for it, or drops it. */
  const setPushChoice = (pushChoice: DemoPushChoice) => {
    const banner = pushChoice === "on" ? waitingBanner : undefined;
    if (pushChoice !== undefined) waitingBanner = undefined;
    set(banner ? { pushChoice, banner } : { pushChoice });
  };

  const next = () => {
    if (state.guideStep === null) return;
    set({ guideStep: state.guideStep + 1 < STEPS.length ? state.guideStep + 1 : null });
  };

  return {
    get: (): DemoState => state,
    subscribe(f: () => void): () => void {
      listeners.add(f);
      return () => listeners.delete(f);
    },

    enter(previous: Previous) {
      set({ ...freshWorld(), on: true, previous });
    },

    leave() {
      if (!state.on) return;
      waitingBanner = undefined;
      state.world?.dispose();
      unsubscribeWorld?.();
      unsubscribeWorld = undefined;
      set({
        on: false,
        epoch: state.epoch + 1,
        guideStep: null,
        world: undefined,
        pushChoice: undefined,
        banner: undefined,
        postedOnce: false,
      });
    },

    /** Who the user was before the demo, once, after leaving it. */
    takePrevious(): Previous {
      if (state.on) return undefined;
      const previous = state.previous;
      state = { ...state, previous: undefined };
      return previous;
    },

    /** A fresh world and the guide from the start. */
    restart() {
      if (state.on) set(freshWorld());
    },

    next,

    closeGuide() {
      set({ guideStep: null });
    },

    /** Moves the guide on when its step waits for `e`. A no-op outside demo. */
    emit(e: GuideEvent) {
      if (state.on && state.guideStep !== null && STEPS[state.guideStep].waitFor === e) next();
    },

    setPushChoice,
    /** The scripted reply came: a banner if notifications are on; if the user hasn't answered yet, once they do. */
    replied(banner: Banner) {
      if (state.pushChoice === "on") set({ banner });
      else if (state.pushChoice === undefined) waitingBanner = banner;
    },
    /** The opt-in closed (swiped down too): no answer is Not now. */
    offerClosed() {
      if (state.pushChoice === undefined) setPushChoice("off");
    },
    showBanner(banner: Banner) {
      set({ banner });
    },
    hideBanner() {
      set({ banner: undefined });
    },
  };
}
