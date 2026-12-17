# Moderation in the app — Implementation Plan (3 of 4)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The dSocial app lets a user accept the terms of use, report a post or an account, block and unblock, mute and unmute words, hides what moderation and the user's own lists remove, tells a banned user why, and offers only onyx-1 in release builds. All of it also works in demo mode.

**Architecture:** The rules are pure TypeScript modules under `mobile/src/moderation/`, tested with Node's test runner. A redux slice holds the signed-in account's moderation state (`GetJsonModerationState`) and the current terms. Every transaction already goes through `useWalletTx().send`, so the terms and ban checks sit there, once. A terms sheet mounted at the root answers the check. The screens filter what they show with a `Viewer` (blocks, muted words, reports) taken from the slice. Demo mode's world gets the same realm functions, so the screens run unchanged.

**Tech Stack:** Expo SDK 58, React Native 0.88, expo-router, Redux Toolkit, `node --experimental-strip-types --test`, `react-native-marked` (already a dependency) for the terms text.

**Spec:** `docs/superpowers/specs/2026-12-04-ugc-moderation-design.md` §8 (and §5–§7 for the realm it talks to). The realm API as plan 1 built it is listed in `docs/superpowers/plans/2026-12-04-moderation-followups.md`, "For plan 3 (app)".

## Global Constraints

- Work on the branch `feat/moderation`, one commit per task, never on `main`.
- Pure modules (`src/moderation/*.ts`, `src/constants/terms.ts`, `src/constants/offered-networks.ts`, `src/demo/*.ts`) import nothing from React Native or Expo, and import each other with the `.ts` extension, as `src/demo/world.ts` does. Run their tests with `npm test` in `mobile/`.
- The realm calls, and their argument names exactly (they become `arg.<name>` in the GnoConnect link):
  - `AcceptTerms(hash)`
  - `Block(addr)`, `Unblock(addr)`
  - `Mute(word)`, `Unmute(word)`
  - `ReportPost(userPostsAddr, threadid, postid, reason, comment)`: for a thread, `postid` = `threadid`
  - `ReportAccount(addr, reason, comment)`
- The realm reads: `GetTermsText()`, `GetTermsHash()` (lowercase hex SHA-256 of the text, `""` when enforcement is off), and `GetJsonModerationState(addr)` → `{"accepted","terms_enabled","banned","ban_permanent","ban_until" (RFC3339 UTC, "" if not banned or permanent),"ban_reason","blocks":[bech32…],"muted":[word…],"reported":[key…],"account_hidden"}`. The `reported` keys are `content:<userPostsAddr>/<threadID>/<postID>` (for a thread, postID = threadID) and `account:<bech32>`.
- Hidden content in reads: `GetJsonTopPostsByID` returns `{}` in place of a hidden thread. `GetThreadPosts` returns `{"id","thread_id","parent_id","user_posts_addr","hidden":true}` in place of a hidden post, in a thread's replies and in a user's thread list (`threadID 0`).
- Reasons, in this order, keys exactly as the realm wants them: `illegal`, `violence`, `harassment`, `hate`, `sexual`, `privacy`, `spam`, `copyright`, `other`. Comment: optional, required with `other`, at most 500 bytes (UTF-8). Muted words: trimmed and lowercased, 1–50 bytes, at most 100 per account. Inner spaces are allowed (a phrase).
- The user signs every act. The app never sends `AcceptTerms`, `Block`, `Mute` or a report unless the user tapped for it. Accepting and then acting takes two signatures: `AcceptTerms` first, then the action, because a GnoConnect `signtx` carries one call.
- A guest never sees the terms banner or the terms sheet. Report becomes "Report by email". Block and Mute ask the guest to sign in.
- Contact address: `contact@berty.tech`.
- UI copy is in English. Build with the existing design system: `theme` tokens, `PillButton`, `SettingsGroup`/`SettingsRow`, `SheetHeader`, `ScreenHeader`, and bottom sheets built like `components/demo/offer-sheet.tsx` (a transparent `Modal`, then a backdrop and the sheet).
- Demo mode reaches no network. The demo account has already accepted the terms. The guide's steps do not change.
- On a realm without the moderation functions (an old dev network), the app shows no report, block, mute, terms banner or terms check, and everything else keeps working.

## Review Focus

1. **Terms changed on chain after the build.** The realm's hash differs from the embedded copy's. The app shows the realm's text and signs the realm's hash, never the embedded hash (test in Task 6).
2. **A ban that ended while the app still holds the old state.** `ban_until` is in the past, so the user can act without reloading. A permanent ban never ends (test in Task 2).
3. **Muted words in real text.** Uppercase, punctuation after the word, the word as part of a longer word (`cat` in `category`), a hashtag (`#cat`), a phrase, and non-ASCII letters (`café`). Whole-word matching, case-insensitive (test in Task 3).
4. **A page made only of hidden or filtered posts.** No crash on `{}` or on a stub, and the feed still reaches older pages (test in Task 3 for `isHiddenPostJson`; the manual check is in Task 11).
5. **The wallet cancelled or never answering during `AcceptTerms`.** The action that was waiting is not sent, the sheet can be closed, and two actions tapped while the sheet is open share one answer (test in Task 6).

---

## File structure

