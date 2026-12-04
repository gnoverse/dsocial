// The guide's steps, in order: what each says, what it points at (the first of its targets on screen) and the action
// that moves it on by itself. Next does that action and moves on too (guide/autopilot.ts). See the spec §5 and
// 2026-12-03-demo-guide-next-back-design.md. Imports nothing, for Node's test runner.

export type GuideEvent =
  "post.gnoded" | "thread.replied" | "post.posted" | "reply.opened" | "account.followed" | "hashtag.opened";

export type GuideStepId = "feed" | "gnod" | "post" | "replied" | "reply" | "hashtag" | "follow" | "profile" | "end";

export interface GuideStep {
  id: GuideStepId;
  title: string;
  body: string;
  /** GuideTarget ids, most specific first: the bubble points at the first one on screen. None: a centred bubble. */
  targets: string[];
  /** The body when the bubble points at one of these targets instead of the step's. */
  targetBodies?: Record<string, string>;
  /** The feature in a sentence, said when none of the targets is on screen (then OFF_SCREEN_HINT follows). */
  about?: string;
  /** The action that ends the step. */
  waitFor?: GuideEvent;
}

/** After `about`, when none of the step's targets is on screen: Next shows the step wherever the user is. */
export const OFF_SCREEN_HINT = "Tap Next to see it.";

// In the order Next walks them: each step's first targets are on the screen the previous Next leaves the user on.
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
    about: "A gnod is dSocial's like. In the real app, your wallet signs it.",
    targets: ["feed.gnod"],
    waitFor: "post.gnoded",
  },
  {
    id: "post",
    title: "Write a post",
    body: "Tap + and write something. Add a hashtag, like #gnoland.",
    about: "Share your own posts, with hashtags like #gnoland.",
    targets: ["post.input", "feed.newPost"],
    targetBodies: { "post.input": "Write something with a hashtag, like #gnoland, then tap Post." },
    waitFor: "post.posted",
  },
  {
    id: "replied",
    title: "Someone replied",
    body: "maya_lin replied to your post. Tap to read it.",
    about: "When someone replies to your post, dSocial lets you know.",
    targets: ["demo.banner", "feed.myReplies"],
    waitFor: "reply.opened",
  },
  {
    id: "reply",
    title: "Reply",
    body: "Answer maya_lin in the field below.",
    about: "Reply to a post to start a conversation under it.",
    targets: ["thread.composer", "thread.welcome", "thread.reply", "feed.myReplies"],
    targetBodies: {
      "thread.welcome": "Tap maya_lin's reply to answer her.",
      "thread.reply": "Write your reply in the field below.",
      "feed.myReplies": "Open your post and reply to maya_lin.",
    },
    waitFor: "thread.replied",
  },
  {
    id: "hashtag",
    title: "Hashtags",
    body: "Tap #gnoland to see every post with it.",
    about: "A hashtag gathers every post that uses it.",
    targets: ["thread.hashtag", "feed.hashtagPost"],
    targetBodies: { "thread.hashtag": "Tap a hashtag in this post to see every post with it." },
    waitFor: "hashtag.opened",
  },
  {
    id: "follow",
    title: "Follow someone",
    body: "Search for kenji_m, open the profile and follow. Their posts join your feed.",
    about: "Follow people to bring their posts into your feed.",
    targets: ["account.follow", "post.kenji", "search.kenji", "search.input", "feed.search"],
    targetBodies: {
      "account.follow": "Tap Follow: kenji_m's posts join your feed.",
      "post.kenji": "Tap kenji_m to open the profile, then follow. Their posts join your feed.",
      "search.input": "Type kenji to find kenji_m.",
    },
    waitFor: "account.followed",
  },
  {
    id: "profile",
    title: "Your profile",
    body: "Your posts and who follows you. Tap your avatar to change it.",
    about: "Your profile shows your posts and who follows you.",
    targets: ["profile.counts", "feed.profile"],
    targetBodies: { "feed.profile": "Tap your avatar to open your profile." },
  },
  {
    id: "end",
    title: "That's the tour",
    body: "Explore freely. To leave the demo, tap the DEMO band, or go to Profile › Demo mode.",
    about: "To leave the demo, tap the DEMO band, or go to Profile › Demo mode.",
    targets: ["demo.badge"],
  },
];

/** The guide event a signed call is. */
export const eventOfCall = (fnc: string): GuideEvent | undefined =>
  (
    ({ AddReaction: "post.gnoded", PostReply: "thread.replied", PostMessage: "post.posted", Follow: "account.followed" }) as const
  )[fnc as "AddReaction"];
