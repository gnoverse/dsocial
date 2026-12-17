package social

import (
	"crypto/sha256"
	"encoding/hex"
	"strconv"
	"strings"
	"testing"

	"gno.land/p/nt/testutils/v0"
	"gno.land/p/nt/uassert/v0"
	"gno.land/r/sys/users"
)

// Each test uses its own accounts: package state is shared between tests.

func termsHash() string {
	_, hash := mod.Terms()
	return hash
}

func TestWriteNeedsTerms(cur realm, t *testing.T) {
	alice := testutils.TestAddress("terms_alice")
	bob := testutils.TestAddress("terms_bob")

	testing.SetRealm(testing.NewUserRealm(alice))
	uassert.AbortsWithMessage(t, cur, "terms of use not accepted", func() {
		PostMessage(cross(cur), "Hello")
	})
	uassert.AbortsWithMessage(t, cur, "terms of use not accepted", func() {
		Follow(cross(cur), bob)
	})
	uassert.AbortsWithMessage(t, cur, "terms of use not accepted", func() {
		Block(cross(cur), bob)
	})
	uassert.AbortsWithMessage(t, cur, "terms of use not accepted", func() {
		Mute(cross(cur), "spam")
	})
	uassert.AbortsWithMessage(t, cur, "moderation: hash does not match the current terms", func() {
		AcceptTerms(cross(cur), "deadbeef")
	})

	AcceptTerms(cross(cur), termsHash())
	if !mod.HasAccepted(alice) {
		t.Fatal("alice's acceptance was not recorded")
	}
	threadID := PostMessage(cross(cur), "Hello")
	if getUserPosts(alice).GetThread(threadID) == nil {
		t.Fatal("alice's post was not stored")
	}

	Mute(cross(cur), " Spam ")
	if words := mod.MutedWords(alice); len(words) != 1 || words[0] != "spam" {
		t.Fatalf("muted words = %v, want [spam]", words)
	}
	Unmute(cross(cur), "spam")
	if words := mod.MutedWords(alice); len(words) != 0 {
		t.Fatalf("muted words = %v, want none", words)
	}
	uassert.AbortsWithMessage(t, cur, "moderation: word is not muted", func() {
		Unmute(cross(cur), "spam")
	})

	Block(cross(cur), bob)
	if !mod.IsBlocked(alice, bob) {
		t.Fatal("alice's block was not recorded")
	}
	Unblock(cross(cur), bob)
	if mod.IsBlocked(alice, bob) {
		t.Fatal("alice's block was not lifted")
	}
}

func TestRealBlock(cur realm, t *testing.T) {
	alice := testutils.TestAddress("block_alice")
	bob := testutils.TestAddress("block_bob")
	carol := testutils.TestAddress("block_carol")

	testing.SetRealm(testing.NewUserRealm(carol))
	AcceptTerms(cross(cur), termsHash())
	carolThread := PostMessage(cross(cur), "Carol's thread")

	testing.SetRealm(testing.NewUserRealm(alice))
	AcceptTerms(cross(cur), termsHash())
	aliceThread := PostMessage(cross(cur), "Alice's thread")
	aliceReply := PostReply(cross(cur), carol, carolThread, carolThread, "Alice's reply")
	Block(cross(cur), bob)

	testing.SetRealm(testing.NewUserRealm(bob))
	AcceptTerms(cross(cur), termsHash())
	uassert.AbortsWithMessage(t, cur, "blocked by the author", func() {
		PostReply(cross(cur), alice, aliceThread, aliceThread, "Reply")
	})
	uassert.AbortsWithMessage(t, cur, "blocked by the author", func() {
		AddReaction(cross(cur), alice, aliceThread, aliceThread, Gnod)
	})
	uassert.AbortsWithMessage(t, cur, "blocked by the author", func() {
		RepostThread(cross(cur), alice, aliceThread, "Repost")
	})
	uassert.AbortsWithMessage(t, cur, "blocked by the author", func() {
		Follow(cross(cur), alice)
	})
	// In carol's thread, under alice's reply.
	uassert.AbortsWithMessage(t, cur, "blocked by the author", func() {
		PostReply(cross(cur), carol, carolThread, aliceReply, "Sub reply")
	})
	uassert.AbortsWithMessage(t, cur, "blocked by the author", func() {
		AddReaction(cross(cur), carol, carolThread, aliceReply, Gnod)
	})

	// Carol did not block bob: he can still reply to her thread and gnod it.
	if PostReply(cross(cur), carol, carolThread, carolThread, "Bob's reply") == 0 {
		t.Fatal("bob's reply to carol was not posted")
	}
	if !AddReaction(cross(cur), carol, carolThread, carolThread, Gnod) {
		t.Fatal("bob's gnod on carol's thread was not added")
	}

	// Once alice unblocks bob, he can reply to her again.
	testing.SetRealm(testing.NewUserRealm(alice))
	Unblock(cross(cur), bob)
	testing.SetRealm(testing.NewUserRealm(bob))
	if PostReply(cross(cur), alice, aliceThread, aliceThread, "Reply") == 0 {
		t.Fatal("bob's reply to alice was not posted after the unblock")
	}
}

func TestBlockUnfollows(cur realm, t *testing.T) {
	alice := testutils.TestAddress("unfollow_alice")
	bob := testutils.TestAddress("unfollow_bob")

	testing.SetRealm(testing.NewUserRealm(alice))
	AcceptTerms(cross(cur), termsHash())
	PostMessage(cross(cur), "Alice")

	testing.SetRealm(testing.NewUserRealm(bob))
	AcceptTerms(cross(cur), termsHash())
	PostMessage(cross(cur), "Bob")
	Follow(cross(cur), alice)

	testing.SetRealm(testing.NewUserRealm(alice))
	Follow(cross(cur), bob)

	alicePosts, bobPosts := getUserPosts(alice), getUserPosts(bob)
	if !alicePosts.following.Has(bob.String()) || !bobPosts.following.Has(alice.String()) {
		t.Fatal("setup: alice and bob do not follow each other")
	}

	Block(cross(cur), bob)
	if alicePosts.following.Has(bob.String()) || bobPosts.followers.Has(alice.String()) {
		t.Fatal("alice still follows bob after blocking him")
	}
	if bobPosts.following.Has(alice.String()) || alicePosts.followers.Has(bob.String()) {
		t.Fatal("bob still follows alice after she blocked him")
	}
}

