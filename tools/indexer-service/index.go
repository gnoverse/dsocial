package main

import (
	"errors"
	"fmt"
	"strconv"
	"strings"
	"sync"
)

// call is a successful call to the social realm, as the tx-indexer reports it.
type call struct {
	Func   string
	Caller string
	Args   []string
	// The realm function's result, e.g. "(1 gno.land/r/nym-berty000/social.PostID)\n\n".
	Data string
	// The call's transaction.
	Pos txPosition
}

type UserAndPostID struct {
	UserPostAddr string
	PostID       uint64
}

type UserPosts struct {
	homePosts []UserAndPostID   // This user's threads posts plus posts of users being followed, sorted by post ID.
	threads   []UserAndPostID   // This user's own posts and reposts, in chain order.
	followers map[string]uint64 // follower's address -> the post counter when they started following
}

// followBackfill is how many of the followed account's latest posts a Follow brings into the follower's home posts.
const followBackfill = 5

// postReply is a new reply, see api_gen.StreamPostReplyResponse.
type postReply struct {
	UserReplyAddr string
	UserPostAddr  string
	ThreadID      string
	PostID        string
	Message       string
	NewPostID     string
	RecipientAddr string
}

// effect is what a call gives the streams: at most one of its fields is set.
type effect struct {
	reply  *postReply
	report *report
}

// index holds the home posts of every user, built from the realm calls. It is safe for concurrent
// use: the subscription writes it while the gRPC handlers read it.
type index struct {
	// The end of a PostID result, e.g. " gno.land/r/nym-berty000/social.PostID)".
	postIDSuffix string
	// The editorial account whose posts and reposts every home feed shows, as if the reader followed it. "" for none.
	editorial string

	mu        sync.RWMutex
	userPosts map[string]*UserPosts      // user's address -> *UserPosts
	authors   map[uint64]string          // post ID (a global counter in the realm) -> author's address
	blocks    map[string]map[string]bool // blocker's address -> the addresses they block
	// Content keys (see contentKey) and accounts hidden by the moderators.
	hiddenContent  map[contentKey]bool
	hiddenAccounts map[string]bool
	reports        []*report // every report, in chain order
}

// newIndex returns an empty index of the calls to the realm at the path realm.
func newIndex(realm string) *index {
	return &index{
		postIDSuffix:   " " + realm + ".PostID)",
		userPosts:      make(map[string]*UserPosts),
		authors:        make(map[uint64]string),
		blocks:         make(map[string]map[string]bool),
		hiddenContent:  make(map[contentKey]bool),
		hiddenAccounts: make(map[string]bool),
	}
}

func (ix *index) getOrCreateUserPosts(userAddr string) *UserPosts {
	userPosts, ok := ix.userPosts[userAddr]
	if !ok {
		userPosts = &UserPosts{followers: make(map[string]uint64)}
		ix.userPosts[userAddr] = userPosts
	}
	return userPosts
}

// apply updates the index with the call. It returns the reply of a PostReply, the report of a
// ReportPost or ReportAccount.
func (ix *index) apply(c call) (effect, error) {
	ix.mu.Lock()
	defer ix.mu.Unlock()

	switch c.Func {
	case "PostMessage", "RepostThread":
		postID, err := ix.parsePostID(c.Data)
		if err != nil {
			return effect{}, err
		}
		ix.authors[postID] = c.Caller

		post := UserAndPostID{UserPostAddr: c.Caller, PostID: postID}
		userPosts := ix.getOrCreateUserPosts(c.Caller)
		userPosts.homePosts = append(userPosts.homePosts, post)
		userPosts.threads = append(userPosts.threads, post)
		for followerAddr, startedPostsCtr := range userPosts.followers {
			if postID > startedPostsCtr {
				follower := ix.getOrCreateUserPosts(followerAddr)
				follower.homePosts = append(follower.homePosts, post)
			}
		}
		return effect{}, nil

	case "Follow":
		if len(c.Args) < 1 {
			return effect{}, errors.New("Follow: missing followedAddr")
		}
		startedPostsCtr, err := ix.parsePostID(c.Data)
		if err != nil {
			return effect{}, err
		}
		if startedPostsCtr == 0 {
			// Already following, or nobody to follow. See UserPosts.follow in the realm.
			return effect{}, nil
		}
		followed := ix.getOrCreateUserPosts(c.Args[0])
		followed.followers[c.Caller] = startedPostsCtr
		// The followed account's latest posts come too, at their place in time. Unlike the realm's own home posts,
		// which only take the posts made after the Follow.
		latest := followed.threads[max(0, len(followed.threads)-followBackfill):]
		follower := ix.getOrCreateUserPosts(c.Caller)
		follower.homePosts = mergeByID(follower.homePosts, latest)
		return effect{}, nil

	case "Unfollow":
		if len(c.Args) < 1 {
			return effect{}, errors.New("Unfollow: missing followedAddr")
		}
		if followed, ok := ix.userPosts[c.Args[0]]; ok {
			delete(followed.followers, c.Caller)
		}
		return effect{}, nil

	case "PostReply":
		// PostReply(userPostsAddr, threadid, postid, body)
		if len(c.Args) < 4 {
			return effect{}, fmt.Errorf("PostReply: expected 4 arguments, got %d", len(c.Args))
		}
		newPostID, err := ix.parsePostID(c.Data)
		if err != nil {
			return effect{}, err
		}
		ix.authors[newPostID] = c.Caller

		// Notify the author of the post which is replied to. If it is unknown (e.g. indexed before
		// we kept the authors), fall back to the owner of the thread.
		recipient := c.Args[0]
		if repliedID, err := strconv.ParseUint(c.Args[2], 10, 64); err == nil {
			if author, ok := ix.authors[repliedID]; ok {
				recipient = author
			}
		}
		// The realm refuses a reply to a post whose author blocks the caller: guard the
		// notification anyway. A hidden account's reply is not shown: don't notify it either.
		if ix.isBlocked(recipient, c.Caller) || ix.hiddenAccounts[c.Caller] {
			return effect{}, nil
		}

		return effect{reply: &postReply{
			UserReplyAddr: c.Caller,
			UserPostAddr:  c.Args[0],
			ThreadID:      c.Args[1],
			PostID:        c.Args[2],
			Message:       c.Args[3],
			NewPostID:     strconv.FormatUint(newPostID, 10),
			RecipientAddr: recipient,
		}}, nil

	case "ReportPost", "ReportAccount":
		r, err := parseReport(c)
		if err != nil {
			return effect{}, err
		}
		r.Pos = c.Pos
		ix.reports = append(ix.reports, r)
		return effect{report: r}, nil

	default:
		_, err := ix.applyModeration(c)
		return effect{}, err
	}
}

