# Demo mode (offline, ephemeral, scripted, with a guide in pointed bubbles) — design

Decided with the user on 2026-12-03. Modeled on gno.world's demo mode (`~/bubblerumble`,
`docs/superpowers/specs/2026-11-02-demo-mode-design.md`). Mockups (git-ignored):
`.superpowers/brainstorm/68617-1796301770/content/demo-screens.html`.

## 1. Why

To be published, the app must let the App Store and Play reviewers reach its features. Today every feature needs
Gnokey Mobile, a key and tokens: a reviewer can't post, reply, gnod or follow. "Browse as guest" only reads.

A demo mode, reached in one tap without credentials, lets reviewers (and curious new users) try everything. Apple
(guideline 2.1) and the Play Console ("Login credentials") both accept a full-featured demo mode.

## 2. Goals, non-goals, anti-goals

**Goals (decided by the user):**

1. A **demo mode**, offered **once at first launch** and **always available in Profile › Demo mode**. Never a button
   on the welcome screen.
2. **Offline**: no request to the chain, the indexer, the notification service or anything else while in demo.
3. **Nothing kept** once the demo is left.
4. A **frozen, invented world**: nothing moves by itself. **Everything that reacts is scripted** and triggered by the
   user's actions (§6).
5. A **simulated wallet**: every action shows a "Gnokey Mobile · DEMO" sheet with the transaction, Reject / Sign (§7).
6. A **step-by-step guide in pointed bubbles** (gno.world's style B). **Next** on every step does the step's action
   and shows its result; doing the action by hand goes on too; **Back** returns to the previous step. **Skip** at any
   step asks for confirmation to leave the demo (§5).
7. A **DEMO badge** on every screen.
8. In Profile, while in demo, **Log out** stays visible but **greyed out (disabled)**.

**Non-goals:**

- Replacing "Browse as guest": it stays as it is.
- A faithful realm: the demo must be coherent on screen, not exact.
- A developer test environment (gnodev exists for that).
- The store listings' reviewer notes (written separately; they will say "on first launch tap Try the demo, or
  Profile › Demo mode").

**Anti-goals (a failure even if "it works"):**

- A single network request while in demo.
- A trace of the demo after leaving it (post, follow, avatar, push choice, cached user), or a real setting (network,
  push choice, registration) changed or lost because of the demo.
- A demo screen that could pass for real data (hence the permanent badge).
- Demo content taken from production (real names, addresses or posts).

## 3. Entering the demo

**First-launch offer.** A bottom sheet over the welcome screen (mockup 1): "Try dSocial in demo mode?" — "Post,
reply, gnod and follow without a wallet. Everything is simulated: nothing is sent, nothing is kept." — **Try the
demo** / **Not now**. Shown **once**, whatever the answer. The "offered" flag is ordinary app data, persisted in a
`jsonStore` (e.g. `dsocial-demo.json`), the only thing the demo feature persists. Existing installs updating to this
version see it once too.

**Profile › Demo mode** (mockup 6), a settings group:
- outside demo: **Try demo mode** → the same sheet (without the "once" rule). Also shown to a guest.
- in demo: **Restart the guide** (→ confirmation "Restart the guide? Everything you did in the demo will be erased.",
  then the world goes back to its initial content and the guide starts at step 1) and **Leave demo mode** (→ §8).

**Entering** signs the user in as the demo account (`demo_you`) on the feed, with the guide at step 1. No wallet, no
welcome screen in between.

## 4. While in demo

- The **DEMO badge**: a small amber pill centred at the top, just under the Dynamic Island / notch on iOS and just below
  the status bar on Android (where gno.world's device tests put it: top-left would sit on the clock or a header's back
  button), above every screen, modals and sheets included, never over the headers' controls. Tapping it → the leave confirmation (§8).
- The account is `demo_you`, with a simulated balance (order of magnitude: 100 GNOT) on the Profile balance card.
- Profile's **Network** row shows "Demo · simulated" and isn't tappable; the network screen can't be reached.
  **Logs** stays.
- **Log out** is shown greyed out and disabled (user's decision); "Leave demo mode" is the way out.
- Push notifications: see §6.4.
- Everything else works as usual, on the simulated world.

## 5. The guide

Pointed bubbles, style B (mockup 2): a white bubble resting at the bottom of the screen (an arrow to the element when it sits against it), a blinking yellow frame around the element, a step
label, **Skip** / progress dots / **Back** (from step 2) / **Next** (**Done** on the last step). The rest of the
screen stays usable; no dimming. The bubble never covers a text field being typed in (it keeps clear of the keyboard
and of the focused field).
Texts in English, like the rest of the app.

- **Next** applies the step's action to the demo world directly (no wallet sheet), goes to the next step, and opens
  the screen that shows the result; it never undoes an action already done (a gnod, a follow). Doing the step's
  action by hand also goes to the next step. See `2026-12-03-demo-guide-next-back-design.md` for what each Next does.
- **Back** (from step 2) returns to the previous step's text and to the feed. It undoes nothing.
- **Skip** (any step) → the leave confirmation (§8, mockup 5): **Leave the demo** / **Stay in the demo**. "Stay"
  closes the guide; the user stays in demo and explores freely; the guide restarts from Profile › Demo mode.
- Only Next and Back change screen: otherwise, when the target is on another screen, the bubble points at what to
  tap to get there (e.g. the search magnifier, the avatar for Profile), or says where to go if nothing on screen
  leads there. On the New post and search screens it points at the field, with words of its own.

**Steps:**

1. **Feed** (read): "Your home feed: posts from people you follow, and yours."
2. **Gnod a post** (action, mockup 2): points at ♥ on a seeded post. "A gnod is dSocial's like. In the real app, your
   wallet signs it." → wallet sheet (§7).
3. **Open a thread and reply** (action): points at a seeded post with replies, then at the reply field. → scripted
   reaction 3.
4. **Write a post with a hashtag** (action): points at the + button. → wallet sheet → scripted reaction 1.
5. **Someone replied** (action, mockup 4): points at the in-app notification banner (§6.4) while it is shown, else at
   the reply count (💬 1) of the user's post. Tapping either opens the thread. (Step 4 can't be passed without
   posting: Next posts.)
6. **Search and follow** (action): points at the magnifier, then at `kenji_m` in the results, then at Follow. →
   scripted reaction 2; kenji's posts now show in the feed.
7. **Hashtags** (action): points at `#gnoland` in a post → the hashtag screen.
8. **Profile** (read): points at the avatar in the feed header, then at the avatar (tap to change it) and the
   follower counts.
9. **Leaving** (read): "To leave the demo, tap the DEMO badge, or Profile › Demo mode." → Done.

## 6. The simulated world

### 6.1 Initial content (invented, fixed)

- **`demo_you`**, no avatar (initial on a tint). Follows 3 accounts; followed by 2.
- **5 other accounts**, e.g. `maya_lin`, `theo_dev`, `nadia_r`, `kenji_m`, `gnome_lab` (names must match the app's `MENTION_PATTERN`: a letter then ≥ 5 of `[_a-z0-9]`, so mentions highlight); avatars are initials (no image, so no
  download). `demo_you` follows `maya_lin`, `theo_dev`, `nadia_r`; `kenji_m` and `gnome_lab` are found by search.
- **About 20 posts**, dated relative to the moment the demo starts (minutes to a few days ago):
  - one thread with 4–5 replies, some nested;
  - gnod counts on many posts; one repost with a comment;
  - a recurring hashtag `#gnoland` (≥ 4 posts, across followed and non-followed accounts);
  - a post by `theo_dev` mentioning `@demo_you`.
- Bech32 addresses: valid (checksummed) `g1…` addresses generated once and hard-coded, so that
  `addressFromBech32` and the app's own checks accept them; never real accounts.

### 6.2 Nothing moves by itself

No other activity, no timers except the scripted reactions below.

### 6.3 Scripted reactions (all of them)

1. **The user's first post** → right after it is signed, the notification opt-in (§6.4); about 5 s after the post,
   `maya_lin` replies ("Welcome to dSocial! 👋 …") and, if notifications are on, a notification is shown (§6.4). Tapping it opens the thread. Only the first post triggers it.
2. **The user follows someone** → that account follows back: the user's Followers count +1. Unfollowing undoes the
   follow; the follow-back stays.
3. **The user replies in someone else's thread** → that thread's author gnods the reply (about 3 s later). Once per
   thread.
4. **Gnod, repost, avatar, unfollow** → only the effect of the action itself.

### 6.4 Notifications (simulated in the app)

The demo never touches the OS notification permission (user's decision: a permission granted or denied in the demo
would outlive it and change the real app's push offer).

- **In-app banner.** The scripted reply shows a banner drawn by dSocial (mockup 4): the app's icon, "dSocial · now",
  "**maya_lin** replied: …", and the DEMO badge. It slides in at the top, stays about 6 s (or until tapped or swiped up),
  and tapping it opens the thread. The guide can point at it.
- **Opt-in.** The demo doesn't offer notifications when the feed is first shown (it would collide with step 1). The
  `/push-notifications` screen is shown once, right after the user's first post is signed, so it comes in context
  of the reply that follows. **Turn on** asks the OS nothing; it sets the demo's choice to on. **Not now** sets it to
  off. The choice lives **in memory**, never in `dsocial-push.json`.
- **Profile row.** In demo it shows the demo's choice (On / Off · Turn on), never "simulator", "blocked" or
  "unavailable".
- **Off**: the reply still arrives in the thread; no banner; guide step 5 points at the reply count.
- **Real notifications during the demo** (the user entered while signed in, and stays registered with the real
  service): not shown while in demo (the foreground handler hides them), and tapping one in the notification centre
  does nothing in demo.

## 7. The simulated wallet

Every call that would open Gnokey Mobile (`makeCallTx`: PostMessage, PostReply, RepostThread, AddReaction, Follow,
Unfollow, profile SetStringField Avatar) shows instead a bottom sheet (mockup 3):

- "Gnokey Mobile" + DEMO badge; "In the real app, your wallet opens and asks you to sign this transaction:"; the realm
  path, the function and its arguments in plain text (an avatar data URI is abbreviated), and `signer: demo_you`.
- **Sign** → a short "Sending…" (~1 s), then the call is applied to the world and the request is committed.
  **Reject** → the request fails exactly as a wallet refusal does today.
- Both go through the same redux flow as the real wallet (`lastTx` broadcasting → committed / failed), so
  `useWalletTx` and the screens don't change.

## 8. Leaving the demo

- From the badge, Skip, or Profile › Leave demo mode: **always** the confirmation (mockup 5): "Leave demo mode?
  Everything you did in the demo will be erased." — **Leave the demo** / **Stay in the demo**.
- After leaving, the app is **exactly as before** the demo: if the user was signed in (or a guest), they are back to
  that account on the feed without going through the wallet again; otherwise on the welcome screen. (The mockup's
  "you'll be back on the welcome screen" becomes this.)
- The demo lives in memory only: if the app is killed during the demo, it restarts in normal mode. Going to the
  background and back keeps the demo.

## 9. How (approach A: fake channels, screens unchanged)

**Approaches considered:**

- **A. Replace the channels by fakes** (chosen by the user): in demo, a fake gnonative answers the realm queries in
  the realm's own text format from an in-memory world, a fake indexer serves the home feed, `makeCallTx` shows the
  simulated wallet and applies the call to the world, notifications are local. Screens, parsing and rendering stay
  the real app's code, and the real data path barely changes. Cost: the fake recognizes Gno query expressions by
  their text; mitigated by sharing the query builders (below).
- **B. A typed data layer** (`SocialApi`, real and demo implementations, like gno.world's `AppServices`): cleaner,
  but rewrites the real app's whole data path right after the redesign; bigger diff, more regression risk.
- A bundled local chain (gnodev): impossible offline in a store build; dropped.

**Decided:**

- **One switch at the root.** A `DemoProvider` above the app's providers holds whether the demo is on and its world.
  Switching remounts the subtree below it (e.g. a `key`), so no screen state, redux store or hook state crosses from
  one world to the other.
- **gnonative.** The app's code stops calling `useGnoNativeContext` directly; it calls the app's own hook (6–8 files:
  `use-feed`, `use-search`, `use-user-cache`, `redux-provider`, `profile`, `account-balance`, …), which returns the
  real `gnonative` or, in demo, a fake implementing the methods the app uses: `qEval`, `queryAccount`,
  `getChainID`, `addressFromBech32` (may delegate to the real one: it is local computation, no network). Any other
  method throws in demo, so a missed path fails loudly instead of reaching the network.
- **Query builders shared with the fake.** Each realm query expression the app builds (`GetThreadPosts`,
  `GetHashtagPosts`, `GetJsonTopPostsByID`, `GetJsonUserByAddress`, `GetJsonUserByName`, `ListJsonUsersByPrefix`,
  `GetJsonFollowers`, `GetJsonFollowing`, `ResolveAddress(...).Name()`, profile `GetStringField`) moves to one pure
  module used by the hooks. The fake's tests build their input with those same functions, so a change to a query
  breaks a test, not the demo on a reviewer's phone.
- **Indexer.** `IndexerProvider` serves, in demo, a fake `getHomePosts`: the user's own threads plus the threads of
  the accounts they follow, in the order they arrived (the feed pages by stable index). Unlike the real indexer,
  following someone also brings their earlier posts, appended after what is there (so that step 6 shows something,
  at the top of the feed).
- **Overlays.** The wallet sheet, the badge, the banner and the guide's bubble are drawn above every screen, modal screens included (react-native-screens' `FullWindowOverlay` on iOS, where a React Native `Modal` can't go over a modal screen; an absolute view after the navigator on Android). Only the wallet sheet is accessibility-modal.
- **Wallet.** `makeCallTx` (single entry point) shows the sheet in demo instead of `Linking.openURL`; Sign applies the
  call to the world and dispatches the same outcome actions as a real broadcast.
- **Notifications.** `NotificationProvider` in demo: no registration/unregistration, no service, no OS permission
  read or request, choice in memory, real notifications hidden and their taps ignored; the scripted reply shows the
  in-app banner (§6.4).
- **Never touched in demo:** `dsocial-network.json`, `dsocial-push.json` (and the push registration), the OS
  notification permission, the callback
  `state` store, `Linking.openURL` to the wallet, `tm2-rpc`. **Module-level caches** (e.g. `usersCache` in
  `use-user-cache`) are cleared on entering and on leaving.
- **Restoring on leave.** What the user was before entering (signed-in account or guest) is kept in memory by the
  `DemoProvider` and restored after the remount.

**Left to the builder:**

- The guide's implementation (target measurement as in gno.world — `GuideTarget` with `measureInWindow`, a
  `GuideBubble` over every screen — or a library if one fits; check the Expo skills and gno.world's code first).
- The world's fidelity, as long as screens stay coherent (counts, reply trees, repost parents, hashtags lower-cased
  as the realm does).
- The exact seed content, in the spirit of §6.1 and the mockups.
- The step machine's details (e.g. step 3's two targets, step 6's three).

## 10. Tests

- **World + fake gnonative + fake indexer**: unit tests (`node --test`, as the existing `src/**/__tests__`) of each
  query built with the shared builders, answered in the realm's format and parsed by the app's parsers; of each
  wallet call (post, reply, repost, gnod, follow, unfollow, avatar) and its effect; of the scripted reactions 1–3
  (with a controllable clock), including the opt-in after the first post and no banner when notifications are off.
- **Zero network**: the demo fakes never call `fetch`, `Linking.openURL` or a non-whitelisted gnonative method (the
  fake throws; a test drives the guide's actions through the fakes and checks nothing reached the real ones).
- **Zero trace**: no call to `requestPermissionsAsync`, `getPermissionsAsync` or `scheduleNotificationAsync` in
  demo; after a demo run and leaving, `dsocial-network.json` and `dsocial-push.json` are unchanged and
  only `dsocial-demo.json` (the "offered" flag) was written; the user cache is empty.
- **Guide**: the step machine (Next does the step, action advances, Back, Skip → confirmation, Stay closes, Restart
  resets).
- **Manual, on device, airplane mode on**: the whole guide, the free exploration, leave, and the app back as before.
- `npx tsc` and the lint clean.

## 11. Decisions

| Decision | By |
|---|---|
| Offered once at first launch + always in Profile › Demo mode; never on the welcome screen | user |
| Offline; nothing kept | user |
| Frozen invented world; every reaction scripted | user |
| Simulated wallet; guide in pointed bubbles; DEMO badge | user |
| ~~Next on every step without doing the action~~ → Next does the step's action and shows it; action also advances (2026-12-03) | user |
| Back returns to the previous step's text, undoing nothing (2026-12-03) | user |
| Skip → confirmation to leave the demo | user |
| Log out visible but greyed out (disabled) in demo | user |
| Approach A (fake channels) | user |
| "Stay in the demo" after Skip closes the guide; restart from Profile | Claude (proposed, unopposed) |
| The 9 steps; the 3 scripted reactions; the seed accounts and content | Claude (proposed, user asked for details) |
| Wallet sheet on every action, showing the transaction | Claude (mockup 3, unopposed) |
| Leaving restores the previous account or guest, without the wallet | Claude |
| Notifications simulated in the app (banner), OS permission never touched | user (option A) |
| Opt-in shown right after the first post, not at demo start; choice in memory | Claude |
| Real notifications hidden during the demo, their taps ignored | Claude |
| Guide step 5 points at the in-app banner, else the reply count | Claude |
| DEMO badge in the status bar area (as the mockup) | Claude |
| Network row "Demo · simulated", not tappable; Logs kept | Claude |
| Following brings the followed account's earlier posts into the feed | Claude |
| Query builders shared between hooks and fake | Claude |
| Unknown gnonative methods throw in demo | Claude |
| "Restart the guide" resets the world, after confirmation | Claude (as in gno.world) |
| Avatars as initials; valid hard-coded fake bech32 addresses | Claude |
| Texts in English | Claude |