func TestReportPostOwn(cur realm, t *testing.T) {
	alice := testutils.TestAddress("report_alice")
	bob := testutils.TestAddress("report_bob")

	testing.SetRealm(testing.NewUserRealm(alice))
	AcceptTerms(cross(cur), termsHash())
	thread := PostMessage(cross(cur), "Alice's thread")
	uassert.AbortsWithMessage(t, cur, "moderation: cannot report your own content", func() {
		ReportPost(cross(cur), alice, thread, thread, "spam", "")
	})
	uassert.AbortsWithMessage(t, cur, "moderation: cannot report yourself", func() {
		ReportAccount(cross(cur), alice, "spam", "")
	})

	testing.SetRealm(testing.NewUserRealm(bob))
	uassert.AbortsWithMessage(t, cur, "terms of use not accepted", func() {
		ReportPost(cross(cur), alice, thread, thread, "spam", "")
	})
	AcceptTerms(cross(cur), termsHash())
	reply := PostReply(cross(cur), alice, thread, thread, "Bob's reply")

	// The author comes from the realm's data: bob's reply in alice's thread is his own.
	uassert.AbortsWithMessage(t, cur, "moderation: cannot report your own content", func() {
		ReportPost(cross(cur), alice, thread, reply, "spam", "")
	})

	ReportPost(cross(cur), alice, thread, thread, "spam", "")
	id := alice.String() + "/" + thread.String() + "/" + thread.String()
	if contentID(alice, thread, thread) != id {
		t.Fatalf("contentID = %q, want %q", contentID(alice, thread, thread), id)
	}
	if !mod.HasReported(bob, "content:"+id) {
		t.Fatal("bob's report of alice's thread was not recorded")
	}
	uassert.AbortsWithMessage(t, cur, "moderation: already reported", func() {
		ReportPost(cross(cur), alice, thread, thread, "spam", "")
	})

	ReportAccount(cross(cur), alice, "other", "Posts only ads")
	if !mod.HasReported(bob, "account:"+alice.String()) {
		t.Fatal("bob's report of alice's account was not recorded")
	}
}

func TestReportMissing(cur realm, t *testing.T) {
	alice := testutils.TestAddress("missing_alice")
	bob := testutils.TestAddress("missing_bob")
	nobody := testutils.TestAddress("missing_nobody")

	testing.SetRealm(testing.NewUserRealm(alice))
	AcceptTerms(cross(cur), termsHash())
	thread := PostMessage(cross(cur), "Alice's thread")

	testing.SetRealm(testing.NewUserRealm(bob))
	AcceptTerms(cross(cur), termsHash())
	uassert.AbortsWithMessage(t, cur, "posts for userPostsAddr do not exist", func() {
		ReportPost(cross(cur), nobody, 1, 1, "spam", "")
	})
	uassert.AbortsWithMessage(t, cur, "threadid in user posts does not exist", func() {
		ReportPost(cross(cur), alice, thread+1000, thread+1000, "spam", "")
	})
	uassert.AbortsWithMessage(t, cur, "postid does not exist", func() {
		ReportPost(cross(cur), alice, thread, thread+1000, "spam", "")
	})
	uassert.AbortsWithMessage(t, cur, "account does not exist", func() {
		ReportAccount(cross(cur), nobody, "spam", "")
	})
	// An account with posts but no registered name exists.
	ReportAccount(cross(cur), alice, "spam", "")
	if !mod.HasReported(bob, "account:"+alice.String()) {
		t.Fatal("bob's report of alice's account was not recorded")
	}
}

// deployer is the realm's first admin and moderator in these tests:
// initialAdmin, whatever account deploys the realm.
var deployer = initialAdmin

// The first admin and moderator is initialAdmin (Berty's account), not the
// deploying account; gnodev's test1, whose mnemonic is public, has no authority.
func TestInitialAdmin(cur realm, t *testing.T) {
	uassert.True(t, initialAdmin.IsValid())
	want := "member_authority[" + initialAdmin.String() + "]"
	uassert.Equal(t, want, mod.AdminAuthority())
	uassert.Equal(t, want, mod.ModeratorAuthority())

	victim := testutils.TestAddress("deployer_victim")
	for _, other := range []address{
		address("g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5"), // gnodev's test1
		testutils.TestAddress("deployer"),
	} {
		testing.SetRealm(testing.NewUserRealm(other))
		uassert.AbortsWithMessage(t, cur, "unauthorized", func() {
			Ban(cross(cur), victim, 60, "spam", "")
		})
		uassert.AbortsWithMessage(t, cur, "unauthorized", func() {
			SetTerms(cross(cur), "x")
		})
	}
}

func TestNoTermsNoAct(cur realm, t *testing.T) {
	alice := testutils.TestAddress("noterms_alice")
	bob := testutils.TestAddress("noterms_bob")

	testing.SetRealm(testing.NewUserRealm(bob))
	AcceptTerms(cross(cur), termsHash())
	thread := PostMessage(cross(cur), "Bob's thread")

	testing.SetRealm(testing.NewUserRealm(alice))
	acts := map[string]func(){
		"PostMessage":    func() { PostMessage(cross(cur), "Hi") },
		"PostReply":      func() { PostReply(cross(cur), bob, thread, thread, "Hi") },
		"RepostThread":   func() { RepostThread(cross(cur), bob, thread, "Hi") },
		"AddReaction":    func() { AddReaction(cross(cur), bob, thread, thread, Gnod) },
		"RemoveReaction": func() { RemoveReaction(cross(cur), bob, thread, thread, Gnod) },
		"Follow":         func() { Follow(cross(cur), bob) },
		"Unfollow":       func() { Unfollow(cross(cur), bob) },
		"Block":          func() { Block(cross(cur), bob) },
		"Unblock":        func() { Unblock(cross(cur), bob) },
		"Mute":           func() { Mute(cross(cur), "spam") },
		"Unmute":         func() { Unmute(cross(cur), "spam") },
		"ReportPost":     func() { ReportPost(cross(cur), bob, thread, thread, "spam", "") },
		"ReportAccount":  func() { ReportAccount(cross(cur), bob, "spam", "") },
	}
	for name, act := range acts {
		testing.SetRealm(testing.NewUserRealm(alice))
		uassert.AbortsWithMessage(t, cur, "terms of use not accepted", act, name)
	}
}

