# Demo guide: Next does the step, Back, the bubble never hides a field — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** In demo mode, the guide's Next applies its step's action to the demo world and shows the result, a Back
button returns to the previous step's text, and the bubble never covers the text field the user types in.

**Architecture:** Pure modules in `mobile/src/demo/guide/` decide (what a step's Next does, which body a target gets,
where the bubble goes, keyboard included), tested with Node's test runner. A small React hook in
`mobile/components/demo/` carries the decisions out (applies the call to the world, moves the guide, navigates).

**Tech Stack:** Expo / React Native, expo-router, Redux Toolkit, Node's test runner (`node --experimental-strip-types`).

**Spec:** `docs/superpowers/specs/2026-12-03-demo-guide-next-back-design.md` (amends
`docs/superpowers/specs/2026-12-03-demo-mode-design.md` §5).

## Global Constraints

- Nothing changes outside demo mode.
- Modules under `mobile/src/demo/` import nothing from React Native (Node's test runner loads them); they import each
  other with the `.ts` extension, like the existing ones.
- Back undoes nothing in the world. Next never undoes: no gnod or follow is done twice (a second Follow would be an
  Unfollow).
- Next's texts: the reply is `Hello! 👋`, the post is `Hello dSocial! #gnoland`.
- Next at step 5 applies nothing: the scripted reply keeps its own timer.
- Tests: `cd mobile && npm test` (all), type check: `cd mobile && npx tsc --noEmit`.

## Review Focus

1. Next at a step whose screen emits a guide event on mount (step 5's thread, step 7's hashtag screen) must move the
   guide one step, not two: the guide moves on **before** navigating (Task 3 orders it; Task 3's manual check pins it).
2. Next tapped twice quickly applies the call twice (two replies, two posts): Next is ignored while a Next runs (Task 3).
3. Back then Next on the gnod or follow step must not undo it (Task 1 tests it).
4. The keyboard up with a target near the top (search field) puts the bubble between the field and the keyboard, not on
   the field nor under the keyboard (Task 2 tests it).
5. The demo left or restarted while a Next runs (the world disposed): the error is logged, nothing crashes (Task 3).

---

### Task 1: What a step's Next does (pure)

**Files:**
- Modify: `mobile/src/demo/guide/steps.ts` (add `id` to each step)
- Modify: `mobile/src/demo/world.ts` (two read-only queries)
- Create: `mobile/src/demo/guide/autopilot.ts`
- Test: `mobile/src/demo/__tests__/autopilot.test.ts`

**Interfaces:**
- Produces:
  - `GuideStep.id: "feed" | "gnod" | "reply" | "post" | "replied" | "follow" | "hashtag" | "profile" | "end"` (in
    the steps' current order).
  - `world.gnodded(ref: UserAndPostID, by: string): boolean` and `world.follows(from: string, to: string): boolean`.
  - `export type GuideShow = { kind: "stay" } | { kind: "feed" } | { kind: "thread"; address: string; postId: number } | { kind: "account"; name: string } | { kind: "hashtag"; tag: string } | { kind: "profile" }`
  - `export const NEXT_REPLY = "Hello! 👋"`, `export const NEXT_POST = "Hello dSocial! #gnoland"`
  - `export function nextAction(step: GuideStep, world: World): { call?: WorldCall; show: GuideShow }`

- [ ] **Step 1: Write the failing tests** in `autopilot.test.ts`, with a world made as in `guide.test.ts` (realm `"r"`,
  a scheduler that never fires). `step(id)` finds a step by id.

```ts
test("every step has its id, in order", () => {
  assert.deepEqual(STEPS.map((s) => s.id), ["feed", "gnod", "reply", "post", "replied", "follow", "hashtag", "profile", "end"]);
});
test("feed: nothing, the feed", () => assert.deepEqual(nextAction(step("feed"), world), { show: { kind: "feed" } }));
test("gnod: AddReaction on the guide's gnod post, then not again", () => {
  const ref = world.seedPost(GUIDE_POSTS.gnod)!;
  const a = nextAction(step("gnod"), world);
  assert.deepEqual(a.call, { packagePath: "r", fnc: "AddReaction", args: [["userPostsAddr", ref.userPostAddr], ["threadid", String(ref.postID)], ["postid", String(ref.postID)], ["reaction", "0"]] });
  assert.deepEqual(a.show, { kind: "feed" });
  world.apply(a.call!, world.me);
  assert.equal(world.gnodded(ref, world.me), true);
  assert.deepEqual(nextAction(step("gnod"), world), { show: { kind: "feed" } });
});
test("reply: PostReply to the guide's thread, then that thread", () => {
  const ref = world.seedPost(GUIDE_POSTS.thread)!;
  const a = nextAction(step("reply"), world);
  assert.deepEqual(a.call?.fnc, "PostReply");
  assert.deepEqual(a.call?.args, [["userPostsAddr", ref.userPostAddr], ["threadid", String(ref.postID)], ["postid", String(ref.postID)], ["body", NEXT_REPLY]]);
  assert.deepEqual(a.show, { kind: "thread", address: ref.userPostAddr, postId: ref.postID });
});
test("post: PostMessage, then the feed", () => {
  assert.deepEqual(nextAction(step("post"), world), { call: { packagePath: "r", fnc: "PostMessage", args: [["body", NEXT_POST]] }, show: { kind: "feed" } });
});
test("replied: nothing, the user's first post's thread; the feed before any post", () => {
  assert.deepEqual(nextAction(step("replied"), world), { show: { kind: "feed" } });
  world.apply({ packagePath: "r", fnc: "PostMessage", args: [["body", "hi"]] }, world.me);
  assert.deepEqual(nextAction(step("replied"), world), { show: { kind: "thread", address: world.me, postId: world.firstThreadId()! } });
});
test("follow: Follow kenji_m, then not again; kenji_m's profile", () => {
  const kenji = world.userByName("kenji_m")!.address;
  const a = nextAction(step("follow"), world);
  assert.deepEqual(a, { call: { packagePath: "r", fnc: "Follow", args: [["followedAddr", kenji]] }, show: { kind: "account", name: "kenji_m" } });
  world.apply(a.call!, world.me);
  assert.equal(world.follows(world.me, kenji), true);
  assert.deepEqual(nextAction(step("follow"), world), { show: { kind: "account", name: "kenji_m" } });
});
test("hashtag, profile, end", () => {
  assert.deepEqual(nextAction(step("hashtag"), world), { show: { kind: "hashtag", tag: "gnoland" } });
  assert.deepEqual(nextAction(step("profile"), world), { show: { kind: "profile" } });
  assert.deepEqual(nextAction(step("end"), world), { show: { kind: "stay" } });
});
```

  Each test makes its own world (the gnod and follow tests change it).

- [ ] **Step 2: Run** `cd mobile && npm test` — expected: autopilot tests FAIL (`nextAction` and `id` missing).

- [ ] **Step 3: Implement.** Add the `id`s to `STEPS`. In `world.ts`, `gnodded` looks the post up as `target()` does
  and reads its `gnods`; `follows` reads `postsOf(from).following`. Neither emits. `nextAction` in `autopilot.ts`
  switches on `step.id`, builds calls with `world.realm` as `packagePath` and the args exactly as the app's thunks do
  (`gnodTxAndRedirectToSign` in `linkingSlice.ts`, `replyTxAndRedirectToSign` in `replySlice.ts`,
  `followTxAndRedirectToSign` in `profileSlice.ts`).

- [ ] **Step 4: Run** `cd mobile && npm test` — expected: all PASS.

- [ ] **Step 5: Commit**

```bash
git add mobile/src/demo/guide/steps.ts mobile/src/demo/guide/autopilot.ts mobile/src/demo/world.ts mobile/src/demo/__tests__/autopilot.test.ts
git commit -m "feat(demo): what each guide step's Next does"
```

### Task 2: Back in the store, per-target bodies, the bubble's placement (pure)

**Files:**
- Modify: `mobile/src/demo/store.ts` (add `back`, drop `postedOnce`)
- Modify: `mobile/src/demo/guide/steps.ts` (new targets and bodies, drop the no-post variant)
- Modify: `mobile/src/demo/guide/targets.ts` (`pickAnchor` without `postedOnce`)
- Create: `mobile/src/demo/guide/place.ts`
- Test: `mobile/src/demo/__tests__/store.test.ts`, `mobile/src/demo/__tests__/guide.test.ts`, create `mobile/src/demo/__tests__/place.test.ts`

**Interfaces:**
- Consumes: `STEPS` with ids (Task 1).
- Produces:
  - `demoStore.back(): void` — `guideStep - 1` when `guideStep > 0`; a no-op at 0 or null.
  - `GuideStep.targetBodies?: Record<string, string>`; `pickAnchor(step, onScreen): { id?: string; body: string }`.
  - `export type Placement = { bubble: { left: number; top?: number; bottom?: number }; arrow: { left: number; top?: number; bottom?: number } | null; dot: { left: number; top: number } | null }`
  - `export function placeBubble(p: { rect?: Rect; centred: boolean; width: number; height: number; insets: { top: number; bottom: number }; keyboard: number; bubbleWidth: number }): Placement` — `centred`: the step has no targets (or the target is below the view), as `guide-bubble.tsx` decides today.

- [ ] **Step 1: Write the failing tests.**

  `store.test.ts`: `back` from step 3 gives 2; at 0 stays 0; with the guide closed stays null. Remove the three
  `postedOnce` assertions (lines 38, 88, 109) and anything only they needed.

  `guide.test.ts`: replace "step 5 before and after the first post" and drop `postedOnce` from every `pickAnchor`
  call; add:

```ts
test("a target's own body", () => {
  assert.deepEqual(pickAnchor(step("post"), rects("post.input")), { id: "post.input", body: "Write something with a hashtag, like #gnoland, then tap Post." });
  assert.deepEqual(pickAnchor(step("follow"), rects("search.input")), { id: "search.input", body: "Type kenji to find kenji_m." });
  assert.deepEqual(pickAnchor(step("follow"), rects("search.input", "search.kenji")).id, "search.kenji");
  assert.deepEqual(pickAnchor(step("post"), rects("feed.newPost")).body, step("post").body);
});
```

  `place.test.ts` (W=390, H=844, insets top 47 / bottom 34, bubbleWidth 358):

```ts
test("a field at the top with the keyboard up: the bubble below the field", () => {
  const p = placeBubble({ rect: { x: 60, y: 55, w: 310, h: 40 }, centred: false, width: W, height: H, insets, keyboard: 336, bubbleWidth: 358 });
  assert.ok(p.bubble.top! >= 95);
  assert.equal(p.bubble.bottom, undefined);
  assert.equal(p.arrow?.top !== undefined, true);
});
test("a field just above the keyboard: the bubble above it", () => {
  const p = placeBubble({ rect: { x: 0, y: 440, w: 390, h: 60 }, centred: false, width: W, height: H, insets, keyboard: 336, bubbleWidth: 358 });
  assert.equal(p.bubble.bottom, H - 440 + 10);
});
test("no target with the keyboard up: just above the keyboard", () => {
  const p = placeBubble({ centred: true, width: W, height: H, insets, keyboard: 336, bubbleWidth: 358 });
  assert.equal(p.bubble.bottom, 336 + 8);
});
test("no keyboard: today's placement", () => {
  // A target in the lower half: above it. A centred bubble: above the + button. Off the step's path: at the top.
  assert.equal(placeBubble({ rect: { x: 300, y: 740, w: 56, h: 56 }, centred: false, width: W, height: H, insets, keyboard: 0, bubbleWidth: 358 }).bubble.bottom, H - 740 + 10);
  assert.equal(placeBubble({ centred: true, width: W, height: H, insets, keyboard: 0, bubbleWidth: 358 }).bubble.bottom, 34 + 96);
  assert.equal(placeBubble({ centred: false, width: W, height: H, insets, keyboard: 0, bubbleWidth: 358 }).bubble.top, 47 + 52);
});
```

- [ ] **Step 2: Run** `cd mobile && npm test` — expected: the new tests FAIL.

- [ ] **Step 3: Implement.**
  - `store.ts`: `back`; remove `postedOnce` from `DemoState`, its initial values and the world subscription that set it.
  - `steps.ts`: step `post` targets `["post.input", "feed.newPost"]`, `targetBodies: { "post.input": "Write something with a hashtag, like #gnoland, then tap Post." }`; step `follow` targets `["account.follow", "search.kenji", "search.input", "feed.search"]`, `targetBodies: { "search.input": "Type kenji to find kenji_m." }`; step `replied` loses `noPostTargets`/`noPostBody`; the type loses both fields.
  - `targets.ts`: `pickAnchor` returns `step.targetBodies?.[id] ?? step.body` for the target found.
  - `place.ts`: move the geometry out of `guide-bubble.tsx` (the constants `DOT`, `ARROW`, `GAP`, `ROOM`, `clamp`, the
    arrow and dot rules) and change it so: the free area is from `insets.top` to `height - max(insets.bottom, keyboard)`;
    with a rect, the bubble goes on the side of the rect with more free room (below: `top = rect.y + rect.h + GAP`;
    above: `bottom = height - rect.y + GAP`), clamped into the free area keeping `ROOM`; without a rect and with the
    keyboard up, `bottom = keyboard + 8`; without a keyboard, the no-rect cases stay as today.

- [ ] **Step 4: Run** `cd mobile && npm test` — expected: all PASS.

- [ ] **Step 5: Commit**

```bash
git add mobile/src/demo
git commit -m "feat(demo): Back in the guide, a body per target, the bubble placed around the keyboard"
```

### Task 3: The bubble and the app carry it out

**Files:**
- Create: `mobile/components/demo/use-guide-controls.ts`
- Modify: `mobile/components/demo/guide-bubble.tsx`
- Modify: `mobile/components/demo/guide-target.tsx` (drop `noPostTargets`)
- Modify: `mobile/app/post/index.tsx` (wrap the `RichTextInput` in `<GuideTarget id="post.input">`)
- Modify: `mobile/app/home/search/index.tsx` (wrap the search field's `View style={styles.field}` in `<GuideTarget id="search.input">`)

**Interfaces:**
- Consumes: `nextAction`, `GuideShow` (Task 1); `demoStore.back`, `pickAnchor`, `placeBubble` (Task 2);
  `useFeed().fetchPost(address, postId)`, `setPostToReply`, `setProfileAccountName` (existing).
- Produces: `export function useGuideControls(): { next: () => void; back: () => void; busy: boolean }`.

- [ ] **Step 1: Implement `useGuideControls`.**
  - `next`: ignored while `busy`. Reads the current step and world from `demoStore.get()`; on the last step it
    calls `demoStore.next()` only (Done). Otherwise: `nextAction(step, world)`; applies `call` with
    `world.apply(call, world.me)`; **then `demoStore.next()`; then shows** — in that order, so a screen that emits a
    guide event on mount (step 5's thread, step 7's hashtag) finds the guide already on the following step.
    Showing: `feed` → `router.dismissTo("/home/feed")`; `thread` → `fetchPost`, `dispatch(setPostToReply(post))`,
    `router.navigate("/post/[post_id]")` as the feed does; `account` → `dispatch(setProfileAccountName(name))`,
    `router.navigate({ pathname: "account" })` as the post card does; `hashtag` →
    `router.push({ pathname: "/hashtag/[hashtag]", params: { hashtag: tag } })`; `profile` →
    `router.navigate("/home/profile")`; `stay` → nothing. Any error (the world gone, a refused call): logged with
    `console.error`, the guide not moved if the call failed; `busy` back to false in a `finally`.
  - `back`: `demoStore.back()` then `router.dismissTo("/home/feed")`.

- [ ] **Step 2: Wire the bubble.** In `guide-bubble.tsx`: `pickAnchor` without `postedOnce`; `useKeyboardHeight()`
  from `@gno/hooks/use-keyboard-visible`; geometry from `placeBubble`. Footer: Skip on the left, the dots, then Back
  (from step 2, `accessibilityLabel="Back"`, Skip's text style) and Next on the right; the dots shrink on a narrow
  bubble (they already have `flexShrink: 1`).
  Next and Back are disabled while `busy`. Next calls `controls.next`, Back calls `controls.back`.

- [ ] **Step 3: Add the two targets** in `app/post/index.tsx` and `app/home/search/index.tsx`; drop
  `noPostTargets` from `guide-target.tsx`'s `wanted`.

- [ ] **Step 4: Type check and tests.** `cd mobile && npx tsc --noEmit && npm test` — expected: no errors, all PASS.

- [ ] **Step 5: Manual check on the iOS simulator** (see the memory note on the local setup; the demo needs no
  gnodev). Enter the demo, then:
  - Next ×8 from step 1: gnod count +1 on maya_lin's post; the thread opens with "Hello! 👋"; the feed shows
    "Hello dSocial! #gnoland" on top; step 5 opens the post's thread and maya_lin's reply appears within ~5 s; kenji_m's
    profile shows Following; #gnoland opens; Profile opens; the bubble's dot count goes 1→9 one at a time (never
    skips a step at 5 or 7).
  - Back from step 6 to 2, Next: the gnod count doesn't change, kenji_m stays followed later.
  - By hand at step 4: tap +, the bubble points at the field with its own words, not over it; at step 6, tap search:
    the bubble sits under the field above the keyboard; type kenji: it points at kenji_m.
  - Next tapped twice fast at step 3: one reply only.

- [ ] **Step 6: Commit**

```bash
git add mobile/components/demo mobile/app/post/index.tsx mobile/app/home/search/index.tsx
git commit -m "feat(demo): Next does the step and shows it, Back goes back, the bubble clear of the fields"
```

### Task 4: Docs

**Files:**
- Modify: `docs/superpowers/specs/2026-12-03-demo-mode-design.md` (§ list item 6, §5 lines 78, 81, 96, the test line 240, the decisions table line 252)
- Modify: `mobile/README.md` (the demo section, line ~147)

- [ ] **Step 1:** Replace "Next goes on without doing the action" with Next doing the step (pointing to the new spec),
  add Back to the bubble's footer description, drop the step 5 "didn't post" sentence, add a decisions row "Next does
  the step's action, Back undoes nothing — user, 2026-12-03". README: one sentence that Next plays each step.
- [ ] **Step 2: Commit**

```bash
git add docs/superpowers/specs/2026-12-03-demo-mode-design.md mobile/README.md
git commit -m "docs(demo): Next does the step, Back goes back"
```
