# User-generated content moderation — design

Decided with the user on 2026-12-04, one decision at a time; the trail is in
[`2026-12-04-ugc-moderation-decisions.md`](2026-12-04-ugc-moderation-decisions.md) (D1…D10). This document is what a
builder plans from.

## 1. Why

dSocial must go to TestFlight with external testers, then to the App Store and Google Play. Both stores refuse a
social app without moderation:

- **Apple, guideline 1.2**: a way to filter objectionable material; a way to report offensive content, with timely
  responses; the ability to block abusive users; published contact information. Apple's rejection message for 1.2,
  as developers quote it, adds: terms that users accept, with **zero tolerance** for objectionable content and
  abusive users; a block that **removes the blocked user's posts from the feed at once**; **action on reports
  within 24 hours** (remove the content, eject the user).
- **Google Play, User Generated Content policy**: terms of use accepted before posting, which define and forbid
  objectionable content; in-app reporting of content and users; in-app blocking of users; moderation that acts.

Today the realm (`realm/`) has no admin, no hide, no delete; the app has no report, no block, no terms. This is the
most likely cause of rejection, so it comes before the rest of the Onyx release (see §11).

The user's own aims, beyond the stores:

- **Freedom of expression**: forbid the minimum the stores and the law require, nothing more.
- **Decentralisation**: moderation lives on chain, is public, and its authority can move from Berty to a DAO or an
  automatic oracle (like GPAS on the testnet) without redeploying.
- **Reuse**: the moderation mechanism is a generic library (a `/p/` package). Proposing it to `gno/examples` was dropped by the user on 2026-12-04.

## 2. Goals, non-goals, anti-goals

**Goals**

1. A generic moderation library (`p/` package): terms (CLA-like), reports, sanctions, blocks, muted words, hidden
   content and accounts, an optional forbidden-terms list, all gated by an `authz.Authorizer`.
2. The dSocial realm uses it: terms acceptance before any write, real blocks, reports, bans, hidden posts and
   accounts, with every read and `Render` honouring them.
3. The app: accept the terms, report, block / unblock, mute / unmute words, filter what it shows, show sanctions,
   contact, all of it in demo mode too.
4. The moderator (the user, by hand, during the beta) is told of each report within minutes and can act within
   24 hours with `gnokey` and the realm's gnoweb page.

**Non-goals**

- The automatic moderation bot (D8): it comes later, by adding its key to the authority; nothing in this work
  builds it, but nothing may prevent it.
- Moderation screens in the app (D8: gnoweb + `gnokey` only).
- Report and block steps in the demo guide (D9).
- Legal review of the terms: the text below is enough for the beta; a lawyer reads it before the App Store release.
- The upstream PR's acceptance: the PR to `gno/examples` is opened, but the release does not wait for it.

**Anti-goals** (a failure even if it works)

- A rule beyond the minimum list (§6) creeping into the terms, the reasons or the code.
- Any way for a non-authority caller to hide, ban, change the terms or the authority, including through a leaked
  closure or executor (see the capability rules in `r/gnops/valopers/admin.gno`).
- An authority that can no longer be transferred (a frozen admin).
- A banned or blocked user able to reach the person or the feature they were cut from through another realm
  function.
- A hidden post or account still readable through the app or gnoweb (on-chain storage itself is public: that is
  stated in the terms, not hidden).
- A transaction the user did not ask for: every block, mute, report and acceptance is the user's own signed act.

## 3. Constraints

- **Gno realms cannot gain code after deployment.** Every capability that may be needed later (transfer of the
  authority, adding a member, the forbidden-terms list) must exist at the first deployment. The realm is not yet
  on onyx-1, so it can change freely now.
- **Target network: onyx-1** (`rpc.latest.testnets.gno.land`), namespace `nym-berty000` (to register there before
  deploying). onyx-1 already has `p/moul/authz/v0`, `r/gov/dao`, `r/sys/users`, `r/demo/profile`,
  `p/nt/bptree/v0`, `p/moul/addrset/v0`.
