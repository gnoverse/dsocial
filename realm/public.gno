package social

import (
	"strings"

	"gno.land/p/nt/bptree/v0"
	"gno.land/p/nt/ufmt/v0"
	"gno.land/r/sys/users"
)

type UserAndPostID struct {
	UserPostAddr address
	PostID       PostID
}

// Post a message to the caller's main user posts.
// The caller must have accepted the current terms of use (AcceptTerms) and not be banned, and
// the body must not contain a forbidden term (when the list is set).
// Return the "thread ID" of the new post.
// (This is similar to boards.CreateThread, but no message title)
func PostMessage(cur realm, body string) PostID {
	if !cur.IsCurrent() {
		panic("spoofed realm")
	}
	caller := cur.Previous().Address()
	assertCanWrite(caller)
	checkText(body)
	userPosts := getOrCreateUserPosts(caller, usernameOf(caller))
	thread := userPosts.addThread(body)
	return thread.id
}

// Post a reply to the user posts of userPostsAddr where threadid is the ID returned by
// the original call to PostMessage. If postid == threadid then create another top-level
// post for the threadid, otherwise post a reply to the postid "sub reply".
// The caller must have accepted the current terms of use (AcceptTerms) and not be banned, must
// not be blocked by the author of the thread, nor by the author of the postid "sub reply", and
// the body must not contain a forbidden term (when the list is set).
// Return the new post ID.
// (This is similar to boards.CreateReply.)
func PostReply(cur realm, userPostsAddr address, threadid, postid PostID, body string) PostID {
	if !cur.IsCurrent() {
		panic("spoofed realm")
	}
	caller := cur.Previous().Address()
	assertCanWrite(caller)
	checkText(body)
	userPosts := getUserPosts(userPostsAddr)
	if userPosts == nil {
		panic("posts for userPostsAddr do not exist")
	}
	thread := userPosts.GetThread(threadid)
	if thread == nil {
		panic("threadid in user posts does not exist")
	}
	assertNotBlocked(thread.creator, caller)
	if postid == threadid {
		reply := thread.addReply(caller, body)
		return reply.id
	} else {
		post := thread.GetReply(postid)
		if post == nil {
			panic("postid does not exist")
		}
		assertNotBlocked(post.creator, caller)
		reply := post.addReply(caller, body)
		return reply.id
	}
}

// Repost the message from the user posts of userPostsAddr where threadid is the ID returned by
// the original call to PostMessage. This must be a top-level thread (not a reply).
// The caller must have accepted the current terms of use (AcceptTerms) and not be banned, must
// not be blocked by the author of the thread, and the comment must not contain a forbidden term
// (when the list is set).
// Return the new post ID.
// (This is similar to boards.CreateRepost.)
func RepostThread(cur realm, userPostsAddr address, threadid PostID, comment string) PostID {
	if !cur.IsCurrent() {
		panic("spoofed realm")
	}
	caller := cur.Previous().Address()
	assertCanWrite(caller)
	checkText(comment)
	if userPostsAddr == caller {
		panic("Cannot repost a user's own message")
	}

	userPosts := getUserPosts(userPostsAddr)
	if userPosts == nil {
		panic("posts for userPostsAddr do not exist")
	}
	thread := userPosts.GetThread(threadid)
	if thread == nil {
		panic("threadid in user posts does not exist")
	}
	assertNotBlocked(thread.creator, caller)

	dstUserPosts := getOrCreateUserPosts(caller, usernameOf(caller))
	repost := thread.addRepostTo(caller, comment, dstUserPosts)
	return repost.id
}

