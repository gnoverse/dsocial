package main

import "testing"

func TestBlockEndsFollowsBothWays(t *testing.T) {
	ix := newIndex(testRealm)
	mustApply(t, ix, call{Func: "Follow", Caller: alice, Args: []string{bob}, Data: postID("1")})
	mustApply(t, ix, call{Func: "Follow", Caller: bob, Args: []string{alice}, Data: postID("1")})
	mustApply(t, ix, call{Func: "Block", Caller: alice, Args: []string{bob}, Data: "\n\n"})
	mustApply(t, ix, call{Func: "PostMessage", Caller: alice, Data: postID("2")})
	mustApply(t, ix, call{Func: "PostMessage", Caller: bob, Data: postID("3")})

	if got := homeIDs(t, ix, alice); !equalIDs(got, []uint64{2}) {
		t.Errorf("alice's home posts = %v, want [2]", got)
	}
	if got := homeIDs(t, ix, bob); !equalIDs(got, []uint64{3}) {
		t.Errorf("bob's home posts = %v, want [3]", got)
	}
}

func TestBlockWithoutFollowsAndTwiceIsHarmless(t *testing.T) {
	ix := newIndex(testRealm)
	mustApply(t, ix, call{Func: "Follow", Caller: carol, Args: []string{bob}, Data: postID("1")})
	mustApply(t, ix, call{Func: "Block", Caller: alice, Args: []string{bob}, Data: "\n\n"})
	mustApply(t, ix, call{Func: "Block", Caller: alice, Args: []string{bob}, Data: "\n\n"})
	mustApply(t, ix, call{Func: "PostMessage", Caller: bob, Data: postID("2")})

	if got := homeIDs(t, ix, carol); !equalIDs(got, []uint64{2}) {
		t.Errorf("carol's home posts = %v, want [2]", got)
	}
	if !ix.isBlocked(alice, bob) {
		t.Error("alice does not block bob")
	}
	if ix.isBlocked(bob, alice) {
		t.Error("bob blocks alice")
	}
}

func TestBlockAfterBlockerFollowedAgain(t *testing.T) {
	ix := newIndex(testRealm)
	mustApply(t, ix, call{Func: "PostMessage", Caller: bob, Data: postID("1")})
	mustApply(t, ix, call{Func: "Block", Caller: alice, Args: []string{bob}, Data: "\n\n"})
	// The realm lets the blocker follow the account they block.
	mustApply(t, ix, call{Func: "Follow", Caller: alice, Args: []string{bob}, Data: postID("1")})
	mustApply(t, ix, call{Func: "Block", Caller: alice, Args: []string{bob}, Data: "\n\n"})
	mustApply(t, ix, call{Func: "PostMessage", Caller: bob, Data: postID("2")})

	if got := homeIDs(t, ix, alice); len(got) != 0 {
		t.Errorf("alice's home posts = %v, want none", got)
	}
}

func TestUnblock(t *testing.T) {
	ix := newIndex(testRealm)
	mustApply(t, ix, call{Func: "Follow", Caller: alice, Args: []string{bob}, Data: postID("1")})
	mustApply(t, ix, call{Func: "Block", Caller: alice, Args: []string{bob}, Data: "\n\n"})
	mustApply(t, ix, call{Func: "Unblock", Caller: alice, Args: []string{bob}, Data: "\n\n"})
	mustApply(t, ix, call{Func: "PostMessage", Caller: bob, Data: postID("2")})

	if ix.isBlocked(alice, bob) {
		t.Error("alice still blocks bob")
	}
	// Unblocking does not restore the follow.
	if got := homeIDs(t, ix, alice); len(got) != 0 {
		t.Errorf("alice's home posts = %v, want none", got)
	}
}

