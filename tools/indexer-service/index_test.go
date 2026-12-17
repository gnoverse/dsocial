package main

import (
	"strconv"
	"sync"
	"testing"
)

const (
	testRealm = "gno.land/r/berty/social"
	alice     = "g1alice"
	bob       = "g1bob"
	carol     = "g1carol"
)

func postID(id string) string { return "(" + id + " " + testRealm + ".PostID)\n\n" }

func homeIDs(t *testing.T, ix *index, addr string) []uint64 {
	t.Helper()
	return homeIDsOf(t, ix, addr, false)
}

// homeIDsExcluding is homeIDs without the editorial account's posts (excludeDsocialPosts).
func homeIDsExcluding(t *testing.T, ix *index, addr string) []uint64 {
	t.Helper()
	return homeIDsOf(t, ix, addr, true)
}

func homeIDsOf(t *testing.T, ix *index, addr string, excludeEditorial bool) []uint64 {
	t.Helper()
	n, posts := ix.homePosts(addr, 0, 100, excludeEditorial)
	if n != len(posts) {
		t.Fatalf("homePosts(%s): n = %d but %d posts", addr, n, len(posts))
	}
	ids := make([]uint64, len(posts))
	for i, p := range posts {
		ids[i] = p.PostID
	}
	return ids
}

func equalIDs(a, b []uint64) bool {
	if len(a) != len(b) {
		return false
	}
	for i := range a {
		if a[i] != b[i] {
			return false
		}
	}
	return true
}

func mustApply(t *testing.T, ix *index, c call) effect {
	t.Helper()
	out, err := ix.apply(c)
	if err != nil {
		t.Fatalf("apply(%+v): %v", c, err)
	}
	return out
}

func TestFollowBringsEarlierPostsAndLaterOnes(t *testing.T) {
	ix := newIndex(testRealm)
	mustApply(t, ix, call{Func: "PostMessage", Caller: bob, Data: postID("1")})
	// Alice follows Bob when the global post counter is 1: Bob's past post comes with the Follow.
	mustApply(t, ix, call{Func: "Follow", Caller: alice, Args: []string{bob}, Data: postID("1")})
	mustApply(t, ix, call{Func: "PostMessage", Caller: bob, Data: postID("2")})
	mustApply(t, ix, call{Func: "PostMessage", Caller: alice, Data: postID("3")})

	if got := homeIDs(t, ix, alice); !equalIDs(got, []uint64{1, 2, 3}) {
		t.Errorf("alice's home posts = %v, want [1 2 3]", got)
	}
	if got := homeIDs(t, ix, bob); !equalIDs(got, []uint64{1, 2}) {
		t.Errorf("bob's home posts = %v, want [1 2]", got)
	}
}

func TestUnfollowStopsFollowedPosts(t *testing.T) {
	ix := newIndex(testRealm)
	mustApply(t, ix, call{Func: "PostMessage", Caller: bob, Data: postID("1")})
	mustApply(t, ix, call{Func: "Follow", Caller: alice, Args: []string{bob}, Data: postID("1")})
	mustApply(t, ix, call{Func: "PostMessage", Caller: bob, Data: postID("2")})
	mustApply(t, ix, call{Func: "Unfollow", Caller: alice, Args: []string{bob}, Data: "\n\n"})
	mustApply(t, ix, call{Func: "PostMessage", Caller: bob, Data: postID("3")})

	if got := homeIDs(t, ix, alice); !equalIDs(got, []uint64{1, 2}) {
		t.Errorf("alice's home posts = %v, want [1 2]", got)
	}
}

func TestFollowAgainWhenAlreadyFollowingIsIgnored(t *testing.T) {
	ix := newIndex(testRealm)
	mustApply(t, ix, call{Func: "PostMessage", Caller: bob, Data: postID("1")})
	mustApply(t, ix, call{Func: "Follow", Caller: alice, Args: []string{bob}, Data: postID("1")})
	// The realm returns 0 when already following.
	mustApply(t, ix, call{Func: "Follow", Caller: alice, Args: []string{bob}, Data: postID("0")})
	mustApply(t, ix, call{Func: "PostMessage", Caller: bob, Data: postID("2")})

	if got := homeIDs(t, ix, alice); !equalIDs(got, []uint64{1, 2}) {
		t.Errorf("alice's home posts = %v, want [1 2]", got)
	}
}