// homePosts returns the number of visible home posts of userAddr and a copy of those in [start,
// end). The editorial account's posts are mixed in by post ID, unless excludeEditorial (they still show if userAddr
// follows it); an account the indexer never saw, as the guest (""), gets them alone. Hidden posts, the posts of hidden
// accounts and of accounts userAddr blocks are left out.
func (ix *index) homePosts(userAddr string, start, end uint64, excludeEditorial bool) (int, []UserAndPostID) {
	ix.mu.RLock()
	defer ix.mu.RUnlock()

	var own, editorial []UserAndPostID
	if userPosts, ok := ix.userPosts[userAddr]; ok {
		own = userPosts.homePosts
	}
	if !excludeEditorial && ix.editorial != "" {
		if ed, ok := ix.userPosts[ix.editorial]; ok {
			editorial = ed.threads
		}
	}

	// Walk both lists merged by post ID (each post once), counting the visible posts and copying those in range. A
	// count-only call (start == end) allocates nothing: the app makes one each time the feed shows.
	var out []UserAndPostID
	n := uint64(0)
	i, j := 0, 0
	walked, last := false, uint64(0)
	for i < len(own) || j < len(editorial) {
		var p UserAndPostID
		if j >= len(editorial) || (i < len(own) && own[i].PostID <= editorial[j].PostID) {
			p = own[i]
			i++
		} else {
			p = editorial[j]
			j++
		}
		if walked && p.PostID == last {
			continue // in both lists: the user follows the editorial account, or is it
		}
		walked, last = true, p.PostID
		// As the realm's own feed, leave out the posts of an account the user blocks.
		if !ix.visible(p) || ix.isBlocked(userAddr, p.UserPostAddr) {
			continue
		}
		if n >= start && n < end {
			out = append(out, p)
		}
		n++
	}
	return int(n), out
}

// mergeByID merges a and b, both sorted by post ID, into a new slice sorted by post ID which holds each post ID once.
// Post IDs are global in the realm, so a post ID names one post.
func mergeByID(a, b []UserAndPostID) []UserAndPostID {
	out := make([]UserAndPostID, 0, len(a)+len(b))
	i, j := 0, 0
	for i < len(a) || j < len(b) {
		var next UserAndPostID
		switch {
		case j >= len(b) || (i < len(a) && a[i].PostID <= b[j].PostID):
			next = a[i]
			i++
		default:
			next = b[j]
			j++
		}
		if len(out) > 0 && out[len(out)-1].PostID == next.PostID {
			continue
		}
		out = append(out, next)
	}
	return out
}

// parsePostID parses the result of a realm function which returns a PostID.
func (ix *index) parsePostID(response string) (uint64, error) {
	response = strings.TrimSpace(response)
	if !strings.HasPrefix(response, "(") || !strings.HasSuffix(response, ix.postIDSuffix) {
		return 0, errors.New("expected a PostID: " + response)
	}
	return strconv.ParseUint(response[1:len(response)-len(ix.postIDSuffix)], 10, 64)
}

// reportsAfter returns a copy of the reports after the position p, in chain order.
func (ix *index) reportsAfter(p txPosition) []*report {
	ix.mu.RLock()
	defer ix.mu.RUnlock()

	var out []*report
	for _, r := range ix.reports {
		if r.Pos.after(p) {
			out = append(out, r)
		}
	}
	return out
}
