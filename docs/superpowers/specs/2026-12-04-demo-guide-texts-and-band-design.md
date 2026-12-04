# Demo guide: feature texts off the feed, and a DEMO band

Follow-up to `2026-12-03-demo-mode-design.md` and `2026-12-03-demo-guide-next-back-design.md` (PR gnoverse/dsocial#186).

## Why

A reviewer who tours the demo by tapping Next only reads "Go back to the feed to continue." four steps in a row: Next
shows each step's result on its own screen (the thread, kenji_m's profile, #gnoland, the profile), and the following
step's targets are all on the feed, so the bubble falls back to `OFF_SCREEN_BODY`. The tour then explains nothing.
And the DEMO badge, a 14 pt pill squeezed between the notch and the header, is hard to see.

## Goals

- Every step explains its feature, wherever the user is when it starts.
- Demo mode is obvious at a glance on every screen, and the mark keeps clear of the notch / Dynamic Island.

Non-goals: changing what Next does or where it goes; changing the steps' order or their on-target texts.
Anti-goal: Next going back to the feed before the next step, which would hide the result it has just shown.

## Approaches

Guide texts: one sensible way (the user did not object): when none of a step's targets is on screen, the bubble keeps
the step's title and shows the step's own feature sentence, then a hint. Rejected: Next also going back to the feed
(hides the result); a single generic sentence (the repetition stays).

Badge (user picked A):
- **A, picked:** a full-width amber band about 20 pt high, right under the top safe area, on every screen; content moves
  down by its height in demo mode.
- B: a bigger pill next to each header's title; nothing moves, but the search header and the sheets each need their own.

## Design

### Off-screen texts

- `GuideStep` gets `about: string`, a one-line description of the feature, for every step with targets.
- `pickAnchor`, when no target is on screen, returns `{ body: \`${step.about} ${OFF_SCREEN_HINT}\` }`;
  `OFF_SCREEN_HINT = "Tap Next to see it, or go back to the feed to try it yourself."` (Next shows the result on its own screen)
  `OFF_SCREEN_BODY` goes. The title stays the step's (it already does).
- Texts:
  - gnod: "A gnod is dSocial's like. In the real app, your wallet signs it."
  - reply: "Reply to a post to start a conversation under it."
  - post: "Share your own posts, with hashtags like #gnoland."
  - replied: "When someone replies to your post, dSocial lets you know."
  - follow: "Follow people to bring their posts into your feed."
  - hashtag: "A hashtag gathers every post that uses it."
  - profile: "Your profile shows your posts and who follows you."
  - (feed has no targets; end points at the band, always on screen.)
- The "Scroll up / down to find it." suffixes are unchanged (they apply to a target that is laid out).
- Tests in `guide.test.ts` follow: off screen gives the step's `about` and the hint; every step with targets has an `about`.

### The DEMO band

- `DemoBadge` becomes a band: amber (`DEMO_AMBER`), full width, about 20 pt, its top at the real top inset, text
  "DEMO · tap to leave" centred, dark text as today. A tap still asks to leave (`confirmLeave`). It stays the
  `demo.badge` guide target; the end step's text becomes "Explore freely. To leave the demo, tap the DEMO band, or go
  to Profile › Demo mode."
- Content moves down: in demo mode, the root layout provides safe-area insets with `top + BAND` to everything under it
  (a `SafeAreaInsetsContext.Provider` over the navigator). Every screen's header, the guide bubble, the banner and
  the snackbar then keep clear of the band without each changing. The band itself reads the real insets.
- Same place on iOS and Android (under the inset, where Android's status bar does not take the touches).
- iOS modal sheets (post, repost, push-notifications) start under the status bar, where the band would cover their
  grabber and Cancel row: the band is not drawn while one of these routes is shown. The wallet sheet keeps its own
  DEMO pill.

## Left to the builder

- Whether the inset override reaches iOS modal screens (if native-stack gives them their own provider, nothing to do:
  the band is hidden there anyway) and Android ones (they must move down).
- The band's exact height and type size, as long as it reads at a glance and keeps a 44 pt-tall touch area (hitSlop).
- Verify on an iPhone with a Dynamic Island, an iPhone SE, and Android.
