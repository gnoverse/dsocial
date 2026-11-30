# Mobile app visual redesign and navigation — design

Brainstorming of 2026-11-30. Mockup approved by the user:
https://claude.ai/artifact/FEcfuq5YkQzYrtq3KBEgvc (screens 1 to 7 and "Style guide"; the "Demo mode" row belongs to
another project, see §2).

## 1. Why

The user finds the app "not very pretty". What reading the code shows: each screen has its own margins, sizes and
buttons; the tab bar carries a search that only finds users; the profile is a stack of full-width buttons (two of
them red) under technical label/value pairs (Chain ID, Remote); compose and reply have big "Back" / "Cancel" buttons
that duplicate navigation. The goal is a consistent, nicer app **with the same theme** (the colors of
`mobile/assets/styles/colors.ts`).

## 2. Goals, non-goals, anti-goals

**Goals:**

1. Every screen of the mockup (welcome, feed, post and replies, new post, repost, account, profile and settings,
   search, hashtag) follows one system: header, typography, spacing, buttons, cards.
2. No tab bar (user's decision): the profile opens from the avatar at the top left of the feed, search from a
   magnifier at the top right.
3. A search screen: people by prefix, plus a "#query" row that opens the hashtag screen.
4. Hashtags and mentions stay colored **while typing** (new post, reply, repost).
5. After signing in, the user lands on the feed again (fix of the test leftover, §7).

**Non-goals (other projects, in this order):**

- A reliable guest mode (project 2): "Guest" badge, actions that offer to sign in, a profile without the actions that
  make no sense for a guest.
- Demo mode (project 3): screens D1 to D4 of the mockup.
- Dark mode: the app stays light (as it is today despite `userInterfaceStyle: automatic`).
- Features the app doesn't have today and that the mockup shows only as ideas: the "Replies" tab on an account,
  "Follows you" in search, the address under each search result, a character counter. Not done here.
- Any change to the realm or the indexer.

**Anti-goals (a failure even if "it works"):**

- A lost behavior: every action possible today (post, reply, repost, gnod, follow / unfollow, change avatar, change
  network, logs, notifications, log out, remove account, see followers and following, open a hashtag or a mention)
  is still possible after the redesign.
- Margins or header heights hard-coded for the notch instead of reading the safe area.
- A new theme: the brand colors stay those of `colors.ts`.

## 3. Approaches

| | Approach | Pros | Cons |
|---|---|---|---|
| **A (chosen)** | Evolve the existing code: a theme (tokens), a few shared components, then the screens one by one | The app works at every step; no big new dependency; reuses existing components (`PostRow`, `Layout`, `Button`…) | The code keeps two styles (old and new) for a while during the migration |
| B | Adopt a UI library (NativeWind, Tamagui…) | More tooling (variants, theming) | Rewrite every style; heavy dependency for a simple design |
| C | Rewrite the screens from scratch | Fresh code | Same result as A, more risk of losing a behavior |

User's choice on 2026-11-30: **A**.

## 4. The visual system

Values from the mockup ("Style guide"). They go into a single theme module that **extends** `colors.ts` (existing
names stay; migrated screens no longer hard-code colors).

**Colors:**

| Role | Value | Source |
|---|---|---|
| Action (buttons, links, hashtags, mentions) | `#006eff` | `colors.primary` |
| Action tint (chips, active pill) | `#E6F0FF` | new |
| Active gnod (icon) | `#ff0f63` | `colors.secondary` |
| Active gnod (count text, 4.5:1 contrast) | `#D4004D` | new |
| Brand (welcome background, balance card) | `#040D20` | `colors.tertiary` |
| Text | `#0B1526` | new (replaces `#000` in migrated screens) |
| Secondary text | `#37474f` | `colors.text.secondary` |
| Muted text (times, counts, labels) | `#546e7a` | `colors.text.tertiary` |
| Separator lines | `#E3E8EC` | new |
| Card-screen background (profile) | `#F3F5F7` | new |
| Neutral fill (field, neutral button) | `#F1F4F6` | new |
| Destructive action (text) | `#C0180C` | `colors.red[700]` |
| Network status (dot) | `#00c264` | close to `colors.success`, more legible on white |

**Typography: Inter** (Claude's call: it is the font of the approved mockup), loaded with `expo-font` (package
`@expo-google-fonts/inter`, weights 400, 500, 600, 700, 800). Scale:

| Style | Size / line height / weight |
|---|---|
| Welcome title | 40 / 44 / 800 |
| Name on an account or the profile | 20–22 / — / 800 |
| Header title | 17 / 22 / 700 |
| Post body | 15 / 22 / 400; opened post: 19 / 28 |
| Meta (time, address, counts) | 13 / 18 / 400 |
| Section label | 13 / — / 600–700, uppercase |

**Shapes and spacing:** side margins 16; spacing 4 / 8 / 12 / 16 / 24; radii: pill buttons (height 44–52), cards 18,
repost quote 14, chips 12; round avatars (42 in the feed, 36 in replies, 72 on an account or the profile). Touch
targets ≥ 44 pt.

**Icons:** thin strokes (1.8–2 px) as in the mockup (home, magnifier, bubble, repost, thumb, pencil, back arrow,
chevron). The source (hand-made SVG in `components/icons` or `@expo/vector-icons`, already installed) is left to the
developer. **The gnod keeps its current glyph** (`Gnod` / `Gnoded`), recolored: grey at rest, pink when there are gnods.

**Avatars:** the on-chain image when there is one. When it is the default avatar
(`https://www.gravatar.com/avatar/tmp`) or there is none: a tinted circle with the name's initial (color picked
stably from the name) — Claude's call, as in the mockup.

