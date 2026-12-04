package social

import (
	"testing"

	"gno.land/p/nt/testutils/v0"
	"gno.land/p/nt/uassert/v0"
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