func TestBannedCannotWrite(cur realm, t *testing.T) {
	alice := testutils.TestAddress("banned_alice")
	bob := testutils.TestAddress("banned_bob")

	testing.SetRealm(testing.NewUserRealm(bob))
	AcceptTerms(cross(cur), termsHash())
	thread := PostMessage(cross(cur), "Bob's thread")

	testing.SetRealm(testing.NewUserRealm(alice))
	AcceptTerms(cross(cur), termsHash())
	Follow(cross(cur), bob)
	AddReaction(cross(cur), bob, thread, thread, Gnod)

	testing.SetRealm(testing.NewUserRealm(deployer))
	Ban(cross(cur), alice, 3600, "spam", "")

	writes := map[string]func(){
		"PostMessage":    func() { PostMessage(cross(cur), "Hi") },
		"PostReply":      func() { PostReply(cross(cur), bob, thread, thread, "Hi") },
		"RepostThread":   func() { RepostThread(cross(cur), bob, thread, "Hi") },
		"AddReaction":    func() { AddReaction(cross(cur), bob, thread, thread, Gnod) },
		"RemoveReaction": func() { RemoveReaction(cross(cur), bob, thread, thread, Gnod) },
		"Follow":         func() { Follow(cross(cur), bob) },
		"Unfollow":       func() { Unfollow(cross(cur), bob) },
	}
	for name, act := range writes {
		testing.SetRealm(testing.NewUserRealm(alice))
		uassert.AbortsWithMessage(t, cur, "banned until "+mod.History(alice, 0, 100)[0].Until, act, name)
	}

	// Blocks, mutes and reports stay open to a banned account.
	testing.SetRealm(testing.NewUserRealm(alice))
	Block(cross(cur), bob)
	Unblock(cross(cur), bob)
	Mute(cross(cur), "spam")
	Unmute(cross(cur), "spam")
	ReportPost(cross(cur), bob, thread, thread, "spam", "")
	ReportAccount(cross(cur), bob, "spam", "")

	// A permanent ban aborts too.
	testing.SetRealm(testing.NewUserRealm(deployer))
	Ban(cross(cur), alice, -1, "spam", "")
	testing.SetRealm(testing.NewUserRealm(alice))
	uassert.AbortsWithMessage(t, cur, "banned permanently", func() {
		PostMessage(cross(cur), "Hi")
	})

	testing.SetRealm(testing.NewUserRealm(deployer))
	Unban(cross(cur), alice, "")
	testing.SetRealm(testing.NewUserRealm(alice))
	PostMessage(cross(cur), "Back")
}

func TestForbiddenDormant(cur realm, t *testing.T) {
	alice := testutils.TestAddress("forbidden_alice")
	testing.SetRealm(testing.NewUserRealm(alice))
	AcceptTerms(cross(cur), termsHash())
	PostMessage(cross(cur), "a slur")

	testing.SetRealm(testing.NewUserRealm(deployer))
	SetForbiddenTerms(cross(cur), " slur \n\n  \nother ")
	testing.SetRealm(testing.NewUserRealm(alice))
	uassert.AbortsWithMessage(t, cur, "moderation: forbidden term: slur", func() {
		PostMessage(cross(cur), "a slur")
	})
	testing.SetRealm(testing.NewUserRealm(deployer))
	SetForbiddenTerms(cross(cur), "")
	testing.SetRealm(testing.NewUserRealm(alice))
	PostMessage(cross(cur), "a slur")
}

func TestModeratorActs(cur realm, t *testing.T) {
	alice := testutils.TestAddress("modacts_alice")
	bob := testutils.TestAddress("modacts_bob")

	testing.SetRealm(testing.NewUserRealm(alice))
	AcceptTerms(cross(cur), termsHash())
	thread := PostMessage(cross(cur), "Alice's thread")
	testing.SetRealm(testing.NewUserRealm(bob))
	AcceptTerms(cross(cur), termsHash())
	ReportPost(cross(cur), alice, thread, thread, "spam", "")
	id := contentID(alice, thread, thread)

	// A non-moderator cannot.
	testing.SetRealm(testing.NewUserRealm(bob))
	uassert.AbortsWithMessage(t, cur, "unauthorized", func() { HidePost(cross(cur), alice, thread, thread, "spam", "") })
	uassert.AbortsWithMessage(t, cur, "unauthorized", func() { UnhidePost(cross(cur), alice, thread, thread, "") })
	uassert.AbortsWithMessage(t, cur, "unauthorized", func() { HideAccount(cross(cur), alice, "spam", "") })
	uassert.AbortsWithMessage(t, cur, "unauthorized", func() { UnhideAccount(cross(cur), alice, "") })
	uassert.AbortsWithMessage(t, cur, "unauthorized", func() { Ban(cross(cur), alice, 60, "spam", "") })
	uassert.AbortsWithMessage(t, cur, "unauthorized", func() { Unban(cross(cur), alice, "") })
	uassert.AbortsWithMessage(t, cur, "unauthorized", func() { DismissReports(cross(cur), "content:"+id, "spam", "") })

	testing.SetRealm(testing.NewUserRealm(deployer))
	before := mod.PendingCount()
	DismissReports(cross(cur), "content:"+id, "spam", "fine")
	if mod.PendingCount() != before-1 {
		t.Fatalf("pending = %d, want %d", mod.PendingCount(), before-1)
	}
	// Dismissed, the post is no longer among what Bob reported.
	if mod.HasReported(bob, "content:"+id) {
		t.Fatal("a dismissed post is still reported by its reporter")
	}
	// The author comes from the realm: unknown posts are refused.
	uassert.AbortsWithMessage(t, cur, "postid does not exist", func() {
		HidePost(cross(cur), alice, thread, thread+1000, "spam", "")
	})
	HidePost(cross(cur), alice, thread, thread, "spam", "note")
	if !mod.IsHidden(id) {
		t.Fatal("post was not hidden")
	}
	UnhidePost(cross(cur), alice, thread, thread, "")
	if mod.IsHidden(id) {
		t.Fatal("post was not unhidden")
	}
	HideAccount(cross(cur), alice, "spam", "")
	if !mod.IsAccountHidden(alice) {
		t.Fatal("account was not hidden")
	}
	UnhideAccount(cross(cur), alice, "")
	Ban(cross(cur), alice, 60, "spam", "")
	if !mod.IsBanned(alice) {
		t.Fatal("alice was not banned")
	}
	Unban(cross(cur), alice, "")
	if mod.IsBanned(alice) {
		t.Fatal("alice was not unbanned")
	}
}

