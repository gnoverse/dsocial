# Moderation in the indexer — Implementation Plan (2 of 4)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The dSocial indexer follows the realm's moderation calls (blocks change the follow graph, hidden posts and accounts leave the home feeds) and streams new reports for the team's monitoring bot, replayed from the bot's last position so a restart loses none; a blocker is never notified of a reply from the account they blocked.

**Architecture:** The indexer already rebuilds its state from the realm's successful `MsgCall`s served by the tx-indexer (`tools/indexer-service/index.go`, `index.apply`). This plan adds the moderation calls to `apply`, keeps blocks and hidden state in the `index`, filters `homePosts` with it, and adds a `StreamReport` RPC next to `StreamPostReply`, both fed by one generic hub. The notification service is unchanged: it only notifies the replies the indexer streams. Reports reach the team through a bot (e.g. Discord) subscribed to `StreamReport`, built outside this plan (decision D8a).

**Tech Stack:** Go 1.24, connect-go, protobuf with `buf generate` (remote plugins), genqlient (unchanged).

**Spec:** `docs/superpowers/specs/2026-12-04-ugc-moderation-design.md` §9 (decision D8 in `…-decisions.md`); realm API from plan 1 (`docs/superpowers/plans/2026-12-04-moderation-lib-and-realm.md`, follow-ups in `2026-12-04-moderation-followups.md`).

## Global Constraints

- Work on the branch `feat/moderation`, one commit per task, never on `main`.
- The indexer reads **calls**, not chain events: the GraphQL query and `generated.go` do not change. Only successful `MsgCall`s whose `pkg_path` is the realm reach `apply` (existing filter in `applyTx`).
- Accepted limit: a moderation act done through a contract authority (`ProposeAdminContract`, `SetModeratorsContract`) is a call to another realm and is not seen. For the beta every act is a `gnokey maketx call` on the realm.
- Realm call arguments as the indexer receives them (`call.Args`, all strings):
  - `Block(addr)`, `Unblock(addr)`
  - `ReportPost(userPostsAddr, threadid, postid, reason, comment)`, `ReportAccount(addr, reason, comment)`
  - `HidePost(userPostsAddr, threadid, postid, reason, note)`, `UnhidePost(userPostsAddr, threadid, postid, note)`
  - `HideAccount(addr, reason, note)`, `UnhideAccount(addr, note)`
  - `Ban(addr, seconds, reason, note)` (`seconds` = `-1` for permanent), `Unban(addr, note)`
- Realm semantics to mirror exactly: `Block` ends the follows **both ways** (caller→addr and addr→caller), also when the caller already blocked addr; a permanent ban hides the account; `Unban` never unhides; `UnhideAccount` does.
- Content key, as the realm's `contentID`: `<userPostsAddr>/<threadID>/<postID>` in decimal, a thread's postID being its threadID. Parse the ids with `strconv.ParseUint` and format them back, so `"07"` and `"7"` give one key.
- Live streams publish only new transactions (`isNew` in `applyTx`), never history replayed at start or reconnection: same rule as replies. The one replay is `StreamReport` from a position the client gives (Task 4), served from the index, not from the hub.
- A transaction's position is `(blockHeight, txIndex)`, ordered as `txPosition.after`. Accepted limit: after a chain reset (local gnodev only, onyx-1 is not reset) a client's saved position may be above every new report; it must start again without a position.
- Proto changes are additive: existing RPCs and fields keep their numbers and meaning (released app builds call `GetHomePosts`).
- Report monitoring (D8a, 2026-12-07): the team's bot subscribes to `StreamReport`; the bot is not built here, and the notification service does not push reports.

## Review Focus

