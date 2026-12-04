package social

import (
	"time"

	"gno.land/p/nym-berty000/moderation/v0"
	"gno.land/r/sys/users"
)

// initialAdmin is the first admin and moderator: gnodev's test1.
const initialAdmin = address("g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5")

// mod holds the realm's moderation state and authorities. It is set in init
// and must stay unexported: whoever holds it holds every authority of the
// realm. No exported function returns it or a closure over it.
var mod *moderation.Moderation

// AcceptTerms records that the caller accepts the current terms of use. hash is
// the lowercase hex SHA-256 of the terms text the caller read.
func AcceptTerms(cur realm, hash string) {
	if err := mod.AcceptTerms(0, cur, hash); err != nil {
		panic(err.Error())
	}
}

// Block makes the caller block addr: addr can no longer reply to the caller's
// threads or posts, gnod or repost them, or follow the caller. It also ends
// the follows between the caller and addr, in both directions.
// It works while the caller is banned.
func Block(cur realm, addr address) {
	caller := cur.Previous().Address()
	assertAccepted(caller)
	if err := mod.Block(0, cur, addr); err != nil {
		panic(err.Error())
	}
	if userPosts := getUserPosts(caller); userPosts != nil && userPosts.following.Has(addr.String()) {
		userPosts.unfollow(addr)
	}
	if userPosts := getUserPosts(addr); userPosts != nil && userPosts.following.Has(caller.String()) {
		userPosts.unfollow(caller)
	}
}

// Unblock lifts the caller's block on addr. It works while the caller is banned.
func Unblock(cur realm, addr address) {
	assertAccepted(cur.Previous().Address())
	if err := mod.Unblock(0, cur, addr); err != nil {
		panic(err.Error())
	}
}

// Mute adds word to the caller's muted words (trimmed and lowercased). The app
// hides the posts containing it. It works while the caller is banned.
func Mute(cur realm, word string) {
	assertAccepted(cur.Previous().Address())
	if err := mod.Mute(0, cur, word); err != nil {
		panic(err.Error())
	}
}

// Unmute removes word from the caller's muted words. It works while the caller
// is banned.
func Unmute(cur realm, word string) {
	assertAccepted(cur.Previous().Address())
	if err := mod.Unmute(0, cur, word); err != nil {
		panic(err.Error())
	}
}

// ReportPost reports a post of the user posts of userPostsAddr to the
// moderators, with the same threadid and postid as PostReply (postid == threadid
// for the thread itself). reason is one of illegal, violence, harassment, hate,
// sexual, privacy, spam, copyright or other; the comment is optional, required
// with other, and at most 500 bytes. It works while the caller is banned.
func ReportPost(cur realm, userPostsAddr address, threadid, postid PostID, reason, comment string) {
	assertAccepted(cur.Previous().Address())
	// The author comes from the realm's own data, never from the caller.
	post := findPost(userPostsAddr, threadid, postid)
	id := contentID(userPostsAddr, threadid, postid)
	if err := mod.ReportContent(0, cur, id, post.creator, reason, comment); err != nil {
		panic(err.Error())
	}
}

// ReportAccount reports the account addr to the moderators, with the reasons
// and comment of ReportPost. The account must have posts in this realm or a
// registered name. It works while the caller is banned.
func ReportAccount(cur realm, addr address, reason, comment string) {
	assertAccepted(cur.Previous().Address())
	if getUserPosts(addr) == nil && users.ResolveAddress(addr) == nil {
		panic("account does not exist")
	}
	if err := mod.ReportAccount(0, cur, addr, reason, comment); err != nil {
		panic(err.Error())
	}
}

// contentID is the moderation id of a post: "<userPostsAddr>/<threadID>/<postID>",
// where a thread's postID is its threadID.
func contentID(userPostsAddr address, threadID, postID PostID) string {
	return userPostsAddr.String() + "/" + threadID.String() + "/" + postID.String()
}

// findPost returns the post of the user posts of userPostsAddr, with the same
// threadid and postid as PostReply. It panics when there is none.
func findPost(userPostsAddr address, threadid, postid PostID) *Post {
	userPosts := getUserPosts(userPostsAddr)
	if userPosts == nil {
		panic("posts for userPostsAddr do not exist")
	}
	thread := userPosts.GetThread(threadid)
	if thread == nil {
		panic("threadid in user posts does not exist")
	}
	if postid == threadid {
		return thread
	}
	post := thread.GetReply(postid)
	if post == nil {
		panic("postid does not exist")
	}
	return post
}

// assertAccepted panics unless caller accepted the current terms of use.
func assertAccepted(caller address) {
	if !mod.HasAccepted(caller) {
		panic("terms of use not accepted")
	}
}

// assertCanWrite panics unless caller accepted the current terms of use and is
// not banned. Every write calls it first, except the acts a banned account
// keeps (blocks, mutes, reports), which call assertAccepted.
func assertCanWrite(caller address) {
	assertAccepted(caller)
	ban, banned := mod.ActiveBan(caller)
	if !banned {
		return
	}
	if ban.Permanent {
		panic("banned permanently")
	}
	panic("banned until " + ban.Until.UTC().Format(time.RFC3339))
}

// assertNotBlocked panics if author blocked caller.
func assertNotBlocked(author, caller address) {
	if mod.IsBlocked(author, caller) {
		panic("blocked by the author")
	}
}

// checkText panics if body contains a forbidden term.
func checkText(body string) {
	if err := mod.CheckText(body); err != nil {
		panic(err.Error())
	}
}
