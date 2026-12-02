# Mobile App Visual Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Restyle every screen of the dSocial mobile app after the approved mockup, remove the tab bar (search moves to the feed header), and keep every existing behavior.

**Architecture:** Evolve the existing code (spec approach A): a theme module extending `colors.ts`, pure helpers unit-tested with Node's test runner, new shared UI components in `mobile/components/ui/`, then screens migrated one by one. The app compiles and runs after every task.

**Tech Stack:** Expo 58 / React Native 0.88, expo-router, Redux Toolkit, `react-native-safe-area-context`, `@expo-google-fonts/inter` (new), Node 22 test runner with `--experimental-strip-types`.

**Spec:** `docs/superpowers/specs/2026-11-30-redesign-ui-design.md` (mockup: https://claude.ai/artifact/FEcfuq5YkQzYrtq3KBEgvc, screens 1–7 and "Style guide"; ignore the "Demo mode" row).

## Global Constraints

- All paths below are relative to `mobile/` unless they start with `docs/`.
- Work on branch `feat/redesign-ui` (not `main`).
- Colors: brand values stay those of `assets/styles/colors.ts`; new values only those of spec §4 (`#E6F0FF`, `#D4004D`, `#0B1526`, `#E3E8EC`, `#F3F5F7`, `#F1F4F6`, `#00c264`). Migrated code reads colors from `theme`, never a literal.
- Font: Inter, weights 400/500/600/700/800, applied through `fontFamily` (`Inter_400Regular` … `Inter_800ExtraBold`), never through `fontWeight` alone (Android ignores weight for custom fonts).
- Top/bottom spacing for the notch and home indicator comes from `useSafeAreaInsets()`; no hard-coded status-bar heights.
- Touch targets ≥ 44 pt (use `hitSlop` when the visual is smaller).
- New components use `StyleSheet` (Claude's call for spec §11; existing styled-components files stay until replaced).
- User-facing copy is English, as in the spec (§6 quotes exact strings).
- Out of scope: guest mode, demo mode, dark mode, "Replies" tab, "Follows you", character counter, realm/indexer changes.
- Every existing action must still work (spec §2 anti-goals): post, reply, repost, gnod, follow/unfollow, change avatar, change network, logs, register notifications, log out, remove account, followers/following lists, open hashtag/mention.
- Verification commands: `npm run ts:check` and `npm test` (from `mobile/`); app runs with `npx expo run:ios` / `npx expo run:android`.

## Review Focus

1. **Keyboard over the reply field / compose box** on a small iPhone (SE size) and Android: the field and its send/post button must stay visible above the keyboard → manual check in Task 5 and Task 6.
2. **Long names and unbroken text** (a 30-char username, a long URL or hashtag in a post): names truncate with an ellipsis on one line, post text wraps, nothing overflows the card or the header → manual check in Task 4 and Task 7.
3. **Android back and insets**: hardware back from Search / Profile / Account returns to the previous screen; headers clear the status bar on Android too → manual check in Task 3.
4. **RichTextInput must never alter the text**: what is posted is exactly what was typed (pasting, editing inside a hashtag) → unit test "segments join back to the input" in Task 1, manual paste check in Task 5.
5. **Missing or broken avatars**: default gravatar, empty name, bech32 used as name, image that fails to load → initial on a tint; unit tests in Task 1, `onError` fallback in Task 3.

---

### Task 1: Test runner and pure helpers

**Files:**
- Create: `src/utils/rich-text.ts`, `src/utils/search-query.ts`, `src/utils/avatar.ts`, `src/utils/format.ts`
- Create: `src/utils/__tests__/rich-text.test.ts`, `search-query.test.ts`, `avatar.test.ts`, `format.test.ts`
- Modify: `package.json` (script), `tsconfig.json` (exclude tests), `components/feed/post-content-label.tsx` (import the patterns)

**Interfaces:**
- Produces (all files import nothing, so Node can run them):
  - `rich-text.ts`: `MENTION_PATTERN: RegExp` and `HASHTAG_PATTERN: RegExp` (moved verbatim from `post-content-label.tsx`, same flags); `type RichSegment = { kind: "text" | "hashtag" | "mention"; text: string }`; `splitRichText(text: string): RichSegment[]`.
  - `search-query.ts`: `hashtagFromQuery(query: string): string | undefined`; `peopleQueryFrom(query: string): string | undefined`.
  - `avatar.ts`: `DEFAULT_AVATAR_URI = "https://www.gravatar.com/avatar/tmp"`; `isDefaultAvatar(uri?: string): boolean`; `avatarInitial(name?: string): string`; `AVATAR_TINTS: ReadonlyArray<{ background: string; foreground: string }>` = `#E6F0FF/#0057cc`, `#FFE5EE/#C2003F`, `#E0F7EC/#00794a`, `#FFF1E0/#A34F00`, `#1a2740/#ffffff`; `avatarTint(name: string): { background: string; foreground: string }`.
  - `format.ts`: `shortAddress(bech32: string): string`; `shortTimeAgo(date: Date, now: Date): string`.

- [ ] **Step 1: Create the branch and the test script**

```bash
git checkout -b feat/redesign-ui
```
In `package.json` add `"test": "node --experimental-strip-types --test \"src/**/__tests__/*.test.ts\""`. In `tsconfig.json` add `"exclude": ["node_modules", "**/__tests__/**"]` (test files import with a `.ts` extension, which `tsc` rejects).

- [ ] **Step 2: Write the failing tests** (`node:test` + `node:assert/strict`, importing `../rich-text.ts` etc.)

```ts
// rich-text.test.ts
test("splits mentions and hashtags", () => {
  assert.deepEqual(splitRichText("Hi @alice123 see #gnoland!"), [
    { kind: "text", text: "Hi " }, { kind: "mention", text: "@alice123" },
    { kind: "text", text: " see " }, { kind: "hashtag", text: "#gnoland" }, { kind: "text", text: "!" },
  ]);
});
test("follows the realm's hashtag rules", () => {
  assert.deepEqual(splitRichText("a#b &#39; /#x ##y #123"), [{ kind: "text", text: "a#b &#39; /#x ##y #123" }]);
  assert.deepEqual(splitRichText("#été"), [{ kind: "hashtag", text: "#été" }]);
});
test("empty text gives no segment", () => assert.deepEqual(splitRichText(""), []));
test("segments join back to the input", () => {
  for (const s of ["#a #b", "x @bob_12345 y", "line1\n#tag\n", "@@alice123", "plain", "#gno#land"])
    assert.equal(splitRichText(s).map((p) => p.text).join(""), s);
});
test("calling twice gives the same result (no global-regex state)", () => {
  assert.deepEqual(splitRichText("#a #b"), splitRichText("#a #b"));
});

// search-query.test.ts
test("hashtagFromQuery", () => {
  assert.equal(hashtagFromQuery("ali"), "ali");
  assert.equal(hashtagFromQuery("#GnoLand"), "gnoland");
  assert.equal(hashtagFromQuery("  #gno_dev "), "gno_dev");
  assert.equal(hashtagFromQuery("été"), "été");
  for (const q of ["", "   ", "#", "#123", "two words", "a#b"]) assert.equal(hashtagFromQuery(q), undefined);
});
test("peopleQueryFrom", () => {
  assert.equal(peopleQueryFrom(" ali "), "ali");
  for (const q of ["", "   ", "#gno", "#"]) assert.equal(peopleQueryFrom(q), undefined);
});

// avatar.test.ts
test("isDefaultAvatar", () => {
  assert.equal(isDefaultAvatar(undefined), true);
  assert.equal(isDefaultAvatar(""), true);
  assert.equal(isDefaultAvatar(DEFAULT_AVATAR_URI), true);
  assert.equal(isDefaultAvatar("data:image/webp;base64,AAAA"), false);
});
test("avatarInitial", () => {
  assert.equal(avatarInitial("alice"), "A");
  assert.equal(avatarInitial("@bob"), "B");
  assert.equal(avatarInitial("g1jg8mtutu"), "G");
  assert.equal(avatarInitial(""), "?");
  assert.equal(avatarInitial(undefined), "?");
});
test("avatarTint is stable and spread", () => {
  assert.deepEqual(avatarTint("alice"), avatarTint("alice"));
  assert.ok(AVATAR_TINTS.includes(avatarTint("alice")));
  assert.ok(new Set(["alice", "bob", "carol", "dave", "eve"].map(avatarTint)).size >= 2);
});

// format.test.ts
test("shortAddress", () => {
  assert.equal(shortAddress("g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5"), "g1jg8m…fvsqf5");
  assert.equal(shortAddress("g1short"), "g1short");
});
test("shortTimeAgo", () => {
  const now = new Date("2026-11-30T12:00:00Z");
  const ago = (ms: number) => shortTimeAgo(new Date(now.getTime() - ms), now);
  assert.equal(ago(20_000), "now");
  assert.equal(ago(12 * 60_000), "12m");
  assert.equal(ago(3 * 3_600_000), "3h");
  assert.equal(ago(2 * 86_400_000), "2d");
  assert.equal(shortTimeAgo(new Date("2026-11-03T12:00:00Z"), now), "Nov 3");
  assert.equal(shortTimeAgo(new Date("2025-11-03T12:00:00Z"), now), "Nov 3, 2025");
  assert.equal(ago(-60_000), "now"); // clock skew: a date in the future
});
```

- [ ] **Step 3: Run the tests to verify they fail**

Run: `npm test` — Expected: FAIL (modules not found).

- [ ] **Step 4: Implement the four modules**

`splitRichText`: collect matches of fresh copies of both patterns (`new RegExp(p.source, p.flags)` + `matchAll`, so no `lastIndex` state leaks), sort by index, drop a match that overlaps an earlier one, emit text gaps between them; a hashtag segment is the full match including `#`. `hashtagFromQuery`: trim, drop one leading `#`, lowercase, return it only if `#`+it is matched entirely by `HASHTAG_PATTERN` (whole-string match). `peopleQueryFrom`: trim; `undefined` if empty or starting with `#`. `avatarInitial`: first letter or digit after stripping a leading `@`, uppercased, else `"?"`. `avatarTint`: sum of char codes modulo `AVATAR_TINTS.length`. `shortAddress`: unchanged if ≤ 14 chars, else first 6 + `…` + last 6. `shortTimeAgo`: `<1 min` (or future) → `now`, `<1 h` → `Nm`, `<24 h` → `Nh`, `<7 d` → `Nd`, same year → `Mon D`, else `Mon D, YYYY` (English month abbreviations, UTC-independent: use the local date parts). Then make `post-content-label.tsx` import `MENTION_PATTERN` and `HASHTAG_PATTERN` from `@gno/utils/rich-text` instead of declaring them.

- [ ] **Step 5: Run the tests and the type check**

Run: `npm test` — Expected: all PASS. Run: `npm run ts:check` — Expected: no errors.

- [ ] **Step 6: Commit**

```bash
git add package.json tsconfig.json src/utils components/feed/post-content-label.tsx
git commit -m "chore(mobile): pure helpers for the redesign, with node tests"
```

---

### Task 2: Theme tokens and the Inter font

**Files:**
- Create: `assets/styles/theme.ts`
- Modify: `package.json` (dependency), `app/_layout.tsx` (load fonts), `components/text/index.tsx` (Inter in the legacy text styles)

**Interfaces:**
- Produces: `theme` exported from `@gno/styles/theme`:
  - `theme.colors`: `{ action: "#006eff", actionTint: "#E6F0FF", gnod: "#ff0f63", gnodText: "#D4004D", brand: "#040D20", text: "#0B1526", textSecondary: "#37474f", textMuted: "#546e7a", line: "#E3E8EC", screenAlt: "#F3F5F7", fill: "#F1F4F6", destructive: "#C0180C", online: "#00c264", white: "#ffffff", onBrandMuted: "#b0bec5" }` (reuse `colors.*` for the values that exist there).
  - `theme.fonts`: `{ regular: "Inter_400Regular", medium: "Inter_500Medium", semibold: "Inter_600SemiBold", bold: "Inter_700Bold", extrabold: "Inter_800ExtraBold" }`.
  - `theme.type` (`TextStyle`s): `welcome` 40/44 extrabold, `name` 22 extrabold, `headerTitle` 17/22 bold, `body` 15/22 regular, `bodyLarge` 19/28 regular, `meta` 13/18 regular, `sectionLabel` 13 semibold uppercase letterSpacing 0.4, `button` 15 semibold.
  - `theme.space`: `{ xs: 4, sm: 8, md: 12, lg: 16, xl: 24 }`; `theme.radius`: `{ chip: 12, quote: 14, card: 18, pill: 999 }`; `theme.headerRowHeight: 44`.

- [ ] **Step 1: Add the font package**

Run: `npx expo install @expo-google-fonts/inter` — Expected: added to `package.json`, `expo-font` already present.

- [ ] **Step 2: Write `assets/styles/theme.ts`** with the values above.

- [ ] **Step 3: Load the fonts in `app/_layout.tsx`**

`useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, Inter_800ExtraBold })`; call `SplashScreen.preventAutoHideAsync()` at module level and `SplashScreen.hideAsync()` once loaded (or on error); render `null` until then. Providers are unchanged.

- [ ] **Step 4: Switch the legacy `Text.*` styles to Inter** (`fontFamily` per weight, drop `fontWeight`), so screens not yet migrated already use the font.

- [ ] **Step 5: Verify**

Run: `npm run ts:check` — Expected: no errors. Run the app on iOS and Android: the welcome screen and the feed render in Inter (compare the "g" and "y" glyphs with the mockup); no flash of the system font at startup.

- [ ] **Step 6: Commit**

```bash
git add package.json package-lock.json assets/styles/theme.ts app/_layout.tsx components/text/index.tsx
git commit -m "feat(mobile): theme tokens and Inter font"
```

---

### Task 3: Navigation without tabs, feed header, search screen

**Files:**
- Create: `components/ui/screen-header.tsx`, `components/ui/user-avatar.tsx`, `components/ui/fab.tsx`
- Modify: `app/home/_layout.tsx`, `app/home/search/_layout.tsx`, `app/home/search/index.tsx`, `app/home/feed.tsx`, `app/index.tsx`, `components/view/feed/feed-view.tsx`, `components/list/search/search-item.tsx`, `components/list/search/search-result-list.tsx`, `components/list/search/search-empty-list.tsx`
- Delete: `components/list/search/search-box.tsx` if unused afterwards

**Interfaces:**
- Consumes: `theme` (Task 2); `avatarInitial`, `avatarTint`, `isDefaultAvatar`, `hashtagFromQuery`, `peopleQueryFrom` (Task 1).
- Produces:
  - `ScreenHeader(props: { title?: string; center?: ReactNode; left?: ReactNode; right?: ReactNode; background?: string })` — top inset + 44 pt row, left/right slots 44 pt wide, centered `theme.type.headerTitle` title (one line, ellipsis), bottom 1 px `theme.colors.line`.
  - `HeaderBackButton(props: { onPress?: () => void })` — arrow icon, `accessibilityLabel="Back"`; default `router.canGoBack() ? router.back() : router.replace("/home/feed")`.
  - `UserAvatar(props: { name?: string; uri?: string; size: number })` — image when `!isDefaultAvatar(uri)` and it loaded; initial on `avatarTint(name)` otherwise (also after `Image` `onError`).
  - `Fab(props: { onPress: () => void; accessibilityLabel: string })` — 58 pt round `theme.colors.action` button with a pencil, `right: 18`, `bottom: insets.bottom + 16`.
  - `FeedView` gains `listRef?: RefObject<FlatList<Post>>` and loses `useScrollToTop`.

- [ ] **Step 1: Stack instead of tabs**

`app/home/_layout.tsx`: `<Stack screenOptions={{ headerShown: false }} />` plus `export const unstable_settings = { initialRouteName: "feed" }`. `app/home/search/_layout.tsx`: `headerShown: false` (the native search bar goes away).

- [ ] **Step 2: Land on the feed after sign-in**

`app/index.tsx`: replace the "TEMP for testing" block with `route.replace("/home")`; drop imports that become unused.

- [ ] **Step 3: Build `ScreenHeader`, `HeaderBackButton`, `UserAvatar`, `Fab`** with the interfaces above.

- [ ] **Step 4: Feed header and FAB**

`app/home/feed.tsx`: `ScreenHeader` with `left` = `UserAvatar` (34) of the account → `router.navigate("/home/profile")`, `center` = "d" logo tile + "dSocial" (pressable: `listRef.current?.scrollToOffset({ offset: 0, animated: true })`), `right` = magnifier button (`accessibilityLabel="Search"`, 34 pt round `theme.colors.fill`) → `router.navigate("/home/search")`. Replace the absolute "Post" button with `Fab` → `/post`. Remove `useScrollToTop` from the screen and from `FeedView`; pass `listRef` through. Replace the `Layout.Header` in `FeedView`'s error branch with `ScreenHeader title="Post"` + `HeaderBackButton`.

- [ ] **Step 5: Search screen**

`app/home/search/index.tsx`: header = back button + pill `TextInput` (height 40, `theme.colors.fill`, magnifier icon, clear button when non-empty, `autoFocus`, `autoCapitalize="none"`, placeholder "People or #hashtags"). Keep the query in local state. `peopleQueryFrom(q)` defined → `search.searchUser(it, account)`; undefined → no call and no people section. Sections: "People" (`SearchItem` rows), "Hashtag" (one row "#{tag}" / "See posts with this hashtag" when `hashtagFromQuery(q)` is defined → `router.push({ pathname: "/hashtag/[hashtag]", params: { hashtag: tag } })`). Empty query: "Search people by name, or a #hashtag" (in `search-empty-list.tsx`). `SearchItem`: `UserAvatar` 44 + name with the typed prefix in `theme.colors.action` (prop `highlight?: string`) + chevron; row height ≥ 56.

- [ ] **Step 6: Verify**

Run: `npm run ts:check` — Expected: no errors. On iOS and Android: sign in → the feed (not the account page); no tab bar; avatar → profile, back → feed; magnifier → search with keyboard open; "ali" → people + "#ali" row; tap "#ali" → hashtag screen; "#" alone → no row, no request (check Metro logs); Android hardware back from search and profile → feed; headers clear the status bar on both platforms; tapping the logo scrolls the feed to the top; a user whose avatar is the default shows an initial.

- [ ] **Step 7: Commit**

```bash
git add -A app components
git commit -m "feat(mobile): stack navigation, feed header with search, new search screen"
```

---

### Task 4: PostCard in every list

**Files:**
- Create: `components/feed/post-card.tsx`
- Modify: `components/feed/gnod-label.tsx`, `components/feed/replies-label.tsx`, `components/feed/repost-button.tsx`, `components/feed/repost-label.tsx`, `components/feed/timestamp-label.tsx`, `components/feed/post-content-label.tsx`, `components/view/feed/feed-view.tsx`

**Interfaces:**
- Consumes: `UserAvatar` (Task 3), `shortTimeAgo` (Task 1), `theme`.
- Produces: `PostCard(props: { post: Post; variant?: "feed" | "reply"; onPress?: (post: Post) => void; onGnod?: (post: Post) => void; showActions?: boolean })` and `QuotedPost(props: { post: ParentPost; onPress?: (post: Post) => void })`, both in `post-card.tsx`. Same navigation as `PostRow` today (name/avatar → account via `setProfileAccountName`, mention → account, hashtag → `router.push` hashtag, repost → `/repost`).

- [ ] **Step 1: Restyle the parts**

`TimeStampLabel` → `"· " + shortTimeAgo(new Date(timestamp), new Date())`, `theme.type.meta` muted. `GnodLabel` → existing `Gnod`/`Gnoded` glyph tinted `textMuted` at rest and `gnod` when count > 0, count in `gnodText` semibold when > 0, label just the number (`accessibilityLabel` "Gnod, N gnods"). `RepliesLabel` → bubble icon + count. `RepostButton` → repost icon only, `accessibilityLabel="Repost"`. `RepostLabel` → small repost icon + existing copy "reposted from @name", `theme.type.meta` semibold muted. `PostContentLabel` → mentions and hashtags `theme.colors.action`, `fonts.medium`, body `theme.type.body`. Every action touch area ≥ 44 pt (hitSlop).

- [ ] **Step 2: Write `PostCard` and `QuotedPost`**

Feed variant: padding 14×16, avatar 42, name `fonts.bold` 15 (one line, ellipsis) + time, text, `QuotedPost` (border `line`, radius `quote`, avatar 20) when `post.repost_parent`, actions row (gap 28) unless `showActions === false`; reply action hidden for a reply (`isReply`) as today. Reply variant: avatar 36, text 14/20. Bottom separator `line`.

- [ ] **Step 3: Use it in `FeedView`** (`renderItem` → `PostCard`). `PostRow`/`RepostRow` stay for the thread screen until Task 5.

- [ ] **Step 4: Verify**

Run: `npm run ts:check`. On a device: feed, an account's posts and a hashtag list show `PostCard`s; gnod, repost, reply count, mention, hashtag and author taps behave as before; a repost shows the framed quote; a post by a user with a 30-char name and a post with a long URL / long hashtag stay inside the card (Review Focus 2).

- [ ] **Step 5: Commit**

```bash
git add components/feed components/view/feed
git commit -m "feat(mobile): PostCard for feed, account and hashtag lists"
```

---

### Task 5: Thread screen with a pinned reply composer

**Files:**
- Create: `components/ui/rich-text-input.tsx`, `components/feed/opened-post.tsx`, `components/feed/reply-composer.tsx`
- Modify: `app/post/[post_id].tsx`
- Delete: `components/feed/post-row.tsx`, `components/feed/repost-row.tsx` once `grep -rn "PostRow\|RepostRow" app components` is empty

**Interfaces:**
- Consumes: `splitRichText` (Task 1), `PostCard` reply variant (Task 4), `ScreenHeader`/`HeaderBackButton`/`UserAvatar` (Task 3).
- Produces:
  - `RichTextInput(props: TextInputProps & { value: string; onChangeText: (text: string) => void })` — renders `splitRichText(value)` as `Text` children (hashtag/mention segments in `theme.colors.action`, `fonts.medium`); never sets `value` (the children carry the text).
  - `OpenedPost(props: { post: Post; onGnod: (post: Post) => void; onPressRepost: (post: Post) => void })` — author row (avatar 46, name, `shortAddress(post.user.bech32 ?? "")` if known), text `theme.type.bodyLarge`, full date `format(date, "HH:mm · MMM d, yyyy")` (date-fns), counts "N replies · N gnods", action bar (reply focuses the composer, repost, gnod).
  - `ReplyComposer(props: { replyToName: string; value: string; onChangeText: (t: string) => void; onSend: () => void; sending: boolean; author?: User; inputRef?: RefObject<TextInput> })`.

- [ ] **Step 1: Write `RichTextInput`, `OpenedPost`, `ReplyComposer`**

Composer: avatar 34, pill `RichTextInput` (min height 42, grows to 4 lines, placeholder `Reply to ${replyToName}…`), round 42 send button (arrow-up, `accessibilityLabel="Send reply"`, disabled when `value.trim()` is empty, spinner while `sending`); padding bottom `insets.bottom + 8`.

- [ ] **Step 2: Rebuild `app/post/[post_id].tsx`**

`ScreenHeader title="Post"` + back; `FlatList` with `OpenedPost` as `ListHeaderComponent` and replies as `PostCard variant="reply"`; `ReplyComposer` pinned under the list inside `KeyboardAvoidingView` (`behavior` "padding" on iOS, "height" on Android, `keyboardVerticalOffset` 0). Remove the "Back" button and the "Replying to" label; the error `Alert` sits right above the composer. Same thunks as today (`replyTxAndRedirectToSign`, `gnodTxAndRedirectToSign`).

- [ ] **Step 3: Verify**

Run: `npm run ts:check`. On iPhone SE-size simulator and Android: open a post from the feed; replies list; typing keeps the composer and send button above the keyboard (Review Focus 1); "#tag" and "@alice123" turn blue while typing; paste "a #b @c_12345 d" and send → the posted reply text is exactly that string (Review Focus 4); send goes to Gnokey Mobile and the reply appears after return; gnod and repost from the opened post work.

- [ ] **Step 4: Commit**

```bash
git add -A app/post components
git commit -m "feat(mobile): thread screen with opened post and pinned reply composer"
```

---

### Task 6: New post and repost sheets

**Files:**
- Create: `components/ui/pill-button.tsx`, `components/ui/sheet-header.tsx`, `components/feed/signing-note.tsx`
- Modify: `app/post/index.tsx`, `app/post/_layout.tsx`, `app/repost/index.tsx`, `app/_layout.tsx` (modal presentation for `repost/index`)

**Interfaces:**
- Consumes: `RichTextInput` (Task 5), `QuotedPost` (Task 4), `UserAvatar`, `theme`, `useActiveNetwork` (`@gno/utils/network-store`).
- Produces:
  - `PillButton(props: { title: string; onPress: () => void; variant: "primary" | "outline" | "neutral" | "destructive" | "onDark"; size?: "sm" | "md" | "lg"; loading?: boolean; disabled?: boolean; icon?: ReactNode; style?: StyleProp<ViewStyle> })` — heights sm 36 / md 44 / lg 52, radius `pill`, `theme.type.button`; destructive = text `destructive` on transparent; onDark = white text, 1.5 px `rgba(255,255,255,0.25)` border.
  - `SheetHeader(props: { title: string; cancelLabel?: string /* default "Cancel" */; onCancel: () => void; actionLabel?: string; onAction?: () => void; actionLoading?: boolean; actionDisabled?: boolean })` — grabber, then Cancel (text) / title / `PillButton size="sm" variant="primary"`.
  - `SigningNote(props: { networkLabel: string })` — box `fill` with key icon tile, "Signed by Gnokey Mobile", network dot + label.

- [ ] **Step 1: Write `PillButton`, `SheetHeader`, `SigningNote`**

- [ ] **Step 2: New post**

`app/post/_layout.tsx`: `<Stack.Screen name="index" options={{ presentation: "modal" }} />`. `app/post/index.tsx`: `SheetHeader title="New post"`, action "Post" (loading while `postTx.pending || indexing`, disabled when content is blank), "Posting as {name}" + avatar 40, `RichTextInput` multiline autofocus 18/26, footer `SigningNote` + "Posts are stored on-chain and public." (`SessionCountDown` kept, shown only when it has a time). Same `postTxAndRedirectToSign` flow and the 3 s wait before `dismissTo("/home/feed")`.

- [ ] **Step 3: Repost**

`app/_layout.tsx`: `<Stack.Screen name="repost/index" options={{ presentation: "modal" }} />`. `app/repost/index.tsx`: `SheetHeader title="Repost"`, action "Repost", `RichTextInput` "Add a comment", the post as `QuotedPost` below, same `repostTxAndRedirectToSign` flow.

- [ ] **Step 4: Verify**

Run: `npm run ts:check`. On iOS and Android: FAB → sheet slides up; Cancel closes; "Post" disabled on empty text; hashtags blue while typing; posting goes through Gnokey Mobile and the feed shows the post; repost from the feed and from a thread opens the sheet with the quote and works; on a small screen the Post button stays reachable with the keyboard open (Review Focus 1).

- [ ] **Step 5: Commit**

```bash
git add -A app components
git commit -m "feat(mobile): new post and repost sheets"
```

---

### Task 7: Account, followers/following, hashtag header

**Files:**
- Create: `src/hooks/use-posts-count.ts`
- Modify: `components/view/account/index.tsx`, `app/[account]/index.tsx`, `app/[account]/followers.tsx`, `app/[account]/following.tsx`, `components/list/follows/follows-item.tsx`, `components/list/follows/follows-list.tsx`, `app/hashtag/[hashtag].tsx`, `components/view/hashtag/index.tsx`

**Interfaces:**
- Consumes: `ScreenHeader`, `HeaderBackButton`, `UserAvatar`, `PillButton`, `SheetHeader`, `shortAddress`, `theme`.
- Produces: `usePostsCount(): { fetchPostsCount(bech32: string): Promise<number> }` — the counting logic now inline in `app/[account]/index.tsx` (indexer `fetchCount` when the network has an indexer, else `fetchThreadPosts(bech32, 0, 0).n_posts`), moved here unchanged and used by the account screen (and Task 8).

- [ ] **Step 1: Extract `usePostsCount`** and use it in `app/[account]/index.tsx` (no behavior change).

- [ ] **Step 2: Account view**

`ScreenHeader` with back and the account name as title. Block (padding 16, gap 14): `UserAvatar` 72 + name (`theme.type.name`, one line) + `shortAddress(user.bech32)` button copying the full address (`expo-clipboard` `setStringAsync`, then `dispatch(reportFeedback("success", "Address copied"))`, `accessibilityLabel="Copy address"`); counts row "N posts", "N followers" (→ followers modal), "N following" (→ following modal); `PillButton` full width "Follow" (primary, plus icon) or "Unfollow" (outline). Then `FeedView` of the user's posts. Remove the banner and the grey background.

- [ ] **Step 3: Followers / following modals** — `SheetHeader title="Followers"|"Following" cancelLabel="Close"` (no action); `FollowsItem` row: `UserAvatar` 44 (`item.user?.avatar`, `item.user?.name`), name, `shortAddress(item.address)`, chevron.

- [ ] **Step 4: Hashtag screen** — `ScreenHeader title={"#" + hashtag}` with back; remove the in-view title if `HashtagView` has one.

- [ ] **Step 5: Verify**

Run: `npm run ts:check`. On a device: open an account from a post, from a mention and from search; follow then unfollow (Gnokey Mobile round trip, button state updates); copy address → snackbar, clipboard holds the full bech32; followers/following modals open and their rows open accounts; a 30-char name truncates in the header and the block (Review Focus 2); hashtag screen title shows "#tag".

- [ ] **Step 6: Commit**

```bash
git add -A app components src/hooks
git commit -m "feat(mobile): account, follows and hashtag screens"
```

---

### Task 8: Profile and settings

**Files:**
- Create: `components/ui/settings.tsx`
- Modify: `app/home/profile.tsx`, `components/avatar/avatar-picker.tsx`, `components/settings/account/account-balance.tsx`

**Interfaces:**
- Consumes: `usePostsCount` (Task 7), `PillButton`, `ScreenHeader`, `UserAvatar`, `shortAddress`, `useActiveNetwork`, `theme`.
- Produces:
  - `SettingsGroup(props: { title?: string; children: ReactNode })` — optional `sectionLabel`, white card radius `card`, rows separated by 1 px `#EEF1F3`.
  - `SettingsRow(props: { icon: ReactNode; tint: { background: string; foreground: string }; title: string; subtitle?: string; onPress?: () => void; trailing?: ReactNode; destructive?: boolean })` — 34 pt icon tile radius 10, chevron when `onPress` and no `trailing`.
  - `AvatarPicker` props gain `size?: number` (default 68) and draw `UserAvatar` + a 26 pt `action` camera badge.
  - `AccountBalance` renamed export `BalanceCard({ activeAccount }: { activeAccount: User | undefined })` — navy card, label "BALANCE", amount, same fetch logic.

- [ ] **Step 1: Write `settings.tsx`; restyle `AvatarPicker` and `BalanceCard`** (version and address move out of the balance component).

- [ ] **Step 2: Rebuild `app/home/profile.tsx`**

Background `screenAlt`, `ScreenHeader title="Profile"` with back. Card: `AvatarPicker`, name, `shortAddress` copy button, three tiles (posts via `usePostsCount` → `router.navigate("account")` after `setProfileAccountName(account.name)`; followers; following from `GetJsonFollowersCount`). `BalanceCard`. `SettingsGroup title="Settings"`: Network (subtitle `${network.label} · chain ${chainID}` → `/network`), Push notifications (trailing `PillButton size="sm" variant="neutral" title="Register"` with loading, same `registerDevice` call and success alert), Logs (→ `ProgressViewModal`). Second group: "Log out" (same `clearLinking` + `logedOut`), "Remove account" (`destructive`, → `account/remove`). Footer: `dSocial v${Application.nativeApplicationVersion}` muted, centered. Content scrolls; bottom padding `insets.bottom`.

- [ ] **Step 3: Verify**

Run: `npm run ts:check`. On a device: every row works (change avatar round trip; network screen; register notifications alert; logs modal; log out → welcome; remove account modal); counts match the account screen; version shown; nothing hidden under the home indicator.

- [ ] **Step 4: Commit**

```bash
git add -A app components
git commit -m "feat(mobile): profile and settings screen"
```

---

### Task 9: Welcome, network, remove account, logs

**Files:**
- Modify: `app/index.tsx`, `app/network.tsx`, `app/[account]/remove.tsx`, `components/view/account/remove-account.tsx` (or the `.tsx/index.tsx` variant actually imported), `components/view/progress/modal.tsx`, `components/settings/network/network-form.tsx` (buttons/fields only)

**Interfaces:**
- Consumes: `PillButton`, `ScreenHeader`, `HeaderBackButton`, `SheetHeader`, `theme`.

- [ ] **Step 1: Welcome**

`app/index.tsx`: full-screen `theme.colors.brand`, light status bar (`expo-status-bar` `style="light"`), padding top `insets.top + 24`. Logo tile 40 ("d", `action`) + "dSocial"; centered block: "Say what you think." / "Own what you say." (second line `#4d9aff`) in `theme.type.welcome`, subtitle "The decentralized social network on gno.land. Your posts live on the blockchain, not on our servers." (`onBrandMuted`, 16/24). Bottom: `PillButton size="lg" variant="primary" title="Sign in with Gnokey Mobile"` (loading as today), `PillButton size="lg" variant="onDark" title="Browse as guest"` (same `browseAsGuest`), row with the network pill ("Network: {label}", green dot, → `/network`) and `v{version}`. Decorative circles optional. No "Powered by GnoNative", no demo button.

- [ ] **Step 2: Other screens** — `network.tsx` uses `ScreenHeader title="Network"` + back (same `onClose`); network form buttons → `PillButton`; remove-account modal → `SheetHeader` + destructive `PillButton`; logs modal → `SheetHeader title="Logs" cancelLabel="Close"`.

- [ ] **Step 3: Verify**

Run: `npm run ts:check`. On a device: welcome matches the mockup; sign-in, guest and network pill work; network switch still signs out and returns to welcome; remove account and logs open and close.

- [ ] **Step 4: Commit**

```bash
git add -A app components
git commit -m "feat(mobile): welcome, network, remove-account and logs screens"
```

---

### Task 10: Cleanup and full pass

**Files:**
- Delete when `grep` shows no caller: `components/layout/header.tsx` (and its export in `components/layout/index.ts`), `components/utils/useScrollToTopWithOffset.tsx`, `components/icons/Home.tsx`, `components/icons/Profile.tsx`, `components/list/search/search-box.tsx`, the `primary-red` / `primary-green` variants in `components/button/button.tsx`, `components/button/*` entirely if `Button.TouchableOpacity` has no caller.

- [ ] **Step 1: Remove dead code** — for each item, `grep -rn "<Name>" app components src` first; delete only when empty.

- [ ] **Step 2: Find leftover literals** — `grep -rnE "#[0-9a-fA-F]{3,6}\b" app components --include=*.tsx` (zsh: quote the pattern or use `rg`); move remaining colors in migrated screens to `theme`.

- [ ] **Step 3: Verify**

Run: `npm test` and `npm run ts:check` — Expected: both clean. Full manual pass on iOS (Dynamic Island iPhone + SE size) and Android, Berty network: every action of the Global Constraints list once; screenshot each screen and compare with the mockup screens 1–7.

- [ ] **Step 4: Commit**

```bash
git add -A
git commit -m "chore(mobile): remove components replaced by the redesign"
```