1. Blocking someone one does not follow, who does not follow back, or blocking twice: no error, follows untouched elsewhere, the block recorded once (test in Task 1).
2. Unblock, then a reply from the unblocked account to the unblocker's post: notified again (test in Task 1).
3. A thread hidden then unhidden: back in every home feed at its original place, and `nPosts` counts only visible posts while hidden (test in Task 2).
4. A permanent ban, then `Unban`: the account's posts stay out of the feeds until `UnhideAccount` (test in Task 2).
5. A report comment with quotes, newlines and non-ASCII text, and an empty comment: reaches the stream intact (test in Task 3); a report call with missing arguments is an indexing error, not a panic (test in Task 3).
6. A bot reconnecting with its last position while a report is being indexed: that report arrives exactly once, neither lost between the replay and the live part nor sent twice (test in Task 4).

---

## File structure

| File | Responsibility |
|---|---|
| `tools/indexer-service/index.go` | the index: follow graph, blocks, hidden posts and accounts, `apply`, `homePosts` |
| `tools/indexer-service/moderation.go` (new) | `apply`'s moderation cases, the content key, the hidden/blocked predicates |
| `tools/indexer-service/moderation_test.go` (new) | tests of blocks, hiding, report parsing |
| `tools/indexer-service/hub.go` (renamed from `replies.go`) | generic fan-out hub for both streams, cuts off a slow subscriber |
| `tools/indexer-service/hub_test.go` (renamed from `replies_test.go`) | hub tests |
| `tools/indexer-service/api/indexerservice.proto`, `api/gen/**` | `StreamReport` RPC and message, regenerated code |
| `tools/indexer-service/api.go`, `service.go`, `graphql_client.go` | `StreamReport` handler, the reports hub, publishing |
| `tools/indexer-service/api_test.go` (new) | replay then live, without loss or duplicate |
| `.github/workflows/tools-tests.yml` (new) | `go test -race` of both services on pull requests |
| `docs/superpowers/plans/2026-12-04-moderation-followups.md` | plan 2 done, what plans 3 and 4 inherit |

---

### Task 1: Blocks in the indexer

**Files:**
- Create: `tools/indexer-service/moderation.go`, `tools/indexer-service/moderation_test.go`
- Modify: `tools/indexer-service/index.go` (fields of `index`, `newIndex`, the `PostReply` case)

**Interfaces:**
- Produces: `index.blocks map[string]map[string]bool` (blocker → blocked set); `func (ix *index) isBlocked(blocker, who string) bool` (caller holds the lock); `apply` handles `"Block"` and `"Unblock"` by calling `func (ix *index) applyModeration(c call) (handled bool, err error)` from `apply`'s `default` branch.

- [ ] **Step 1: Write the failing tests** in `moderation_test.go` (reuse `mustApply`, `homeIDs`, `equalIDs`, `postID` from `index_test.go`)

```go
func TestBlockEndsFollowsBothWays(t *testing.T) {
	// alice follows bob, bob follows alice; alice blocks bob; both post: neither sees the other.
	// alice's home = [her own post], bob's home = [his own post].
}
func TestBlockWithoutFollowsAndTwiceIsHarmless(t *testing.T) {
	// carol follows bob; alice blocks bob twice (no error); bob posts: carol still gets it.
	// ix.isBlocked(alice, bob) == true.
}
func TestBlockAfterBlockerFollowedAgain(t *testing.T) {
	// alice blocks bob, alice follows bob (the realm allows it), alice blocks bob again:
	// bob's next post is not in alice's home.
}
func TestUnblock(t *testing.T) {
	// alice blocks bob then unblocks: isBlocked(alice, bob) == false; follows are not restored.
}
func TestReplyToBlockerIsNotNotified(t *testing.T) {
	// bob posts 1; bob blocks alice; alice's PostReply to post 1 (the realm refuses it today:
	// this guards the notification anyway) => apply returns no reply.
	// After Unblock, a new reply => reply with RecipientAddr bob.
}
func TestBlockMissingAddrIsAnError(t *testing.T) {
	// Block and Unblock with no args => error.
}
```

- [ ] **Step 2: Run them to verify they fail**

Run: `cd tools/indexer-service && go test -run 'Block|Unblock' ./...`
Expected: FAIL (`isBlocked` undefined).