func TestAdminOnly(cur realm, t *testing.T) {
	carol := testutils.TestAddress("adminonly_carol")
	dave := testutils.TestAddress("adminonly_dave")

	testing.SetRealm(testing.NewUserRealm(deployer))
	SetModerators(cross(cur), deployer.String()+"\n "+carol.String()+" \n")

	testing.SetRealm(testing.NewUserRealm(carol))
	uassert.AbortsWithMessage(t, cur, "unauthorized", func() { SetTerms(cross(cur), "x") })
	uassert.AbortsWithMessage(t, cur, "unauthorized", func() { SetForbiddenTerms(cross(cur), "x") })
	uassert.AbortsWithMessage(t, cur, "unauthorized", func() { SetModerators(cross(cur), dave.String()) })
	uassert.AbortsWithMessage(t, cur, "unauthorized", func() { SetModeratorsContract(cross(cur), "gno.land/r/x/y") })
	uassert.AbortsWithMessage(t, cur, "unauthorized", func() { ProposeAdmins(cross(cur), dave.String()) })
	uassert.AbortsWithMessage(t, cur, "unauthorized", func() { ProposeAdminContract(cross(cur), "gno.land/r/x/y") })
	uassert.AbortsWithMessage(t, cur, "unauthorized", func() { CancelAdminProposal(cross(cur)) })

	// The moderator carol can act as a moderator.
	Ban(cross(cur), dave, 60, "spam", "")
	Unban(cross(cur), dave, "")

	// An admin handover needs the proposed admin's acceptance.
	testing.SetRealm(testing.NewUserRealm(deployer))
	ProposeAdmins(cross(cur), carol.String())
	CancelAdminProposal(cross(cur))
	ProposeAdmins(cross(cur), deployer.String())
	AcceptAdmin(cross(cur))
}

func TestTermsReadRoundTrip(cur realm, t *testing.T) {
	text := "He said \"hi\"\nÉté"
	testing.SetRealm(testing.NewUserRealm(deployer))
	SetTerms(cross(cur), text)
	if GetTermsText() != text {
		t.Fatalf("GetTermsText = %q, want %q", GetTermsText(), text)
	}
	sum := sha256.Sum256([]byte(text))
	if GetTermsHash() != hex.EncodeToString(sum[:]) {
		t.Fatalf("GetTermsHash = %q, want sha256 of the text", GetTermsHash())
	}
	alice := testutils.TestAddress("termsread_alice")
	if HasAcceptedTerms(alice) {
		t.Fatal("alice has not accepted the new terms")
	}
	testing.SetRealm(testing.NewUserRealm(alice))
	AcceptTerms(cross(cur), GetTermsHash())
	if !HasAcceptedTerms(alice) {
		t.Fatal("alice's acceptance was not recorded")
	}
}

func TestModerationState(cur realm, t *testing.T) {
	alice := testutils.TestAddress("state_alice")
	bob := testutils.TestAddress("state_bob")

	testing.SetRealm(testing.NewUserRealm(bob))
	AcceptTerms(cross(cur), termsHash())
	thread := PostMessage(cross(cur), "Bob's thread")

	testing.SetRealm(testing.NewUserRealm(alice))
	if GetModerationState(alice).Accepted {
		t.Fatal("state before acceptance: accepted")
	}
	AcceptTerms(cross(cur), termsHash())
	Block(cross(cur), bob)
	Mute(cross(cur), "spam")
	Mute(cross(cur), `a"b`)
	ReportPost(cross(cur), bob, thread, thread, "spam", "")

	testing.SetRealm(testing.NewUserRealm(deployer))
	Ban(cross(cur), alice, 60, "spam", "")

	until := mod.History(alice, 0, 100)[0].Until
	id := contentID(bob, thread, thread)
	s := GetModerationState(alice)
	if !s.Accepted || !s.TermsEnabled || !s.Banned || s.BanPermanent || s.AccountHidden {
		t.Fatalf("accepted %t, terms_enabled %t, banned %t, ban_permanent %t, account_hidden %t; want true, true, true, false, false",
			s.Accepted, s.TermsEnabled, s.Banned, s.BanPermanent, s.AccountHidden)
	}
	if s.BanUntil != until || s.BanReason != "spam" {
		t.Fatalf("ban_until %q, ban_reason %q; want %q, \"spam\"", s.BanUntil, s.BanReason, until)
	}
	if len(s.Blocks) != 1 || s.Blocks[0] != bob {
		t.Fatalf("blocks = %v, want [%s]", s.Blocks, bob)
	}
	if len(s.Muted) != 2 || s.Muted[0] != `a"b` || s.Muted[1] != "spam" {
		t.Fatalf("muted = %q, want [\"a\\\"b\" \"spam\"]", s.Muted)
	}
	if len(s.Reported) != 1 || s.Reported[0] != "content:"+id {
		t.Fatalf("reported = %v, want [content:%s]", s.Reported, id)
	}

	sanctions := GetSanctions(alice)
	if len(sanctions) != 1 || sanctions[0].Kind != "ban" || sanctions[0].By != deployer {
		t.Fatalf("sanctions = %+v, want one ban by %s", sanctions, deployer)
	}

	testing.SetRealm(testing.NewUserRealm(deployer))
	Ban(cross(cur), alice, -1, "spam", "")
	s = GetModerationState(alice)
	// A permanent ban also hides the account.
	if !s.BanPermanent || s.BanUntil != "" || !s.AccountHidden {
		t.Fatalf("permanent ban: ban_permanent %t, ban_until %q, account_hidden %t; want true, \"\", true",
			s.BanPermanent, s.BanUntil, s.AccountHidden)
	}
}