func TestReplyToBlockerIsNotNotified(t *testing.T) {
	ix := newIndex(testRealm)
	mustApply(t, ix, call{Func: "PostMessage", Caller: bob, Data: postID("1")})
	mustApply(t, ix, call{Func: "Block", Caller: bob, Args: []string{alice}, Data: "\n\n"})
	// The realm refuses this reply today: the index guards the notification anyway.
	if reply := mustApply(t, ix, call{Func: "PostReply", Caller: alice, Args: []string{bob, "1", "1", "hi"}, Data: postID("2")}).reply; reply != nil {
		t.Errorf("reply to the blocker = %+v, want none", reply)
	}

	mustApply(t, ix, call{Func: "Unblock", Caller: bob, Args: []string{alice}, Data: "\n\n"})
	reply := mustApply(t, ix, call{Func: "PostReply", Caller: alice, Args: []string{bob, "1", "1", "hi again"}, Data: postID("3")}).reply
	if reply == nil || reply.RecipientAddr != bob {
		t.Errorf("reply after unblocking = %+v, want recipient %s", reply, bob)
	}
}

func TestBlockMissingAddrIsAnError(t *testing.T) {
	ix := newIndex(testRealm)
	for _, fn := range []string{"Block", "Unblock"} {
		if _, err := ix.apply(call{Func: fn, Caller: alice, Data: "\n\n"}); err == nil {
			t.Errorf("%s without an address: no error", fn)
		}
	}
}

func TestHiddenThreadLeavesAndComesBack(t *testing.T) {
	ix := newIndex(testRealm)
	mustApply(t, ix, call{Func: "Follow", Caller: alice, Args: []string{bob}, Data: postID("1")})
	for _, id := range []string{"2", "3", "4"} {
		mustApply(t, ix, call{Func: "PostMessage", Caller: bob, Data: postID(id)})
	}
	mustApply(t, ix, call{Func: "HidePost", Caller: carol, Args: []string{bob, "3", "3", "spam", ""}, Data: "\n\n"})

	for _, addr := range []string{alice, bob} {
		if got := homeIDs(t, ix, addr); !equalIDs(got, []uint64{2, 4}) {
			t.Errorf("%s's home posts = %v, want [2 4]", addr, got)
		}
	}
	if n, posts := ix.homePosts(alice, 1, 2, false); n != 2 || len(posts) != 1 || posts[0].PostID != 4 {
		t.Errorf("homePosts(alice, 1, 2) = %d, %+v, want 2 and post 4", n, posts)
	}

	mustApply(t, ix, call{Func: "UnhidePost", Caller: carol, Args: []string{bob, "3", "3", ""}, Data: "\n\n"})
	for _, addr := range []string{alice, bob} {
		if got := homeIDs(t, ix, addr); !equalIDs(got, []uint64{2, 3, 4}) {
			t.Errorf("%s's home posts after unhiding = %v, want [2 3 4]", addr, got)
		}
	}
}

func TestHidePostIdsAreNormalised(t *testing.T) {
	ix := newIndex(testRealm)
	mustApply(t, ix, call{Func: "PostMessage", Caller: bob, Data: postID("2")})
	mustApply(t, ix, call{Func: "HidePost", Caller: carol, Args: []string{bob, "02", "02", "spam", ""}, Data: "\n\n"})

	if got := homeIDs(t, ix, bob); len(got) != 0 {
		t.Errorf("bob's home posts = %v, want none", got)
	}
}

func TestHiddenReplyDoesNotTouchTheFeed(t *testing.T) {
	ix := newIndex(testRealm)
	mustApply(t, ix, call{Func: "PostMessage", Caller: bob, Data: postID("1")})
	mustApply(t, ix, call{Func: "HidePost", Caller: carol, Args: []string{bob, "1", "5", "spam", ""}, Data: "\n\n"})

	if got := homeIDs(t, ix, bob); !equalIDs(got, []uint64{1}) {
		t.Errorf("bob's home posts = %v, want [1]", got)
	}
}

