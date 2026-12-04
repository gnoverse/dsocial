# Demo guide: Next does the step, Back goes back, the bubble never hides a field — design

Decided with the user on 2026-12-03. Amends `2026-12-03-demo-mode-design.md` §5 (the guide), whose rule "Next goes
on without doing the action" this replaces.

## Why

Trying the demo, the user found two problems:

- The bubble sometimes covers the text field the step asks to type in. On the New post screen (step 4) and the
  search screen (step 6) no target of the step is on screen, so the bubble falls back to the top of the screen
  (`guide-bubble.tsx`, "Go back to the feed to continue"): right over the field, and with the wrong words, since the
  user is on the right path.
- Clicking Next, Next, Next shows texts about actions that never happen. Someone who only clicks Next (a store
  reviewer in a hurry, a demo video) should see each feature work: the gnod, the reply, the post, the follow.

And there is no way back to the previous step.

## Goals

- **Next does the step's action**, then goes to the next step.
- **Back** returns to the previous step's text.
- **The bubble never covers a text field** the user is typing in.

## Non-goals and anti-goals

- **Back undoes nothing** (user's choice): what was done stays done. Back only brings back the previous step's text
  and the screen where that step starts.
- Next never undoes an action either: a gnod or a follow already done is not done again (a second Follow would be an
  Unfollow). A gnod can't be taken back in dSocial (the realm's `AddReaction` only adds, the app has no "un-gnod"),
  so tapping the gnod again does nothing: step 2's words need no change.
- Next does not play the action in the interface (no typing letter by letter, no wallet sheet): see Approaches.

## Approaches

- **A. Next plays the action in the interface**: opens the screen, types the text into the real field, taps send,
  the wallet sheet signs by itself. Shows everything, but each Next takes 2–4 s, Next/Back lock while it plays, and
  every screen involved must take "type this, then send".
- **B. Next applies the result directly** (chosen by the user): the call goes straight to the demo's world, without
  the wallet sheet, then the app shows the screen where the result is. Instant and simple; the signing is seen only
  when the user does an action by hand.

## Design

### What Next does, step by step

Each Next applies its call to the world as the demo's account (`world.apply(call, world.me)`, as `demoSigned` does,
without the wallet sheet and its delay), then shows where the result is, then goes to the next step.

| Step | Next does | Then shows |
|------|-----------|------------|
| 1 Your feed | nothing | the feed |
| 2 Gnod a post | gnods the guide's gnod post, unless already gnodded | the feed |
| 3 Reply | replies "Hello! 👋" to the guide's thread post | that thread |
| 4 Write a post | posts "Hello dSocial! #gnoland" | the feed, the new post at the top |
| 5 Someone replied | nothing: the scripted reply keeps its own timer (if it hasn't arrived, it shows up in the thread a few seconds later, the thread refetching on every world change) | the user's first post's thread |
| 6 Follow someone | follows kenji_m, unless already followed | kenji_m's profile |
| 7 Hashtags | nothing | the #gnoland hashtag screen |
| 8 Your profile | nothing | the Profile screen |
| 9 That's the tour | closes the guide (Done, unchanged) | where the user is |

- The scripted reactions follow as they do for an action done by hand (step 3's reply gets a gnod 3 s later; step
  4's post gets maya_lin's reply 5 s later, with the in-app banner when notifications are on).
- Step 5's "user hasn't posted" variant (`noPostTargets`/`noPostBody`) can no longer be reached: the only ways past
  step 4 are posting by hand or Next, which posts. It goes.
- An action fails (the world refuses the call): the guide does not move on and the bubble's Next stays usable; the
  error is logged. The demo world being local and frozen, this should not happen.

### Back

- A **Back** button in the bubble's footer, from step 2 on (none at step 1): Back · dots · Next. Skip moves out of
  the footer's left slot if space requires it (builder's call on the exact layout, within the bubble's width on a
  small phone).
- Back goes to the previous step's text and returns to the feed (every step starts there), closing any screen above
  it. Nothing in the world changes.

### The bubble never hides a field

- **New targets on the way**: the New post screen's text field (`post.input`) for step 4, and the search screen's
  field (`search.input`) for step 6, each with words of its own for when the bubble points at it ("Write something
  with a hashtag, like #gnoland, then tap Post." / "Type kenji to find kenji_m."). "Go back to the feed to continue"
  is shown only when the user is truly off the step's path.
- **Placement**: the bubble rests at the bottom of the screen, above the feed's + button and the buttons screens have
  at the bottom, so it doesn't hide what the screen shows at the top; while the keyboard is up it rests right above
  the keyboard. When its target is up the screen, it stays there, centred and without an arrow: a blinking yellow
  frame around the target, with a soft halo, alone shows it. The frame covers nothing of the target (a gnod button
  keeps its icon and count in view) and stays within the window's sides. Only when the target is down where the
  bubble rests does it move, right against it, never over it, its arrow pointing at it: under it when the full bubble
  fits there, else on its side with the most room in the free area (the window minus the keyboard). With no target,
  it does the same around the field being typed in (so right above the thread's reply field, which sits on the
  keyboard). Where the full bubble doesn't fit (a small phone), it goes compact (no title, tighter). A field still
  under the keyboard is placed as if right above it, where the screen's KeyboardAvoidingView is lifting it. In an iOS
  modal sheet (New post), what the guide measures is moved down by the sheet's top: measureInWindow there counts from
  the sheet, not the window.

## Constraints

- Everything stays behind demo mode: nothing changes outside it.
- The pure parts (which call a step's Next makes, whether it's already done, the bubble's placement) stay in modules
  that import nothing from React Native, tested with Node's test runner like the rest of `src/demo/`.
- Verified on the iOS simulator at least; Android when a device is at hand.

## Left to the builder

- How the app learns where to go after Next (a navigation function the guide calls, or the feed screen listening),
  and how a `Post` for the thread screen is built from the world (as the fake indexer gives it).
- The exact texts of the new per-field bubbles and the Back button's look.
- Updating the main demo spec §5 and the README's demo section to the new Next and Back.