| File | Responsibility |
|---|---|
| `mobile/scripts/terms-snapshot.mjs` (new) | writes `src/constants/terms.ts` from `realm/terms.gno` or from a live realm |
| `mobile/src/constants/terms.ts` (new, generated, committed) | `EMBEDDED_TERMS` |
| `mobile/src/moderation/reasons.ts` (new) | reasons, labels, report and word checks |
| `mobile/src/moderation/state.ts` (new) | `ModerationState`, parsing, ban and terms predicates, refusal messages |
| `mobile/src/moderation/filter.ts` (new) | `Viewer`, muted-word matching, content keys, visibility, hidden JSON |
| `mobile/src/moderation/terms.ts` (new) | `chooseTerms`, the terms gate store |
| `mobile/src/moderation/report-email.ts` (new) | the guest's report `mailto:` URL |
| `mobile/src/moderation/__tests__/*.test.ts` (new) | tests of the above |
| `mobile/src/utils/realm-queries.ts` | the three new reads |
| `mobile/src/demo/world.ts`, `fake-gno.ts` | moderation in the demo world |
| `mobile/types.ts`, `src/hooks/use-feed.ts` | `creator` and `hidden` on posts, stubs |
| `mobile/redux/features/moderationSlice.ts` (new) | slice, `loadModeration`, the moderation tx thunks |
| `mobile/src/hooks/use-wallet-tx.ts` | terms and ban checks before any transaction |
| `mobile/components/moderation/*` (new) | terms sheet and text, terms banner, action sheet, hidden post line |
| `mobile/app/terms.tsx`, `app/report.tsx`, `app/muted-words.tsx` (new) | screens |
| `mobile/components/feed/*`, `components/view/*`, `app/**` | menus, filtering, rows |
| `mobile/src/constants/networks.ts`, `offered-networks.ts` (new), `src/utils/network-store.ts`, `app.config.js` | `gnoweb` per network; onyx-1 only in release |
| `.github/workflows/pull-request.yml` | runs `npm test` |
| `docs/superpowers/plans/2026-12-04-moderation-followups.md` | plan 3 done, what plan 4 inherits |

---

### Task 1: The embedded terms

**Files:**
- Create: `mobile/scripts/terms-snapshot.mjs`, `mobile/src/constants/terms.ts`, `mobile/src/constants/__tests__/terms.test.ts`
- Modify: `mobile/package.json` (script `"terms:snapshot": "node scripts/terms-snapshot.mjs"`)

**Interfaces:**
- Produces: `export const EMBEDDED_TERMS: { readonly hash: string; readonly text: string }` in `src/constants/terms.ts`.

- [ ] **Step 1: Write the failing test** `src/constants/__tests__/terms.test.ts`: `"the embedded hash is the SHA-256 of the embedded text"`, which checks `createHash("sha256").update(EMBEDDED_TERMS.text, "utf8").digest("hex") === EMBEDDED_TERMS.hash` and `EMBEDDED_TERMS.text.length > 0`.
- [ ] **Step 2: Run** `cd mobile && npm test`. Expected: FAIL, module `../terms.ts` not found.
- [ ] **Step 3: Write `scripts/terms-snapshot.mjs`.**
  - With no argument, read `../realm/terms.gno` and take the raw string between ``const initialTerms = ` `` and the next backtick.
  - With `--rpc <url> [--realm <path>]` (default realm `gno.land/r/nym-berty000/social`), send `abci_query` with path `vm/qeval` to the RPC, once for `GetTermsText()` and once for `GetTermsHash()`. Use the data format of `gnokey query vm/qeval --data "<realm>.GetTermsText()"`. Unquote the `("…" string)` result as `parseQEvalString` does.
  - Exit non-zero if the text is empty, or if `--rpc` was given and SHA-256(text) differs from `GetTermsHash()`. This check also catches a wrong query format.
  - Write `src/constants/terms.ts`: a header comment saying it is generated (name the script and the source), then `export const EMBEDDED_TERMS = { hash: "<hex>", text: <JSON.stringify(text)> } as const;`.
- [ ] **Step 4: Run** `npm run terms:snapshot && npm test`. Expected: PASS, and `terms.ts` starts its text with `# dSocial terms of use`.
- [ ] **Step 5: Check the RPC mode** against a local gnodev that serves the realm (see the local e2e memory: `make gno.integration` or the gnodev of `tools/`): `node scripts/terms-snapshot.mjs --rpc http://127.0.0.1:26657`. Expected: exits 0 and leaves `terms.ts` unchanged (`git diff --exit-code src/constants/terms.ts`).
- [ ] **Step 6: Commit** `feat(mobile): embed a snapshot of the realm's terms of use`.

### Task 2: Moderation state, reasons and checks

**Files:**
- Create: `mobile/src/moderation/reasons.ts`, `mobile/src/moderation/state.ts`, `mobile/src/moderation/__tests__/reasons.test.ts`, `mobile/src/moderation/__tests__/state.test.ts`

**Interfaces:**
- Produces (`reasons.ts`):
  - `type ReasonKey = "illegal" | "violence" | "harassment" | "hate" | "sexual" | "privacy" | "spam" | "copyright" | "other"`
  - `REASONS: readonly { key: ReasonKey; label: string }[]`, in the Global Constraints order. The labels, exactly: "Illegal content", "Threats or violence", "Harassment", "Hate", "Sexual content", "Private information or impersonation", "Spam or scam", "Copyright infringement", "Other".
  - `reasonLabel(key: string): string` returns the label, or the key itself if unknown.
  - `MAX_COMMENT_BYTES = 500`, `MAX_MUTED_WORDS = 100`, `MAX_WORD_BYTES = 50`
  - `checkReport(reason: ReasonKey | undefined, comment: string): string | undefined` returns the error to show, or undefined if the report is valid.
  - `normalizeWord(word: string, muted: readonly string[]): { word: string } | { error: string }`
