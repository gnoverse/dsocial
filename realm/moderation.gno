package social

import (
	"strconv"
	"strings"
	"time"

	"gno.land/p/nym-berty000/moderation/v0"
	"gno.land/r/sys/users"
)

// initialAdmin is Berty's account, the realm's first admin and moderator. The
// admin can hand over later (ProposeAdmins / ProposeAdminContract, then
// AcceptAdmin) and change the moderators (SetModerators). Local integration
// runs (make gno.integration, CI) replace it with gnodev's test1 for the run.
const initialAdmin = address("g1qynsu9dwj9lq0m5fkje7jh6qy3md80ztqnshhm")

// mod holds the realm's moderation state and authorities. It is set in init,
// with initialAdmin as the first admin and moderator,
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
	already := mod.IsBlocked(caller, addr)
	if err := mod.Block(0, cur, addr); err != nil {
		panic(err.Error())
	}
	// Blocking again must not flood the recent blocks.
	if !already {
		recordBlock(caller, addr, false)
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
	caller := cur.Previous().Address()
	assertAccepted(caller)
	if err := mod.Unblock(0, cur, addr); err != nil {
		panic(err.Error())
	}
	recordBlock(caller, addr, true)
}

// Mute adds word to the caller's muted words (trimmed and lowercased). The app
// covers the posts containing it. It works while the caller is banned.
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
	// A hidden post cannot be reported again: the moderator page would show it.
	if post.isHidden() {
		panic("post is hidden")
	}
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
	if mod.IsAccountHidden(addr) {
		panic("account is hidden")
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

// splitLines splits a newline-separated argument, trimming each line and
// skipping the empty ones.
func splitLines(s string) []string {
	var out []string
	for _, line := range strings.Split(s, "\n") {
		if line = strings.TrimSpace(line); line != "" {
			out = append(out, line)
		}
	}
	return out
}

func splitAddrs(s string) []address {
	var out []address
	for _, line := range splitLines(s) {
		out = append(out, address(line))
	}
	return out
}

func checkErr(err error) {
	if err != nil {
		panic(err.Error())
	}
}

// Moderator acts. The library authorizes cur.Previous(): moderators and admin.
// A note is at most 500 bytes.

// HidePost hides a post from the app. The author is taken from the realm's
// data. reason is one of the report reasons.
func HidePost(cur realm, userPostsAddr address, threadid, postid PostID, reason, note string) {
	post := findPost(userPostsAddr, threadid, postid)
	checkErr(mod.HideContent(0, cur, contentID(userPostsAddr, threadid, postid), post.creator, reason, note))
}

// UnhidePost shows a hidden post again.
func UnhidePost(cur realm, userPostsAddr address, threadid, postid PostID, note string) {
	findPost(userPostsAddr, threadid, postid)
	checkErr(mod.UnhideContent(0, cur, contentID(userPostsAddr, threadid, postid), note))
}

// HideAccount hides an account from the app.
func HideAccount(cur realm, addr address, reason, note string) {
	checkErr(mod.HideAccount(0, cur, addr, reason, note))
}

// UnhideAccount shows a hidden account again.
func UnhideAccount(cur realm, addr address, note string) {
	checkErr(mod.UnhideAccount(0, cur, addr, note))
}

// Ban bans addr for seconds (1 to 3153600000, 100 years), or for good with
// -1. A permanent ban also hides the account. Unbanning, or replacing the
// permanent ban with a timed one, leaves the account hidden: UnhideAccount is
// explicit.
func Ban(cur realm, addr address, seconds int64, reason, note string) {
	checkErr(mod.Ban(0, cur, addr, seconds, reason, note))
}

// Unban lifts the ban in force on addr. If the ban was permanent, the account
// stays hidden until UnhideAccount.
func Unban(cur realm, addr address, note string) {
	checkErr(mod.Unban(0, cur, addr, note))
}

// DismissReports handles the pending target without sanction. target is
// "content:<id>" or "account:<addr>".
func DismissReports(cur realm, target, reason, note string) {
	checkErr(mod.Dismiss(0, cur, target, reason, note))
}

// Admin acts.

// SetTerms publishes new terms of use, at most 20000 bytes: every account
// must accept them again.
func SetTerms(cur realm, text string) {
	checkErr(mod.SetTerms(0, cur, text))
}

// SetForbiddenTerms replaces the forbidden terms, one per line, 200 at most.
// An empty list turns the filter off.
func SetForbiddenTerms(cur realm, newlineSeparated string) {
	checkErr(mod.SetForbiddenTerms(0, cur, splitLines(newlineSeparated)))
}

// ProposeAdmins proposes new admins, one address per line. They take over once
// AcceptAdmin is called by one of them.
func ProposeAdmins(cur realm, newlineSeparatedAddrs string) {
	checkErr(mod.ProposeAdmins(0, cur, splitAddrs(newlineSeparatedAddrs)))
}

// ProposeAdminContract proposes a realm path as the admin authority.
func ProposeAdminContract(cur realm, path string) {
	checkErr(mod.ProposeAdminContract(0, cur, path))
}

// CancelAdminProposal drops the pending admin proposal.
func CancelAdminProposal(cur realm) {
	checkErr(mod.CancelAdminProposal(0, cur))
}

// AcceptAdmin completes the admin handover, called by the proposed authority.
func AcceptAdmin(cur realm) {
	checkErr(mod.AcceptAdmin(0, cur))
}

// SetModerators replaces the moderators, one address per line.
func SetModerators(cur realm, newlineSeparatedAddrs string) {
	checkErr(mod.SetModerators(0, cur, splitAddrs(newlineSeparatedAddrs)))
}

// SetModeratorsContract makes a realm path the moderator authority.
func SetModeratorsContract(cur realm, path string) {
	checkErr(mod.SetModeratorsContract(0, cur, path))
}

// Reads.

// GetTermsText returns the current terms of use.
func GetTermsText() string {
	text, _ := mod.Terms()
	return text
}

// GetTermsHash returns the lowercase hex SHA-256 of the current terms.
func GetTermsHash() string {
	_, hash := mod.Terms()
	return hash
}

// HasAcceptedTerms reports whether addr accepted the current terms.
func HasAcceptedTerms(addr address) bool {
	return mod.HasAccepted(addr)
}

func jsonStrings(list []string) string {
	var b strings.Builder
	b.WriteString("[")
	for i, s := range list {
		if i > 0 {
			b.WriteString(",")
		}
		b.WriteString(jsonQuote(s))
	}
	b.WriteString("]")
	return b.String()
}

func rfc3339(t time.Time) string {
	return t.UTC().Format(time.RFC3339)
}

// GetModerationState returns what the app needs to know about addr.
// The returned object is safe, having no pointers to existing data.
func GetModerationState(addr address) moderation.ModerationState {
	return mod.GetModerationState(addr)
}

// GetJsonModerationState returns what the app needs to know about addr:
// {"accepted","terms_enabled","banned","ban_permanent","ban_until" (RFC3339 UTC,
// "" when not banned or permanent),"ban_reason","blocks","muted","reported",
// "account_hidden"}.
func GetJsonModerationState(addr address) string {
	s := GetModerationState(addr)

	// The app filters with the whole lists: they are read in one page.
	var blocks []string
	for _, b := range s.Blocks {
		blocks = append(blocks, b.String())
	}
	return `{"accepted":` + strconv.FormatBool(s.Accepted) +
		`,"terms_enabled":` + strconv.FormatBool(s.TermsEnabled) +
		`,"banned":` + strconv.FormatBool(s.Banned) +
		`,"ban_permanent":` + strconv.FormatBool(s.BanPermanent) +
		`,"ban_until":` + jsonQuote(s.BanUntil) +
		`,"ban_reason":` + jsonQuote(s.BanReason) +
		`,"blocks":` + jsonStrings(blocks) +
		`,"muted":` + jsonStrings(s.Muted) +
		`,"reported":` + jsonStrings(s.Reported) +
		`,"account_hidden":` + strconv.FormatBool(s.AccountHidden) + `}`
}

// GetSanctions returns addr's sanction history, oldest first.
// The returned list is safe, having no pointers to existing data.
func GetSanctions(addr address) []moderation.SanctionInfo {
	return mod.History(addr, 0, mod.HistoryCount(addr))
}

// GetJsonSanctions returns addr's sanction history, oldest first.
func GetJsonSanctions(addr address) string {
	var b strings.Builder
	b.WriteString("[")
	for i, s := range GetSanctions(addr) {
		if i > 0 {
			b.WriteString(",")
		}
		b.WriteString(`{"kind":` + jsonQuote(s.Kind) +
			`,"reason":` + jsonQuote(s.Reason) +
			`,"note":` + jsonQuote(s.Note) +
			`,"target":` + jsonQuote(s.Target) +
			`,"start":` + jsonQuote(s.Start) +
			`,"until":` + jsonQuote(s.Until) +
			`,"permanent":` + strconv.FormatBool(s.Permanent) +
			`,"by":` + jsonQuote(s.By.String()) + `}`)
	}
	b.WriteString("]")
	return b.String()
}