// Control characters in user text (a muted word, a sanction note) survive.
func TestControlCharsSurvive(cur realm, t *testing.T) {
	alice := testutils.TestAddress("ctrlchars_alice")
	testing.SetRealm(testing.NewUserRealm(alice))
	AcceptTerms(cross(cur), termsHash())
	Mute(cross(cur), "a\x01b")
	if got := GetModerationState(alice).Muted; len(got) != 1 || got[0] != "a\x01b" {
		t.Fatalf("muted = %q, want [\"a\\x01b\"]", got)
	}

	testing.SetRealm(testing.NewUserRealm(deployer))
	Ban(cross(cur), alice, 60, "spam", "n\x01\v")
	sanctions := GetSanctions(alice)
	if len(sanctions) != 1 {
		t.Fatalf("%d sanctions, want 1", len(sanctions))
	}
	if sanctions[0].Note != "n\x01\v" {
		t.Fatalf("note = %q, want %q", sanctions[0].Note, "n\x01\v")
	}
}

// hiddenStub is the JSON of a hidden reply in GetThreadPosts.
func hiddenStub(userPostsAddr address, threadID, postID PostID) string {
	return `{"id":` + postID.String() + `,"thread_id":` + threadID.String() + `,"parent_id":` + threadID.String() +
		`,"user_posts_addr":"` + userPostsAddr.String() + `","hidden":true}`
}

func TestHiddenReplyStub(cur realm, t *testing.T) {
	alice := testutils.TestAddress("stub_alice")
	bob := testutils.TestAddress("stub_bob")

	testing.SetRealm(testing.NewUserRealm(alice))
	AcceptTerms(cross(cur), termsHash())
	thread := PostMessage(cross(cur), "Alice's thread")
	testing.SetRealm(testing.NewUserRealm(bob))
	AcceptTerms(cross(cur), termsHash())
	PostReply(cross(cur), alice, thread, thread, "Reply one")
	r2 := PostReply(cross(cur), alice, thread, thread, "Reply two")
	PostReply(cross(cur), alice, thread, thread, "Reply three")

	testing.SetRealm(testing.NewUserRealm(deployer))
	HidePost(cross(cur), alice, thread, r2, "spam", "")

	got := GetThreadPosts(alice, int(thread), 0, 0, 10)
	if strings.Count(got, `"index": `) != 3 {
		t.Fatalf("thread posts = %s, want three entries", got)
	}
	stub := `{"index": 1, "post": ` + hiddenStub(alice, thread, r2) + `}`
	if !strings.Contains(got, stub) {
		t.Fatalf("thread posts = %s\nwant the stub %s", got, stub)
	}
	if strings.Contains(got, "Reply two") || strings.Count(got, `"body"`) != 2 {
		t.Fatalf("thread posts = %s, want no body for the hidden reply", got)
	}
	if !strings.Contains(got, "Reply one") || !strings.Contains(got, "Reply three") {
		t.Fatalf("thread posts = %s, want the other replies", got)
	}
	if top := GetThreadPosts(alice, 0, 0, 0, 10); !strings.Contains(top, `"n_replies": 3`) {
		t.Fatalf("top posts = %s, want n_replies 3", top)
	}
	page := GetThreadPosts(alice, int(thread), 0, 1, 2)
	if page != `{"n_threads": 3, "posts": [`+"\n  "+stub+"]}" {
		t.Fatalf("page = %s, want only the stub", page)
	}
	// Render shows the notice in place of the reply.
	r := Render(alice.String() + "/" + thread.String())
	if strings.Contains(r, "Reply two") || !strings.Contains(r, "This post was hidden by moderation.") {
		t.Fatalf("render = %s, want the hidden notice", r)
	}
}

func TestHiddenThreadLeftOut(cur realm, t *testing.T) {
	alice := testutils.TestAddress("leftout_alice")

	testing.SetRealm(testing.NewUserRealm(alice))
	AcceptTerms(cross(cur), termsHash())
	hidden := PostMessage(cross(cur), "Hidden #leftout8")
	shown := PostMessage(cross(cur), "Shown #leftout8")

	testing.SetRealm(testing.NewUserRealm(deployer))
	HidePost(cross(cur), alice, hidden, hidden, "spam", "")

	byID := GetJsonTopPostsByID([]UserAndPostID{{alice, hidden}, {alice, shown}})
	if strings.Contains(byID, "Hidden") || !strings.Contains(byID, "Shown") || !strings.HasPrefix(byID, "[ {},") {
		t.Fatalf("top posts by id = %s, want {} for the hidden thread", byID)
	}
	tag := GetHashtagPosts("leftout8", 0, 10)
	if strings.Contains(tag, "Hidden") || !strings.Contains(tag, "Shown") {
		t.Fatalf("hashtag posts = %s, want the hidden thread left out", tag)
	}
	home := GetJsonHomePosts(alice, 0, 10)
	if strings.Contains(home, "Hidden") || !strings.Contains(home, "Shown") {
		t.Fatalf("home posts = %s, want the hidden thread left out", home)
	}
	if r := Render("_tag/leftout8"); strings.Contains(r, "Hidden") || !strings.Contains(r, "This post was hidden by moderation.") {
		t.Fatalf("hashtag render = %s, want the hidden notice", r)
	}
	if r := Render(alice.String() + "/" + hidden.String()); strings.Contains(r, "Hidden") {
		t.Fatalf("thread render = %s, want the hidden notice", r)
	}
}

func TestHiddenAccount(cur realm, t *testing.T) {
	carol := testutils.TestAddress("hidacc_carol")
	dave := testutils.TestAddress("hidacc_dave")
	testing.SetRealm(testing.NewCodeRealm("gno.land/r/sys/users/init"))
	if err := users.RegisterUser(cross(cur), "hidacccarol", carol); err != nil {
		t.Fatal(err.Error())
	}

	testing.SetRealm(testing.NewUserRealm(dave))
	AcceptTerms(cross(cur), termsHash())
	PostMessage(cross(cur), "Dave #hidacc8")
	testing.SetRealm(testing.NewUserRealm(carol))
	AcceptTerms(cross(cur), termsHash())
	PostMessage(cross(cur), "Carol #hidacc8")
	Follow(cross(cur), dave)
	testing.SetRealm(testing.NewUserRealm(dave))
	Follow(cross(cur), carol)

	assertAccountShown(t, carol, dave)

	testing.SetRealm(testing.NewUserRealm(deployer))
	Ban(cross(cur), carol, -1, "spam", "")

	assertAccountHidden(t, carol, dave)
}

