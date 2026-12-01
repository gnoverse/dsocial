package main

import (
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
	n, posts := ix.homePosts(addr, 0, 100)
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

func mustApply(t *testing.T, ix *index, c call) *postReply {
	t.Helper()
	reply, err := ix.apply(c)
	if err != nil {
		t.Fatalf("apply(%+v): %v", c, err)
	}
	return reply
}

func TestHomePostsIncludeFollowedPostsAfterFollowing(t *testing.T) {
	ix := newIndex(testRealm)
	mustApply(t, ix, call{Func: "PostMessage", Caller: bob, Data: postID("1")})
	// Alice follows Bob when the global post counter is 1: Bob's past post is not in her feed.
	mustApply(t, ix, call{Func: "Follow", Caller: alice, Args: []string{bob}, Data: postID("1")})
	mustApply(t, ix, call{Func: "PostMessage", Caller: bob, Data: postID("2")})
	mustApply(t, ix, call{Func: "PostMessage", Caller: alice, Data: postID("3")})

	if got := homeIDs(t, ix, alice); !equalIDs(got, []uint64{2, 3}) {
		t.Errorf("alice's home posts = %v, want [2 3]", got)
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

	if got := homeIDs(t, ix, alice); !equalIDs(got, []uint64{2}) {
		t.Errorf("alice's home posts = %v, want [2]", got)
	}
}

func TestFollowAgainWhenAlreadyFollowingIsIgnored(t *testing.T) {
	ix := newIndex(testRealm)
	mustApply(t, ix, call{Func: "PostMessage", Caller: bob, Data: postID("1")})
	mustApply(t, ix, call{Func: "Follow", Caller: alice, Args: []string{bob}, Data: postID("1")})
	// The realm returns 0 when already following.
	mustApply(t, ix, call{Func: "Follow", Caller: alice, Args: []string{bob}, Data: postID("0")})
	mustApply(t, ix, call{Func: "PostMessage", Caller: bob, Data: postID("2")})

	if got := homeIDs(t, ix, alice); !equalIDs(got, []uint64{2}) {
		t.Errorf("alice's home posts = %v, want [2]", got)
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
	n, posts := ix.homePosts(bob, 1, 10)
	if n != 3 || len(posts) != 2 || posts[0].PostID != 2 || posts[1].PostID != 3 {
		t.Errorf("homePosts(bob, 1, 10) = %d, %+v", n, posts)
	}
	n, posts = ix.homePosts(carol, 0, 10)
	if n != 0 || len(posts) != 0 {
		t.Errorf("homePosts(carol) = %d, %+v, want nothing", n, posts)
	}
}

func TestReplyToThreadGoesToTheThreadAuthor(t *testing.T) {
	ix := newIndex(testRealm)
	mustApply(t, ix, call{Func: "PostMessage", Caller: bob, Data: postID("1")})
	reply := mustApply(t, ix, call{Func: "PostReply", Caller: alice, Args: []string{bob, "1", "1", "hi"}, Data: postID("2")})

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
	reply := mustApply(t, ix, call{Func: "PostReply", Caller: carol, Args: []string{bob, "1", "2", "hi alice"}, Data: postID("3")})

	if reply == nil || reply.RecipientAddr != alice {
		t.Errorf("reply = %+v, want recipient %s", reply, alice)
	}
}

func TestReplyToUnknownPostGoesToTheThreadOwner(t *testing.T) {
	ix := newIndex(testRealm)
	reply := mustApply(t, ix, call{Func: "PostReply", Caller: carol, Args: []string{bob, "1", "7", "hi"}, Data: postID("8")})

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
	if reply, err := ix.apply(call{Func: "AddReaction", Caller: alice, Args: []string{bob, "1", "1", "0"}, Data: "(true bool)"}); reply != nil || err != nil {
		t.Errorf("AddReaction: %+v, %v", reply, err)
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
			ix.homePosts(alice, 0, 1000)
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
