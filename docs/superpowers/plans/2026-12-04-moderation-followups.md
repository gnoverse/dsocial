# Moderation — follow-ups after plans 1 (library and realm), 2 (indexer) and 3 (app)

Plan 1 finished on 2026-12-04 and plan 2 (`2026-12-07-moderation-indexer.md`) on 2026-12-07, both on branch `feat/moderation`. What later plans must know, and what was knowingly left for later.

## Done in plan 2 (indexer)

- The indexer applies `Block` (follows end both ways, and the blocked account's posts, past ones too, leave the blocker's feed as in the realm's `GetJsonHomePosts`), keeps hidden posts and accounts out of `GetHomePosts` (`nPosts` counts visible posts only), and does not stream a reply to an author who blocked the replier, nor a reply from a hidden account.
- It reads realm **calls**, not chain events: a moderation act done through a contract authority (`ProposeAdminContract`, `SetModeratorsContract`) is not seen. For the beta every act is a `gnokey maketx call` on the realm.
- The notification service is unchanged and does not push reports (decision D8a).

## For the team's report bot (D8a)

- `StreamReport` on the indexer (connect protocol, schema `tools/indexer-service/api/indexerservice.proto`): reporter, `kind` (`post` or `account`), target, reason, comment, and the report's `blockHeight`/`txIndex`.
- Keep the last report's `blockHeight`/`txIndex` and send them back as `sinceHeight`/`sinceIndex` when reconnecting: the indexer replays every report after them, then streams the new ones, each once. Without a position, only new reports come.
- Reconnect whenever the stream ends: a client too slow to read is cut off with `resource_exhausted`; the indexer answers `unavailable` while it starts.
- After a chain reset (local or Berty gnodev only; onyx-1 is not reset), start again without a position: a saved one may be above every new report.
- Checked end to end on a local gnodev on 2026-12-07 with `buf curl` (live report, replay from a position).

## Done in plan 3 (app)

Plan 3 (`2026-12-07-moderation-app.md`) finished on 2026-12-07 on branch `feat/moderation`: terms, report, block, mute, hidden content and ban in the app and in demo mode, and onyx-1 only in release builds (`extra.releaseNetworks`, set by `MY_ENVIRONMENT=production`: the `preview`, `local-production` and `production` profiles). The `latest-testnet` preset became `onyx` (`onyx-1`, no indexer or notification service yet). CI now runs `npm test` in `mobile/`.

## Manual checks still to run (plan 3)

The simulator and device checks were skipped while building (no end-to-end pass yet). Run them on a local gnodev (see the local e2e setup), iOS simulator and the Android device, with a fresh account.

- [ ] Task 5, step 4: hide a reply with `gnokey maketx call ... HidePost ...`: its thread shows "Hidden by moderation". Hide a thread: it leaves the home feed and the profile, nothing crashes.
- [ ] Task 6, step 8 (account that has not accepted): gnod opens the terms sheet; Cancel opens no wallet; Accept signs `AcceptTerms`, then `AddReaction`. After `SetTerms` with new text through `gnokey` as the admin, the sheet shows the new text and `AcceptTerms` succeeds with the new hash.
- [ ] Task 7, step 5: the terms banner shows; dismissed, it stays hidden after a kill and relaunch; `SetTerms` brings it back; no banner in demo mode or as a guest; the welcome link opens the terms before signing in.
- [ ] Task 9, step 8: report a reply with "Other" and a comment: the moderator page (`:_moderation`) lists it and the reply leaves the reporter's thread. The same flow in demo mode. As a guest, the mail app opens with the link.
- [ ] Task 10, step 7 (two accounts): A and B follow each other, A blocks B: both follows end, B's posts leave A's feed at once, B's reply to A's post is refused with "The author has blocked you.". Mute a word: its posts are blurred with a "Muted word" tag, in the feed and in threads, and Unhide shows them; unmute: they show again. Ban A for 60 s with `gnokey`: A sees the ban card, is refused a post with the ban message, can still block, and posts again after 60 s without relaunching. The same flows in demo mode.
- [ ] Task 11, step 6 (whole path, fresh account): welcome link, then the first gnod (terms, then the action), report, block, mute, a hidden reply, a ban. Demo mode: no banner; report, block and mute through the simulated wallet; the guide runs to its end unchanged. A guest: report by email; block and mute ask to sign in. The posts filtered in Task 8 leave the feed, the hashtag screen, profiles and threads.
- [ ] Task 11, step 7: a release build (`MY_ENVIRONMENT=production npx expo run:ios --configuration Release`) lists only "Onyx testnet", no Custom, and a device which had stored `berty` or `custom` opens on onyx.
- [ ] From the reviews: the ActionSheet actions (the Block confirmation, the guest sign-in alert) appear on iOS after the sheet closes.
- [ ] From the reviews: a feed whose newest page is fully hidden (block the author of every post of that page) still loads older pages, and nothing crashes.
- [ ] From the reviews: the terms sheet layout, and the markdown text scrolls.
- [ ] Write down anything that differs from the spec here instead of fixing it beyond plan 3.

## For plan 3 (app)

- `GetJsonTopPostsByID` returns `{}` in place of a hidden thread (the array is positional per requested id).
- `GetThreadPosts` returns stubs `{"id","thread_id","parent_id","user_posts_addr","hidden":true}` for hidden posts, in threads **and** in a user's thread list (`threadID 0`); a hidden repost's stub has `parent_id` ≠ 0.
- App reads: `GetTermsText()`, `GetTermsHash()`, `HasAcceptedTerms(addr)`; realm JSON is now strict (`jsonQuote`).
- Error strings the app may map: `terms of use not accepted`, `banned until <RFC3339>`, `banned permanently`, `blocked by the author`, `post is hidden`, `account is hidden`, library `moderation: …` errors.
- A write costs a storage deposit (~1.5 GNOT per write on gnodev): check on onyx-1 and size test-account funding.

## Plan 4 in progress (onyx-1 deployment)

Plan `2026-12-08-moderation-onyx-deployment.md`: Berty server first, onyx-1 deployment last (user's decision 2026-12-08).

- Done 2026-12-08: the app's `onyx` preset points at `indexer-onyx.gno.berty.io` and `notification-onyx.gno.berty.io`, and has its own guest feed account (`g1hgtc8gdlz0d4s22qes5fs5aszcp6w7u2h3y298`; other networks keep test1); TestFlight test information and review notes in `docs/store/testflight.md`; dSocial's indexer and notification service for onyx in `tools/infra/onyx`; the onyx-1 full node (gnovisor) and its tx-indexer in Berty's infra repo, `~/infra/svc-ams-1/gno` (the rest of `tools/infra` is the user's own stack, untouched).
- The tx-indexer (upstream, 2026-12-08) has no starting-height flag, and onyx's public RPC rate-limits: with its default 100 workers it read ~95 000 blocks in 50 s, then the RPC stopped answering the client for several minutes. Hence our own onyx node on svc-ams-1, started from onyx's full-history archive (~31 GB, every height's state), which the tx-indexer reads locally.
- The editorial account holds 300 GNOT on onyx-1 (2026-12-08); its name is not registered yet.
- Berty server (2026-12-21): runs `moderation/` and `realm/` of 31c4d2c (checked file by file against the chain); the user tested the moderation path end to end by hand, nothing to fix.
- Ready for onyx-1 (2026-12-21): deploy `moderation/` and `realm/` of 31c4d2c (initialAdmin Berty, module paths as planned); `make gno.test` and `make gno.lint` pass on v1.8.1-rc.1; simulated on onyx-1: library 150492143 gas, realm 180326509 gas (commands with ×1.3 in plan 4, Task 6). Onyx services: indexer-onyx and notification-onyx answer (Cloudflare DNS only, not proxied: Universal SSL does not cover `*.gno.berty.io`); the onyx tx-indexer reads onyx-1's official RPC and is caught up. The svc-ams-1 node did not answer `make sync` yet (not needed by the tx-indexer).

- Editorial account (2026-12-21): `nym-dsocial000` registered on onyx-1 for `g1hgtc8gdlz0d4s22qes5fs5aszcp6w7u2h3y298` (namereg/v0 Register is free but takes ~30M gas, not 10M).
- Deployed on onyx-1 (2026-12-21), both by Berty's account, both identical to 31c4d2c file by file: `gno.land/p/nym-berty000/moderation/v0` at height 2021949 (parked ~1 min, then enabled), `gno.land/r/nym-berty000/social` at height 2022062. `GetTermsHash()` = 39c99749…e956 (terms snapshot unchanged), Berty has not accepted the terms, `:_moderation` renders with 0 pending. Admin proof: `SetForbiddenTerms ""` OK at 2022105, 12852173 gas, 321 bytes / 32100ugnot deposit (tx snWLgCxnIv6qgMAIqpY/gphG85AHruiYb8hbJMr6yMU=).

## For plan 4 (onyx-1 deployment)

- **Redeploy both dSocial indexers (Berty, onyx) from a tree with the home feed plan (`2026-12-11-home-feed.md`) before an app build with it ships.** The new app asks a guest's feed with the address "" and passes `excludeDsocialPosts`: an older indexer answers "" with no posts (a guest's feed is empty) and ignores the switch. The indexer's `-editorial` flag defaults to the app's `GUEST_FEED_ADDRESS`. Apps installed before it get the backfill and the mix too, but may miss posts a Follow inserts mid-feed until a pull to refresh.
- Guest feed on onyx-1 (decided by the user 2026-12-07): `GUEST_FEED_ADDRESS` (gnodev's test1 today) becomes a dedicated editorial account held by Berty (e.g. `dsocial`), separate from the admin/moderator account. It follows the active, interesting accounts; the guest reads its home feed. No code beyond the constant: the realm already drops from its home feed the accounts it blocks and the hidden posts. Rejected: ranking accounts by number of posts (needs indexer work, rewards spam) and asking the guest to follow (a guest cannot sign). Optional, same plan or later: on a signed-in user's empty feed, suggest accounts to follow (as X and Bluesky do).
- After deploying on onyx-1, run `npm run terms:snapshot -- --rpc https://rpc.onyx.testnets.gno.land` in `mobile/` and commit the result if it changed.
- Set the onyx indexer and notification service URLs in the `onyx` preset (`mobile/src/constants/networks.ts`).
- The review notes (App Store / TestFlight) point to the `...` menu and the profile for report and block.
- Run the tx-indexer and the dSocial indexer against onyx-1 (`-realm gno.land/r/nym-berty000/social`, the default); the report bot connects to that indexer.

- The first admin **and** moderator is fixed in the realm source: Berty's account `g1qynsu9dwj9lq0m5fkje7jh6qy3md80ztqnshhm` (`initialAdmin`, decided by the user 2026-12-04), whatever key submits the package. Never deploy a tree where the integration patch replaced it with test1 (`make gno.integration` restores it; check `grep initialAdmin realm/moderation.gno` before deploying).
- The realm path is `gno.land/r/nym-berty000/social` on every network (user's decision 2026-12-04): onyx-1, the Berty server, local gnodev. Deploy `gno.land/p/nym-berty000/moderation/v0` before the realm.
- The Berty server (`tools/infra`, a gnodev) must be redeployed from this tree to serve the new path; its gnodev now loads `/dsocial/moderation` before `/dsocial/realm`. Posts made on the old `r/berty/social` do not move to the new path.
- Run the moderator page's gnokey commands verbatim on gnodev, then on onyx-1, to confirm `-gas-wanted 50000000`.
- A contract proposed with `ProposeAdminContract` must be able to call every admin act it will need.

## Knowingly left for later

- App (plan 3 final review, parked): an action started between the `AcceptTerms` commit and the moderation reload can reopen the terms sheet (a second `AcceptTerms` is harmless). Two `loadModeration` in flight (return to the app + transaction outcome) have no ordering guard: the last answer wins until the next reload; a request id would close it.
- App (plan 3 reviews, minor): muted phrases match only the exact spacing typed (no `\s+`), no Unicode NFC normalization; `useWalletTx` runs in every post card's menu; the 5-page cap on fully filtered pages; `setActiveNetwork` has no release guard of its own (`getActiveNetwork` resolves it).

- Plan 3 (app): no list of blocked accounts (unblock is done from the profile), and reporting an account does not hide its posts.

- Pre-existing, found reading the realm during plan 2's end-to-end run (not reproduced): `follow` returns the global post counter, 0 before the chain's first post, also when it records the follow (the followed account has a `UserPosts` without posts, e.g. created by its own `Follow`). The indexer reads 0 as "not followed" and ignores it. Only possible on a chain without any post yet.

- CI does not run `gno lint` (only `make gno.lint` locally).
- A hidden account's own JSON lists (followers, following, home, `GetJsonUserPostsInfo`) still answer (addresses and counts, not hidden content).
- Replies, gnods and reposts on hidden posts are allowed.
- Moderators can sanction one another and the admin (sanctions never remove authority).
- Pending admin proposals never expire (the admin can cancel or replace them).
- Test gaps: block/mute events, sorted order of lists, a `Pending` ordering test that can fail, non-ASCII `CheckText` cases, several moderator-page paths, a strict-parser test of a full `GetThreadPosts`.
- Code polish: limit values repeated as literals in error strings and docs; generic helper names (`check`, `splitLines`); page work copies all reports and history before slicing; `make gno.integration` port check matches clients, no fail-fast on a crashed gnodev.