- [ ] **Step 3: Implement** `blocks` in `index`/`newIndex`, `isBlocked`, and in `applyModeration`: `Block` adds `Args[0]` to the caller's set and deletes `userPosts[caller].followers[Args[0]]` and `userPosts[Args[0]].followers[caller]` when present; `Unblock` removes it from the set. In the `PostReply` case, return no reply when `ix.isBlocked(recipient, c.Caller)`, still recording the author.

- [ ] **Step 4: Run all the indexer tests with the race detector**

Run: `cd tools/indexer-service && go test -race ./...`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add tools/indexer-service
git commit -m "feat(indexer): blocks end follows both ways and silence replies to the blocker"
```

---

### Task 2: Hidden posts and accounts leave the home feeds

**Files:**
- Modify: `tools/indexer-service/moderation.go`, `tools/indexer-service/index.go` (`homePosts`, the `PostReply` case)
- Test: `tools/indexer-service/moderation_test.go`

**Interfaces:**
- Consumes: `applyModeration` (Task 1).
- Produces: `index.hiddenContent map[string]bool`, `index.hiddenAccounts map[string]bool`; `func contentKey(userPostsAddr string, threadID, postID uint64) string`; `func (ix *index) visible(p UserAndPostID) bool`. `homePosts(userAddr, start, end)` keeps its signature; `n` and the range now count visible posts only.

- [ ] **Step 1: Write the failing tests**

```go
func TestHiddenThreadLeavesAndComesBack(t *testing.T) {
	// bob posts 1, 2, 3; alice follows bob before. HidePost(bob, "2", "2", "spam", "") =>
	// homeIDs(alice) == [1 3], homePosts(alice, 0, 10) n == 2.
	// UnhidePost(bob, "2", "2", "") => [1 2 3].
}
func TestHidePostIdsAreNormalised(t *testing.T) {
	// HidePost(bob, "02", "02", ...) hides post 2.
}
func TestHiddenReplyDoesNotTouchTheFeed(t *testing.T) {
	// HidePost(bob, "1", "5", ...) on a reply: bob's home unchanged.
}
func TestHiddenAccountLeavesEveryFeed(t *testing.T) {
	// bob posts, alice reposts bob's thread (RepostThread, her own post id).
	// HideAccount(bob) => bob's posts leave alice's and carol's feeds; alice's repost stays.
	// UnhideAccount(bob) => back.
}
func TestPermanentBanHidesAndUnbanKeepsHidden(t *testing.T) {
	// Ban(bob, "-1", "spam", "") => hidden; Unban(bob, "") => still hidden;
	// UnhideAccount(bob, "") => visible. Ban(carol, "86400", ...) => carol stays visible.
}
func TestReplyFromHiddenAccountIsNotNotified(t *testing.T) {
	// HideAccount(carol); carol's PostReply to bob's post => apply returns no reply.
}
func TestMalformedModerationCallsAreErrors(t *testing.T) {
	// HidePost with 2 args, HidePost with threadid "x", Ban with seconds "x", HideAccount with no args.
}
```

- [ ] **Step 2: Run them to verify they fail**

Run: `cd tools/indexer-service && go test -run 'Hidden|Hide|Ban|Malformed' ./...`
Expected: FAIL (`contentKey` undefined).

- [ ] **Step 3: Implement** the cases `HidePost`, `UnhidePost`, `HideAccount`, `UnhideAccount`, `Ban` (hide when `seconds` parses to `-1`), `Unban` (no state change) in `applyModeration`; `visible` is false when `hiddenAccounts[p.UserPostAddr]` or `hiddenContent[contentKey(p.UserPostAddr, p.PostID, p.PostID)]`; `homePosts` filters the user's list with `visible` before counting and slicing. In `PostReply`, no reply when `hiddenAccounts[c.Caller]`.

- [ ] **Step 4: Run all the indexer tests with the race detector**

Run: `cd tools/indexer-service && go test -race ./...`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add tools/indexer-service
git commit -m "feat(indexer): hidden posts and accounts leave the home feeds"
```