func TestHiddenAccountLeavesEveryFeed(t *testing.T) {
	ix := newIndex(testRealm)
	mustApply(t, ix, call{Func: "Follow", Caller: alice, Args: []string{bob}, Data: postID("1")})
	mustApply(t, ix, call{Func: "Follow", Caller: carol, Args: []string{bob}, Data: postID("1")})
	mustApply(t, ix, call{Func: "Follow", Caller: carol, Args: []string{alice}, Data: postID("1")})
	mustApply(t, ix, call{Func: "PostMessage", Caller: bob, Data: postID("2")})
	mustApply(t, ix, call{Func: "RepostThread", Caller: alice, Args: []string{bob, "2", "look"}, Data: postID("3")})
	mustApply(t, ix, call{Func: "HideAccount", Caller: carol, Args: []string{bob, "spam", ""}, Data: "\n\n"})

	if got := homeIDs(t, ix, alice); !equalIDs(got, []uint64{3}) {
		t.Errorf("alice's home posts = %v, want [3]: her repost stays", got)
	}
	if got := homeIDs(t, ix, carol); !equalIDs(got, []uint64{3}) {
		t.Errorf("carol's home posts = %v, want [3]", got)
	}

	mustApply(t, ix, call{Func: "UnhideAccount", Caller: carol, Args: []string{bob, ""}, Data: "\n\n"})
	if got := homeIDs(t, ix, carol); !equalIDs(got, []uint64{2, 3}) {
		t.Errorf("carol's home posts after unhiding = %v, want [2 3]", got)
	}
}

func TestPermanentBanHidesAndUnbanKeepsHidden(t *testing.T) {
	ix := newIndex(testRealm)
	mustApply(t, ix, call{Func: "PostMessage", Caller: bob, Data: postID("1")})
	mustApply(t, ix, call{Func: "PostMessage", Caller: carol, Data: postID("2")})

	mustApply(t, ix, call{Func: "Ban", Caller: alice, Args: []string{bob, "-1", "spam", ""}, Data: "\n\n"})
	if got := homeIDs(t, ix, bob); len(got) != 0 {
		t.Errorf("bob's home posts after a permanent ban = %v, want none", got)
	}
	mustApply(t, ix, call{Func: "Unban", Caller: alice, Args: []string{bob, ""}, Data: "\n\n"})
	if got := homeIDs(t, ix, bob); len(got) != 0 {
		t.Errorf("bob's home posts after unbanning = %v, want none: still hidden", got)
	}
	mustApply(t, ix, call{Func: "UnhideAccount", Caller: alice, Args: []string{bob, ""}, Data: "\n\n"})
	if got := homeIDs(t, ix, bob); !equalIDs(got, []uint64{1}) {
		t.Errorf("bob's home posts after unhiding = %v, want [1]", got)
	}

	mustApply(t, ix, call{Func: "Ban", Caller: alice, Args: []string{carol, "86400", "spam", ""}, Data: "\n\n"})
	if got := homeIDs(t, ix, carol); !equalIDs(got, []uint64{2}) {
		t.Errorf("carol's home posts after a timed ban = %v, want [2]", got)
	}
}

func TestReplyFromHiddenAccountIsNotNotified(t *testing.T) {
	ix := newIndex(testRealm)
	mustApply(t, ix, call{Func: "PostMessage", Caller: bob, Data: postID("1")})
	mustApply(t, ix, call{Func: "HideAccount", Caller: alice, Args: []string{carol, "spam", ""}, Data: "\n\n"})

	if reply := mustApply(t, ix, call{Func: "PostReply", Caller: carol, Args: []string{bob, "1", "1", "hi"}, Data: postID("2")}).reply; reply != nil {
		t.Errorf("reply from a hidden account = %+v, want none", reply)
	}
}

func TestMalformedModerationCallsAreErrors(t *testing.T) {
	ix := newIndex(testRealm)
	for _, c := range []call{
		{Func: "HidePost", Caller: alice, Args: []string{bob, "1"}},
		{Func: "HidePost", Caller: alice, Args: []string{bob, "x", "1", "spam", ""}},
		{Func: "UnhidePost", Caller: alice, Args: []string{bob, "1", "y", ""}},
		{Func: "Ban", Caller: alice, Args: []string{bob, "x", "spam", ""}},
		{Func: "Ban", Caller: alice, Args: []string{bob}},
		{Func: "HideAccount", Caller: alice},
		{Func: "UnhideAccount", Caller: alice},
	} {
		if _, err := ix.apply(c); err == nil {
			t.Errorf("apply(%+v): no error", c)
		}
	}
}

