# Moderation library and dSocial realm — Implementation Plan (1 of 4)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Before writing any `.gno` file, load the `gnomcp:gno-build` skill and its references (`patterns.md`, `interrealm.md`, `security.md`, `build.md`): Gno is not Go.

**Goal:** A generic moderation `/p/` package and a dSocial realm that enforces it (terms, reports, bans, blocks, mutes, hidden content, dormant forbidden terms), tested locally against onyx-1's gno release.

**Architecture:** The library holds all moderation state and rules in one encapsulated type, gated by two `authz.Authorizer`s (admin, moderators); the realm stores one unexported instance, calls it from its crossing functions, and filters its reads with it. Plans 2 (indexer + notifications), 3 (app) and 4 (Onyx deployment) build on the realm API defined here.

**Tech Stack:** Gno (gno `v1.8.1-rc.1`, the release onyx-1 runs: `build_version` read 2026-12-04), `gno.land/p/moul/authz/v0`, `gno.land/p/nt/avl/v0`, `gno.land/p/nt/uassert/v0`, `gno.land/p/nt/urequire/v0`, bash + gnokey integration tests on gnodev.

**Spec:** `docs/superpowers/specs/2026-12-04-ugc-moderation-design.md` (decision trail: `…-decisions.md`).

## Global Constraints

