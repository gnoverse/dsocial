# Home feed: never empty, dSocial's posts mixed in

Short design, 2026-12-11. Branch `feat/moderation`. Mockup: https://claude.ai/artifact/2v58kGr2tapMzYN87dgEKq
(page "v2 · One feed"; page "v1 · Two tabs" is the dropped first idea).

## Why

A new account opens the app on an empty home feed ("No posts yet"), with nothing to read and no hint of what to do.
Following someone does not help: the realm and the indexer only add the posts made after the Follow, so the feed stays
empty until the followed account posts again.

## What

1. **One home feed, never empty.** Every account's home feed shows what the editorial account `GUEST_FEED_ADDRESS`
   (`mobile/src/constants/guest-feed.ts`, the same key on every network) publishes, **as if the account followed it**:
   its posts and reposts (`PostMessage`, `RepostThread`), not its replies, not the posts of the accounts it follows.
   They are mixed with the rest by date, newest first: a dSocial post made last shows first. All of them, not only those
   made after the account was created. Reposts are how dSocial puts other accounts forward.
2. **"From dSocial"**: a label above each post by the editorial account (its posts and its reposts), in the place and
   style of the repost label.
3. **A guest sees the same rule**: only what the editorial account publishes. Today a guest reads its whole home feed
   (the accounts it follows included); that changes.
4. **"Posts from dSocial" switch** in Profile › Settings, on by default. Off, the editorial account's posts are left out
   of the home feed. Stored on the phone, no transaction. Not shown to a guest (their feed would be empty).
5. **Following someone brings their 5 latest posts** into the follower's home feed, at their place in time (sorted by
   post ID), as X does.
6. **Demo mode does not deviate from the real app**: the same feed, the same label, the same switch, the same 5 posts
   on Follow. Its world gets an editorial account with invented posts and reposts; its world's Follow
   (`src/demo/world.ts`, which today brings every earlier post, appended at the end) brings the 5 latest, at their place
   in time.

**Only the indexer does (1), (4) and (5)**: the realm is unchanged, and its own home feed (`GetJsonHomePosts`, unused by
the app) keeps ignoring the editorial account and the posts made before a Follow.

## Approaches considered

For the feed:
- **One feed, dSocial's posts mixed in (chosen).**
- Two tabs, "dSocial" and "Following", as X's "For you" / "Following". Dropped by the user after the mockup: one feed.

For the posts brought by a Follow:
- **Indexer only (chosen).** No realm change; the indexer replays the chain when it starts, so existing follows get
  them too. The realm's home feed and the indexer's disagree, which is accepted: the app reads only the indexer's.
- Realm and indexer: the realm would stay the source of truth, with the same rule kept in step twice. Not wanted.
- App side: one query per followed account, harder pagination. Dropped.

For the switch:
- **The app tells the indexer (chosen)**: a field of `GetHomePostsRequest`. The indexer, which mixes the posts in,
  just doesn't, and the count stays right.
- The app filters what the indexer returns. Dropped: pages come back part empty while the count includes them, and for
  a recent account, mostly made of dSocial's posts, the feed's retry limit (`MAX_HIDDEN_PAGES`) could show an empty
  feed with posts further down.

## Calls made by Claude (to check)

- **The editorial address is the indexer's configuration** (a flag, defaulting to the app's key), not hard-coded in
  its logic.
- **Mixing at read time**: the home feed the indexer serves is the account's own home posts plus the editorial
  account's posts, merged by post ID, each post once (an account which follows the editorial account explicitly, or is
  it, gets no duplicates). The editorial account's posts go through the same filters as the rest (hidden content,
  hidden accounts, the reader's blocks): blocking it also hides them.
- **The request field** is `exclude_dsocial_posts` (false by default, so installed apps keep the mix). With it, the
  editorial account's posts still show if the account follows it explicitly: a Follow wins over the switch.
- **The guest's feed** is the editorial account's posts alone, from the indexer, with the same label.
- **The switch is per device**, for every account on it, persisted like the network choice.
- **Backfill rules**: the 5 latest posts of the followed account up to the Follow, skipping any already in the
  follower's home posts (a re-follow after an unfollow, since an unfollow removes nothing). A hidden post still takes
  one of the 5 places: visibility is filtered when the feed is read, as today.

## Left to the builder

- The exact look of the label and the switch, within the redesign's theme (`mobile/assets/styles/theme.ts`) and the
  mockup.
- The posts added by a Follow, and those the switch adds or removes, change the indexes the feed pages by: coming back
  to the feed must show the change (e.g. start over from the newest when the count changed by more than what came on
  top, or when the switch changed).
- Tests: the indexer's mix, its request field and its backfill (`tools/indexer-service/index_test.go`), the demo
  world's editorial account and Follow, the guest's feed.