func TestFollowBringsTheFiveLatestPostsInPlace(t *testing.T) {
	ix := newIndex(testRealm)
	for i := 1; i <= 7; i++ {
		mustApply(t, ix, call{Func: "PostMessage", Caller: bob, Data: postID(strconv.Itoa(i))})
	}
	mustApply(t, ix, call{Func: "PostMessage", Caller: alice, Data: postID("8")})
	mustApply(t, ix, call{Func: "Follow", Caller: alice, Args: []string{bob}, Data: postID("8")})
	mustApply(t, ix, call{Func: "PostMessage", Caller: bob, Data: postID("9")})
	// Bob's 5 latest (3 to 7) come before Alice's 8, at their place in time.
	if got := homeIDs(t, ix, alice); !equalIDs(got, []uint64{3, 4, 5, 6, 7, 8, 9}) {
		t.Errorf("alice's home posts = %v, want [3 4 5 6 7 8 9]", got)
	}
}

func TestFollowBringsRepostsNotReplies(t *testing.T) {
	ix := newIndex(testRealm)
	mustApply(t, ix, call{Func: "PostMessage", Caller: bob, Data: postID("1")})
	mustApply(t, ix, call{Func: "PostReply", Caller: bob, Args: []string{bob, "1", "1", "hi"}, Data: postID("2")})
	mustApply(t, ix, call{Func: "RepostThread", Caller: bob, Args: []string{bob, "1", ""}, Data: postID("3")})
	mustApply(t, ix, call{Func: "Follow", Caller: alice, Args: []string{bob}, Data: postID("3")})
	if got := homeIDs(t, ix, alice); !equalIDs(got, []uint64{1, 3}) {
		t.Errorf("alice's home posts = %v, want [1 3]", got)
	}
}

func TestFollowAgainAfterUnfollowAddsNoDuplicates(t *testing.T) {
	ix := newIndex(testRealm)
	mustApply(t, ix, call{Func: "PostMessage", Caller: bob, Data: postID("1")})
	mustApply(t, ix, call{Func: "Follow", Caller: alice, Args: []string{bob}, Data: postID("1")})
	mustApply(t, ix, call{Func: "Unfollow", Caller: alice, Args: []string{bob}, Data: "\n\n"})
	mustApply(t, ix, call{Func: "Follow", Caller: alice, Args: []string{bob}, Data: postID("1")})
	if got := homeIDs(t, ix, alice); !equalIDs(got, []uint64{1}) {
		t.Errorf("alice's home posts = %v, want [1]", got)
	}
}

func TestMergeByID(t *testing.T) {
	a := []UserAndPostID{{alice, 1}, {alice, 4}}
	b := []UserAndPostID{{bob, 2}, {alice, 4}, {bob, 5}}
	got := mergeByID(a, b)
	want := []UserAndPostID{{alice, 1}, {bob, 2}, {alice, 4}, {bob, 5}}
	if len(got) != len(want) {
		t.Fatalf("mergeByID = %v, want %v", got, want)
	}
	for i := range want {
		if got[i] != want[i] {
			t.Fatalf("mergeByID = %v, want %v", got, want)
		}
	}
}

func TestRepostGoesToTheReposterHome(t *testing.T) {
	ix := newIndex(testRealm)
	mustApply(t, ix, call{Func: "PostMessage", Caller: bob, Data: postID("1")})
	mustApply(t, ix, call{Func: "RepostThread", Caller: alice, Args: []string{bob, "1", "look"}, Data: postID("2")})

	if got := homeIDs(t, ix, alice); !equalIDs(got, []uint64{2}) {
		t.Errorf("alice's home posts = %v, want [2]", got)
	}
}

func TestHomePostsRange(t *testing.T) {
	ix := newIndex(testRealm)
	for _, id := range []string{"1", "2", "3"} {
		mustApply(t, ix, call{Func: "PostMessage", Caller: bob, Data: postID(id)})
	}
	n, posts := ix.homePosts(bob, 1, 10, false)
	if n != 3 || len(posts) != 2 || posts[0].PostID != 2 || posts[1].PostID != 3 {
		t.Errorf("homePosts(bob, 1, 10) = %d, %+v", n, posts)
	}
	n, posts = ix.homePosts(carol, 0, 10, false)
	if n != 0 || len(posts) != 0 {
		t.Errorf("homePosts(carol) = %d, %+v, want nothing", n, posts)
	}
}

func TestReplyToThreadGoesToTheThreadAuthor(t *testing.T) {
	ix := newIndex(testRealm)
	mustApply(t, ix, call{Func: "PostMessage", Caller: bob, Data: postID("1")})
	reply := mustApply(t, ix, call{Func: "PostReply", Caller: alice, Args: []string{bob, "1", "1", "hi"}, Data: postID("2")}).reply

	if reply == nil {
		t.Fatal("no reply event")
	}
	want := postReply{UserReplyAddr: alice, UserPostAddr: bob, ThreadID: "1", PostID: "1", Message: "hi", NewPostID: "2", RecipientAddr: bob}
	if *reply != want {
		t.Errorf("reply = %+v, want %+v", *reply, want)
	}
}

