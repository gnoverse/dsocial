// What the guide's Next does at each step: the call it applies to the demo's world (none when there is nothing to do
// or it is done already) and the screen that shows the result. See the spec, 2026-12-03-demo-guide-next-back-design.md.
// Imports nothing from React Native, for Node's test runner.
import type { World, WorldCall } from "../world.ts";
import { GUIDE_POSTS } from "../seed.ts";
import type { GuideStep } from "./steps.ts";
import type { GuideScreen } from "./screen.ts";
import { isWelcomeReply } from "./targets.ts";

export type GuideShow =
  | { kind: "stay" }
  | { kind: "feed" }
  | { kind: "thread"; address: string; postId: number }
  | { kind: "reply"; address: string; threadId: number; replyId: number; text: string }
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
 * `screen`: the focused screen Next can act on (see screen.ts).
 * At steps 4 and 5, first brings maya_lin's scripted reply (world.hurryWelcomeReply), if the user was too quick for it.
 */
export function nextAction(
  step: GuideStep,
  world: World,
  screen?: GuideScreen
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
      // Opens maya_lin's reply under the user's first post with an answer to send; there, sends what the field holds:
      // the answer shows under her reply. The guide's thread if the user has no post.
      const first = world.firstThreadId();
      const welcome = world.welcomeReplyId();
      const reply = (address: string, threadId: number, postId: number, body: string) =>
        call("PostReply", [
          ["userPostsAddr", address],
          ["threadid", String(threadId)],
          ["postid", String(postId)],
          ["body", body],
        ]);
      if (first === undefined || welcome === undefined) {
        const guide = world.seedPost(GUIDE_POSTS.thread)!;
        return {
          call: reply(guide.userPostAddr, guide.postID, guide.postID, NEXT_REPLY),
          show: { kind: "thread", address: guide.userPostAddr, postId: guide.postID },
        };
      }
      if (screen?.kind === "post" && isWelcomeReply(screen.post, world))
        return { call: reply(world.me, first, welcome, screen.text.trim() || NEXT_REPLY), show: { kind: "stay" } };
      return { show: { kind: "reply", address: world.me, threadId: first, replyId: welcome, text: NEXT_REPLY }, stay: true };
    }
    case "post": {
      // Opens the composer with a post to send; there, sends what it holds (the user may have changed it).
      if (screen?.kind !== "composer") return { show: { kind: "composer", text: NEXT_POST }, stay: true };
      return { call: call("PostMessage", [["body", screen.text.trim() || NEXT_POST]]), show: { kind: "feed" } };
    }
    case "replied": {
      const first = world.firstThreadId();
      return { show: first === undefined ? { kind: "feed" } : { kind: "thread", address: world.me, postId: first } };
    }
    case "follow": {
      // Opens kenji_m's profile; there, follows.
      const address = world.userByName(FOLLOWED)!.address;
      const there = screen?.kind === "account" && screen.name === FOLLOWED;
      if (world.follows(world.me, address)) return { show: there ? { kind: "stay" } : { kind: "account", name: FOLLOWED } };
      if (!there) return { show: { kind: "account", name: FOLLOWED }, stay: true };
      return { call: call("Follow", [["followedAddr", address]]), show: { kind: "stay" } };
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
