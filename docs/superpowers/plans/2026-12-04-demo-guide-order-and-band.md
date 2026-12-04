# Demo guide order and DEMO band Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Each guide step can be done on the screen the previous Next opened, no bubble says go back to the feed, and demo mode shows as an amber band under the notch.

**Architecture:** Pure-TS guide model (`mobile/src/demo/guide/*`) gets the new order, the `about` texts and two new target ids; the UI wraps the new targets with `GuideTarget`; `DemoBadge` becomes a band and a safe-area insets override moves the screens down by its height in demo mode.

**Tech Stack:** Expo / React Native, expo-router, react-native-safe-area-context 5, Node's test runner (`npm test` in `mobile/`).

**Spec:** `docs/superpowers/specs/2026-12-04-demo-guide-texts-and-band-design.md`

## Global Constraints

- Step order: feed, gnod, post, replied, reply, hashtag, follow, profile, end.
- Off-screen body: `${step.about} Tap Next to see it.`; `OFF_SCREEN_BODY` is removed; nothing says go back.
- Bubble copy is English, as in the spec's Texts list.
- Band: amber `DEMO_AMBER`, full width, about 20 pt, under the real top inset, text "DEMO · tap to leave", tap → `confirmLeave`, guide target `demo.badge`.

## Review Focus

- The user wrote their post without a hashtag: step 6 must point at `feed.hashtagPost` once on the feed, and say the off-screen text on their thread.
- The user taps Next at step 5 before maya_lin's reply arrived (5 s): the reply goes to their first post anyway.
- The user does step 5 on another thread (theo_dev's): `thread.replied` still moves the guide on.
- iOS modal sheets (post composer): the band must not cover the grabber / Cancel row.
- Back at any step returns to the feed and the previous step's text, with its target there.

---

### Task 1: Guide model: order, about, off-screen body, new targets

**Files:**
- Modify: `mobile/src/demo/guide/steps.ts`, `mobile/src/demo/guide/targets.ts`
- Test: `mobile/src/demo/__tests__/guide.test.ts`, `mobile/src/demo/__tests__/autopilot.test.ts` (order test)

**Interfaces:**
- Produces: `GuideStep.about?: string`; `OFF_SCREEN_HINT = "Tap Next to see it."`; `pickAnchor` off screen → `{ body: \`${step.about} ${OFF_SCREEN_HINT}\` }`; `guidePostTargets(...)` may return `name: "post.kenji"` for seed post `k1`; `openedPostTarget(post: { post: string }): string | undefined` → `"thread.hashtag"` when the text holds a `#\w` hashtag.

- [ ] Tests: order `["feed","gnod","post","replied","reply","hashtag","follow","profile","end"]`; off screen gives `about + " Tap Next to see it."` for Reply; every step with targets has an `about`; `guidePostTargets(k1)` → `{ name: "post.kenji" }`; `openedPostTarget({post:"hi #gnoland"})` → `"thread.hashtag"`, `({post:"hi"})` → undefined; Follow with `post.kenji` on screen → its target body.
- [ ] Run `npm test`: fail.
- [ ] Implement per spec Texts (reply targets `["thread.composer","feed.myReplies"]`, hashtag `["thread.hashtag","feed.hashtagPost"]` with `thread.hashtag` body "Tap a hashtag in this post to see every post with it.", follow `["account.follow","post.kenji","search.kenji","search.input","feed.search"]`, end body "…tap the DEMO band…").
- [ ] Run `npm test`: pass. Commit.

### Task 2: Next replies on the user's first post

**Files:** Modify `mobile/src/demo/guide/autopilot.ts`; Test `autopilot.test.ts`.

- [ ] Tests: after a PostMessage by me, `nextAction(reply)` → PostReply with `userPostsAddr = world.me`, threadid/postid = `firstThreadId()`, body `NEXT_REPLY`, show `{kind:"thread", address: world.me, postId}`; before any post → the seed thread t1 as today.
- [ ] Fail, implement, pass, commit.

### Task 3: UI targets

**Files:** Modify `mobile/components/feed/post-card.tsx` (guide.name wraps the name box), `mobile/components/feed/opened-post.tsx` (GuideTarget `openedPostTarget(post)` around the content label, in demo mode only).

- [ ] `npx tsc --noEmit` clean for these files; commit.

### Task 4: DEMO band and insets

**Files:** Modify `mobile/components/demo/demo-badge.tsx` (band; exports `DEMO_BAND = 20`; `DemoInsets` provider adding it to `top` while demo is on); `mobile/app/_layout.tsx` (DemoInsets around Stack, DemoEffects, DemoBanner, GuideBubble; DemoBadge outside it).

- [ ] The band hides on iOS while the pathname is `/post`, `/repost` or `/push-notifications`.
- [ ] `npx tsc --noEmit`; commit.

### Task 5: Verify both flows on the iOS simulator

- [ ] Next only, 9 steps: each bubble's target is on screen (except step 8, off-screen text), no "go back".
- [ ] Doing each action by hand moves the guide on, and the band reads well and moves no header control under it.
- [ ] Back from a middle step, and a modal sheet with the band hidden.