- Produces (`state.ts`):
  - `type ModerationState = { accepted: boolean; termsEnabled: boolean; banned: boolean; banPermanent: boolean; banUntil: string; banReason: string; blocks: string[]; muted: string[]; reported: string[]; accountHidden: boolean }`. Plain data, serializable for redux.
  - `parseModerationState(json: any): ModerationState`
  - `mustAcceptTerms(s: ModerationState): boolean`
  - `activeBan(s: ModerationState, now: Date): { permanent: boolean; until?: Date; reason: string } | undefined`
  - `banMessage(ban: NonNullable<ReturnType<typeof activeBan>>): string`
  - `describeRefusal(message: string): string | undefined`

- [ ] **Step 1: Write the failing tests.**
  - `reasons.test.ts`:
    - "nine reasons in the realm's order": the keys equal the Global Constraints list.
    - "other needs a comment": `checkReport("other", "  ")` is a string. `checkReport("spam", "")` is undefined. `checkReport(undefined, "x")` is a string.
    - "comment capped in bytes, not characters": 500 × `"a"` is accepted. 167 × `"é"` (334 bytes) is accepted. 251 × `"é"` (502 bytes) is refused.
    - "words": `normalizeWord("  Cat ", [])` gives `{ word: "cat" }`. `""` and 51 × `"a"` are errors. `"cat"` when `muted` already holds `"cat"` is an error. Any word when `muted` holds 100 words is an error. `"bad day"` gives `{ word: "bad day" }`.
  - `state.test.ts`:
    - "parses the realm's JSON": feed the exact realm JSON with `ban_until: "2026-12-09T10:00:00Z"`; every field comes out camelCased.
    - "terms": `mustAcceptTerms` is true only for `termsEnabled && !accepted`.
    - "a ban ends at its time": with `banUntil "2026-12-09T10:00:00Z"`, `activeBan` gives a ban at `2026-12-09T09:59:59Z` and undefined at `2026-12-09T10:00:00Z`. Permanent gives a ban at any time. `banned: false` gives undefined.
    - "ban message": a permanent ban with reason `spam` gives a message containing "permanently" and "Spam or scam". A timed ban gives one containing "until".
    - "refusals": `describeRefusal` of `"The chain rejected the transaction: terms of use not accepted"` mentions the terms. `"…: banned until 2026-12-09T10:00:00Z"` contains "banned until". `"…: banned permanently"` contains "permanently". `"…: blocked by the author"` gives "The author has blocked you.". `"…: post is hidden"` gives "This post was hidden by moderation.". `"…: account is hidden"` gives "This account was hidden by moderation.". `"…: moderation: word is longer than 50 bytes"` gives "Word is longer than 50 bytes.". An unrelated message gives undefined.
- [ ] **Step 2: Run** `npm test`. Expected: FAIL, modules not found.
- [ ] **Step 3: Implement** `reasons.ts` and `state.ts`. Count bytes with `new TextEncoder().encode(s).length`. `banMessage` formats the date with `date-fns` `format(until, "MMM d, yyyy, HH:mm")`, as `opened-post.tsx` formats dates.
- [ ] **Step 4: Run** `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(mobile): moderation state, report reasons and word checks`.

### Task 3: What a viewer sees

**Files:**
- Create: `mobile/src/moderation/filter.ts`, `mobile/src/moderation/__tests__/filter.test.ts`

**Interfaces:**
- Produces:
  - `type Viewer = { blocks: readonly string[]; muted: readonly string[]; reported: readonly string[] }`, and `EMPTY_VIEWER: Viewer`
  - `type FilterablePost = { creator: string; post: string; user_posts_addr: string; thread_id: number; id: string | number; hidden?: boolean; repost_parent?: FilterablePost }`
  - `containsMutedWord(text: string, words: readonly string[]): boolean`
  - `contentKey(p: { user_posts_addr: string; thread_id: number; id: string | number }): string` gives `content:<addr>/<thread>/<id>`
  - `accountKey(bech32: string): string` gives `account:<bech32>`
  - `isVisibleTo(post: FilterablePost, viewer: Viewer): boolean`
  - `isHiddenPostJson(json: unknown): boolean`

- [ ] **Step 1: Write the failing tests** in `filter.test.ts`:
  - "whole words, any case":
    - `containsMutedWord` is true for `"Cat!"`, `"I love CATS and cat."` and `"#cat"` with `["cat"]`.
    - It is false for `"category"` and `"concat"`.
    - With `["bad day"]`, it is true for `"What a Bad day."`.
    - With `["café"]`, it is true for `"Un CAFÉ ?"` and false for `"cafés"`.
    - With `[]`, it is always false.
    - With `["c++"]`, it is true for `"I like c++"`: a word with regex metacharacters must not break or over-match.
  - "content keys": a thread `{user_posts_addr:"g1a", thread_id:3, id:"3"}` gives `"content:g1a/3/3"`. A reply `{…, thread_id:3, id:"7"}` gives `"content:g1a/3/7"`.
  - "visibility":
    - A post by an address in `blocks` is not visible.
    - A post whose body has a muted word is not visible.
    - A post whose `contentKey` is in `reported` is not visible.
    - A repost whose `repost_parent` is by a blocked account is not visible.
    - A stub with `hidden: true` is visible: the thread shows its line.
    - Any post is visible to `EMPTY_VIEWER`.
  - "hidden JSON": true for `undefined`, `null`, `{}` and `{"id":4,"thread_id":4,"parent_id":0,"user_posts_addr":"g1a","hidden":true}`. False for a full post JSON.
- [ ] **Step 2: Run** `npm test`. Expected: FAIL.
- [ ] **Step 3: Implement.** Match a word with `new RegExp("(?<![\\p{L}\\p{M}\\p{N}_])" + escaped + "(?![\\p{L}\\p{M}\\p{N}_])", "iu")`, where `escaped` escapes the regex metacharacters. Build each regex once per word list (memoize on the array identity), since the feed calls this for every post.
- [ ] **Step 4: Run** `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(mobile): what a viewer sees, from their blocks, muted words and reports`.