- **GPAS** checks every package deployed on onyx-1 and enables only those that pass
  (`gpas.latest.testnets.gno.land`). The library and the realm must pass it.
- **Two read paths in the app**: the realm directly (threads, replies, hashtags, profiles, followers, search) and
  the dSocial indexer (`tools/indexer-service`, home feed as post ids, which the app then loads from the realm with
  `GetJsonTopPostsByID`). The indexer rebuilds the follow graph from the realm calls it sees.
- **Profiles are not in the dSocial realm**: names come from `r/sys/users`, avatars and bios from
  `r/demo/profile`. dSocial cannot hide them there; the app hides them for a hidden or banned-for-good account.
- **Reads are not per-viewer**: a realm query has no caller, so per-user filtering (blocked accounts, muted words,
  what I reported) is done by the app from the user's lists, which the realm exposes.
- **Demo mode** (`mobile/src/demo/`) is offline and scripted; store reviewers use it.

## 4. Approaches considered

For **where moderation lives** (D1):

| | Approach | Trade-off | |
|---|---|---|---|
| A | In the realm, enforced by its reads and writes, authority via `authz` | One source of truth for the app, gnoweb and the indexer; auditable; every moderation act is a transaction | **chosen** |
| B | A Berty service publishes a hide list; the app filters | Instant and free, but gnoweb still shows everything, the app must filter every read, and one more service per network | |
| C | A static JSON list on berty.tech | Simplest, same drawbacks as B, more manual | |

