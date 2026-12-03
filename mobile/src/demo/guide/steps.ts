// The guide's steps, in order: what each says, what it points at (the first of its targets on screen) and the action
// that moves it on by itself. Next does that action and moves on too (guide/autopilot.ts). See the spec §5 and
// 2026-12-03-demo-guide-next-back-design.md. Imports nothing, for Node's test runner.

export type GuideEvent =
  "post.gnoded" | "thread.replied" | "post.posted" | "reply.opened" | "account.followed" | "hashtag.opened";

export type GuideStepId = "feed" | "gnod" | "reply" | "post" | "replied" | "follow" | "hashtag" | "profile" | "end";

export interface GuideStep {
  id: GuideStepId;
  title: string;
  body: string;
  /** GuideTarget ids, most specific first: the bubble points at the first one on screen. None: a centred bubble. */
  targets: string[];
  /** The body when the bubble points at one of these targets instead of the step's. */
  targetBodies?: Record<string, string>;
  /** The action that ends the step. */
  waitFor?: GuideEvent;
}

/** The body when none of the step's targets is on screen. */
export const OFF_SCREEN_BODY = "Go back to the feed to continue.";

export const STEPS: GuideStep[] = [
  {
    id: "feed",
    title: "Your feed",
    body: "Posts from the people you follow, and yours. Everything here is invented: you're in demo mode.",
    targets: [],
  },
  {
    id: "gnod",
    title: "Gnod a post",
    body: "A gnod is dSocial's like. Gnod this post: in the real app, your wallet signs it.",
    targets: ["feed.gnod"],
    waitFor: "post.gnoded",
  },
  {
    id: "reply",
    title: "Reply",
    body: "Open this thread and reply to it.",
    targets: ["thread.composer", "feed.thread"],
    waitFor: "thread.replied",
  },
  {
    id: "post",
    title: "Write a post",
    body: "Tap + and write something. Add a hashtag, like #gnoland.",
    targets: ["post.input", "feed.newPost"],
    targetBodies: { "post.input": "Write something with a hashtag, like #gnoland, then tap Post." },
    waitFor: "post.posted",
  },
  {
    id: "replied",
    title: "Someone replied",
    body: "maya_lin replied to your post. Tap to read it.",
    targets: ["demo.banner", "feed.myReplies"],
    waitFor: "reply.opened",
  },
  {
    id: "follow",
    title: "Follow someone",
    body: "Search for kenji_m, open the profile and follow. Their posts join your feed.",
    targets: ["account.follow", "search.kenji", "search.input", "feed.search"],
    targetBodies: { "search.input": "Type kenji to find kenji_m." },
    waitFor: "account.followed",
  },
  {
    id: "hashtag",
    title: "Hashtags",
    body: "Tap #gnoland to see every post with it.",
    targets: ["feed.hashtagPost"],
    waitFor: "hashtag.opened",
  },
  {
    id: "profile",
    title: "Your profile",
    body: "Your posts and who follows you. Tap your avatar to change it.",
    targets: ["profile.counts", "feed.profile"],
  },
  {
    id: "end",
    title: "That's the tour",
    body: "Explore freely. To leave the demo, tap DEMO, or go to Profile › Demo mode.",
    targets: ["demo.badge"],
  },
];

/** The guide event a signed call is. */
export const eventOfCall = (fnc: string): GuideEvent | undefined =>
  (
    ({ AddReaction: "post.gnoded", PostReply: "thread.replied", PostMessage: "post.posted", Follow: "account.followed" }) as const
  )[fnc as "AddReaction"];
