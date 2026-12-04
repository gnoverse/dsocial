// The focused screen the demo guide's Next can act on (set by the screen while it is focused), so that Next goes one
// screen at a time: it opens the step's screen, then does the step's action there. In memory only. Imports nothing,
// for Node's test runner.

export type GuideScreen =
  /** The post composer, and what it holds. */
  | { kind: "composer"; text: string }
  /** An opened post (a thread or a reply), what its reply field holds, and how to empty it once Next sent it. */
  | {
      kind: "post";
      post: { user_posts_addr: string; thread_id: string | number; id: string | number };
      text: string;
      sent?: () => void;
    }
  /** An account's profile. */
  | { kind: "account"; name: string };

let current: GuideScreen | undefined;

export const guideScreen = {
  get: (): GuideScreen | undefined => current,
  set: (s: GuideScreen) => {
    current = s;
  },
  /** `s` lost focus: forgets it, unless another screen took focus first. */
  leave: (s: GuideScreen) => {
    if (current === s) current = undefined;
  },
};