### Task 4: Moderation in the realm queries and the demo world

**Files:**
- Modify: `mobile/src/utils/realm-queries.ts`, `mobile/src/demo/world.ts`, `mobile/src/demo/fake-gno.ts`
- Test: `mobile/src/utils/__tests__/realm-queries.test.ts`, `mobile/src/demo/__tests__/world.test.ts`, `mobile/src/demo/__tests__/fake-gno.test.ts`

**Interfaces:**
- Consumes: `EMBEDDED_TERMS` (Task 1); `normalizeWord`, `checkReport`, `MAX_*` (Task 2); `contentKey`, `accountKey` (Task 3).
- Produces:
  - `RealmQuery` gains `{ fn: "GetTermsText" }`, `{ fn: "GetTermsHash" }` and `{ fn: "GetJsonModerationState"; address: string }`. `buildQuery` gives `GetTermsText()`, `GetTermsHash()` and `GetJsonModerationState("<addr>")`, and `parseQuery` reads them back.
  - The world gains `moderationState(address: string)`, which returns the realm's JSON object (snake_case, as `GetJsonModerationState`), plus `termsText(): string` and `termsHash(): string`, both from `EMBEDDED_TERMS`.
  - `world.apply` handles `AcceptTerms`, `Block`, `Unblock`, `Mute`, `Unmute`, `ReportPost` and `ReportAccount` with the Global Constraints argument names.

- [ ] **Step 1: Write the failing tests.**
  - `realm-queries.test.ts`: add the three queries to `samples` (round trip). Assert the exact strings `GetTermsHash()` and `GetJsonModerationState("g1jg8…")`.
  - `world.test.ts`:
    - "the demo account has accepted the terms": `moderationState(world.me).accepted` is true and `terms_enabled` is true.
    - "block ends follows both ways": the user follows a seed account that follows them back. After `Block`, neither `follows(me, x)` nor `follows(x, me)` holds, and `blocks` holds `x`. Then `Unblock` removes it. `Unblock` of someone not blocked throws `moderation: not blocked`.
    - "no follow-back from a blocked account": the user blocks `x`, then follows `x`. `follows(x, me)` stays false.
    - "mute": `Mute` of `"  Cat "` stores `"cat"`. `Unmute` of `"cat"` removes it. The checks of `normalizeWord` throw.
    - "report": `ReportPost` of a seed thread adds `content:<owner>/<id>/<id>` to `reported`. `ReportAccount` adds `account:<addr>`. `"other"` without a comment throws.
    - "AcceptTerms with a stale hash throws".
  - `fake-gno.test.ts`: "moderation reads in the realm format". Parse `GetTermsHash()` with `parseQEvalString`: it equals `EMBEDDED_TERMS.hash`. Parse `GetJsonModerationState(me)` with `parseQEvalJson`, then `parseModerationState`: `accepted` is true.
- [ ] **Step 2: Run** `npm test`. Expected: FAIL.
- [ ] **Step 3: Implement.** Keep the world's moderation lists in plain `Map`/`Set` beside `userPosts`.
  - Errors the realm would give: use the realm's or the library's message (`moderation: …`), so that `describeRefusal` maps them in demo mode too.
  - The scripted follow-back in `Follow` is skipped when `me` blocks the followed account.
  - Every moderation call emits `{ kind: "changed" }`, like the others.
- [ ] **Step 4: Run** `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(mobile): moderation reads and calls in the realm queries and the demo world`.

### Task 5: Hidden posts in the app's reads

**Files:**
- Modify: `mobile/types.ts` (`PostInterface`), `mobile/src/hooks/use-feed.ts`, `mobile/components/feed/post-card.tsx`
- Create: `mobile/components/moderation/hidden-post.tsx`

**Interfaces:**
- Consumes: `isHiddenPostJson` (Task 3).
- Produces:
  - `PostInterface` gains `creator: string` (the bech32 of the post's author, from the JSON's `creator`, `""` for a stub) and `hidden?: boolean`.
  - `<HiddenPost variant="reply" | "quote" />` renders "Hidden by moderation" in `theme.colors.textMuted`, with no actions, and cannot be pressed.

- [ ] **Step 1: Change `useFeed`.**
  - `enrichData` takes a second option `stubs: "keep" | "skip"`. Every function passes `"skip"` except `fetchThread` and `fetchAgain`, which pass `"keep"`.
  - A JSON for which `isHiddenPostJson` is true never reaches `cache.getUser`. With `"keep"`, it becomes a `Post` with `hidden: true`, its ids, `creator: ""`, an empty `user` and an empty body. With `"skip"`, it is dropped.
  - A repost whose parent JSON is hidden gets a `repost_parent` stub with `hidden: true`.
  - `fetchPost` of a hidden thread throws `Error("This post was hidden by moderation.")`.
  - `convertToPost` sets `creator`.
  - `fetchFeed` keeps its `n_posts` from the indexer.
- [ ] **Step 2: Render the stubs.** `PostCard` with `post.hidden` renders `<HiddenPost variant="reply" />` in its card frame. `QuotedPost` with a hidden post renders `<HiddenPost variant="quote" />` in its frame.
- [ ] **Step 3: Run** `npm run ts:check && npm test`. Expected: no errors, all pass. Fix the fixtures that build a `Post` (`creator`).
- [ ] **Step 4: Check on a local gnodev** (local e2e memory). Hide a reply with the moderator page's `gnokey maketx call … HidePost …`, then open its thread in the simulator: the reply shows "Hidden by moderation". Hide a thread: it leaves the home feed and the profile, and nothing crashes.
- [ ] **Step 5: Commit** `feat(mobile): hidden posts show as a line in threads and leave every list`.