// For each address/PostID in addrAndIDs, get the thread post. The Post ID must be
// for a a top-level thread (not a reply; to get reply posts, use GetThreadPosts).
// If the Post ID is not found, or the post is hidden by moderation (the post or its creator's
// account), set the result for that Post ID to {}.
// The response is a JSON string.
func GetJsonTopPostsByID(addrAndIDs []UserAndPostID) string {
	json := "[ "
	for _, addrAndID := range addrAndIDs {
		if len(json) > 2 {
			json += ",\n  "
		}

		userPosts := getUserPosts(addrAndID.UserPostAddr)
		if userPosts == nil {
			json += "{}"
			continue
		}

		post := userPosts.GetThread(PostID(addrAndID.PostID))
		if post == nil || post.isHidden() {
			json += "{}"
			continue
		}

		postJson, err := post.MarshalJSON()
		if err != nil {
			panic("can't get post JSON")
		}
		json += string(postJson)
	}
	json += "]"

	return json
}

// Get posts in a thread for a user. A thread is the sequence of posts without replies.
// While each post has an an arbitrary id, it also has an index within the thread starting from 0.
// Limit the response to posts from startIndex up to (not including) endIndex within the thread.
// If you just want the total count, set startIndex and endIndex to 0 and see the response "n_threads".
// If threadID is 0 then return the user's top-level posts. (Like render args "user".)
// If threadID is X and replyID is 0, then return the posts (without replies) in that thread. (Like render args "user/2".)
// If threadID is X and replyID is Y, then return the posts in the thread starting with replyID. (Like render args "user/2/5".)
// The response includes reposts by this user (only if threadID is 0), but not messages of other
// users that are being followed. (See GetJsonHomePosts.) The response is a JSON string.
// A post hidden by moderation (the post or its creator's account) keeps its place as a stub
// {"id","thread_id","parent_id","user_posts_addr","hidden":true}, without body, creator, counts
// or dates. Its replies are not hidden with it.
func GetThreadPosts(userPostsAddr address, threadID int, replyID int, startIndex int, endIndex int) string {
	userPosts := getUserPosts(userPostsAddr)
	if userPosts == nil {
		panic("posts for userPostsAddr do not exist")
	}

	if threadID == 0 {
		return getPosts(userPosts.threads, startIndex, endIndex, true)
	}

	thread := userPosts.GetThread(PostID(threadID))
	if thread == nil {
		panic(ufmt.Sprintf("thread does not exist with id %d", threadID))
	}

	if replyID == 0 {
		return getPosts(thread.replies, startIndex, endIndex, true)
	} else {
		reply := thread.GetReply(PostID(replyID))
		if reply == nil {
			panic(ufmt.Sprintf("reply does not exist with id %d in thread with id %d", replyID, threadID))
		}

		return getPosts(reply.replies, startIndex, endIndex, true)
	}
}

// Get posts (threads, replies and reposts from all users) with the hashtag, which is
// case-insensitive and without the '#'. (Like render args "_tag/hashtag".)
// The posts are oldest first. Limit the response to posts from startIndex up to (not including)
// endIndex. If you just want the total count, set startIndex and endIndex to 0 and see the
// response "n_threads". If there are no posts with the hashtag, then "n_threads" is 0.
// The response is a JSON string in the same format as GetThreadPosts. A post may be a reply, so
// to open it or act on it, use its "user_posts_addr" and "thread_id" (see Post.MarshalJSON).
// Only a top-level thread (where "parent_id" is 0) can be reposted.
// A post hidden by moderation (the post or its creator's account) is left out, so a page may
// have fewer posts than asked; "n_threads" still counts it.
func GetHashtagPosts(hashtag string, startIndex int, endIndex int) string {
	postsI := gPostsByHashtag.Get(strings.ToLower(hashtag))
	if postsI == nil {
		return getPosts(bptree.BPTree{}, startIndex, endIndex, false)
	}

	return getPosts(*postsI.(*bptree.BPTree), startIndex, endIndex, false)
}

// Update the home posts by scanning all posts from all followed users and adding the
// followed posts since the last call to RefreshHomePosts (or since started following the user).
// Return the new count of home posts. The result is something like "(12 int)".
func RefreshHomePosts(_ realm, userPostsAddr address) int {
	userPosts := getUserPosts(userPostsAddr)
	if userPosts == nil {
		panic("posts for userPostsAddr do not exist")
	}
	userPosts.refreshHomePosts()

	return userPosts.homePosts.Size()
}

