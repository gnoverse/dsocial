# Moderation — follow-ups after plan 1 (library and realm)

Plan 1 finished on 2026-12-04 (branch `feat/moderation`). What later plans must know, and what was knowingly left for later.

## For plan 2 (indexer and notifications)

- `Block` unfollows in both directions: the indexer, which rebuilds the follow graph from realm calls, must apply it.
- Reports to stream: library events `Reported{realm,reporter,target,reason}`; all library events carry `realm` = the embedding realm's path.

## For plan 3 (app)

- `GetJsonTopPostsByID` returns `{}` in place of a hidden thread (the array is positional per requested id).
- `GetThreadPosts` returns stubs `{"id","thread_id","parent_id","user_posts_addr","hidden":true}` for hidden posts, in threads **and** in a user's thread list (`threadID 0`); a hidden repost's stub has `parent_id` ≠ 0.
- App reads: `GetTermsText()`, `GetTermsHash()`, `HasAcceptedTerms(addr)`, `GetJsonModerationState(addr)`, `GetJsonSanctions(addr)`; realm JSON is now strict (`jsonQuote`).
- Error strings the app may map: `terms of use not accepted`, `banned until <RFC3339>`, `banned permanently`, `blocked by the author`, `post is hidden`, `account is hidden`, library `moderation: …` errors.
- A write costs a storage deposit (~1.5 GNOT per write on gnodev): check on onyx-1 and size test-account funding.

## For plan 4 (onyx-1 deployment)

- The first admin **and** moderator is fixed in the realm source: Berty's account `g1qynsu9dwj9lq0m5fkje7jh6qy3md80ztqnshhm` (`initialAdmin`, decided by the user 2026-12-04), whatever key submits the package. Never deploy a tree where the integration patch replaced it with test1 (`make gno.integration` restores it; check `grep initialAdmin realm/moderation.gno` before deploying).
- The realm path is `gno.land/r/nym-berty000/social` on every network (user's decision 2026-12-04): onyx-1, the Berty server, local gnodev. Deploy `gno.land/p/nym-berty000/moderation/v0` before the realm.
- The Berty server (`tools/infra`, a gnodev) must be redeployed from this tree to serve the new path; its gnodev now loads `/dsocial/moderation` before `/dsocial/realm`. Posts made on the old `r/berty/social` do not move to the new path.
- Run the moderator page's gnokey commands verbatim on gnodev, then on onyx-1, to confirm `-gas-wanted 50000000`.
- A contract proposed with `ProposeAdminContract` must be able to call every admin act it will need.

## Knowingly left for later

- CI does not run `gno lint` (only `make gno.lint` locally).
- A hidden account's own JSON lists (followers, following, home, `GetJsonUserPostsInfo`) still answer (addresses and counts, not hidden content).
- Replies, gnods and reposts on hidden posts are allowed.
- Moderators can sanction one another and the admin (sanctions never remove authority).
- Pending admin proposals never expire (the admin can cancel or replace them).
- Test gaps: block/mute events, sorted order of lists, a `Pending` ordering test that can fail, non-ASCII `CheckText` cases, several moderator-page paths, a strict-parser test of a full `GetThreadPosts`.
- Code polish: limit values repeated as literals in error strings and docs; generic helper names (`check`, `splitLines`); page work copies all reports and history before slicing; `make gno.integration` port check matches clients, no fail-fast on a crashed gnodev.
