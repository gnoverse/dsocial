# Demo guide: steps in the order Next walks them, and a DEMO band

Follow-up to `2026-12-03-demo-mode-design.md` and `2026-12-03-demo-guide-next-back-design.md` (PR gnoverse/dsocial#186).
Storyboard of the tour by Next: https://claude.ai/artifact/Vfd4ypYQZLEig2A4uX2m1w

## Why

A reviewer who tours the demo by tapping Next reads "Go back to the feed to continue." at four steps out of nine,
three in a row: Next shows each step's result on its own screen (a thread, kenji_m's profile, #gnoland), and the
following step's targets are all on the feed, so the bubble falls back to `OFF_SCREEN_BODY`. The tour then explains
nothing, and asks the user to go back to try things that, often, could be done right where they are. The user also
mistook the thread's reply field for "Write a post". And the DEMO badge, a 14 pt pill squeezed between the notch and
the header, is hard to see.

## Goals

- Each step can be done on the screen the previous Next opened: Next leads the user from one feature to the next.
- No bubble asks to go back to the feed.
- Demo mode is obvious at a glance on every screen, and the mark keeps clear of the notch / Dynamic Island.

Non-goals: Back's behaviour (previous step, from the feed, undoing nothing); the number of steps.
Anti-goal: Next going back to the feed before the next step, which would hide the result it has just shown.

## Approaches

Guide (user picked A):
- **A, picked:** reorder the steps so that the screen each Next opens holds the next step's target, and add the
  targets those screens need.
- B: keep the order, add targets on the screens Next opens: fixes Hashtags and Your profile only; Write a post (+ is
  on the feed alone) and Follow (nobody not yet followed on the user's own thread) still need the feed.
- Rejected earlier: keep the order and only replace "Go back to the feed" with a feature sentence: still sends the user
  back to try anything.

Badge (user picked A):
- **A, picked:** a full-width amber band about 20 pt high, right under the top safe area, on every screen; content moves
  down by its height in demo mode.
- B: a bigger pill next to each header's title; nothing moves, but the search header and the sheets each need their own.

## Design

### The steps

| # | Step | Where Next left the user | Target there | Next does, then shows |
|---|------|--------------------------|--------------|-----------------------|
| 1 | Your feed | feed | none (centred) | nothing; feed |
| 2 | Gnod a post | feed | `feed.gnod` (maya_lin's m1) | gnods m1; feed |
| 3 | Write a post | feed | `post.input`, `feed.newPost` | posts `NEXT_POST` ("Hello dSocial! #gnoland"); feed |
| 4 | Someone replied | feed | `demo.banner`, `feed.myReplies` | nothing; the user's first post |
| 5 | Reply | the user's first post | `thread.composer` | replies `NEXT_REPLY` to the user's first post; stays |
| 6 | Hashtags | the user's first post | `thread.hashtag`, then `feed.hashtagPost` | nothing; #gnoland |
| 7 | Follow someone | #gnoland | `account.follow`, `post.kenji`, then the search path | follows kenji_m; kenji_m's profile |
| 8 | Your profile | kenji_m's profile | `profile.counts`, `feed.profile` | nothing; profile |
| 9 | That's the tour | profile | `demo.badge` (the band) | ends |

- `GuideStepId` order and `STEPS` follow the table. Events are unchanged (`reply.opened` still fires when the user's first
  post is opened once maya_lin's scripted reply is in it; `thread.replied` on any reply; `hashtag.opened` on any hashtag
  screen).
- New targets:
  - `thread.hashtag`: in the opened post of the user's first thread, around its content, when it holds a hashtag. (A
    user who wrote their post without one falls back to `feed.hashtagPost`.)
  - `post.kenji`: kenji_m's name and avatar on his #gnoland post (k1), wherever the card is (the #gnoland screen, the
    feed). k1 is on #gnoland: `#gnoland #buildinpublic`.
- `nextAction` changes: `reply` replies to the user's first thread (address `world.me`, `world.firstThreadId()`) and
  shows it (already there: a no-op navigation is fine); falls back to the seed thread t1 if the user has no post yet.
  The others keep their call and their screen.
- Texts (title: body, then per-target bodies):
  - Write a post: "Tap + and write something. Add a hashtag, like #gnoland." / `post.input`: unchanged.
  - Someone replied: unchanged.
  - Reply: "Answer maya_lin in the field below." (the field says "Reply to demo_you…": the reply goes in the user's
    thread) / `feed.myReplies` (user on the feed): "Open your post and reply to maya_lin."
  - Hashtags: "Tap #gnoland to see every post with it." (both targets).
  - Follow someone: body unchanged (search path) / `account.follow`: "Tap Follow: kenji_m's posts join your feed." /
    `post.kenji`: "Tap kenji_m to open the profile, then follow. Their
    posts join your feed." / `search.input`: unchanged.
  - Your profile: unchanged / `feed.profile`: "Tap your avatar to open your profile." (the profile's own avatar
    changes it; the feed's opens the profile).
- Off screen (no target of the step on screen: the user wandered, or step 8 on kenji_m's profile): the bubble keeps the
  title and says the step's `about`, then "Tap Next to see it." `OFF_SCREEN_BODY` goes; nothing says go back.
  - gnod: "A gnod is dSocial's like. In the real app, your wallet signs it."
  - post: "Share your own posts, with hashtags like #gnoland."
  - replied: "When someone replies to your post, dSocial lets you know."
  - reply: "Reply to a post to start a conversation under it."
  - hashtag: "A hashtag gathers every post that uses it."
  - follow: "Follow people to bring their posts into your feed."
  - profile: "Your profile shows your posts and who follows you."
- The "Scroll up / down to find it." suffixes are unchanged.
- Tests follow: `guide.test.ts` (order, off-screen body, new targets in `guidePostTargets`), `autopilot.test.ts` (reply
  on the user's first thread, its fallback).

### The DEMO band

- `DemoBadge` becomes a band: amber (`DEMO_AMBER`), full width, about 20 pt, its top at the real top inset, text
  "DEMO · tap to leave" centred, dark text as today. A tap still asks to leave (`confirmLeave`). It stays the
  `demo.badge` guide target; the end step's text becomes "Explore freely. To leave the demo, tap the DEMO band, or go
  to Profile › Demo mode."
- Content moves down: in demo mode, the root layout provides safe-area insets with `top + BAND` to everything under it
  (a `SafeAreaInsetsContext.Provider` over the navigator). Every screen's header, the guide bubble, the banner and
  the snackbar (and the wallet sheet) then keep clear of the band without each changing. The band itself reads the real insets.
- Same place on iOS and Android (under the inset, where Android's status bar does not take the touches).
- iOS modal sheets (post, repost, push-notifications) start under the status bar, where the band would cover their
  grabber and Cancel row: the band is not drawn while one of these routes is shown. The wallet sheet keeps its own
  DEMO pill.

## Left to the builder

- Where exactly `thread.hashtag` wraps (the whole content label is fine: the frame shows the post, the text names
  #gnoland).

- Whether the inset override reaches iOS modal screens (if native-stack gives them their own provider, nothing to do:
  the band is hidden there anyway) and Android ones (they must move down).
- The band's exact height and type size, as long as it reads at a glance and keeps a 44 pt-tall touch area (hitSlop).
- Verify on an iPhone with a Dynamic Island, an iPhone SE, and Android.

## Addendum: step 5 answers maya_lin's reply

Found testing both flows: the thread's field always replies to the opened post, and a reply in a thread could not be
opened (`onPressPost` was a TODO). "Answer maya_lin in the field below." made the user reply to their own post, which
the X order (the post's author's replies first, d77efdc) rightly shows above maya_lin's reply. On X one answers a
reply from the reply itself. The user picked: open a reply, and have step 5 go through it. The reply order stays.

- App: a reply in a thread opens on its own screen, pushed above the thread (its replies; the field answers it). The
  opened post is one global (`setPostToReply`), so each post screen's route names its post (`postRoute`: id and
  thread owner) and the screen keeps its own when a reply above it takes the global (`isRoutePost`).
- Step 5 targets: `thread.composer` (the field, on maya_lin's opened reply: "Answer maya_lin in the field below."),
  `thread.welcome` (her reply's card in the user's thread: "Tap maya_lin's reply to answer her."), `thread.reply` (any
  other field: "Write your reply in the field below."), `feed.myReplies`.
- Next at steps 4 and 5 first brings maya_lin's reply if the user was quicker than its 5 s
  (`world.hurryWelcomeReply`). Next at step 5 answers her reply (`postid` = `world.welcomeReplyId()`) and opens it.
- maya_lin's reply becomes "Welcome to dSocial! 👋 Great to see you on #gnoland.": step 6's `thread.hashtag` is then on
  the screen step 5 leaves the user on (her opened reply), whichever way they did step 5.
- `openedPostTarget` finds a hashtag with the realm's rules (`HASHTAG_PATTERN`).

## Addendum: Next goes one screen at a time

The user found Next at "Write a post" posting at once, skipping the composer. Next now does what the user would, one
screen at a time: where the step needs a screen first, Next opens it and the guide stays on the step; there, Next does
the step's action with what the screen holds.

- Step 3: Next opens the composer with "Hello dSocial! #gnoland" in it; in the composer, Next posts what it holds (that
  text if emptied) and shows the feed. The feed's button is a pen: its bubble says "Tap this button to write a post."
- Step 5: Next opens maya_lin's reply with "Hello! 👋" in its field; on her reply, Next sends what the field holds, and
  the field empties.
- Step 7: Next opens kenji_m's profile; there, Next follows.
- The focused composer, opened post or profile tells Next what it is (`guide/screen.ts`, `useGuideScreen`).
- Found on the iPhone SE: with the keyboard up, the New post field leaves the bubble less room under it than above,
  and the bubble covered Cancel / Post. The bubble keeps off every screen's 44 pt top bar, and the DEMO band's room is
  not kept where the band is not drawn (iOS sheets).

## Addendum: a draggable bubble, no arrow

The user asked to move the bubble when it is in the way, and to drop its arrow. The bubble has a grabber at its top
and drags from anywhere on it (a tap stays a tap: Next, Back, Skip); it stays 8 pt inside the free area (under the band,
above the keyboard or the home indicator), draws over the target's frame, and goes back to its place at the next
step. No arrow: the blinking frame alone shows the target. VoiceOver users don't drag it; it hides nothing from them.
