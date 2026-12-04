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
}

type UserAndPostID struct {
	UserPostAddr string
	PostID       uint64
}

type UserPosts struct {
	homePosts []UserAndPostID   // This user's threads posts plus posts of users being followed.
	followers map[string]uint64 // follower's address -> the post counter when they started following
}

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

// index holds the home posts of every user, built from the realm calls. It is safe for concurrent
// use: the subscription writes it while the gRPC handlers read it.
type index struct {
	// The end of a PostID result, e.g. " gno.land/r/nym-berty000/social.PostID)".
	postIDSuffix string

	mu        sync.RWMutex
	userPosts map[string]*UserPosts // user's address -> *UserPosts
	authors   map[uint64]string     // post ID (a global counter in the realm) -> author's address
}

// newIndex returns an empty index of the calls to the realm at the path realm.
func newIndex(realm string) *index {
	return &index{
		postIDSuffix: " " + realm + ".PostID)",
		userPosts:    make(map[string]*UserPosts),
		authors:      make(map[uint64]string),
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

// apply updates the index with the call. For a PostReply, it returns the reply.
func (ix *index) apply(c call) (*postReply, error) {
	ix.mu.Lock()
	defer ix.mu.Unlock()

	switch c.Func {
	case "PostMessage", "RepostThread":
		postID, err := ix.parsePostID(c.Data)
		if err != nil {
			return nil, err
		}
		ix.authors[postID] = c.Caller

		post := UserAndPostID{UserPostAddr: c.Caller, PostID: postID}
		userPosts := ix.getOrCreateUserPosts(c.Caller)
		userPosts.homePosts = append(userPosts.homePosts, post)
		for followerAddr, startedPostsCtr := range userPosts.followers {
			if postID > startedPostsCtr {
				follower := ix.getOrCreateUserPosts(followerAddr)
				follower.homePosts = append(follower.homePosts, post)
			}
		}
		return nil, nil

	case "Follow":
		if len(c.Args) < 1 {
			return nil, errors.New("Follow: missing followedAddr")
		}
		startedPostsCtr, err := ix.parsePostID(c.Data)
		if err != nil {
			return nil, err
		}
		if startedPostsCtr == 0 {
			// Already following, or nobody to follow. See UserPosts.follow in the realm.
			return nil, nil
		}
		ix.getOrCreateUserPosts(c.Args[0]).followers[c.Caller] = startedPostsCtr
		return nil, nil

	case "Unfollow":
		if len(c.Args) < 1 {
			return nil, errors.New("Unfollow: missing followedAddr")
		}
		if followed, ok := ix.userPosts[c.Args[0]]; ok {
			delete(followed.followers, c.Caller)
		}
		return nil, nil

	case "PostReply":
		// PostReply(userPostsAddr, threadid, postid, body)
		if len(c.Args) < 4 {
			return nil, fmt.Errorf("PostReply: expected 4 arguments, got %d", len(c.Args))
		}
		newPostID, err := ix.parsePostID(c.Data)
		if err != nil {
			return nil, err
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

		return &postReply{
			UserReplyAddr: c.Caller,
			UserPostAddr:  c.Args[0],
			ThreadID:      c.Args[1],
			PostID:        c.Args[2],
			Message:       c.Args[3],
			NewPostID:     strconv.FormatUint(newPostID, 10),
			RecipientAddr: recipient,
		}, nil
	}

	return nil, nil
}

// homePosts returns the number of home posts of userAddr and a copy of those in [start, end).
func (ix *index) homePosts(userAddr string, start, end uint64) (int, []UserAndPostID) {
	ix.mu.RLock()
	defer ix.mu.RUnlock()

	userPosts, ok := ix.userPosts[userAddr]
	if !ok {
		return 0, nil
	}
	n := uint64(len(userPosts.homePosts))
	if end > n {
		end = n
	}
	if start >= end {
		return int(n), nil
	}
	return int(n), append([]UserAndPostID(nil), userPosts.homePosts[start:end]...)
}

// parsePostID parses the result of a realm function which returns a PostID.
func (ix *index) parsePostID(response string) (uint64, error) {
	response = strings.TrimSpace(response)
	if !strings.HasPrefix(response, "(") || !strings.HasSuffix(response, ix.postIDSuffix) {
		return 0, errors.New("expected a PostID: " + response)
	}
	return strconv.ParseUint(response[1:len(response)-len(ix.postIDSuffix)], 10, 64)
}