func TestReportPostIsStreamed(t *testing.T) {
	ix := newIndex(testRealm)
	const comment = "go away \"now\"\nplease é"
	out := mustApply(t, ix, call{Func: "ReportPost", Caller: alice, Args: []string{bob, "1", "3", "harassment", comment}, Data: "\n\n"})

	want := report{ReporterAddr: alice, Kind: "post", UserPostAddr: bob, ThreadID: "1", PostID: "3", Reason: "harassment", Comment: comment}
	if out.report == nil || *out.report != want {
		t.Errorf("report = %+v, want %+v", out.report, want)
	}
}

func TestReportAccountIsStreamed(t *testing.T) {
	ix := newIndex(testRealm)
	out := mustApply(t, ix, call{Func: "ReportAccount", Caller: alice, Args: []string{bob, "spam", ""}, Data: "\n\n"})

	want := report{ReporterAddr: alice, Kind: "account", UserPostAddr: bob, Reason: "spam"}
	if out.report == nil || *out.report != want {
		t.Errorf("report = %+v, want %+v", out.report, want)
	}
}

func TestReportWithMissingArgsIsAnError(t *testing.T) {
	ix := newIndex(testRealm)
	for _, c := range []call{
		{Func: "ReportPost", Caller: alice, Args: []string{bob, "1", "3", "spam"}},
		{Func: "ReportAccount", Caller: alice, Args: []string{bob, "spam"}},
	} {
		if _, err := ix.apply(c); err == nil {
			t.Errorf("apply(%+v): no error", c)
		}
	}
}

func TestReportsAfter(t *testing.T) {
	ix := newIndex(testRealm)
	for _, pos := range []txPosition{{5, 0}, {5, 1}, {7, 0}} {
		mustApply(t, ix, call{Func: "ReportAccount", Caller: alice, Args: []string{bob, "spam", ""}, Pos: pos})
	}
	positions := func(rs []*report) []txPosition {
		var out []txPosition
		for _, r := range rs {
			out = append(out, r.Pos)
		}
		return out
	}

	if got := positions(ix.reportsAfter(txPosition{5, 0})); len(got) != 2 || got[0] != (txPosition{5, 1}) || got[1] != (txPosition{7, 0}) {
		t.Errorf("reportsAfter({5 0}) = %v, want [{5 1} {7 0}]", got)
	}
	if got := ix.reportsAfter(txPosition{}); len(got) != 3 {
		t.Errorf("reportsAfter({}) = %d reports, want 3", len(got))
	}
	if got := ix.reportsAfter(txPosition{7, 0}); len(got) != 0 {
		t.Errorf("reportsAfter({7 0}) = %v, want none", positions(got))
	}
}

// The realm's GetJsonHomePosts leaves out the posts of an account the user blocks, past ones too.
func TestBlockedAccountsPastPostsLeaveTheBlockersFeed(t *testing.T) {
	ix := newIndex(testRealm)
	mustApply(t, ix, call{Func: "Follow", Caller: alice, Args: []string{bob}, Data: postID("1")})
	mustApply(t, ix, call{Func: "PostMessage", Caller: bob, Data: postID("2")})
	mustApply(t, ix, call{Func: "PostMessage", Caller: alice, Data: postID("3")})
	mustApply(t, ix, call{Func: "Block", Caller: alice, Args: []string{bob}, Data: "\n\n"})

	if got := homeIDs(t, ix, alice); !equalIDs(got, []uint64{3}) {
		t.Errorf("alice's home posts = %v, want [3]", got)
	}
	// Bob's own feed is not filtered by alice's block.
	if got := homeIDs(t, ix, bob); !equalIDs(got, []uint64{2}) {
		t.Errorf("bob's home posts = %v, want [2]", got)
	}

	mustApply(t, ix, call{Func: "Unblock", Caller: alice, Args: []string{bob}, Data: "\n\n"})
	if got := homeIDs(t, ix, alice); !equalIDs(got, []uint64{2, 3}) {
		t.Errorf("alice's home posts after unblocking = %v, want [2 3]", got)
	}
}