func TestUnhide(cur realm, t *testing.T) {
	carol := testutils.TestAddress("unhide_carol")
	dave := testutils.TestAddress("unhide_dave")
	testing.SetRealm(testing.NewCodeRealm("gno.land/r/sys/users/init"))
	if err := users.RegisterUser(cross(cur), "unhidecarol", carol); err != nil {
		t.Fatal(err.Error())
	}

	testing.SetRealm(testing.NewUserRealm(dave))
	AcceptTerms(cross(cur), termsHash())
	PostMessage(cross(cur), "Dave #unhide8")
	thread := PostMessage(cross(cur), "Hidden #unhide8")
	PostReply(cross(cur), dave, thread, thread, "Reply one")
	reply := PostReply(cross(cur), dave, thread, thread, "Reply two")
	testing.SetRealm(testing.NewUserRealm(carol))
	AcceptTerms(cross(cur), termsHash())
	PostMessage(cross(cur), "Carol #unhide8")
	Follow(cross(cur), dave)
	testing.SetRealm(testing.NewUserRealm(dave))
	Follow(cross(cur), carol)

	testing.SetRealm(testing.NewUserRealm(deployer))
	HidePost(cross(cur), dave, thread, reply, "spam", "")
	HidePost(cross(cur), dave, thread, thread, "spam", "")
	Ban(cross(cur), carol, -1, "spam", "")
	assertAccountHidden(t, carol, dave)
	if posts := GetThreadPosts(dave, int(thread), 0, 0, 10); !strings.Contains(posts, hiddenStub(dave, thread, reply)) {
		t.Fatalf("thread posts = %s, want the stub", posts)
	}

	UnhidePost(cross(cur), dave, thread, reply, "")
	UnhidePost(cross(cur), dave, thread, thread, "")
	Unban(cross(cur), carol, "")
	UnhideAccount(cross(cur), carol, "")

	assertAccountShown(t, carol, dave)
	posts := GetThreadPosts(dave, int(thread), 0, 0, 10)
	if strings.Contains(posts, `"hidden":true`) || !strings.Contains(posts, "Reply two") {
		t.Fatalf("thread posts = %s, want the reply back", posts)
	}
	if r := Render(dave.String() + "/" + thread.String()); strings.Contains(r, "hidden by moderation") ||
		!strings.Contains(r, "Reply two") {
		t.Fatalf("render = %s, want the reply back", r)
	}
	if byID := GetJsonTopPostsByID([]UserAndPostID{{dave, thread}}); !strings.Contains(byID, "Hidden #unhide8") {
		t.Fatalf("top posts by id = %s, want the thread back", byID)
	}
	if tag := GetHashtagPosts("unhide8", 0, 10); !strings.Contains(tag, "Hidden #unhide8") {
		t.Fatalf("hashtag posts = %s, want the thread back", tag)
	}
	if home := GetJsonHomePosts(dave, 0, 10); !strings.Contains(home, "Hidden #unhide8") {
		t.Fatalf("home posts = %s, want the thread back", home)
	}
}

// The hashtag of each account test is the account's name prefix plus "8".
func accountTag(carol address) string {
	return strings.TrimSuffix(usernameOf(carol), "carol") + "8"
}

// assertAccountShown checks that carol (registered, following dave and
// followed by him, with a post tagged accountTag(carol)) shows everywhere.
func assertAccountShown(t *testing.T, carol, dave address) {
	t.Helper()
	name := usernameOf(carol)
	if GetJsonUserByAddress(carol) == "" || GetJsonUserByName(name) == "" {
		t.Fatalf("user lookups of %s are empty", name)
	}
	if got := ListJsonUsersByPrefix(name, 10); got != `["`+name+`"]` {
		t.Fatalf("search = %s, want [%q]", got, name)
	}
	if tag := GetHashtagPosts(accountTag(carol), 0, 10); !strings.Contains(tag, "Carol") || !strings.Contains(tag, "Dave") {
		t.Fatalf("hashtag posts = %s, want carol's and dave's posts", tag)
	}
	if got := GetJsonFollowers(dave, 0, 10); !strings.Contains(got, carol.String()) {
		t.Fatalf("followers = %s, want carol", got)
	}
	if got := GetJsonFollowing(dave, 0, 10); !strings.Contains(got, carol.String()) {
		t.Fatalf("following = %s, want carol", got)
	}
	if r := Render(carol.String()); strings.Contains(r, "hidden by moderation") || !strings.Contains(r, "Carol") {
		t.Fatalf("render = %s, want carol's posts", r)
	}
	if r := Render(""); !strings.Contains(r, "@"+name+"]") {
		t.Fatalf("home render = %s, want %s", r, name)
	}
}

// assertAccountHidden checks that carol is left out everywhere, and dave not.
func assertAccountHidden(t *testing.T, carol, dave address) {
	t.Helper()
	name := usernameOf(carol)
	if GetJsonUserByAddress(carol) != "" || GetJsonUserByName(name) != "" {
		t.Fatalf("user lookups of %s are not empty", name)
	}
	if got := ListJsonUsersByPrefix(name, 10); got != "[]" {
		t.Fatalf("search = %s, want []", got)
	}
	tag := GetHashtagPosts(accountTag(carol), 0, 10)
	if strings.Contains(tag, "Carol") || !strings.Contains(tag, "Dave") {
		t.Fatalf("hashtag posts = %s, want carol's post left out", tag)
	}
	if got := GetJsonFollowers(dave, 0, 10); strings.Contains(got, carol.String()) {
		t.Fatalf("followers = %s, want carol left out", got)
	}
	if got := GetJsonFollowing(dave, 0, 10); strings.Contains(got, carol.String()) {
		t.Fatalf("following = %s, want carol left out", got)
	}
	for _, path := range []string{carol.String(), name, name + "/home", name + "/followers", name + "/following"} {
		if r := Render(path); r != "This account was hidden by moderation." {
			t.Fatalf("render %s = %s, want the hidden notice", path, r)
		}
	}
	if r := Render(""); strings.Contains(r, "@"+name+"]") {
		t.Fatalf("home render = %s, want %s left out", r, name)
	}
	if r := Render(dave.String() + "/followers"); strings.Contains(r, name) {
		t.Fatalf("followers render = %s, want %s left out", r, name)
	}
}