// Get the number of posts which GetJsonHomePosts will return.
// The result is something like "(12 int)".
// This returns the current count of the home posts (without need to pay gas). To include the
// latest followed posts, call RefreshHomePosts.
func GetHomePostsCount(userPostsAddr address) int {
	return getHomePosts(userPostsAddr).Size()
}

// Get home posts for a user, which are the user's top-level posts plus all posts of all
// users being followed.
// The response is a map of postID -> *Post. The bptree.BPTree sorts by the post ID which is
// unique for every post and increases in time.
// This must not be exported. Another realm holding this pointer could mutate the tree (and
// the posts in it) with this realm's authority.
func getHomePosts(userPostsAddr address) *bptree.BPTree {
	userPosts := getUserPosts(userPostsAddr)
	if userPosts == nil {
		panic("posts for userPostsAddr do not exist")
	}
	return &userPosts.homePosts
}

// Get home posts for a user, which are the user's top-level posts plus all
// posts of all users being followed.
// Limit the response to posts from startIndex up to (not including) endIndex within the home posts.
// If you just want the total count, use GetHomePostsCount.
// The response is a JSON string.
// This returns the current state of the home posts (without need to pay gas). To include the
// latest posts, call RefreshHomePosts.
// A post hidden by moderation (the post or its creator's account) is left out, so a page may
// have fewer posts than asked; "n_posts" still counts it.
func GetJsonHomePosts(userPostsAddr address, startIndex int, endIndex int) string {
	allPosts := getHomePosts(userPostsAddr)
	postsJson := ""
	for i := startIndex; i < endIndex && i < allPosts.Size(); i++ {
		_, postI := allPosts.GetByIndex(i)
		post := postI.(*Post)
		if post.isHidden() || mod.IsBlocked(userPostsAddr, post.creator) {
			continue
		}
		if postsJson != "" {
			postsJson += ",\n  "
		}

		postJson, err := post.MarshalJSON()
		if err != nil {
			panic("can't get post JSON")
		}
		postsJson += ufmt.Sprintf("{\"index\": %d, \"post\": %s}", int(i), string(postJson))
	}

	return ufmt.Sprintf("{\"n_posts\": %d, \"posts\": [\n  %s]}", allPosts.Size(), postsJson)
}

// Update the caller to follow the user with followedAddr. See UserPosts.follow.
func Follow(cur realm, followedAddr address) PostID {
	if !cur.IsCurrent() {
		panic("spoofed realm")
	}
	caller := cur.Previous().Address()
	assertCanWrite(caller)
	if followedAddr == caller {
		panic("you can't follow yourself")
	}
	assertNotBlocked(followedAddr, caller)

	// A user can follow someone before doing any posts, so create the UserPosts if needed.
	userPosts := getOrCreateUserPosts(caller, usernameOf(caller))
	return userPosts.follow(followedAddr)
}

// Update the caller to unfollow the user with followedAddr. See UserPosts.unfollow.
func Unfollow(cur realm, followedAddr address) {
	if !cur.IsCurrent() {
		panic("spoofed realm")
	}
	caller := cur.Previous().Address()
	assertCanWrite(caller)
	userPosts := getUserPosts(caller)
	if userPosts == nil {
		// We don't expect this, but just do nothing.
		return
	}

	userPosts.unfollow(followedAddr)
}

