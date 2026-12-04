package social

import (
	"strconv"
	"strings"
	"time"

	"gno.land/p/nt/markdown/sanitize/v0"
)

// moderationPageSize is the number of reported targets on a page of the
// moderator page.
const moderationPageSize = 20

// recentBlocksCap is the capacity of the ring buffer of recent blocks.
const recentBlocksCap = 20

// blockEntry is one entry of the recent blocks: By blocked Who at At.
type blockEntry struct {
	By  address
	Who address
	At  time.Time
}

// gRecentBlocks holds the last recentBlocksCap blocks, oldest first.
var gRecentBlocks []blockEntry

// gRealmPkgPath is the realm's full package path (e.g. "gno.land/r/berty/social"),
// captured in init so the commands of the moderator page fit any deployment.
var gRealmPkgPath string

func recordBlock(by, who address) {
	gRecentBlocks = append(gRecentBlocks, blockEntry{By: by, Who: who, At: time.Now()})
	if len(gRecentBlocks) > recentBlocksCap {
		gRecentBlocks = gRecentBlocks[len(gRecentBlocks)-recentBlocksCap:]
	}
}

// oneLine escapes user text for inline markdown, on a single line.
func oneLine(s string) string {
	s = strings.ReplaceAll(s, "\r", " ")
	s = strings.ReplaceAll(s, "\n", " ")
	return sanitize.InlineText(s)
}

// gnokeyCall builds a gnokey command calling fn of the realm. Every arg is
// controlled by the realm (ids, addresses, fixed reasons) and single-quoted.
func gnokeyCall(fn string, args ...string) string {
	var b strings.Builder
	b.WriteString("gnokey maketx call -pkgpath " + gRealmPkgPath + " -func " + fn)
	for _, a := range args {
		b.WriteString(" -args '" + strings.ReplaceAll(a, "'", "") + "'")
	}
	b.WriteString(" -gas-fee 1000000ugnot -gas-wanted 20000000 -broadcast -chainid <CHAIN_ID> -remote <RPC> <KEY>")
	return b.String()
}

// renderModeration renders the moderator page: pending reports newest first,
// with commands to copy, then the recent blocks. rawPath may have "?page=N".
func renderModeration(rawPath string) string {
	page := 1
	if _, query, ok := strings.Cut(rawPath, "?"); ok {
		for _, kv := range strings.Split(query, "&") {
			if v, found := strings.CutPrefix(kv, "page="); found {
				if n, err := strconv.Atoi(v); err == nil && n > 0 {
					page = n
				}
			}
		}
	}
	total := mod.PendingCount()
	str := "# Moderation\n\nPending reports: " + strconv.Itoa(total) + "\n\n"
	str += "Replace `<CHAIN_ID>`, `<RPC>` and `<KEY>` in the commands.\n\n"

	for _, tr := range mod.Pending((page-1)*moderationPageSize, moderationPageSize) {
		str += "----------------------------------------\n\n"
		str += "### " + tr.Kind + " `" + tr.Target + "`\n\n"

		firstReason := "other"
		if len(tr.Reports) > 0 {
			firstReason = tr.Reports[0].Reason
		}
		author := tr.Account
		if tr.Kind == "content" {
			parts := strings.Split(tr.ContentID, "/")
			if len(parts) == 3 {
				str += "Post: " + renderReportedPost(parts) + "\n\n"
				str += "```\n" + gnokeyCall("HidePost", parts[0], parts[1], parts[2], firstReason, "") + "\n```\n\n"
			}
		} else {
			str += "Account: " + renderAccountName(tr.Account) + "\n\n"
			str += "```\n" + gnokeyCall("HideAccount", tr.Account.String(), firstReason, "") + "\n```\n\n"
		}
		str += "```\n" + gnokeyCall("Ban", author.String(), "86400", firstReason, "") + "\n```\n\n"
		str += "```\n" + gnokeyCall("DismissReports", tr.Target, firstReason, "") + "\n```\n\n"

		str += "Reports (" + strconv.Itoa(len(tr.Reports)) + "):\n\n"
		for _, r := range tr.Reports {
			str += " * " + oneLine(r.Reason) + " by " + r.Reporter.String()
			if r.Comment != "" {
				str += ": " + oneLine(r.Comment)
			}
			str += "\n"
		}
		str += "\nAuthor " + author.String() + " sanction history:\n\n"
		history := mod.History(author)
		if len(history) == 0 {
			str += " * none\n"
		}
		for _, s := range history {
			str += " * " + oneLine(s.Kind) + " " + oneLine(s.Reason) + " " + rfc3339(s.Start)
			if s.Note != "" {
				str += ": " + oneLine(s.Note)
			}
			str += "\n"
		}
		str += "\n"
	}
	if total > page*moderationPageSize {
		str += "[Next page](" + gRealmPath + ":_moderation?page=" + strconv.Itoa(page+1) + ")\n\n"
	}
	if page > 1 {
		str += "[Previous page](" + gRealmPath + ":_moderation?page=" + strconv.Itoa(page-1) + ")\n\n"
	}

	str += "## Recent blocks\n\n"
	if len(gRecentBlocks) == 0 {
		str += "None.\n"
	}
	for i := len(gRecentBlocks) - 1; i >= 0; i-- {
		b := gRecentBlocks[i]
		str += " * " + b.By.String() + " blocked " + b.Who.String() + " at " + rfc3339(b.At) + "\n"
	}
	return str
}

// renderReportedPost returns the escaped text of the post whose id parts are
// userPostsAddr, threadID, postID, or "(post not found)".
func renderReportedPost(parts []string) string {
	tid, err1 := strconv.Atoi(parts[1])
	pid, err2 := strconv.Atoi(parts[2])
	userPosts := getUserPosts(address(parts[0]))
	if err1 != nil || err2 != nil || userPosts == nil {
		return "(post not found)"
	}
	thread := userPosts.GetThread(PostID(tid))
	if thread == nil {
		return "(post not found)"
	}
	post := thread
	if pid != tid {
		post = thread.GetReply(PostID(pid))
		if post == nil {
			return "(post not found)"
		}
	}
	return oneLine(post.body)
}

func renderAccountName(addr address) string {
	name := usernameOf(addr)
	if name == "" {
		return addr.String()
	}
	return "@" + oneLine(name) + " (" + addr.String() + ")"
}