### Task 6: The moderation slice, the terms and the checks before a transaction

**Files:**
- Create: `mobile/src/moderation/terms.ts`, `mobile/src/moderation/__tests__/terms.test.ts`, `mobile/redux/features/moderationSlice.ts`, `mobile/components/moderation/terms-text.tsx`, `mobile/components/moderation/terms-sheet.tsx`, `mobile/app/terms.tsx`
- Modify: `mobile/redux/features/index.ts`, `mobile/redux/redux-provider.tsx` (reducer, reset on network switch), `mobile/src/hooks/use-wallet-tx.ts`, `mobile/src/utils/describe-error.ts`, `mobile/app/_layout.tsx` (mount `TermsSheet`), `mobile/app/home/_layout.tsx` (load on account change), `mobile/components/auth/guard.tsx` (`"terms"` among the segments open before sign-in)

**Interfaces:**
- Consumes: `ModerationState`, `parseModerationState`, `mustAcceptTerms`, `activeBan`, `banMessage`, `describeRefusal` (Task 2); `Viewer`, `EMPTY_VIEWER` (Task 3); the queries (Task 4); `EMBEDDED_TERMS` (Task 1).
- Produces:
  - `type Terms = { text: string; hash: string }`
  - `chooseTerms(embedded: Terms, realmHash: string, fetchText: () => Promise<string>): Promise<Terms>` returns `embedded` when the hashes are equal or `realmHash` is `""`, and otherwise `{ text: await fetchText(), hash: realmHash }`.
  - `createTermsGate()`, and the app's instance `termsGate`, each with `request(): Promise<boolean>`, `isOpen(): boolean`, `answer(accepted: boolean): void` and `subscribe(f): () => void`.
  - The `moderation` slice: `{ support: "unknown" | "supported" | "unsupported"; me?: ModerationState; terms: Terms }`, with `terms` starting as `EMBEDDED_TERMS`.
  - `loadModeration` thunk: queries `GetTermsHash()` and, for a signed-in non-guest account, `GetJsonModerationState(bech32)`. A query the chain rejects (`ErrChainRejected`) sets `"unsupported"`. Any other failure leaves the state as it was.
  - Selectors: `selectModerationSupported`, `selectMyModeration`, `selectTerms`, and `selectViewer` (returns `EMPTY_VIEWER` for a guest or when unsupported, and keeps the same object while `me` is unchanged).
  - `acceptTermsTx({ hash, callerAddressBech32 })`, a thunk made of `makeCallTx`, like `followTxAndRedirectToSign`.
  - `useWalletTx(onCommitted)` keeps its shape. `send(action, gate?: "write" | "safety" | "none")`, where `"write"` is the default. After every committed transaction, it also dispatches `loadModeration()`.

- [ ] **Step 1: Write the failing tests** in `terms.test.ts`:
  - "same hash, embedded copy, no fetch": `fetchText` is never called.
  - "terms changed on chain": `chooseTerms(embedded, "abc", async () => "new")` gives `{ text: "new", hash: "abc" }`.
  - "enforcement off": `realmHash ""` gives the embedded copy.
  - "one sheet for two requests": two `request()` calls, then `answer(true)`. Both resolve `true`, `isOpen()` is false afterwards, and subscribers were called on open and on close.
  - "cancel": `answer(false)` resolves `false`. A later `request()` opens again.
- [ ] **Step 2: Run** `npm test`. Expected: FAIL.
- [ ] **Step 3: Implement `terms.ts`** (pure). Then implement the slice and `loadModeration`. `loadModeration` uses `chooseTerms`, with `fetchText` querying `GetTermsText()`.
- [ ] **Step 4: Gate `useWalletTx.send`.** Apply these rules in order, before `setPending`:
  1. `"none"`, a guest, or support other than `"supported"`: send as today.
  2. If `me` is not loaded yet, `await dispatch(loadModeration())`.
  3. `"write"` and `activeBan(me, new Date())`: `reportFeedback("error", banMessage(ban))`, then stop.
  4. `mustAcceptTerms(me)`: `await termsGate.request()`. On `false`, stop.
  5. Send the action.

  The avatar change in Profile already goes through `avatarTx.send`, so it gets the `"write"` checks as any other write (spec §8, Avatar).
- [ ] **Step 5: Build the terms UI.**
  - `TermsText` renders the markdown with `react-native-marked` and theme fonts and colors.
  - `TermsSheet` is mounted once in `app/_layout.tsx`, inside `ReduxProvider`, and shown while `termsGate.isOpen()`.
    - Content: the title "Terms of use", the text of `selectTerms` (scrollable), the note "Accepting is a public transaction you sign in Gnokey Mobile.", and the buttons "Accept and sign" and "Cancel".
    - "Accept and sign" sends `acceptTermsTx({ hash: terms.hash, … })` through its own `useWalletTx` with gate `"none"`. On commit, it dispatches `loadModeration`, then `termsGate.answer(true)`.
    - "Cancel", the backdrop and a failed transaction all call `answer(false)`. Before failing, a failed transaction reloads the terms, so a stale hash is read again next time.
    - While the transaction is pending, the button shows its loading state. Once `pending` turns false without a commit, the sheet can be closed again.
  - `app/terms.tsx` is a modal screen (`SheetHeader` titled "Terms of use", cancel label "Close") that shows `TermsText` of `selectTerms`. Register it as `presentation: "modal"` in `app/_layout.tsx`.