---

### Task 3: The report stream

**Files:**
- Modify: `tools/indexer-service/api/indexerservice.proto`, `api/gen/**` (regenerated), `index.go`, `moderation.go`, `api.go`, `service.go`, `graphql_client.go` (`applyTx`)
- Rename: `replies.go` → `hub.go`, `replies_test.go` → `hub_test.go`
- Test: `moderation_test.go`, `hub_test.go`, `index_test.go`, `apply_test.go`

**Interfaces:**
- Consumes: `applyModeration` (Task 1).
- Produces:
  - `type report struct { ReporterAddr, Kind, UserPostAddr, ThreadID, PostID, Reason, Comment string }`, `Kind` being `"post"` or `"account"`; for an account `UserPostAddr` is the reported account and `ThreadID`, `PostID` are empty.
  - `type effect struct { reply *postReply; report *report }`; `func (ix *index) apply(c call) (effect, error)` (was `(*postReply, error)`; `mustApply` returns `effect`).
  - `type hub[T any] struct`, `func newHub[T any](logger *zap.Logger, stream string) *hub[T]`, `subscribe() (<-chan T, func())`, `publish(v T)`; `indexerService.replies *hub[*postReply]`, `indexerService.reports *hub[*report]`.
  - Proto, appended to the service and the messages:

```proto
  // StreamReport returns a stream of the new reports (ReportPost and ReportAccount calls).
  rpc StreamReport(StreamReportRequest) returns (stream StreamReportResponse);

message StreamReportRequest {}

message StreamReportResponse {
  string reporterAddr = 1 [json_name = "reporterAddr"];
  // "post" or "account".
  string kind = 2 [json_name = "kind"];
  // The reported post's user posts, or the reported account.
  string userPostAddr = 3 [json_name = "userPostAddr"];
  // The reported post, as in ReportPost (postID == threadID for a thread). Empty for an account.
  string threadID = 4 [json_name = "threadID"];
  string postID = 5 [json_name = "postID"];
  string reason = 6 [json_name = "reason"];
  string comment = 7 [json_name = "comment"];
}
```

- [ ] **Step 1: Write the failing tests**

```go
func TestReportPostIsStreamed(t *testing.T) {
	// ReportPost(bob, "1", "3", "harassment", "go away \"now\"\nplease é") by alice =>
	// effect.report == &report{ReporterAddr: alice, Kind: "post", UserPostAddr: bob,
	//   ThreadID: "1", PostID: "3", Reason: "harassment", Comment: <same comment>}
}
func TestReportAccountIsStreamed(t *testing.T) {
	// ReportAccount(bob, "spam", "") by alice => Kind "account", UserPostAddr bob, empty ids and comment.
}
func TestReportWithMissingArgsIsAnError(t *testing.T) {
	// ReportPost with 4 args, ReportAccount with 2 args => error, no panic.
}
// hub_test.go: the four existing hub tests, on newHub[*postReply].
// apply_test.go: TestApplyTxPublishesOnlyNewReports — applyTx with isNew false then true:
// a subscriber of s.reports gets only the second.
```

- [ ] **Step 2: Run them to verify they fail**

Run: `cd tools/indexer-service && go test ./...`
Expected: FAIL to compile (`effect`, `report`, `newHub` undefined).

- [ ] **Step 3: Implement** the generic hub (the log line names the stream), `effect`, the two report cases, publishing in `applyTx` when `isNew`, and `StreamReport` in `api.go` on the model of `StreamPostReply`.

- [ ] **Step 4: Regenerate the API code**

Run: `cd tools/indexer-service && buf generate api`
Expected: `git status` shows changes only under `tools/indexer-service/api/gen/` (`StreamReport` in `indexerservice.connect.go`). The notification service's indexer client and `mobile/src/grpc/gen` stay as they are: neither uses the stream, and the change is additive.

- [ ] **Step 5: Run the tests with the race detector, and build**