// Add the reaction by the caller to the post of userPostsAddr, where threadid is the ID
// returned by the original call to PostMessage. If postid == threadid then add the reaction
// to a top-level post for the threadid, otherwise add the reaction to the postid "sub reply".
// (This function's arguments are similar to PostReply.)
// The caller must have accepted the current terms of use (AcceptTerms) and not be banned, and
// must not be blocked by the author of the post.
// Return a boolean indicating whether the userAddr was added. See Post.addReaction.
func AddReaction(cur realm, userPostsAddr address, threadid, postid PostID, reaction Reaction) bool {
	if !cur.IsCurrent() {
		panic("spoofed realm")
	}
	caller := cur.Previous().Address()
	assertCanWrite(caller)
	userPosts := getUserPosts(userPostsAddr)
	if userPosts == nil {
		panic("posts for userPostsAddr do not exist")
	}
	thread := userPosts.GetThread(threadid)
	if thread == nil {
		panic("threadid in user posts does not exist")
	}
	if postid == threadid {
		assertNotBlocked(thread.creator, caller)
		return thread.addReaction(caller, reaction)
	} else {
		post := thread.GetReply(postid)
		if post == nil {
			panic("postid does not exist")
		}
		assertNotBlocked(post.creator, caller)
		return post.addReaction(caller, reaction)
	}
}

// Remove the reaction by the caller to the post of userPostsAddr, where threadid is the ID
// returned by the original call to PostMessage. If postid == threadid then remove the reaction
// from a top-level post for the threadid, otherwise remove the reaction from the postid "sub reply".
// (This function's arguments are similar to PostReply.)
// The caller must have accepted the current terms of use (AcceptTerms) and not be banned.
// Return a boolean indicating whether the userAddr was removed. See Post.removeReaction.
func RemoveReaction(cur realm, userPostsAddr address, threadid, postid PostID, reaction Reaction) bool {
	if !cur.IsCurrent() {
		panic("spoofed realm")
	}
	caller := cur.Previous().Address()
	assertCanWrite(caller)
	userPosts := getUserPosts(userPostsAddr)
	if userPosts == nil {
		panic("posts for userPostsAddr do not exist")
	}
	thread := userPosts.GetThread(threadid)
	if thread == nil {
		panic("threadid in user posts does not exist")
	}
	if postid == threadid {
		return thread.removeReaction(caller, reaction)
	} else {
		post := thread.GetReply(postid)
		if post == nil {
			panic("postid does not exist")
		}
		return post.removeReaction(caller, reaction)
	}
}

// Call users.ResolveAddress and return the result as JSON, or "" if not found or the account
// is hidden by moderation.
// (This is a temporary utility until gno.land supports returning structured data directly.)
func GetJsonUserByAddress(addr address) string {
	user := users.ResolveAddress(addr)
	if user == nil || mod.IsAccountHidden(user.Addr()) {
		return ""
	}

	return marshalJsonUser(user)
}

// Call users.ResolveName and return the result as JSON, or "" if not found or the account is
// hidden by moderation.
// (This is a temporary utility until gno.land supports returning structured data directly.)
func GetJsonUserByName(name string) string {
	user, _ := users.ResolveName(name)
	if user == nil || mod.IsAccountHidden(user.Addr()) {
		return ""
	}

	return marshalJsonUser(user)
}

// Get the UserPosts info for the user with the given address, including
// url, n_threads, n_followers and n_following. If the user address is not
// found, return "". The name of this function has "Info" because it just returns
// the number of items, not the items themselves. To get the items, see
// GetJsonFollowers, etc.
// The response is a JSON string.
func GetJsonUserPostsInfo(addr address) string {
	userPosts := getUserPosts(addr)
	if userPosts == nil {
		return ""
	}

	json, err := userPosts.MarshalJSON()
	if err != nil {
		panic("can't get UserPosts JSON")
	}

	return string(json)
}