- [ ] **Step 6: Map the realm's refusals.** In `describeError`, before the length cut: `describeRefusal(message) ?? <today's text>`.
- [ ] **Step 7: Run** `npm run ts:check && npm test`. Expected: no errors, all pass.
- [ ] **Step 8: Check on a local gnodev,** with an account that has not accepted.
  - Tap gnod: the sheet opens. Cancel: no wallet opens.
  - Gnod again, then Accept: the wallet signs `AcceptTerms`, then opens again for `AddReaction`.
  - Then `SetTerms` with new text through `gnokey` as the admin, and act: the sheet shows the new text, and `AcceptTerms` succeeds with the new hash.
- [ ] **Step 9: Commit** `feat(mobile): accept the terms before the first write; banned users are told why`.

### Task 7: Terms in the welcome screen, the banner and Profile

**Files:**
- Create: `mobile/components/moderation/terms-banner.tsx`, `mobile/src/utils/terms-banner-store.ts`
- Modify: `mobile/app/index.tsx`, `mobile/app/home/feed.tsx`, `mobile/app/home/profile.tsx`

**Interfaces:**
- Consumes: `termsGate`, `selectMyModeration`, `selectModerationSupported`, `selectTerms`, `mustAcceptTerms` (Tasks 2, 6).
- Produces: `getDismissedTermsHash(): string | undefined` and `dismissTermsBanner(hash: string): void`, kept with `jsonStore("dsocial-terms-banner.json")`.

- [ ] **Step 1: The welcome screen.** Below the "Browse as guest" button, add the line "By continuing, you accept the Terms of use". "Terms of use" is a link (`accessibilityRole="link"`, `theme.colors.onBrandAccent`) to `/terms`. It is shown on every network, from the embedded copy.
- [ ] **Step 2: Build `TermsBanner`,** shown at the top of the feed under the header.
  - It shows only when the user is signed in, not a guest, the realm is supported, `mustAcceptTerms(me)` holds, and `getDismissedTermsHash() !== terms.hash`.
  - Text: "Sign the terms of use to post, reply and follow." The realm does not say whether the account accepted earlier terms, so there is one wording.
  - Tapping it calls `termsGate.request()`. A close button calls `dismissTermsBanner(terms.hash)`.
- [ ] **Step 3: Profile › Settings.**
  - Add the row "Terms of use", which opens `/terms`, for everyone, guests included.
  - Add the row "Sign the terms of use" (the action tint), which calls `termsGate.request()`, only while `mustAcceptTerms(me)` holds.
  - Add the row "Contact", subtitled `contact@berty.tech`, which opens `mailto:contact@berty.tech` with `Linking.openURL`.
- [ ] **Step 4: Run** `npm run ts:check`. Expected: no errors.
- [ ] **Step 5: Check** in the simulator against gnodev with an account that has not accepted:
  - The banner shows.
  - Dismiss it, kill and relaunch the app: it stays hidden.
  - `SetTerms`: it is back.
  - In demo mode and as a guest: no banner.
  - The welcome link opens the terms before signing in.
- [ ] **Step 6: Commit** `feat(mobile): terms of use on the welcome screen, a banner and Profile rows; Contact`.

### Task 8: Filtering everywhere posts show

**Files:**
- Modify: `mobile/components/view/feed/feed-view.tsx`, `mobile/app/post/[post_id].tsx`, `mobile/components/feed/opened-post.tsx`, `mobile/components/view/account/index.tsx`

**Interfaces:**
- Consumes: `selectViewer`, `isVisibleTo`, `contentKey`, `accountKey` (Tasks 3, 6).

- [ ] **Step 1: FeedView.** Filter at render: `data.filter((p) => isVisibleTo(p, viewer))`. Leave `loaded.current` and its ranges alone, so paging indexes stay right.
  - When the filtered list is shorter than one screen and more pages remain, `onEndReached` must still fire. Check that the existing `onEndReached` threshold does this. If it does not, call `loadOlder` once more after a page whose visible part is empty.
- [ ] **Step 2: Threads.** In `app/post/[post_id].tsx`, filter the replies the same way. Stubs stay: `isVisibleTo` keeps them.
- [ ] **Step 3: The reported label.** In `OpenedPost`, when `viewer.reported` has `contentKey(post)`, show a "Reported" pill (`theme.colors.textMuted` on `theme.colors.fill`) beside the date. The post itself stays: the user opened it.
- [ ] **Step 4: Profile of a blocked account.** In `AccountView`, when `viewer.blocks` has `user.bech32`, replace the Follow / Unfollow button with the note "You blocked this account. Their posts are hidden." The Unblock button comes in Task 10.
- [ ] **Step 5: Run** `npm run ts:check && npm test`. Expected: no errors, all pass.
- [ ] **Step 6: Commit** `feat(mobile): hide the posts of blocked accounts, with muted words, or reported`.

### Task 9: Report a post or an account

**Files:**
- Create: `mobile/components/moderation/action-sheet.tsx`, `mobile/app/report.tsx`, `mobile/src/moderation/report-email.ts`, `mobile/src/moderation/__tests__/report-email.test.ts`
- Modify: `mobile/redux/features/moderationSlice.ts` (report thunks), `mobile/components/feed/post-card.tsx`, `mobile/components/feed/opened-post.tsx`, `mobile/app/[account]/index.tsx`, `mobile/src/constants/networks.ts` (`gnoweb`), `mobile/src/utils/network-store.ts` (custom: `gnoweb: ""`), `mobile/app/_layout.tsx` (`report` as a modal)

**Interfaces:**
- Consumes: `REASONS`, `checkReport`, `reasonLabel` (Task 2); `contentKey` (Task 3); `useWalletTx` with gate `"safety"` (Task 6).
- Produces:
  - `Network.gnoweb: string`: the gnoweb base URL, or `""`. Values: Berty `""`, Local gnodev `http://${LOCAL_HOST}:8888`, and the testnet preset `https://onyx.testnets.gno.land`.
  - `type ReportTarget = { kind: "post"; userPostsAddr: string; threadId: number; postId: number; authorName: string } | { kind: "account"; address: string; name: string }`
  - `reportPostTx({ target, reason, comment, callerAddressBech32 })` and `reportAccountTx(…)`, both made of `makeCallTx`.
  - `reportEmailUrl({ target, reason, comment, network: { label; chainId; realm; gnoweb } }): string`
  - `<ActionSheet visible items={{ label: string; icon: IoniconName; destructive?: boolean; onPress: () => void }[]} onClose />`
  - The route `/report`, with params `kind`, `userPostsAddr`, `threadId`, `postId`, `address` and `name`, as strings.