Run: `cd tools/indexer-service && go test -race ./... && go build ./...`
Expected: PASS, builds.

- [ ] **Step 6: Commit**

```bash
git add tools/indexer-service
git commit -m "feat(indexer): stream the new reports"
```

---

### Task 4: Replay the reports from a position

A bot that restarts, or loses its connection, gives the position of the last report it got and receives every report after it, then the new ones, with none lost or sent twice.

**Files:**
- Modify: `tools/indexer-service/api/indexerservice.proto`, `api/gen/**` (regenerated), `index.go`, `moderation.go`, `hub.go`, `api.go`, `graphql_client.go` (`sync`, `applyTx`)
- Test: `moderation_test.go`, `hub_test.go`, `apply_test.go`, `api_test.go` (new)

**Interfaces:**
- Consumes: `report`, `effect`, `hub[T]`, `StreamReport` (Task 3); `txPosition` (`graphql_client.go`).
- Produces:
  - `call.Pos txPosition`; `report.Pos txPosition`, set by `apply` from the call.
  - `index.reports []*report`, every report in chain order; `func (ix *index) reportsAfter(p txPosition) []*report` (a copy, under the read lock).
  - `func (s *indexerService) applyTx(ix *index, pos txPosition, messages []CallInfoMessagesTransactionMessage, response CallInfoResponseTransactionResponse, isNew bool)` (gains `pos`).
  - `func (s *indexerService) streamReports(ctx context.Context, since *txPosition, send func(*report) error) error`: the body of `StreamReport`, testable without a server.
  - Hub: a subscriber whose buffer is full is cut off (unsubscribed, its channel closed) instead of losing the item silently; `StreamReport` and `StreamPostReply` then end with `connect.CodeResourceExhausted`, and the client reconnects (the notification service already does).
  - Proto changes (additive):

```proto
message StreamReportRequest {
  // When set, first send every report after (sinceHeight, sinceIndex), then the new ones. When not set, only the new
  // ones. A client keeps the position of the last report it got and gives it back when it reconnects.
  optional int64 sinceHeight = 1 [json_name = "sinceHeight"];
  int64 sinceIndex = 2 [json_name = "sinceIndex"];
}

// appended to StreamReportResponse:
  // The report's transaction: block height, and index in the block.
  int64 blockHeight = 8 [json_name = "blockHeight"];
  int64 txIndex = 9 [json_name = "txIndex"];
```

- [ ] **Step 1: Write the failing tests**

```go
// moderation_test.go
func TestReportsAfter(t *testing.T) {
	// reports at {5,0}, {5,1}, {7,0} => reportsAfter({5,0}) == the last two; reportsAfter({}) == all three;
	// reportsAfter({7,0}) == none. Each report's Pos is its call's Pos.
}
// hub_test.go
func TestSlowSubscriberIsCutOff(t *testing.T) {
	// publish subscriberBuffer+1 items without reading => the channel yields subscriberBuffer items, then is closed;
	// a second, reading subscriber gets all of them.
}
// api_test.go (an indexerService with an index and a reports hub, send collecting into a slice)
func TestStreamReportsReplaysThenGoesLive(t *testing.T) {
	// index holds reports at {5,0}, {6,0}; since = {5,0}; then publish {7,0} on the hub =>
	// sent == [{6,0}, {7,0}].
}
func TestStreamReportsSendsAReportOnlyOnce(t *testing.T) {
	// The race of Review Focus 6: a report at {6,0} is both in the index and published on the hub
	// (indexed after the subscription, before the snapshot) => sent once.
}
func TestStreamReportsWithoutPositionIsLiveOnly(t *testing.T) {
	// since == nil, index holds {5,0}; publish {6,0} => sent == [{6,0}].
}
func TestStreamReportsWhileStarting(t *testing.T) {
	// since set and no index yet => connect error with CodeUnavailable.
}
func TestStreamReportsCutOff(t *testing.T) {
	// the hub closes the channel => connect error with CodeResourceExhausted.
}
```