func TestReplyToReplyGoesToTheReplyAuthor(t *testing.T) {
	ix := newIndex(testRealm)
	mustApply(t, ix, call{Func: "PostMessage", Caller: bob, Data: postID("1")})
	mustApply(t, ix, call{Func: "PostReply", Caller: alice, Args: []string{bob, "1", "1", "hi"}, Data: postID("2")})
	reply := mustApply(t, ix, call{Func: "PostReply", Caller: carol, Args: []string{bob, "1", "2", "hi alice"}, Data: postID("3")}).reply

	if reply == nil || reply.RecipientAddr != alice {
		t.Errorf("reply = %+v, want recipient %s", reply, alice)
	}
}

func TestReplyToUnknownPostGoesToTheThreadOwner(t *testing.T) {
	ix := newIndex(testRealm)
	reply := mustApply(t, ix, call{Func: "PostReply", Caller: carol, Args: []string{bob, "1", "7", "hi"}, Data: postID("8")}).reply

	if reply == nil || reply.RecipientAddr != bob {
		t.Errorf("reply = %+v, want recipient %s", reply, bob)
	}
}

func TestMalformedCallsAreErrors(t *testing.T) {
	ix := newIndex(testRealm)
	for _, c := range []call{
		{Func: "PostMessage", Caller: bob, Data: "bad"},
		{Func: "Follow", Caller: alice, Args: nil, Data: postID("1")},
		{Func: "PostReply", Caller: alice, Args: []string{bob, "1"}, Data: postID("2")},
		{Func: "Unfollow", Caller: alice},
	} {
		if _, err := ix.apply(c); err == nil {
			t.Errorf("apply(%+v): no error", c)
		}
	}
}

func TestOtherCallsAreIgnored(t *testing.T) {
	ix := newIndex(testRealm)
	if out, err := ix.apply(call{Func: "AddReaction", Caller: alice, Args: []string{bob, "1", "1", "0"}, Data: "(true bool)"}); out != (effect{}) || err != nil {
		t.Errorf("AddReaction: %+v, %v", out, err)
	}
}

// Run with -race: GetHomePosts reads while the subscription writes.
func TestConcurrentReadsAndWrites(t *testing.T) {
	ix := newIndex(testRealm)
	mustApply(t, ix, call{Func: "Follow", Caller: alice, Args: []string{bob}, Data: postID("1")})
	var wg sync.WaitGroup
	wg.Add(2)
	go func() {
		defer wg.Done()
		for i := 2; i < 500; i++ {
			mustApply(t, ix, call{Func: "PostMessage", Caller: bob, Data: postID(itoa(i))})
		}
	}()
	go func() {
		defer wg.Done()
		for i := 0; i < 500; i++ {
			ix.homePosts(alice, 0, 1000, false)
		}
	}()
	wg.Wait()
}

func itoa(i int) string {
	s := ""
	for {
		s = string(rune('0'+i%10)) + s
		i /= 10
		if i == 0 {
			return s
		}
	}
}

func TestRealmUnderAnotherNamespace(t *testing.T) {
	const realm = "gno.land/r/nym-berty000/social"
	ix := newIndex(realm)
	mustApply(t, ix, call{Func: "PostMessage", Caller: bob, Data: "(1 " + realm + ".PostID)\n\n"})
	if got := homeIDs(t, ix, bob); !equalIDs(got, []uint64{1}) {
		t.Errorf("bob's home posts = %v, want [1]", got)
	}

	// A PostID of another realm is not ours.
	if _, err := ix.apply(call{Func: "PostMessage", Caller: bob, Data: postID("2")}); err == nil {
		t.Error("accepted a PostID of gno.land/r/berty/social")
	}
}

func TestEditorialPostsMixInByID(t *testing.T) {
	ix := newIndex(testRealm)
	ix.editorial = carol
	mustApply(t, ix, call{Func: "PostMessage", Caller: carol, Data: postID("1")})
	mustApply(t, ix, call{Func: "PostMessage", Caller: alice, Data: postID("2")})
	mustApply(t, ix, call{Func: "PostReply", Caller: carol, Args: []string{alice, "2", "2", "hi"}, Data: postID("3")})
	mustApply(t, ix, call{Func: "Follow", Caller: carol, Args: []string{bob}, Data: postID("0")}) // bob unknown: nothing to follow
	mustApply(t, ix, call{Func: "PostMessage", Caller: bob, Data: postID("4")})
	mustApply(t, ix, call{Func: "Follow", Caller: carol, Args: []string{bob}, Data: postID("4")})
	mustApply(t, ix, call{Func: "PostMessage", Caller: bob, Data: postID("5")})
	mustApply(t, ix, call{Func: "RepostThread", Caller: carol, Args: []string{alice, "2", ""}, Data: postID("6")})
	// Carol's posts and reposts, not her reply (3) nor the posts of Bob whom she follows (4, 5).
	if got := homeIDs(t, ix, alice); !equalIDs(got, []uint64{1, 2, 6}) {
		t.Errorf("alice's home posts = %v, want [1 2 6]", got)
	}
	// An account the indexer never saw, and the guest (""), get the editorial posts alone.
	for _, addr := range []string{"g1nobody", ""} {
		if got := homeIDs(t, ix, addr); !equalIDs(got, []uint64{1, 6}) {
			t.Errorf("%q's home posts = %v, want [1 6]", addr, got)
		}
	}
	if got := homeIDsExcluding(t, ix, alice); !equalIDs(got, []uint64{2}) {
		t.Errorf("alice's home posts excluding the editorial ones = %v, want [2]", got)
	}
}