- [ ] **Step 1: Write the failing test** `report-email.test.ts`:
  - "post with gnoweb": a reply at `g1a/3/7` on a network with `gnoweb "https://onyx.testnets.gno.land"` and realm `gno.land/r/nym-berty000/social` gives a URL starting with `mailto:contact@berty.tech?subject=`.
    - Its decoded body contains `https://onyx.testnets.gno.land/r/nym-berty000/social:g1a/3/7`.
    - It also contains the reason label and the comment.
  - "thread link": a thread `g1a/3/3` links to `…:g1a/3`.
  - "no gnoweb": the body names the realm and the content id `g1a/3/7`, and the network's label and chain ID.
  - "account": the link is `…:<bech32>`.
  - "encoding": a comment with `&`, `?`, a newline and `é` decodes back intact.
- [ ] **Step 2: Run** `npm test`. Expected: FAIL.
- [ ] **Step 3: Implement** `reportEmailUrl`, the thunks and the `gnoweb` field.
- [ ] **Step 4: The report screen** `app/report.tsx`, a modal like `app/repost/index.tsx`.
  - Header: `SheetHeader` titled "Report post" or "Report @<name>".
  - Body: the nine reasons as a single-choice list, then a comment field (`maxLength` is not enough for bytes: show the error from `checkReport` under the field). Then the note "Your report and its comment are public on chain. Reporting is a transaction you sign in Gnokey Mobile." For a guest, show "Guests report by email." instead.
  - Action: "Report", disabled while `checkReport` gives an error. It sends the report thunk with gate `"safety"` and closes the screen on commit. A guest gets "Email", which opens `reportEmailUrl(…)` with `Linking.openURL` and closes the screen.
- [ ] **Step 5: The post menu.** Add a `…` button (Ionicons `ellipsis-horizontal`, 44 pt hit area, `accessibilityLabel="More"`) to the right of the meta row in `PostCard`, and in `OpenedPost`'s author row.
  - Not on the user's own posts, and not on a stub.
  - Hidden when the realm is unsupported, except "Report by email" for a guest.
  - It opens `ActionSheet` with "Report post" (or "Report by email" for a guest), which navigates to `/report`. "Block @name" comes in Task 10.
  - A post already reported shows "Reported" in place of "Report post", disabled.
- [ ] **Step 6: The account menu.** In `app/[account]/index.tsx`, a `…` button on the `ScreenHeader`'s right, not on one's own profile, with "Report @name". When `viewer.reported` has `accountKey(bech32)`, the item reads "Reported" and is disabled.
- [ ] **Step 7: Run** `npm run ts:check && npm test`. Expected: no errors, all pass.
- [ ] **Step 8: Check.**
  - On gnodev: report a reply with "Other" and a comment. The moderator page (`:_moderation`) lists it, and the reply leaves the reporter's thread.
  - In demo mode: the same flow through the simulated wallet.
  - As a guest: the mail app opens with the link.
- [ ] **Step 9: Commit** `feat(mobile): report a post or an account; guests report by email`.

### Task 10: Block, mute, and the banned user's profile

**Files:**
- Create: `mobile/app/muted-words.tsx`, `mobile/src/hooks/use-sign-in.ts`
- Modify: `mobile/redux/features/moderationSlice.ts` (block and mute thunks), `mobile/components/feed/post-card.tsx`, `mobile/components/feed/opened-post.tsx`, `mobile/app/[account]/index.tsx`, `mobile/components/view/account/index.tsx`, `mobile/app/home/profile.tsx`, `mobile/components/demo/confirm.ts`