func TestModerationPage(cur realm, t *testing.T) {
	alice := testutils.TestAddress("modpage_alice")
	bob := testutils.TestAddress("modpage_bob")
	carol := testutils.TestAddress("modpage_carol")

	testing.SetRealm(testing.NewUserRealm(alice))
	AcceptTerms(cross(cur), termsHash())
	thread := PostMessage(cross(cur), "Alice's <script>thread</script>")
	testing.SetRealm(testing.NewUserRealm(bob))
	AcceptTerms(cross(cur), termsHash())
	evil := "[x](javascript:alert(1)) <script>alert(1)</script>"
	ReportPost(cross(cur), alice, thread, thread, "spam", evil)
	Block(cross(cur), carol)

	page := Render("_moderation")
	id := contentID(alice, thread, thread)
	for _, want := range []string{
		"spam", "-func HidePost", "-func Ban", "-func DismissReports",
		"-pkgpath " + gRealmPkgPath, id, bob.String(), "-args '86400'", "Alice's",
		"blocked " + carol.String(),
	} {
		if !strings.Contains(page, want) {
			t.Fatalf("page lacks %q:\n%s", want, page)
		}
	}
	if gRealmPkgPath == "" {
		t.Fatal("realm path not captured")
	}
	if strings.Contains(page, "[x](javascript") || strings.Contains(page, "<script>") {
		t.Fatalf("user text not escaped:\n%s", page)
	}
	if !strings.Contains(Render("_moderation?page=2"), "Recent blocks") {
		t.Fatal("page 2 broken")
	}

	testing.SetRealm(testing.NewUserRealm(deployer))
	DismissReports(cross(cur), "content:"+id, "spam", "fine")
	if strings.Contains(Render("_moderation"), id) {
		t.Fatal("dismissed report still listed")
	}
}

// The moderator page stays bounded: the post's summary, not its body; the
// report count and the last 5 reports; the last 10 history entries; comments
// and notes cut to 200 bytes.
func TestModerationPageBounded(cur realm, t *testing.T) {
	alice := testutils.TestAddress("modbound_alice")
	thread := getOrCreateUserPosts(alice, "").addThread("bounded head " + strings.Repeat("x", 10000) + " TAILMARK")
	long := strings.Repeat("L", 400)
	for i := 0; i < 8; i++ {
		reporter := testutils.TestAddress("modbound_r" + strconv.Itoa(i))
		testing.SetRealm(testing.NewUserRealm(reporter))
		AcceptTerms(cross(cur), termsHash())
		comment := "comment" + strconv.Itoa(i) + "end"
		if i == 7 {
			comment += " " + long
		}
		ReportPost(cross(cur), alice, thread.id, thread.id, "other", comment)
	}
	testing.SetRealm(testing.NewUserRealm(deployer))
	for i := 0; i < 12; i++ {
		note := "hist" + strconv.Itoa(100+i) + "end"
		if i == 11 {
			note += " " + long
		}
		Ban(cross(cur), alice, 60, "spam", note)
	}

	page := Render("_moderation")
	for _, want := range []string{
		"bounded head", "Reports (8)", "comment3end", "hist102end",
		"comment7end " + strings.Repeat("L", 188) + "…", // 200 bytes, then "…"
		"hist111end " + strings.Repeat("L", 189) + "…",
	} {
		if !strings.Contains(page, want) {
			t.Fatalf("page lacks %q", want)
		}
	}
	for _, unwanted := range []string{
		"TAILMARK", strings.Repeat("x", 100), "comment0end", "comment2end", "hist100end", "hist101end",
		strings.Repeat("L", 190),
	} {
		if strings.Contains(page, unwanted) {
			t.Fatalf("page has %q", unwanted)
		}
	}
}

func TestRecentBlocksCap(cur realm, t *testing.T) {
	for i := 0; i < 25; i++ {
		recordBlock(testutils.TestAddress("rb_by"), testutils.TestAddress("rb_who"+strconv.Itoa(i)), false)
	}
	if len(gRecentBlocks) != recentBlocksCap {
		t.Fatalf("len = %d, want %d", len(gRecentBlocks), recentBlocksCap)
	}
	if gRecentBlocks[recentBlocksCap-1].Who != testutils.TestAddress("rb_who24") {
		t.Fatal("newest block not last")
	}
}

// A hidden post or account cannot be reported again: that would bring the
// hidden content back onto the public moderator page.
func TestReportHiddenRefused(cur realm, t *testing.T) {
	alice := testutils.TestAddress("rephid_alice")
	bob := testutils.TestAddress("rephid_bob")
	carol := testutils.TestAddress("rephid_carol")

	testing.SetRealm(testing.NewUserRealm(alice))
	AcceptTerms(cross(cur), termsHash())
	thread := PostMessage(cross(cur), "Alice rephid thread")
	testing.SetRealm(testing.NewUserRealm(carol))
	AcceptTerms(cross(cur), termsHash())
	PostMessage(cross(cur), "Carol")

	testing.SetRealm(testing.NewUserRealm(deployer))
	HidePost(cross(cur), alice, thread, thread, "spam", "")
	testing.SetRealm(testing.NewUserRealm(bob))
	AcceptTerms(cross(cur), termsHash())
	uassert.AbortsWithMessage(t, cur, "post is hidden", func() {
		ReportPost(cross(cur), alice, thread, thread, "spam", "")
	})

	testing.SetRealm(testing.NewUserRealm(deployer))
	Ban(cross(cur), carol, -1, "spam", "")
	testing.SetRealm(testing.NewUserRealm(bob))
	uassert.AbortsWithMessage(t, cur, "account is hidden", func() {
		ReportAccount(cross(cur), carol, "spam", "")
	})
}