## 5. Shared components

To create or rework (names indicative):

- **ScreenHeader**: the top safe area (read with `useSafeAreaInsets`), then a 44 pt row; a left slot (back, avatar), a
  title or logo in the center, a right slot (magnifier, badge); bottom separator. Replaces `Layout.Header` and the
  native search header. Modals (new post, repost) have their own sheet header ("Cancel" on the left, title, pill
  button on the right).
- **PostCard** (rework of `PostRow` / `RepostRow`): avatar, bold name · relative time, text (`PostContentLabel`,
  mentions and hashtags in blue), framed quote for a repost, "X reposted" line above; action row icon + count (reply,
  repost — absent for a reply, as today —, gnod). An "opened post" variant (bigger text, full date, "N replies ·
  N gnods" counts, action bar) and a "reply" variant (avatar 36).
- **Avatar**: image or initial (§4), sizes 20 to 72.
- **Button**: variants `primary` (solid blue), `outline`, `neutral`, `destructive` (red text), `onDark` (white
  outline, for the welcome screen); pill sizes; loading and disabled states. Replaces the `primary-red` and
  `primary-green` variants.
- **SettingsGroup / SettingsRow**: rounded white card, rows with an icon in a tinted tile, title, optional subtitle,
  chevron or trailing action.
- **RichTextInput**: a `TextInput` whose text is rendered as `Text` children, mentions and hashtags in blue (same
  patterns as `PostContentLabel`, shared). Used by new post, reply and repost.
- **FAB**: round 58 blue button with a pencil, bottom right above the bottom safe area.

## 6. Screens

| Screen (file) | What changes |
|---|---|
| Welcome (`app/index.tsx`) | Navy background `#040D20`, "d" logo + dSocial, title "Say what you think. / Own what you say.", subtitle "The decentralized social network on gno.land. Your posts live on the blockchain, not on our servers."; **no more "Powered by GnoNative"**. Buttons: "Sign in with Gnokey Mobile" (solid) and "Browse as guest" (white outline) — **no demo button here**. Bottom: "Network: <label>" pill (opens `/network`) and the version. |
| Feed (`app/home/feed.tsx`) | Header: account avatar (→ profile), logo in the center, magnifier (→ search). List of `PostCard`. FAB → `/post`. The "no indexer" message keeps its button to the network settings. |
| Post and replies (`app/post/[post_id].tsx`) | "Post" header with back. Opened post on top (author; a Follow button when it isn't oneself — optional, left to the developer), then the replies. Reply field **pinned at the bottom**: avatar, pill field "Reply to <name>…", round send button. **No more "Back" button** nor "Replying to" label. The error shows above the field. |
| New post (`app/post/index.tsx`) | Sheet (modal presentation): "Cancel" / "New post" / "Post". "Posting as <name>", `RichTextInput`, a "Signed by Gnokey Mobile" box with the network (the mockup's session duration shows only when an expiry is known: `SessionCountDown` receives `undefined` today and shows nothing), line "Posts are stored on-chain and public.". While sending and waiting for the indexer, the "Post" button shows loading. |
| Repost (`app/repost/index.tsx`) | Same sheet as new post ("Repost"), "Add a comment" field (`RichTextInput`), the quoted post as a framed card below. |
| Account (`app/[account]/index.tsx`, `components/view/account`) | Header with back and the name as title. Block: avatar 72, name, short address with copy (`expo-clipboard`); counts posts / followers / following (the last two open the existing modals); full-width Follow / Unfollow button. Then the list of posts. **No banner.** |
| Followers / following (`following.tsx`, `followers.tsx`) | Sheet header, avatar + name rows in the search style. |
| Profile and settings (`app/home/profile.tsx`) | "Profile" header with back. Background `#F3F5F7`. Card: avatar 68 with a camera badge (`AvatarPicker`), name, address with copy, three counts (posts → own account, same source as the Account screen: `feed.fetchCount`; followers; following, via `GetJsonFollowersCount` as today). Navy balance card (`AccountBalance`). "Settings" group: Network (subtitle "<label> · chain <id>", → `/network`), Push notifications (a row with a "Register" button on the right, not the mockup's switch: `NotificationProvider` only offers `registerDevice`, no unregister), Logs (opens `ProgressViewModal`). Separate group: "Log out", "Remove account" (red). Chain ID and Remote are no longer shown on their own. |
| Search (`app/home/search/index.tsx`) | Opened from the magnifier. Header: back + pill field (autofocus, clear button). "People" section: results of `searchUser` (name with the typed prefix in blue, avatar via `useUserCache` when available, else initial) → account. "Hashtag" section: one row "#<query> — See posts with this hashtag" → `/hashtag/[hashtag]` (query without `#`, lowercased like the realm; no row when the query isn't a valid hashtag per `HASHTAG_PATTERN`). Empty query: help text "Search people by name, or a #hashtag". |
| Hashtag (`app/hashtag/[hashtag].tsx`) | "#<hashtag>" header with back; list of `PostCard`. |
| Network, remove account, logs | Use `ScreenHeader`, the system's buttons and fields; no behavior change. |

**Navigation:** `app/home/_layout.tsx` goes from `Tabs` to `Stack`, without native header. The routes `/home/feed`,
`/home/profile` and `/home/search` stay (fewer changes in the code that navigates to them). The feed is the initial
screen; profile and search push on top. `useScrollToTopWithOffset` (scroll up by tapping the active tab) has no tab
anymore: tapping the logo in the feed header scrolls to the top (Claude's call).

## 7. Included fix

`app/index.tsx` sends the signed-in user to their account page (`route.replace("/account")`) because of a leftover
marked "TEMP for testing" that came with the hashtags commit (#181). Go back to `route.replace("/home")`.

## 8. Proposed work order

1. Theme (tokens), loading Inter, shared components (§5).
2. Navigation without tabs + feed header + search.
3. Feed, post and replies, new post, repost.
4. Account, followers / following, hashtag.
5. Profile and settings, welcome, remaining screens.
6. Remove what is no longer used (old button variants, `Layout.Header` if it has no caller left, orphan styles).

The app must compile and work after each step.

## 9. Verification

- `npm run ts:check` clean after each step.
- Pure helpers (rich-text segmentation, hashtag from a search query, avatar initial and tint) are unit-tested with
  Node's built-in test runner (`node --experimental-strip-types --test`, no new dependency). Screens have no automated
  tests (there are none in `mobile/` today; adding a React Native test setup is out of scope).
- Manual run on the iOS simulator (an iPhone with Dynamic Island) and an Android emulator, on the Berty network:
  every action listed in the anti-goals (§2) redone and observed; headers aligned with the safe area; nothing cut at
  the bottom (FAB, reply field above the keyboard).
- Screen-by-screen visual comparison with the mockup (simulator screenshots).

## 10. Decisions

| Decision | By |
|---|---|
| Keep the theme of `colors.ts` | user |
| No tab bar; magnifier in the feed header; profile from the avatar | user |
| One header style on every screen, aligned with the safe area | user |
| No "Powered by GnoNative" on the welcome screen | user |
| No demo button on the welcome screen; keep "Browse as guest" | user |
| Hashtags and mentions colored while typing | user |
| Three projects in order: redesign, guest, demo | user (proposed by Claude) |
| Approach A: evolve the existing code | user (proposed by Claude) |
| Specs and plans in English | user |
| Search: people + exact hashtag (no hashtag listing by prefix, the realm doesn't offer it) | Claude |
| Inter font via `@expo-google-fonts/inter` | Claude (mockup font) |
| The gnod keeps its current glyph, recolored | Claude |
| Default avatar replaced by an initial on a tint | Claude |
| Tapping the feed logo scrolls to the top | Claude |
| `/home/*` routes kept, `Tabs` → `Stack` | Claude |
| "TEMP for testing" redirect fix included | Claude |
| Dark mode out of scope | Claude |
| Notifications: "Register" button instead of a switch (no unregister possible) | Claude |
| Session duration shown only when an expiry is known | Claude |
| Pure helpers tested with Node's test runner, no new dependency | Claude |

## 11. Left to the developer

- The icon source (hand-made SVG or `@expo/vector-icons`).
- styled-components or `StyleSheet` for new components (one of the two for everything new).
- The Follow button on the opened post.
- The exact color of each initial avatar, as long as it is stable for a given name and legible.