- Gno toolchain: `v1.8.1-rc.1` (commit `296f29ac3a70e2110bdc84c0975aa43625b31132`) for tests, lint and CI.
- Library module: `gno.land/p/nym-berty000/moderation/v0`, package `moderation`, in `moderation/` at the repo root. The realm imports exactly this path, locally and on onyx-1.
- Realm module stays `gno.land/r/berty/social` locally (deployed at `gno.land/r/nym-berty000/social` on onyx-1 by plan 4).
- The library knows nothing of dSocial: no dSocial wording, content ids are opaque strings.
- Content id built by the realm: `<userPostsAddr>/<threadID>/<postID>` (decimal; a thread's postID equals its threadID).
- Reasons (exact strings): `illegal`, `violence`, `harassment`, `hate`, `sexual`, `privacy`, `spam`, `copyright`, `other`.
- Report comment: optional, required with `other`, at most 500 bytes.
- Muted words: at most 100 per account, each 1–50 bytes after trimming, stored lowercase, no duplicates.
- Ban duration: seconds > 0, or `moderation.Permanent` (= -1). A permanent ban hides the account.
- Terms hash: lowercase hex SHA-256 of the terms text. Empty terms text = enforcement off (everyone may write).
- Authority transfers take a realm **path**, never an `authz.Authority` value (valopers' rule, avoids impl-substitution).
- No exported function returns a closure, an executor, the `*Moderation` instance or an interior pointer; none has a signature assignable to `func(realm) error`.
- No callbacks into caller-supplied functions; reads return copies (no `Iterate(cb)` exported).
- Every moderation act emits a `chain.Emit` event (names in Task 2–5 Interfaces).
- Realm reads for the app keep the existing qEval string convention (`GetJson…` returns a JSON string; plain getters return plain strings).
- Commit after each task, on a feature branch `feat/moderation` (never on `main`).

## Review Focus

1. A thread where some replies are hidden: indices and counts must stay stable, hidden replies come back as stubs, pagination still returns the visible neighbours (test in Task 8).
2. Terms text with quotes, newlines and non-ASCII characters must round-trip through `GetTermsText()` → qEval → the app's `parseQEvalString` (test in Task 7 and integration Task 10).
3. Ban timing: a ban ending exactly now, a new ban replacing a running one, unban then re-ban; history keeps every entry in order (test in Task 4).
4. Muted words normalisation: case, surrounding spaces, duplicates, empty, over-long, the 101st word (test in Task 3).
5. Reporting oneself, reporting one's own post, reporting a post or account that does not exist: refused (test in Task 6).

---

## File structure

| File | Responsibility |
|---|---|
| `moderation/gnomod.toml` | module `gno.land/p/nym-berty000/moderation/v0` |
| `moderation/doc.gno` | package doc, usage example, security notes |
| `moderation/moderation.gno` | `Moderation` type, `New`, the two authorities, admin acts |
| `moderation/reasons.gno` | reason constants, validation |
| `moderation/terms.gno` | terms text, hash, acceptances |
| `moderation/users.gno` | blocks and muted words |
| `moderation/sanctions.gno` | bans, history |
| `moderation/hidden.gno` | hidden content and accounts |
| `moderation/reports.gno` | reports, pending/handled, dismiss |
| `moderation/forbidden.gno` | forbidden terms, `CheckText` |
| `moderation/*_test.gno` | unit tests of non-crossing logic |
| `moderation/filetests/z*_filetest.gno` | authority and caller-identity tests through a test realm |
| `realm/moderation.gno` | the realm's instance, initial admin, write guards, moderator functions |
| `realm/terms.gno` | initial terms text (from spec §6) |
| `realm/public.gno`, `post.gno`, `userposts.gno`, `render.gno` | guards on writes, filters on reads |
| `realm/render_moderation.gno` | the moderator page |
| `realm/moderation_test.gno` | realm unit tests |
| `realm/tests/test.sh`, `env.sh` | integration tests |
| `Makefile` (root), `.github/workflows/realm-tests.yml`, `.gitignore` | local and CI test runs at the pinned release |

---

### Task 1: Toolchain, scaffold and CI at onyx-1's release

**Files:**
- Create: `Makefile` (root; targets `gno.setup`, `gno.test`), `moderation/gnomod.toml`, `moderation/doc.gno`
- Modify: `.github/workflows/realm-tests.yml`, `.gitignore` (add `.gno/`)

**Interfaces:**
- Produces: `make gno.test` runs `gno test` for `moderation/` and `realm/` exactly as CI does; `make gno.lint` runs `gno lint` on both.

- [ ] **Step 1:** `make gno.setup` clones `https://github.com/gnolang/gno` at `296f29ac3a70e2110bdc84c0975aa43625b31132` into `.gno/` (shallow fetch of that commit) and `go install ./gnovm/cmd/gno` with `GOBIN=.gno/bin`.
- [ ] **Step 2:** `make gno.test` copies `moderation/` to `.gno/examples/gno.land/p/nym-berty000/moderation/v0` and `realm/` to `.gno/examples/gno.land/r/berty/social`, then from `.gno/examples` with `GNOROOT=$(pwd)/.gno` runs `.gno/bin/gno test -v` on both paths. `gno.lint` does the same with `gno lint`.
- [ ] **Step 3:** CI: change both jobs' `ref` to `296f29ac3a70e2110bdc84c0975aa43625b31132`; the unit-test job also copies `moderation/` as in Step 2 and tests it; the integration job loads `moderation/` in gnodev too (`gnodev staging --no-web --no-watch moderation/ realm/`).
- [ ] **Step 4:** Run `make gno.test`. Expected: the existing realm tests PASS at the new release (if a test breaks only because of the release bump, fix it in this task and say so in the commit).
- [ ] **Step 5:** Commit `build: test the realm at onyx-1's gno release, scaffold the moderation package`.

### Task 2: `Moderation` type, authorities, terms

**Files:** Create `moderation/moderation.gno`, `moderation/terms.gno`, `moderation/reasons.gno`, `moderation/terms_test.gno`, `moderation/filetests/z1_authority_filetest.gno`, `moderation/filetests/z2_terms_filetest.gno`

**Interfaces:**
- Produces:
  - `const Permanent int64 = -1`
  - `func New(admins []address, moderators []address, termsText string) *Moderation` — admin and moderator authorities are member authorities.
  - Admin acts (`rlm` is the calling realm's live `cur`; principal = `rlm.Previous().Address()`; refuse unless `rlm.IsCurrent()`):
    `func (m *Moderation) SetAdmins(_ int, rlm realm, addrs []address) error`,
    `func (m *Moderation) TransferAdminToContract(_ int, rlm realm, path string) error`,
    `func (m *Moderation) SetModerators(_ int, rlm realm, addrs []address) error`,
    `func (m *Moderation) SetModeratorsContract(_ int, rlm realm, path string) error`,
    `func (m *Moderation) SetTerms(_ int, rlm realm, text string) error`.
    Contract authorities are `authz.NewContractAuthority(path, func(_ string, a authz.PrivilegedAction) error { return a() })`.
  - Internal: `func (m *Moderation) authorizeModerator(rlm realm, title string, action func() error) error` — passes if the moderators authority or the admin authority authorizes the principal.
  - User act: `func (m *Moderation) AcceptTerms(_ int, rlm realm, hash string) error` (principal = `rlm.Previous().Address()`).
  - Reads: `func (m *Moderation) Terms() (text string, hash string)`, `func (m *Moderation) TermsEnabled() bool`, `func (m *Moderation) HasAccepted(addr address) bool` (true when terms are disabled), `func (m *Moderation) AdminAuthority() string`, `func (m *Moderation) ModeratorAuthority() string` (the authorizers' `String()`).
  - `func ValidReason(r string) bool` and the nine reason constants `ReasonIllegal … ReasonOther`.
  - Events: `TermsChanged{hash}`, `TermsAccepted{addr,hash}`, `AdminChanged{authority}`, `ModeratorsChanged{authority}`.

- [ ] **Step 1: Unit tests** (`terms_test.gno`): `TestTermsHash` — `New(nil, nil, "abc").Terms()` returns hash `ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad`; `TestTermsDisabled` — with `""`, `TermsEnabled()` is false and `HasAccepted(any)` is true; `TestValidReason` — the nine strings true, `"Other"`, `""`, `"spam "` false.
- [ ] **Step 2: Filetests** through a test realm (`// PKGPATH: gno.land/r/test/modauthz`) that stores `New([]address{admin}, []address{mod}, "v1")` in a global and wraps each method in a crossing function, faking callers with `testing.SetRealm(testing.NewUserRealm(...))` / `testing.NewCodeRealm(...)`:
  - `z1`: admin `SetModerators` succeeds; moderator `SetModerators` → error `unauthorized`; stranger `SetTerms` → `unauthorized`; `TransferAdminToContract("gno.land/r/test/dao")` then the old admin is refused and a call from `NewCodeRealm("gno.land/r/test/dao")` succeeds; `TransferAdminToContract("not a path")` aborts; a non-current `rlm` (a stored `cur.Previous()` replayed) is refused.
  - `z2`: `AcceptTerms` with the current hash → `HasAccepted` true; with another hash → error; `SetTerms("v2")` resets: `HasAccepted` false for the earlier accepter; emitted events listed in `// Events:`.
- [ ] **Step 3:** Run `make gno.test` → FAIL (undefined).
- [ ] **Step 4:** Implement. State in `avl.Tree`s; fields unexported; `Terms()` hashes with `crypto/sha256`.
- [ ] **Step 5:** `make gno.test` → PASS. Commit `feat(moderation): authorities and CLA-like terms`.

### Task 3: Blocks and muted words

**Files:** Create `moderation/users.gno`, `moderation/users_test.gno`, `moderation/filetests/z3_users_filetest.gno`

**Interfaces:**
- Produces: `func (m *Moderation) Block(_ int, rlm realm, who address) error`, `Unblock(_ int, rlm realm, who address) error`, `Mute(_ int, rlm realm, word string) error`, `Unmute(_ int, rlm realm, word string) error`; reads `IsBlocked(by, who address) bool`, `Blocks(by address) []address`, `MutedWords(addr address) []string` (sorted copies); `func NormalizeWord(w string) (string, error)`. Events `Blocked{by,who}`, `Unblocked{by,who}`, `Muted{addr,word}`, `Unmuted{addr,word}`. Blocking oneself or an invalid address → error. Block/unblock never touch bans.
- [ ] **Step 1: Tests:** `TestNormalizeWord` table: `"  Spam "`→`"spam"`; `""`, `"   "` → error; a 51-byte word → error; `"Ünïcode"` → `"ünïcode"`. Filetest `z3`: alice blocks bob → `IsBlocked(alice,bob)` true, `IsBlocked(bob,alice)` false; alice blocks herself → error; mute `"Spam"` then `"spam"` → one entry; 100 words accepted, the 101st → error; unmute an absent word → error; unblock lifts only alice's block.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS. **Step 5:** Commit `feat(moderation): blocks and muted words`.

### Task 4: Sanctions and hidden content

**Files:** Create `moderation/sanctions.gno`, `moderation/hidden.gno`, `moderation/sanctions_test.gno`, `moderation/filetests/z4_sanctions_filetest.gno`

**Interfaces:**
- Produces:
  - `type Sanction struct { Kind string; Reason string; Note string; Target string; Start time.Time; Until time.Time; Permanent bool; By address }` (`Kind`: `ban`, `unban`, `hide`, `unhide`, `hide_account`, `unhide_account`, `dismiss`).
  - Moderator acts (via `authorizeModerator`): `Ban(_ int, rlm realm, addr address, seconds int64, reason string, note string) error`, `Unban(_ int, rlm realm, addr address, note string) error`, `HideContent(_ int, rlm realm, id string, author address, reason string, note string) error`, `UnhideContent(_ int, rlm realm, id string, note string) error`, `HideAccount(_ int, rlm realm, addr address, reason string, note string) error`, `UnhideAccount(_ int, rlm realm, addr address, note string) error`.
  - Reads: `IsBanned(addr address) bool` (now < Until, or permanent), `ActiveBan(addr address) (Sanction, bool)`, `History(addr address) []Sanction` (oldest first; content hides are recorded on the author), `IsHidden(id string) bool`, `IsAccountHidden(addr address) bool`.
  - Events `Banned`, `Unbanned`, `ContentHidden`, `ContentUnhidden`, `AccountHidden`, `AccountUnhidden` with the fields above.
  - `reason` must satisfy `ValidReason`; `seconds` > 0 or `Permanent`; a permanent ban also hides the account (and `Unban` of a permanent ban does not unhide it: unhiding is explicit).
- [ ] **Step 1: Filetest `z4`** (time from the test context): moderator bans bob 3600 s → `IsBanned` true, `ActiveBan.Until` = now+1h; a ban of 60 s replaces it (Until = now+60s); `Unban` → false, and a new ban works; `seconds = 0` → error; reason `"rude"` → error; stranger `Ban` → `unauthorized`; `Permanent` → `IsAccountHidden(bob)` true, still true after `Unban`; `HideContent("g1…/1/1", bob, "spam", "")` → `IsHidden` true and `History(bob)` ends with a `hide`; `History` lists every act in order.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS. **Step 5:** Commit `feat(moderation): bans, hidden content and accounts`.

### Task 5: Reports, dismissals, forbidden terms, package doc

**Files:** Create `moderation/reports.gno`, `moderation/forbidden.gno`, `moderation/reports_test.gno`, `moderation/filetests/z5_reports_filetest.gno`; complete `moderation/doc.gno`

**Interfaces:**
- Produces:
  - `type Report struct { Reporter address; Reason string; Comment string; At time.Time }`; `type TargetReports struct { Target string; Kind string; ContentID string; Account address; Reports []Report; Pending bool; LastAt time.Time }` (`Kind`: `content` or `account`; target keys `content:<id>` and `account:<addr>`).
  - User acts: `ReportContent(_ int, rlm realm, id string, author address, reason string, comment string) error`, `ReportAccount(_ int, rlm realm, addr address, reason string, comment string) error`. One report per reporter and target; reporting oneself or one's own content → error; comment rules from Global Constraints. A report on a handled target makes it pending again.
  - Moderator act: `Dismiss(_ int, rlm realm, target string, reason string, note string) error` → target handled, a `dismiss` sanction recorded on the account concerned (the author for content).
  - `HideContent` marks `content:<id>` handled; `Ban`/`HideAccount` mark `account:<addr>` handled.
  - Reads: `Pending(offset, count int) []TargetReports` (newest `LastAt` first, copies), `PendingCount() int`, `ReportedBy(addr address) []string` (target keys, copies), `HasReported(addr address, target string) bool`.
  - Admin act: `SetForbiddenTerms(_ int, rlm realm, terms []string) error` (normalised like muted words; empty list allowed); read `ForbiddenTerms() []string`; `CheckText(body string) error` → nil when the list is empty, else an error naming the first listed term found as a whole word, case-insensitive.
  - Events `Reported{reporter,target,reason}`, `ReportsDismissed{target,reason}`, `ForbiddenTermsChanged{count}`.
- [ ] **Step 1: Tests:** `TestCheckText` table with list `["slur"]`: `"a slur here"` error, `"SLUR!"` error, `"slurp"` nil; empty list → nil for anything. Filetest `z5`: alice reports bob's content `spam` → `Pending` has it; alice again → error; alice reports her own content → error; bob reports alice's account `other` with `""` → error, with a 501-byte comment → error; moderator `Dismiss` → `Pending` empty, `History(bob)` has `dismiss`; carol reports the same content → pending again; `HideContent` → handled; non-admin `SetForbiddenTerms` → `unauthorized`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement; write `doc.gno` (what it is, the two authorities, a usage example of a realm wiring it, the security rules from Global Constraints). **Step 4:** Run `make gno.test` and `make gno.lint` → PASS, no lint error. **Step 5:** Commit `feat(moderation): reports, dismissals, dormant forbidden terms`.

### Task 6: Realm wiring — terms, guards, blocks, reports, mutes

**Files:** Create `realm/moderation.gno`, `realm/terms.gno`, `realm/moderation_test.gno`; modify `realm/public.gno`, `realm/userposts.gno`, `realm/social.gno`

**Interfaces:**
- Consumes: Tasks 2–5.
- Produces (crossing functions in the realm):
  - `const initialAdmin = address("g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5")` (gnodev's test1; plan 4 replaces it before deploying to onyx-1); `var mod *moderation.Moderation` set in `init` with `moderation.New([]address{initialAdmin}, []address{initialAdmin}, initialTerms)`.
  - `const initialTerms` in `realm/terms.gno`: the English terms written from spec §6's outline (all six points, `contact@berty.tech`).
  - `AcceptTerms(cur realm, hash string)`, `Block(cur realm, addr address)`, `Unblock(cur realm, addr address)`, `Mute(cur realm, word string)`, `Unmute(cur realm, word string)`, `ReportPost(cur realm, userPostsAddr address, threadid, postid PostID, reason, comment string)`, `ReportAccount(cur realm, addr address, reason, comment string)`. Each panics with the library's error.
  - `func contentID(userPostsAddr address, threadID, postID PostID) string`.
  - `func assertCanWrite(caller address)` — panics `"terms of use not accepted"` or `"banned until <RFC3339>"` / `"banned permanently"`; called first by `PostMessage`, `PostReply`, `RepostThread`, `AddReaction`, `RemoveReaction`, `Follow`, `Unfollow`. `Block`, `Unblock`, `Mute`, `Unmute`, `ReportPost`, `ReportAccount` require accepted terms but work while banned.
  - Real block: `PostReply` panics `"blocked by the author"` if the thread's creator or the parent post's creator blocked the caller; `AddReaction` and `RepostThread` if the post's creator did; `Follow` if the followed account did.
  - `Block` also unfollows in both directions (`userposts.unfollow` both ways when following).
  - `PostMessage`, `PostReply`, `RepostThread` (comment) call `mod.CheckText`.
- [ ] **Step 1: Tests** (`moderation_test.gno`, crossing tests with `testing.SetRealm` set in each test function): `TestWriteNeedsTerms` (post without accepting → aborts `terms of use not accepted`; after `AcceptTerms(hash)` it works); `TestRealBlock` (alice blocks bob → bob's reply to alice's thread, gnod, repost, follow each abort `blocked by the author`; bob replying in carol's thread under alice's reply aborts too); `TestBlockUnfollows` (bob follows alice and alice follows bob, alice blocks bob → neither follows); `TestReportPostOwn` (alice reports her own post → aborts); `TestReportMissing` (report of an unknown post or of an unregistered account → aborts).
- [ ] **Step 2:** Existing realm tests: add the terms acceptance their setup now needs.
- [ ] **Step 3:** Run → FAIL. **Step 4:** Implement. **Step 5:** Run → PASS. **Step 6:** Commit `feat(realm): terms, real blocks, reports and mutes through the moderation package`.

### Task 7: Realm moderator and admin functions, app reads

**Files:** Modify `realm/moderation.gno`, `realm/moderation_test.gno`

**Interfaces:**
- Produces (crossing; each passes `cur` to the library, which authorizes `cur.Previous()`):
  `HidePost(cur realm, userPostsAddr address, threadid, postid PostID, reason, note string)`, `UnhidePost(cur realm, userPostsAddr address, threadid, postid PostID, note string)`, `HideAccount(cur realm, addr address, reason, note string)`, `UnhideAccount(cur realm, addr address, note string)`, `Ban(cur realm, addr address, seconds int64, reason, note string)`, `Unban(cur realm, addr address, note string)`, `DismissReports(cur realm, target, reason, note string)`, `SetTerms(cur realm, text string)`, `SetForbiddenTerms(cur realm, newlineSeparated string)`, `ProposeAdmins(cur realm, newlineSeparatedAddrs string)`, `ProposeAdminContract(cur realm, path string)`, `CancelAdminProposal(cur realm)`, `AcceptAdmin(cur realm)` (two-step admin handover, ruling during Task 2), `SetModerators(cur realm, newlineSeparatedAddrs string)`, `SetModeratorsContract(cur realm, path string)`.
- Produces (reads, non-crossing): `GetTermsText() string`, `GetTermsHash() string`, `HasAcceptedTerms(addr address) bool`, `GetJsonModerationState(addr address) string` → `{"accepted":bool,"terms_enabled":bool,"banned":bool,"ban_permanent":bool,"ban_until":"<RFC3339>"|"","ban_reason":"…","blocks":["g1…"],"muted":["…"],"reported":["content:…","account:…"],"account_hidden":bool}`, `GetJsonSanctions(addr address) string` → array of `{"kind","reason","note","target","start","until","permanent","by"}`. User strings with `strconv.Quote` as `Post.MarshalJSON` does.
- [ ] **Step 1: Tests:** `TestBannedCannotWrite` (as test1 `Ban` alice 3600 s → alice's `PostMessage` aborts `banned until`, her `Block` still works); `TestForbiddenDormant` (empty list: any text posts; after test1 `SetForbiddenTerms("slur")`, `"a slur"` aborts); `TestModeratorActs` (test1 hides a post, bans, dismisses; alice doing the same aborts `unauthorized`); `TestAdminOnly` (a moderator who is not admin calling `SetTerms` aborts); `TestTermsReadRoundTrip` (`SetTerms` with `"He said \"hi\"\nÉté"`: `GetTermsText()` returns it unchanged and `GetTermsHash()` is its SHA-256); `TestModerationStateJSON` (after alice blocks bob, mutes `spam`, reports a post, is banned 60 s: the JSON has those values; muted word `a"b` stays valid JSON).
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS. **Step 5:** Commit `feat(realm): moderator and admin functions, moderation reads`.

### Task 8: Reads honour hiding

**Files:** Modify `realm/public.gno`, `realm/post.gno`, `realm/userposts.gno`, `realm/render.gno`, `realm/util.gno`; test in `realm/moderation_test.gno`

**Interfaces:**
- Consumes: `mod.IsHidden`, `mod.IsAccountHidden`, `contentID`.
- Produces: in `GetThreadPosts`, a hidden reply (or a reply of a hidden account) serialises as `{"id":N,"thread_id":T,"parent_id":P,"user_posts_addr":"…","hidden":true}` with no body, creator, counts or dates; in `GetJsonTopPostsByID`, `GetHashtagPosts`, `GetJsonHomePosts` a hidden top-level post or any post of a hidden account is left out; `GetJsonUserByAddress`, `GetJsonUserByName`, `ListJsonUsersByPrefix`, `GetJsonFollowers`, `GetJsonFollowing` leave out hidden accounts; `Render` shows "This post was hidden by moderation." / "This account was hidden by moderation." in place of hidden content.
- [ ] **Step 1: Tests:** `TestHiddenReplyStub` (thread with replies r1, r2, r3, hide r2 → `GetThreadPosts` returns three entries, the second a stub with `"hidden":true` and no `"body"`; `n_replies` unchanged; paging with start=1,end=2 returns the stub); `TestHiddenThreadLeftOut` (hidden thread absent from `GetJsonTopPostsByID`, `GetHashtagPosts`, `GetJsonHomePosts`); `TestHiddenAccount` (permanent ban → user lookups return `""`, search leaves it out, its posts left out of hashtag results, `Render("<addr>")` shows the hidden notice); `TestUnhide` (unhide restores all of the above).
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS. **Step 5:** Commit `feat(realm): reads and Render honour hidden posts and accounts`.

### Task 9: Moderator page

**Files:** Create `realm/render_moderation.gno`; modify `realm/render.gno`; test in `realm/moderation_test.gno`

**Interfaces:**
- Produces: `Render("_moderation")` (and `_moderation?page=N`, 20 per page): pending reports newest first — target, the content (or account name), each report's reason, comment and reporter, the author's sanction history — and for each, ready-to-copy commands: `gnokey maketx call -pkgpath <realm path> -func HidePost -args … <key>`, `-func Ban -args <addr> -args 86400 -args <reason> -args "" <key>`, `-func DismissReports …`. A "Recent blocks" section lists the last 20 blocks (from a ring buffer the realm keeps on `Block`). The realm path comes from `cur.PkgPath()` captured in `init`, so the commands are right on any deployment. All user text is escaped as `render.go`'s existing helpers do.
- [ ] **Step 1: Test:** `TestModerationPage` (one pending report → the page contains the reason, the comment, `-func HidePost`, `-func Ban`, the realm path; after `DismissReports` it is gone; a comment containing `[x](javascript:…)` is escaped).
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS. **Step 5:** Commit `feat(realm): moderator page`.

### Task 10: Integration tests on gnodev

**Files:** Modify `realm/tests/test.sh`, `realm/tests/env.sh`

**Interfaces:**
- Consumes: the realm API of Tasks 6–9.

- [ ] **Step 1:** In `test.sh`, after funding, read the hash with `qeval "GetTermsHash()"` and run `tx AcceptTerms` for alice and bob (asserting `OK`); add a first check that `PostMessage` before `AcceptTerms` fails with `terms of use not accepted`.
- [ ] **Step 2:** Add sections: bob reports alice's thread (`ReportPost … spam ""` → OK; again → fails); `qrender "_moderation"` contains `spam`; test1 (`initialAdmin`) `HidePost` → alice's thread absent from `GetJsonTopPostsByID`; alice blocks bob → bob's `PostReply` fails `blocked by the author`; test1 `Ban` bob 60 → bob's `PostMessage` fails `banned until`; `GetTermsText` output parses with the same rule as the app's `parseQEvalString` (strip `(` and ` string)`, then `python3 -c 'import json,sys; json.loads(sys.stdin.read())'`).
- [ ] **Step 3:** Run gnodev as in CI (`gnodev staging --no-web --no-watch moderation/ realm/`, gnomod patched to test1's namespace as CI does) and `./realm/tests/test.sh`. Expected: no `[FAIL]`.
- [ ] **Step 4:** Commit `test(realm): integration tests for moderation`.

### Task 11: Security review and lint at onyx-1's release

**Files:** none new; fixes where findings land

- [ ] **Step 1:** Dispatch the `gnomcp:gno-auditor` agent on `moderation/` and `realm/` (the realm as it will be deployed), asking specifically for: Class 1/2 (every `rlm realm` checked with `IsCurrent`, no address parameter used as identity), Class 3 (no open-interface input; transfers take paths), Class 4 and the (B)/(C) hypotheses (no exported callback-taking method, no caller-supplied function invoked), exposed pointers to mutable state, markdown injection in `Render`.
- [ ] **Step 2:** Fix every confirmed finding with a test that pins it; re-run `make gno.test`, `make gno.lint`, and Task 10's integration run → all PASS.
- [ ] **Step 3:** Commit `fix(moderation): audit findings` (if any), then push `feat/moderation` and open a draft PR on `gnoverse/dsocial` **only after asking the user**.

### Task 12: ~~Upstream proposal to `gno/examples`~~ — CANCELLED by the user on 2026-12-04 (no upstream proposal)

**Files:** in a branch of the user's gno fork (`~/gno`, remote `aeddi` is not the user's: ask which fork to use)

- [ ] **Step 1:** Copy `moderation/` to `examples/gno.land/p/<namespace>/moderation/v0` with the namespace the user picks (ask; `p/nt/…` needs gno reviewers' agreement), rename the module, run `gno test` and `gno lint` from the gno tree.
- [ ] **Step 2:** Write the PR description (what, why, the two authorities, how a realm wires it, link to dSocial as first user).
- [ ] **Step 3:** Stop: show the user the branch and the description; opening the PR is theirs to approve.