- [ ] **Step 2: Run them to verify they fail**

Run: `cd tools/indexer-service && go test ./...`
Expected: FAIL to compile (`reportsAfter`, `streamReports` undefined).

- [ ] **Step 3: Implement.** `sync` passes each transaction's position to `applyTx`, which puts it in the call; `apply` stamps it on the report and appends the report to `ix.reports`. `streamReports` subscribes to the hub **before** reading `reportsAfter(*since)` from the current index, sends that replay, remembers the last position sent, then sends each live report only if it is after that position. `StreamReport` converts the request (`sinceHeight` absent → `since` nil) and the reports, and calls `streamReports`.

- [ ] **Step 4: Regenerate the API code**

Run: `cd tools/indexer-service && buf generate api`
Expected: changes only under `tools/indexer-service/api/gen/`.

- [ ] **Step 5: Run the tests with the race detector, and build**

Run: `cd tools/indexer-service && go test -race ./... && go build ./...`
Expected: PASS, builds.

- [ ] **Step 6: Commit**

```bash
git add tools/indexer-service
git commit -m "feat(indexer): replay the reports from a client's position"
```

---

### Task 5: End to end on gnodev, CI, follow-ups

**Files:**
- Create: `.github/workflows/tools-tests.yml`
- Modify: `docs/superpowers/plans/2026-12-04-moderation-followups.md`

- [ ] **Step 1: Add the CI workflow**: on pull requests touching `tools/indexer-service/**`, `tools/notification-service/**` or the workflow itself, one job per service (matrix) with `actions/setup-go` reading the service's `go.mod`, running `go vet ./...` and `go test -race ./...` in the service directory.

- [ ] **Step 2: Run the same commands locally**

Run: `for d in tools/indexer-service tools/notification-service; do (cd $d && go vet ./... && go test -race ./...) || break; done`
Expected: PASS for both.

- [ ] **Step 3: End to end on a local gnodev** (setup in the "local e2e test setup" notes: gnokey and gnodev built from `~/gno`, upstream tx-indexer). Start gnodev with `moderation/` and `realm/` and `initialAdmin` patched to test1 as `make gno.integration` does (restore with `git checkout realm/moderation.gno realm/gnomod.toml` after), the tx-indexer, the indexer with `-realm` set to the module path in use, and a `buf curl --protocol connect --schema tools/indexer-service/api/indexerservice.proto http://127.0.0.1:26660/land.gno.dsocial.indexerservice.v1.IndexerService/StreamReport` left running. With test1 and a second funded key (each `AcceptTerms` with `GetTermsHash()` first): the second key follows test1, test1 posts twice, then:
  - test1 `ReportPost` on the second key's post → one message on the `buf curl` stream with the call's arguments;
  - test1 `HidePost` on its own first post → `GetHomePosts` of the second key returns only the second post, `nPosts` 1;
  - test1 `Block` on the second key → test1's next post is not in the second key's home feed;
  - stop `buf curl`, make a second report, start it again with `-d '{"sinceHeight": <blockHeight of the first report>, "sinceIndex": <its txIndex>}'` → the second report arrives, the first does not.

Expected: all three as described. Write down any deviation as a finding before going on.

- [ ] **Step 4: Update the follow-ups** in `2026-12-04-moderation-followups.md`: plan 2 done (date, branch); for the team's bot, `StreamReport` (connect protocol, schema `tools/indexer-service/api/indexerservice.proto`): keep the last report's `blockHeight`/`txIndex` and send them back as `sinceHeight`/`sinceIndex` when reconnecting, reconnect when the stream ends (a slow client is cut off), and start without a position after a chain reset; for plan 4, the indexer and tx-indexer must run against onyx-1; the contract-authority limit from Global Constraints.

- [ ] **Step 5: Commit**

```bash
git add .github/workflows/tools-tests.yml docs/superpowers/plans/2026-12-04-moderation-followups.md
git commit -m "ci: test the indexer and notification services; docs: plan 2 follow-ups"
```