// RefreshName updates the name under which the realm lists the caller (search, and the URL of its page and threads)
// to the one the caller has in r/sys/users now, or its address if it has none. The realm takes an account's name when
// it first posts or follows: an account which did so before registering a name, or which changed it since, stays
// listed under the old one until it refreshes. A session key refreshes its master account, the caller the realm sees.
// It panics for an account the realm doesn't know. The old URLs, by address, still work.
func RefreshName(cur realm) {
	if !cur.IsCurrent() {
		panic("spoofed realm")
	}
	addr := cur.Previous().Address()
	userPosts := getUserPosts(addr)
	if userPosts == nil {
		panic("no posts or follows for the caller")
	}
	name := usernameOf(addr)
	if name == "" {
		name = addr.String()
	}
	prefix := gRealmPath + ":"
	if userPosts.url == prefix+name {
		return
	}
	// Drop the old name, unless it already lists another account (who took the name since).
	oldName := strings.TrimPrefix(userPosts.url, prefix)
	if listed := gUserAddressByName.Get(oldName); listed != nil && listed.(address) == addr {
		gUserAddressByName.Remove(oldName)
	}
	gUserAddressByName.Set(name, addr)
	userPosts.url = prefix + name
}

// Get the UserPosts for the user with the given address, and return
// the list of followers. If the user address is not found, return "".
// Limit the response to entries from startIndex up to (not including) endIndex.
// An account hidden by moderation is left out, so a page may have fewer entries than asked;
// "n_followers" still counts it.
// The response is a JSON string.
func GetJsonFollowers(addr address, startIndex int, endIndex int) string {
	userPosts := getUserPosts(addr)
	if userPosts == nil {
		return ""
	}

	json := ufmt.Sprintf("{\"n_followers\": %d, \"followers\": [\n  ", userPosts.followers.Size())
	first := true
	for i := startIndex; i < endIndex && i < userPosts.followers.Size(); i++ {
		addr, _ := userPosts.followers.GetByIndex(i)
		if mod.IsAccountHidden(address(addr)) {
			continue
		}

		if !first {
			json += ",\n  "
		}
		first = false
		json += ufmt.Sprintf(`{"address": %s}`, jsonQuote(addr))
	}
	json += "]}"

	return json
}

// Get the UserPosts for the user with the given address, and return
// the list of other users that this user is following.
// If the user address is not found, return "".
// Limit the response to entries from startIndex up to (not including) endIndex.
// An account hidden by moderation is left out, so a page may have fewer entries than asked;
// "n_following" still counts it.
// The response is a JSON string.
func GetJsonFollowing(addr address, startIndex int, endIndex int) string {
	userPosts := getUserPosts(addr)
	if userPosts == nil {
		return ""
	}

	json := ufmt.Sprintf("{\"n_following\": %d, \"following\": [\n  ", userPosts.following.Size())
	first := true
	for i := startIndex; i < endIndex && i < userPosts.following.Size(); i++ {
		addr, infoI := userPosts.following.GetByIndex(i)
		if mod.IsAccountHidden(address(addr)) {
			continue
		}

		if !first {
			json += ",\n  "
		}
		first = false
		startedAt, err := infoI.(*FollowingInfo).startedFollowingAt.MarshalJSON()
		if err != nil {
			panic("can't get startedFollowingAt JSON")
		}
		json += ufmt.Sprintf(`{"address": %s, "started_following_at": %s}`,
			jsonQuote(addr), string(startedAt))
	}
	json += "]}"

	return json
}

// Get a list of user names starting from the given prefix. Limit the
// number of results to maxResults. The accounts hidden by moderation are left
// out, so there may be fewer results.
func ListUsersByPrefix(prefix string, maxResults int) []string {
	names := []string{}
	for _, name := range listByteStringKeysByPrefix(&gUserAddressByName, prefix, maxResults) {
		if !isNameHidden(name) {
			names = append(names, name)
		}
	}
	return names
}

// Get a list of user names starting from the given prefix. Limit the
// number of results to maxResults. The accounts hidden by moderation are left
// out, so there may be fewer results.
// The response is a JSON string.
func ListJsonUsersByPrefix(prefix string, maxResults int) string {
	names := ListUsersByPrefix(prefix, maxResults)

	json := "["
	for i, name := range names {
		if i > 0 {
			json += ", "
		}
		json += jsonQuote(name)
	}
	json += "]"
	return json
}