**Interfaces:**
- Consumes: `normalizeWord`, `activeBan`, `banMessage` (Task 2); `ActionSheet` (Task 9); `useWalletTx` with gate `"safety"`.
- Produces:
  - `blockTx`, `unblockTx` (`{ address, callerAddressBech32 }`), and `muteTx`, `unmuteTx` (`{ word, callerAddressBech32 }`).
  - `confirmBlock(name: string): Promise<boolean>`
  - `useSignIn(): () => Promise<void>`, which is `onPressSignIn` moved out of `profile.tsx` (clear linking, log out, request the wallet's login).

- [ ] **Step 1: Block from a post.** The post menu gains "Block @name", or "Unblock @name" when the author is in `viewer.blocks`.
  - Block asks `confirmBlock(name)`: title "Block @name?", message "They won't be able to reply to you, gnod or repost your posts, or follow you, and you will stop following each other. Your block list is public on chain.", buttons "Cancel" and "Block". Then it sends `blockTx`.
  - Unblock sends `unblockTx` without asking.
  - For a guest, both show an alert "Sign in to block accounts." with "Cancel" and "Sign in" (`useSignIn`).
- [ ] **Step 2: Block from a profile.** The account menu gains the same item. In `AccountView`, the Task 8 note gets an "Unblock" outline button.
- [ ] **Step 3: The muted words screen** `app/muted-words.tsx`, a pushed screen with `ScreenHeader` "Muted words" and a back button.
  - A text field and an "Add" button. The button is disabled while `normalizeWord(input, me.muted)` gives an error; show that error under the field. "Add" sends `muteTx`.
  - The list of `me.muted`, each with a remove button that sends `unmuteTx`.
  - The note "Posts with these words are hidden from you. Your muted words are public on chain, and each change is a transaction you sign."
  - The list shows `me.muted` from the slice, so it updates after the reload that follows each commit.
- [ ] **Step 4: Profile rows and the ban card.**
  - Settings gain "Muted words" with the count as its subtitle, hidden when unsupported. It opens `/muted-words`, or the sign-in alert for a guest.
  - When `activeBan(me, now)` is set, a card above the balance shows `banMessage(ban)` and "You can still block, mute and report."
  - When `me.accountHidden`, the card shows "Your account is hidden by moderation."
- [ ] **Step 5: Hidden accounts' profiles.** In `app/[account]/index.tsx`, the not-found text becomes "The account '<name>' does not exist or was hidden by moderation." The realm's lookups return `""` for a hidden account.
- [ ] **Step 6: Run** `npm run ts:check && npm test`. Expected: no errors, all pass.
- [ ] **Step 7: Check.**
  - On gnodev, with two accounts: A follows B and B follows A, then A blocks B. Both follows end, B's posts leave A's feed at once, and B's reply to A's post is refused with "The author has blocked you.".
  - Mute a word and its posts disappear. Unmute and they come back.
  - Ban A for 60 s with `gnokey`: A sees the ban card and is refused a post with the ban message, but can still block. After 60 s, A can post again without relaunching.
  - Run the same flows in demo mode.
- [ ] **Step 8: Commit** `feat(mobile): block and unblock, muted words, and the banned user's profile`.

### Task 11: Onyx-1 only in release builds, CI, end to end, follow-ups

**Files:**
- Create: `mobile/src/constants/offered-networks.ts`, `mobile/src/constants/__tests__/offered-networks.test.ts`
- Modify: `mobile/src/constants/networks.ts`, `mobile/src/utils/network-store.ts`, `mobile/app.config.js`, `mobile/app/network.tsx` (no Custom in release), `.github/workflows/pull-request.yml`, `docs/superpowers/plans/2026-12-04-moderation-followups.md`

**Interfaces:**
- Produces:
  - The preset `latest-testnet` becomes `{ id: "onyx", label: "Onyx testnet", rpc: "https://rpc.onyx.testnets.gno.land", chainId: "onyx-1", realm: DEFAULT_REALM, gnoweb: "https://onyx.testnets.gno.land", indexer: "", notification: "" }`. Plan 4 sets the indexer and the notification service. Both RPCs answered `onyx-1` on 2026-12-07.
  - `offeredNetworks(presets: readonly P[], release: boolean): { presets: P[]; custom: boolean; defaultId: string }`. In release it gives only `onyx`, no custom, and default `onyx`. Otherwise it gives everything, custom, and default `berty`.
  - `app.config.js` sets `extra.releaseNetworks = process.env.MY_ENVIRONMENT === "production"`. That covers the `preview`, `local-production` and `production` profiles. `networks.ts` reads it with `expo-constants`.

- [ ] **Step 1: Write the failing test** `offered-networks.test.ts`, covering the release and dev results above. In release, add a test that the stored id `"berty"` resolves to the default. Express it as a pure `resolveActiveId(storedId: string | undefined, offered): string`, exported from the same file.
- [ ] **Step 2: Run** `npm test`. Expected: FAIL.
- [ ] **Step 3: Implement** `offered-networks.ts`, use it in `networks.ts` (`NETWORK_PRESETS`, `DEFAULT_NETWORK`) and `network-store.ts` (`getActiveNetwork` ignores a stored id that is not offered, and a custom network in release). In `app/network.tsx`, hide Custom when not offered.
- [ ] **Step 4: CI.** In `pull-request.yml`, after `Run ts:check`, add the step `Run unit tests` (`working-directory: mobile`, `run: npm test`).
- [ ] **Step 5: Run** `npm run ts:check && npm test`. Expected: no errors, all pass.
- [ ] **Step 6: Run the whole path once more on a local gnodev** (local e2e memory), on iOS simulator and the Android device, with a fresh account:
  - Welcome link, then the first gnod (terms, then the action), report, block, mute, a hidden reply, a ban.
  - Demo mode: no banner, and report, block and mute through the simulated wallet. The guide runs to its end unchanged.
  - A guest: report by email, and block and mute ask to sign in.
  - Mute a word that every post of the newest feed page contains: the feed still loads older pages, and nothing crashes (Review Focus 4).
  - The posts filtered in Task 8 leave the feed, the hashtag screen, profiles and threads.
  - Write down anything that differs from the spec in the follow-ups instead of fixing it beyond this plan.
- [ ] **Step 7: Check a release build's network list** with `npx expo run:ios --configuration Release` and `MY_ENVIRONMENT=production`: only "Onyx testnet", no Custom.
- [ ] **Step 8: Update the follow-ups.**
  - Plan 3 is done (date, branch).
  - For plan 4:
    - Run `npm run terms:snapshot -- --rpc https://rpc.onyx.testnets.gno.land` after deploying, and commit the result if it changed.
    - Set the onyx indexer and notification URLs in the `onyx` preset.
    - The guest feed's editorial account (already decided in the follow-ups' plan 4 section): create it, make it follow active accounts, set `GUEST_FEED_ADDRESS`.
    - The review notes point to the `…` menu and the profile for report and block.
  - Knowingly left out: no list of blocked accounts (unblock is done from the profile), and reporting an account does not hide its posts.
- [ ] **Step 9: Commit** `feat(mobile): only onyx-1 in release builds; ci: app unit tests; docs: plan 3 follow-ups`.
