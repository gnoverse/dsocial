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
  | { kind: "reply"; address: string; threadId: number; replyId: number }
  | { kind: "account"; name: string }
  | { kind: "hashtag"; tag: string }
  | { kind: "profile" }
  | { kind: "composer"; text: string };

export const NEXT_REPLY = "Hello! 👋";
export const NEXT_POST = "Hello dSocial! #gnoland";
const FOLLOWED = "kenji_m";
const HASHTAG = "gnoland";

/**
 * The call and the screen of a step's Next. Never undoes: a gnod or a follow already there is not done again.
 * Next goes one screen at a time, as the user would: `stay` when it only opened the step's screen (the guide stays).
 * `screen.composer`: the post composer's text, when it is open.
 * At steps 4 and 5, first brings maya_lin's scripted reply (world.hurryWelcomeReply), if the user was too quick for it.
 */
export function nextAction(
  step: GuideStep,
  world: World,
  screen: { composer?: string } = {}
): { call?: WorldCall; show: GuideShow; stay?: true } {
  const call = (fnc: string, args: [string, string][]): WorldCall => ({ packagePath: world.realm, fnc, args });
  const onPost = (key: string): [string, string][] => {
    const ref = world.seedPost(key)!;
    return [
      ["userPostsAddr", ref.userPostAddr],
      ["threadid", String(ref.postID)],
      ["postid", String(ref.postID)],
    ];
  };

  if (step.id === "replied" || step.id === "reply") world.hurryWelcomeReply();

  switch (step.id) {
    case "gnod": {
      const ref = world.seedPost(GUIDE_POSTS.gnod)!;
      const show: GuideShow = { kind: "feed" };
      return world.gnodded(ref, world.me) ? { show } : { call: call("AddReaction", [...onPost(GUIDE_POSTS.gnod), ["reaction", "0"]]), show };
    }
    case "reply": {
      // Answers maya_lin's reply under the user's first post, where the previous step's Next left them, and opens it:
      // the answer shows under hers. The guide's thread if the user has no post.
      const first = world.firstThreadId();
      const welcome = world.welcomeReplyId();
      const reply = (address: string, threadId: number, postId: number) =>
        call("PostReply", [
          ["userPostsAddr", address],
          ["threadid", String(threadId)],
          ["postid", String(postId)],
          ["body", NEXT_REPLY],
        ]);
      if (first === undefined || welcome === undefined) {
        const guide = world.seedPost(GUIDE_POSTS.thread)!;
        return {
          call: reply(guide.userPostAddr, guide.postID, guide.postID),
          show: { kind: "thread", address: guide.userPostAddr, postId: guide.postID },
        };
      }
      return { call: reply(world.me, first, welcome), show: { kind: "reply", address: world.me, threadId: first, replyId: welcome } };
    }
    case "post": {
      // Opens the composer with a post to send; there, sends what it holds (the user may have changed it).
      if (screen.composer === undefined) return { show: { kind: "composer", text: NEXT_POST }, stay: true };
      return { call: call("PostMessage", [["body", screen.composer.trim() || NEXT_POST]]), show: { kind: "feed" } };
    }
    case "replied": {
      const first = world.firstThreadId();
      return { show: first === undefined ? { kind: "feed" } : { kind: "thread", address: world.me, postId: first } };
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