// A report filed before the hide stays pending, but the page shows the hidden
// notice instead of the post.
func TestModerationPageHiddenPost(cur realm, t *testing.T) {
	alice := testutils.TestAddress("pghid_alice")
	bob := testutils.TestAddress("pghid_bob")
	carol := testutils.TestAddress("pghid_carol")

	testing.SetRealm(testing.NewUserRealm(alice))
	AcceptTerms(cross(cur), termsHash())
	t1 := PostMessage(cross(cur), "SECRETWORDONE")
	testing.SetRealm(testing.NewUserRealm(carol))
	AcceptTerms(cross(cur), termsHash())
	t2 := PostMessage(cross(cur), "SECRETWORDTWO")
	testing.SetRealm(testing.NewUserRealm(bob))
	AcceptTerms(cross(cur), termsHash())
	ReportPost(cross(cur), alice, t1, t1, "spam", "")
	ReportPost(cross(cur), carol, t2, t2, "spam", "")
	page := Render("_moderation")
	if !strings.Contains(page, "SECRETWORDONE") || !strings.Contains(page, "SECRETWORDTWO") {
		t.Fatalf("setup: the reported posts are not shown:\n%s", page)
	}

	testing.SetRealm(testing.NewUserRealm(deployer))
	HidePost(cross(cur), alice, t1, t1, "spam", "")
	Ban(cross(cur), carol, -1, "spam", "") // hides the account
	page = Render("_moderation")
	if strings.Contains(page, "SECRETWORDONE") || strings.Contains(page, "SECRETWORDTWO") {
		t.Fatalf("hidden content on the page:\n%s", page)
	}
	if !strings.Contains(page, hiddenPostNotice) {
		t.Fatalf("page lacks the hidden notice:\n%s", page)
	}
	// HidePost answers its own report; hiding the account does not answer the
	// content report, which stays pending.
	if !strings.Contains(page, contentID(carol, t2, t2)) {
		t.Fatal("a report filed before the account was hidden must stay pending")
	}
}

func TestReBlockDoesNotFlood(cur realm, t *testing.T) {
	alice := testutils.TestAddress("reblock_alice")
	bob := testutils.TestAddress("reblock_bob")
	carol := testutils.TestAddress("reblock_carol")
	testing.SetRealm(testing.NewUserRealm(bob))
	AcceptTerms(cross(cur), termsHash())
	Block(cross(cur), carol)
	testing.SetRealm(testing.NewUserRealm(alice))
	AcceptTerms(cross(cur), termsHash())
	for i := 0; i < 25; i++ {
		Block(cross(cur), carol)
	}
	page := Render("_moderation")
	if !strings.Contains(page, bob.String()+" blocked "+carol.String()) {
		t.Fatalf("the other entry was pushed out:\n%s", page)
	}
	if n := strings.Count(page, alice.String()+" blocked "+carol.String()); n != 1 {
		t.Fatalf("alice's block listed %d times, want 1", n)
	}
}

// The recent blocks list the unblocks too, newest first. Unblocking an account
// that is not blocked fails and adds nothing.
func TestRecentBlocksShowUnblocks(cur realm, t *testing.T) {
	alice := testutils.TestAddress("unblockpg_alice")
	carol := testutils.TestAddress("unblockpg_carol")
	testing.SetRealm(testing.NewUserRealm(alice))
	AcceptTerms(cross(cur), termsHash())
	Block(cross(cur), carol)
	Unblock(cross(cur), carol)
	uassert.AbortsContains(t, cur, "not blocked", func() {
		Unblock(cross(cur), carol)
	})

	page := Render("_moderation")
	blocked := strings.Index(page, alice.String()+" blocked "+carol.String())
	unblocked := strings.Index(page, alice.String()+" unblocked "+carol.String())
	if blocked < 0 || unblocked < 0 || unblocked > blocked {
		t.Fatalf("want the unblock, then the block:\n%s", page)
	}
	if n := strings.Count(page, alice.String()+" unblocked "+carol.String()); n != 1 {
		t.Fatalf("alice's unblock listed %d times, want 1", n)
	}
}

func TestModerationPageCommands(cur realm, t *testing.T) {
	alice := testutils.TestAddress("pgcmd_alice")
	bob := testutils.TestAddress("pgcmd_bob")
	testing.SetRealm(testing.NewUserRealm(alice))
	AcceptTerms(cross(cur), termsHash())
	thread := PostMessage(cross(cur), "pgcmd thread")
	testing.SetRealm(testing.NewUserRealm(bob))
	AcceptTerms(cross(cur), termsHash())
	ReportPost(cross(cur), alice, thread, thread, "spam", "")
	page := Render("_moderation")
	if !strings.Contains(page, "-gas-wanted 50000000") || strings.Contains(page, "-gas-wanted 20000000") {
		t.Fatalf("page gas-wanted wrong:\n%s", page)
	}
	if !strings.Contains(page, "-gas-fee 1000000ugnot") {
		t.Fatal("page lacks the gas fee")
	}
	if !strings.Contains(page, "A ban answers the account's reports; also run HidePost or DismissReports for this post.") {
		t.Fatalf("page lacks the content ban hint:\n%s", page)
	}
}

func TestBlockedPostsLeaveHome(cur realm, t *testing.T) {
	alice := testutils.TestAddress("homeblk_alice")
	bob := testutils.TestAddress("homeblk_bob")
	testing.SetRealm(testing.NewUserRealm(alice))
	AcceptTerms(cross(cur), termsHash())
	PostMessage(cross(cur), "Alice homeblk")
	testing.SetRealm(testing.NewUserRealm(bob))
	AcceptTerms(cross(cur), termsHash())
	PostMessage(cross(cur), "Bob first")
	testing.SetRealm(testing.NewUserRealm(alice))
	Follow(cross(cur), bob)
	testing.SetRealm(testing.NewUserRealm(bob))
	PostMessage(cross(cur), "BOBHOMEBLK")
	testing.SetRealm(testing.NewUserRealm(alice))
	RefreshHomePosts(cross(cur), alice)
	if h := GetJsonHomePosts(alice, 0, 10); !strings.Contains(h, "BOBHOMEBLK") {
		t.Fatalf("setup: home lacks bob's post: %s", h)
	}
	Block(cross(cur), bob)
	h := GetJsonHomePosts(alice, 0, 10)
	if strings.Contains(h, "BOBHOMEBLK") || !strings.Contains(h, "Alice homeblk") {
		t.Fatalf("home posts = %s, want bob's post left out", h)
	}
	r := Render(alice.String() + "/home")
	if strings.Contains(r, "BOBHOMEBLK") || !strings.Contains(r, "Alice homeblk") {
		t.Fatalf("home page = %s, want bob's post left out", r)
	}
}
