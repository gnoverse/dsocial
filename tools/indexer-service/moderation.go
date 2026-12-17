package main

import (
	"fmt"
	"strconv"
)

// applyModeration applies a moderation call of the realm. It reports whether the call is one; the
// caller holds the lock.
func (ix *index) applyModeration(c call) (handled bool, err error) {
	switch c.Func {
	case "Block":
		// Block(addr): the caller blocks addr, and the realm ends the follows between them, both
		// ways, even when addr was already blocked.
		if len(c.Args) < 1 {
			return true, fmt.Errorf("%s: missing addr", c.Func)
		}
		who := c.Args[0]
		blocked, ok := ix.blocks[c.Caller]
		if !ok {
			blocked = make(map[string]bool)
			ix.blocks[c.Caller] = blocked
		}
		blocked[who] = true
		if userPosts, ok := ix.userPosts[who]; ok {
			delete(userPosts.followers, c.Caller)
		}
		if userPosts, ok := ix.userPosts[c.Caller]; ok {
			delete(userPosts.followers, who)
		}
		return true, nil

	case "Unblock":
		// Unblock(addr) lifts the block; the follows are not restored.
		if len(c.Args) < 1 {
			return true, fmt.Errorf("%s: missing addr", c.Func)
		}
		delete(ix.blocks[c.Caller], c.Args[0])
		return true, nil

	case "HidePost", "UnhidePost":
		// HidePost(userPostsAddr, threadid, postid, reason, note), UnhidePost(userPostsAddr, threadid, postid, note)
		if len(c.Args) < 3 {
			return true, fmt.Errorf("%s: expected at least 3 arguments, got %d", c.Func, len(c.Args))
		}
		threadID, err := strconv.ParseUint(c.Args[1], 10, 64)
		if err != nil {
			return true, fmt.Errorf("%s: threadid: %w", c.Func, err)
		}
		postID, err := strconv.ParseUint(c.Args[2], 10, 64)
		if err != nil {
			return true, fmt.Errorf("%s: postid: %w", c.Func, err)
		}
		key := contentKey{c.Args[0], threadID, postID}
		if c.Func == "HidePost" {
			ix.hiddenContent[key] = true
		} else {
			delete(ix.hiddenContent, key)
		}
		return true, nil

	case "HideAccount", "UnhideAccount":
		// HideAccount(addr, reason, note), UnhideAccount(addr, note)
		if len(c.Args) < 1 {
			return true, fmt.Errorf("%s: missing addr", c.Func)
		}
		if c.Func == "HideAccount" {
			ix.hiddenAccounts[c.Args[0]] = true
		} else {
			delete(ix.hiddenAccounts, c.Args[0])
		}
		return true, nil

	case "Ban":
		// Ban(addr, seconds, reason, note): a permanent ban (-1) hides the account.
		if len(c.Args) < 2 {
			return true, fmt.Errorf("%s: expected at least 2 arguments, got %d", c.Func, len(c.Args))
		}
		seconds, err := strconv.ParseInt(c.Args[1], 10, 64)
		if err != nil {
			return true, fmt.Errorf("%s: seconds: %w", c.Func, err)
		}
		if seconds == -1 {
			ix.hiddenAccounts[c.Args[0]] = true
		}
		return true, nil

	case "Unban":
		// Unban never unhides: UnhideAccount does.
		return true, nil
	}
	return false, nil
}

// contentKey is the realm's moderation id of a post ("<userPostsAddr>/<threadID>/<postID>", a
// thread's postID being its threadID), as a map key which a lookup builds without allocating.
type contentKey struct {
	userPostsAddr    string
	threadID, postID uint64
}

// visible reports whether the home post p is neither hidden nor from a hidden account. The caller
// holds the lock.
func (ix *index) visible(p UserAndPostID) bool {
	return !ix.hiddenAccounts[p.UserPostAddr] && !ix.hiddenContent[contentKey{p.UserPostAddr, p.PostID, p.PostID}]
}

// isBlocked reports whether blocker blocks who. The caller holds the lock.
func (ix *index) isBlocked(blocker, who string) bool {
	return ix.blocks[blocker][who]
}

// report is a new report, see api_gen.StreamReportResponse.
type report struct {
	ReporterAddr string
	Kind         string // "post" or "account"
	UserPostAddr string // the reported post's user posts, or the reported account
	ThreadID     string // empty for an account
	PostID       string // empty for an account
	Reason       string
	Comment      string
	Pos          txPosition // the report's transaction
}

// parseReport returns the report of a ReportPost(userPostsAddr, threadid, postid, reason, comment)
// or ReportAccount(addr, reason, comment) call.
func parseReport(c call) (*report, error) {
	if c.Func == "ReportPost" {
		if len(c.Args) < 5 {
			return nil, fmt.Errorf("%s: expected 5 arguments, got %d", c.Func, len(c.Args))
		}
		return &report{ReporterAddr: c.Caller, Kind: "post", UserPostAddr: c.Args[0], ThreadID: c.Args[1], PostID: c.Args[2],
			Reason: c.Args[3], Comment: c.Args[4]}, nil
	}
	if len(c.Args) < 3 {
		return nil, fmt.Errorf("%s: expected 3 arguments, got %d", c.Func, len(c.Args))
	}
	return &report{ReporterAddr: c.Caller, Kind: "account", UserPostAddr: c.Args[0], Reason: c.Args[1], Comment: c.Args[2]}, nil
}