func TestEditorialPostsAreNotDuplicated(t *testing.T) {
	ix := newIndex(testRealm)
	ix.editorial = carol
	mustApply(t, ix, call{Func: "PostMessage", Caller: carol, Data: postID("1")})
	mustApply(t, ix, call{Func: "Follow", Caller: alice, Args: []string{carol}, Data: postID("1")})
	mustApply(t, ix, call{Func: "PostMessage", Caller: carol, Data: postID("2")})
	if got := homeIDs(t, ix, alice); !equalIDs(got, []uint64{1, 2}) {
		t.Errorf("alice's home posts = %v, want [1 2]", got)
	}
	if got := homeIDs(t, ix, carol); !equalIDs(got, []uint64{1, 2}) {
		t.Errorf("carol's home posts = %v, want [1 2]", got)
	}
}

func TestExcludeKeepsAnExplicitFollow(t *testing.T) {
	ix := newIndex(testRealm)
	ix.editorial = carol
	mustApply(t, ix, call{Func: "PostMessage", Caller: carol, Data: postID("1")})
	mustApply(t, ix, call{Func: "Follow", Caller: alice, Args: []string{carol}, Data: postID("1")})
	if got := homeIDsExcluding(t, ix, alice); !equalIDs(got, []uint64{1}) {
		t.Errorf("alice's home posts excluding the editorial ones = %v, want [1]", got)
	}
}

func TestBlockedEditorialPostsAreHidden(t *testing.T) {
	ix := newIndex(testRealm)
	ix.editorial = carol
	mustApply(t, ix, call{Func: "PostMessage", Caller: carol, Data: postID("1")})
	mustApply(t, ix, call{Func: "PostMessage", Caller: alice, Data: postID("2")})
	mustApply(t, ix, call{Func: "Block", Caller: alice, Args: []string{carol}, Data: "\n\n"})
	if got := homeIDs(t, ix, alice); !equalIDs(got, []uint64{2}) {
		t.Errorf("alice's home posts = %v, want [2]", got)
	}
}

func TestNoEditorialNoMix(t *testing.T) {
	ix := newIndex(testRealm) // editorial ""
	mustApply(t, ix, call{Func: "PostMessage", Caller: carol, Data: postID("1")})
	if got := homeIDs(t, ix, alice); len(got) != 0 {
		t.Errorf("alice's home posts = %v, want none", got)
	}
}

func TestEditorialMixRange(t *testing.T) {
	ix := newIndex(testRealm)
	ix.editorial = carol
	for i := 1; i <= 6; i++ {
		caller := alice
		if i%2 == 0 {
			caller = carol
		}
		mustApply(t, ix, call{Func: "PostMessage", Caller: caller, Data: postID(strconv.Itoa(i))})
	}
	mustApply(t, ix, call{Func: "HidePost", Caller: bob, Args: []string{carol, "4", "4", "spam", ""}, Data: "\n\n"})
	n, posts := ix.homePosts(alice, 1, 3, false)
	if n != 5 || len(posts) != 2 || posts[0].PostID != 2 || posts[1].PostID != 3 {
		t.Errorf("homePosts(alice, 1, 3) = %d, %+v, want 5 and posts 2, 3", n, posts)
	}
}

func TestCountOnlyHomePostsDoesNotAllocate(t *testing.T) {
	ix := newIndex(testRealm)
	ix.editorial = carol
	for i := 1; i <= 2000; i++ {
		caller := alice
		if i%2 == 0 {
			caller = carol
		}
		mustApply(t, ix, call{Func: "PostMessage", Caller: caller, Data: postID(strconv.Itoa(i))})
	}
	if allocs := testing.AllocsPerRun(10, func() { ix.homePosts(alice, 0, 0, false) }); allocs != 0 {
		t.Errorf("homePosts(alice, 0, 0) allocates %v times, want 0", allocs)
	}
}
