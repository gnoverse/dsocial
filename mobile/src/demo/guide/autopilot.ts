// What the guide's Next does at each step: the call it applies to the demo's world (none when there is nothing to do
// or it is done already) and the screen that shows the result. See the spec, 2026-12-03-demo-guide-next-back-design.md.
// Imports nothing from React Native, for Node's test runner.
import type { World, WorldCall } from "../world.ts";
import { GUIDE_POSTS } from "../seed.ts";
import type { GuideStep } from "./steps.ts";

export type GuideShow =
  | { kind: "stay" }
  | { kind: "feed" }
  | { kind: "thread"; address: string; postId: number }
  | { kind: "account"; name: string }
  | { kind: "hashtag"; tag: string }
  | { kind: "profile" };

export const NEXT_REPLY = "Hello! 👋";
export const NEXT_POST = "Hello dSocial! #gnoland";
const FOLLOWED = "kenji_m";
const HASHTAG = "gnoland";

/**
 * The call and the screen of a step's Next. Never undoes: a gnod or a follow already there is not done again.
 * `welcome`: first bring maya_lin's scripted reply (world.hurryWelcomeReply), which the user tapped Next too soon to see.
 */
export function nextAction(step: GuideStep, world: World): { welcome?: true; call?: WorldCall; show: GuideShow } {
  const call = (fnc: string, args: [string, string][]): WorldCall => ({ packagePath: world.realm, fnc, args });
  const onPost = (key: string): [string, string][] => {
    const ref = world.seedPost(key)!;
    return [
      ["userPostsAddr", ref.userPostAddr],
      ["threadid", String(ref.postID)],
      ["postid", String(ref.postID)],
    ];
  };

  // Steps 4 and 5 show maya_lin's reply, and step 5's reply must come after it.
  const welcome = world.firstThreadId() !== undefined && !world.firstThreadReplied() ? { welcome: true as const } : {};

  switch (step.id) {
    case "gnod": {
      const ref = world.seedPost(GUIDE_POSTS.gnod)!;
      const show: GuideShow = { kind: "feed" };
      return world.gnodded(ref, world.me) ? { show } : { call: call("AddReaction", [...onPost(GUIDE_POSTS.gnod), ["reaction", "0"]]), show };
    }
    case "reply": {
      // Under the user's first post, where the previous step's Next left them; the guide's thread if they have none.
      const first = world.firstThreadId();
      const guide = world.seedPost(GUIDE_POSTS.thread)!;
      const at = first === undefined ? { address: guide.userPostAddr, id: guide.postID } : { address: world.me, id: first };
      return {
        ...welcome,
        call: call("PostReply", [
          ["userPostsAddr", at.address],
          ["threadid", String(at.id)],
          ["postid", String(at.id)],
          ["body", NEXT_REPLY],
        ]),
        show: { kind: "thread", address: at.address, postId: at.id },
      };
    }
    case "post":
      return { call: call("PostMessage", [["body", NEXT_POST]]), show: { kind: "feed" } };
    case "replied": {
      const first = world.firstThreadId();
      return { ...welcome, show: first === undefined ? { kind: "feed" } : { kind: "thread", address: world.me, postId: first } };
    }
    case "follow": {
      const address = world.userByName(FOLLOWED)!.address;
      const show: GuideShow = { kind: "account", name: FOLLOWED };
      return world.follows(world.me, address) ? { show } : { call: call("Follow", [["followedAddr", address]]), show };
    }
    case "hashtag":
      return { show: { kind: "hashtag", tag: HASHTAG } };
    case "profile":
      return { show: { kind: "profile" } };
    case "end":
      return { show: { kind: "stay" } };
    case "feed":
      return { show: { kind: "feed" } };
  }
}