Sub-decisions, each with its alternative in the decision log: blocks on chain rather than on the device (D2, real
block, public, paid); reports on chain rather than to a service or by email (D3, email only for guests); filter on
reading rather than before posting, with a dormant forbidden-terms list (D5, because Mastodon, Bluesky and Nostr
clients are accepted this way, while Apple's text says "from being posted"); terms re-accepted by everyone on each
change, like `r/sys/cla`, rather than minor/major versions (D6); moderator picks each ban's duration rather than an
automatic escalation coded in the realm (D1b, so a future DAO can change policy); a generic library rather than
realm-only code (D1c); a human moderator with `gnokey` for the beta rather than the bot or in-app screens (D8).

## 5. The library

A pure package, proposed upstream; dSocial deploys its own copy on onyx-1 and imports it for good (D1c):

- dSocial's path: `gno.land/p/nym-berty000/moderation/v0` (builder may adjust the leaf name).
- Upstream: a PR to `gno/examples`, namespace settled with gno's reviewers at PR time (`p/nt/…` or another). The
  upstream copy is for other realms; dSocial does not switch to it.

It knows nothing of dSocial. **Content ids are opaque strings** the realm builds (dSocial: `<addr>/<thread>/<post>`).
Accounts are addresses. Time comes from the chain.

What it holds (each a type the realm instantiates and stores):

| Part | Holds | Behaviour |
|---|---|---|
| Terms | current text, its hash, the set of accepters | `Accept(addr, hash)` fails unless `hash` is current. Setting new terms **resets every acceptance** (as `r/sys/cla`). `HasAccepted(addr)`. **Empty terms disable enforcement** (as `r/sys/cla`'s empty hash): everyone may write without accepting. Whether moderation is enforced is thus decided on chain, by the realm's admin, not by the app. |
| Reports | per target: reports (reporter, reason, comment, time); per reporter: what they reported | One report per reporter and target. Reason from the fixed list (§6) plus **Other**. Comment optional, **required with Other**, capped (my call: 500 bytes). Pending / handled state per target. A moderator may **dismiss** a target's reports with a reason (public, like a sanction); a new report on a handled target makes it pending again (Claude's call, from the builder check). |
| Sanctions | per account: active ban (until, or permanent), history | `Ban(addr, duration or permanent, reason, report refs)`; any duration; `Unban`. History kept forever, public, with reason and the reports it answers. `IsBanned(addr, now)`. |
| Blocks | per account: who they block | `Block` / `Unblock` by the user, independent of bans (unblocking never lifts a ban). `IsBlocked(by, who)`. |
| Muted words | per account: their muted words | `Mute` / `Unmute` by the user. The library stores; matching is the app's (reads are not per-viewer). A cap per account (my call: 100 words). |
| Hidden | hidden content ids, hidden accounts | `Hide` / `Unhide` content and accounts, with reason and report refs. A permanent ban hides the account. |
| Forbidden terms | a list, **empty at first** | When not empty, `CheckText(body)` refuses a text containing a listed term (case-insensitive). Dormant capability (D5). |

**Authority: two levels** (decided 2026-12-04 after the builder check; `authz`'s member authority lets any member do
everything, so one level would let the bot, or a stolen bot key, remove Berty or move the authority):

- **Admin** (Berty at first): manages the moderators, sets the terms and the forbidden terms, transfers the admin
  authority. Can also do every moderator act.
- **Moderators** (the user by hand during the beta, the bot later): hide / unhide, ban / unban, dismiss reports.

Each level is an `authz.Authorizer` the realm creates and passes in, and **each can be transferred on its own to a
contract path** (a DAO or oracle realm that calls the realm's functions itself), on the model of
`r/gnops/valopers`'s `rotateAuthority`; adding and removing moderators must exist from the first deployment.
**GovDAO (`r/gov/dao`) is not a target**: it acts only through sealed proposals the realm would have to build for
each act, and the user's aim is an oracle like GPAS that calls directly. Follow valopers' capability rules anyway:
no exported function returns a privileged closure or executor, and none has a signature that a DAO executor could
invoke on an attacker's behalf.

**Events**: each act emits a chain event (accepted, reported, banned, unbanned, hidden, unhidden, blocked,
unblocked, muted, unmuted, terms changed, authority changed), for the indexer and future tools.

**Upstream readiness**: package doc, an example realm in the tests, filetests for the authority and capability
rules, no dSocial wording.

## 6. The terms (initial text)

Written in English by the builder, from this outline (the user approved it on 2026-12-04). The initial text is set
by the realm at deployment; later versions go through the authority.

1. **Forbidden, and only this**: illegal content, including child sexual abuse; threats or calls to violence;
   harassment of a person; hate against people for who they are; sexual content; publishing others' private
   information, or impersonation; spam or scams; copyright infringement. Everything else is allowed, explicitly:
   opinions, politics, criticism, humour.
2. **Zero tolerance** for that content and for abusive users.
3. **How the chain works**: everything is public and permanent on chain; a hidden post stays readable on chain.
   Blocking, muting a word, reporting (with its comment) and accepting the terms are **paid, public transactions**;
   block lists, muted words and reports are public.
4. **Moderation**: who moderates (Berty today, perhaps a DAO or an automatic tool later); hiding posts and
   accounts; bans, with the indicative scale 1 day, 3 days, 7 days, 30 days, permanent (a published rule, the
   moderator decides); every sanction public and motivated.
5. **Changes**: new terms must be accepted again before any further action.
6. **Contact**: `contact@berty.tech`.

The **reasons** offered when reporting are list 1's eight items plus **Other**, the same list the moderator cites
in a sanction.

## 7. The dSocial realm

`gno.land/r/nym-berty000/social` on onyx-1 (local gnodev keeps `gno.land/r/berty/social`).

**Writes** (`PostMessage`, `PostReply`, `RepostThread`, `AddReaction`, `RemoveReaction`, `Follow`, `Unfollow`, and
the new ones) refuse a caller who:

- has not accepted the current terms (all writes except `AcceptTerms`);
- is banned (all writes except `AcceptTerms`, `Block`, `Unblock`, `Report`, `Mute`, `Unmute`);
- is blocked by the person concerned: replying in a thread whose author or whose parent post's author blocked
  them, gnodding or reposting a post whose author blocked them, following someone who blocked them;
- posts a text containing a forbidden term (only once the list is not empty).

**New public functions** (names are the builder's): `AcceptTerms(hash)`, `Report(target, reason, comment)` for a
post or an account, `Block` / `Unblock(addr)`, `Mute` / `Unmute(word)`; for moderators: hide / unhide a post or an account,
ban / unban, dismiss reports; for the admin: set the terms, set the forbidden terms, add / remove moderators,
transfer either authority.

**Block side effects**: blocking removes the blocked account's follow of the blocker (agreed), and the blocker's
follow of the blocked account (my call, as X does).

**Reads** (`GetJsonTopPostsByID`, `GetThreadPosts`, `GetHashtagPosts`, `GetJsonHomePosts`, user lookups,
followers / following, `ListJsonUsersByPrefix`, `Render`):

- a hidden top-level post, or any post of a hidden account, is skipped in lists and feeds;
- a hidden reply inside a thread is returned as a stub marked hidden, without body or author, so the thread keeps
  its shape (the app shows "Hidden by moderation");
- a hidden account is not found by lookups and search, and its profile page says it is hidden.

**New reads for the app**: the current terms (text, hash), whether an address accepted them, an account's
moderation state (ban and until, sanction history), its blocks and muted words, what it reported.

**Moderator page** (`Render` path of the builder's choice): pending reports, newest first, each with target, its
content, reasons and comments, reporters, the author's sanction history, and the ready-made `gnokey maketx call`
commands to hide or ban; recent blocks (my call: blocks are visible to the authority this way, as Apple's message
says a block should "notify the developer").

## 8. The app

**Terms**

- The build embeds a copy of the realm's current terms (text and hash) taken from the default network's realm at
  build time; the release build must not ship without it. How the copy reaches the EAS build is the builder's call.
- **Welcome screen** (decided 2026-12-04): under the sign-in and guest buttons, a line "By continuing, you accept
  the Terms of use", the link opening the terms.
- **Signing is still required before any transaction**: at the user's first write action (post, reply, repost,
  gnod, follow, block, mute, report, and changing the avatar), the app shows the terms with Accept / Cancel; Accept
  signs `AcceptTerms` through Gnokey Mobile, then the action goes on.
- **A banner** (decided 2026-12-04) shows in the app while a signed-in user has not signed the current terms; it can
  be dismissed; tapping it prepares the `AcceptTerms` transaction to sign. Claude's call: a dismissed banner stays
  hidden until the terms change (the first-write gate catches the rest); guests never see it (they cannot sign).
- **The same action in Profile**: a "Sign the terms of use" row while not signed (and the terms to read at any
  time).
- Before accepting, the app compares its copy's hash with the realm's; if they differ it fetches the realm's text
  and shows that one (D6).

**Report**

- From a post's or reply's menu (new: a "…" menu on post cards and on an opened post) and from a profile.
- A sheet: the nine reasons, a comment field (required with Other) with a warning that it is public on chain, a
  note that reporting is a transaction. Signs `Report`.
- Once reported, the post stays in the reporter's views with its text blurred, a "Report pending" tag and no actions
  (D5; covered rather than absent, mockup of 2026-12-15). **Unhide** shows it, with its actions, until the reporter
  leaves the screen or taps **Hide again**. In a repost, only the quoted post is covered. Nobody else sees any of this.
  A moderator's hide removes the post for everyone; a moderator's dismissal takes it out of its reporters' reports, so
  it shows again for them, untagged.
- A guest gets "Report by email" instead: the mail app opens to `contact@berty.tech` with the post's gnoweb link
  and the reason (D3, D10).

**Block, mute**

- Block / Unblock on a profile (and in the post menu); Mute / Unmute words in Profile › a "Muted words" screen
  (my call for the place). Each is a transaction, with a note that the list is public.
- The app hides, everywhere it shows posts (feed, threads, hashtags, profile, notifications list if any): posts of
  accounts the user blocked.
- Other people's posts containing a muted word (case-insensitive, whole word: my call) are covered like reported ones
  (see Report), with a "Muted word" tag, in the feed too (the user's decision, 2026-12-16; they were removed before). In
  a repost, the comment and the quoted post are covered each for its own text. Reported and muted: the tag says
  "Report pending".
- A guest who taps Block or Mute is asked to sign in.

**Sanctions and hidden content**

- A hidden reply shows a "Hidden by moderation" line in its thread; hidden posts and accounts do not appear
  elsewhere.
- For a hidden account, the app does not show its `r/demo/profile` avatar or bio.
- A banned user sees, on trying to act and on their own profile, why (reason) and until when.

**Avatar**: changing the avatar (written to `r/demo/profile`, outside the dSocial realm) counts as a write in the
app: it asks for the terms first and refuses a banned user. Only the app can enforce this (Claude's call, from the
builder check: avatars are the only images users publish, the riskiest content for Apple).

**Networks** (decided 2026-12-04): **release builds offer onyx-1 only** (no Berty, no Local gnodev, no Custom); dev
builds keep the others. The app follows the realm's state: terms set, it asks for acceptance; terms empty
(enforcement disabled, §5), it does not. On a realm without the moderation functions at all (older realms, dev
builds only), the app hides report, block and mute.

**Contact**: a "Contact" row in Profile opening `mailto:contact@berty.tech` (D7).

**Demo mode** (D9): report, block, unblock, mute, unmute work in the fake world and the fake wallet,
offline, nothing kept, with the same screens; the guide's steps do not change. **The demo account has already signed the
terms** (decided 2026-12-04: the demo shows the app ready to use), so the demo has no banner and no terms step; a
reviewer meets the terms through the welcome screen's link, and can read them in Profile. The
review notes (App Store and TestFlight) point to the "…" menu and the profile for report and block.

## 9. Indexer and notifications

- **Indexer**: follow the new calls that change the follow graph (a block removes follows) so the home feed stays
  right; skip hidden posts when it can (the realm filters them at load anyway); expose a stream of new reports.
- **Reports**: a bot of the team's (e.g. Discord) subscribes to the indexer's report stream; it is built outside
  this design, and the notification service does not push reports (D8a, 2026-12-07).
- **Notification service**: it must not notify a blocker of anything from an account they blocked.
- Both must run for onyx-1 (§11), which the home feed needs anyway.

## 10. Testing

- Library: unit tests and filetests, including the authority rules (non-member refused, transfer, add member,
  capability rules as in valopers' filetests), terms reset, one report per reporter, bans in time, dormant list.
- Realm: filetests for each write refusal (no terms, banned, blocked, forbidden term) and each read filter.
- App: unit tests of the filtering and the terms hash check; demo world tests for the new actions.
- End to end on a local gnodev (see the local test setup memory), then on onyx-1 before submitting the build.

## 11. Related work, outside this design

Needed for the same TestFlight release, tracked separately: register `nym-berty000` and deploy library and realm on
onyx-1; run the indexer and notification service for onyx-1; make onyx-1 the only network of release builds (§8); a dSocial privacy
policy page; the release itself (semantic-release on `main`, then `eas submit`), the TestFlight test information
and review notes (copied from gno.world's, adapted).

## 12. Left to the builder

Function and type names; the library's leaf path; storage structures; the realm's moderator page layout and path; pagination and counts around hidden posts; whether ending a permanent ban
unhides the account; one or two signatures for a first accept-then-act;
how the build-time terms copy reaches EAS; where the notification service gets the authority's members; the app's
screen layouts within the existing design system; the exact English text of the terms from §6's outline.

**Calls made by Claude during the conversation, not contested by the user** (listed so they can be checked):
comment required with Other and capped; mute-word cap; the blocker also unfollows the blocked; recent blocks on the
moderator page; whole-word, case-insensitive muting; the Muted words screen in Profile; the terms banner hidden
until the terms change once dismissed, and never shown to guests; hidden replies as stubs; dismissing reports, and a new report reopening a
handled target; the avatar change treated as a write.
