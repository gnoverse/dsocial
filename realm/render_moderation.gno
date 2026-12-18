package social

import (
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"gno.land/p/nt/markdown/sanitize/v0"
)

const (
	// moderationPageSize is the number of reported targets on a page of the
	// moderator page.
	moderationPageSize = 20
	// moderationReportsShown is the number of reports shown per target, the
	// newest ones.
	moderationReportsShown = 5
	// moderationHistoryShown is the number of sanctions shown per author, the
	// newest ones.
	moderationHistoryShown = 10
	// moderationTextMax is the most bytes of a comment or note shown.
	moderationTextMax = 200
)

// recentBlocksCap is the capacity of the ring buffer of recent blocks and
// unblocks.
const recentBlocksCap = 20

// blockEntry is one entry of the recent blocks: By blocked Who at At, or
// unblocked when Unblock is set.
type blockEntry struct {
	By      address
	Who     address
	At      time.Time
	Unblock bool
}

// gRecentBlocks holds the last recentBlocksCap blocks and unblocks, oldest first.
var gRecentBlocks []blockEntry

// gRealmPkgPath is the realm's full package path (e.g. "gno.land/r/nym-berty000/social"),
// captured in init so the commands of the moderator page fit any deployment.
var gRealmPkgPath string

func recordBlock(by, who address, unblock bool) {
	gRecentBlocks = append(gRecentBlocks, blockEntry{By: by, Who: who, At: time.Now(), Unblock: unblock})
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
	b.WriteString(" -gas-fee 1000000ugnot -gas-wanted 50000000 -broadcast -chainid <CHAIN_ID> -remote <RPC> <KEY>")
	return b.String()
}

// renderModeration renders the moderator page: pending reports newest first,
// with commands to copy, then the recent blocks and unblocks. rawPath may have "?page=N".
// The page stays bounded whatever users write: each post shows its summary,
// each target its report count and last moderationReportsShown reports, each
// author its last moderationHistoryShown sanctions, and comments and notes
// are cut to moderationTextMax bytes.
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
	var b strings.Builder
	b.WriteString("# Moderation\n\nPending reports: " + strconv.Itoa(total) + "\n\n")
	b.WriteString("Replace `<CHAIN_ID>`, `<RPC>` and `<KEY>` in the commands.\n\n")

	for _, tr := range mod.Pending((page-1)*moderationPageSize, moderationPageSize) {
		b.WriteString("----------------------------------------\n\n")
		b.WriteString("### " + tr.Kind + " `" + tr.Target + "`\n\n")

		firstReason := "other"
		if first := mod.Reports(tr.Target, 0, 1); len(first) > 0 {
			firstReason = first[0].Reason
		}
		author := tr.Account
		if tr.Kind == "content" {
			parts := strings.Split(tr.ContentID, "/")
			if len(parts) == 3 {
				b.WriteString("Post: " + renderReportedPost(parts) + "\n\n")
				b.WriteString("```\n" + gnokeyCall("HidePost", parts[0], parts[1], parts[2], firstReason, "") + "\n```\n\n")
			}
		} else {
			b.WriteString("Account: " + renderAccountName(tr.Account) + "\n\n")
			b.WriteString("```\n" + gnokeyCall("HideAccount", tr.Account.String(), firstReason, "") + "\n```\n\n")
		}
		b.WriteString("```\n" + gnokeyCall("Ban", author.String(), "86400", firstReason, "") + "\n```\n\n")
		if tr.Kind == "content" {
			b.WriteString("A ban answers the account's reports; also run HidePost or DismissReports for this post.\n\n")
		}
		b.WriteString("```\n" + gnokeyCall("DismissReports", tr.Target, firstReason, "") + "\n```\n\n")

		b.WriteString("Reports (" + strconv.Itoa(tr.ReportCount) + ")")
		if tr.ReportCount > moderationReportsShown {
			b.WriteString(", the last " + strconv.Itoa(moderationReportsShown))
		}
		reports := mod.Reports(tr.Target, lastPage(tr.ReportCount, moderationReportsShown), moderationReportsShown)
		b.WriteString(":\n\n")
		for _, r := range reports {
			b.WriteString(" * " + oneLine(r.Reason) + " by " + r.Reporter.String())
			if r.Comment != "" {
				b.WriteString(": " + oneLine(truncateText(r.Comment, moderationTextMax)))
			}
			b.WriteString("\n")
		}

		historyCount := mod.HistoryCount(author)
		b.WriteString("\nAuthor " + author.String() + " sanction history")
		if historyCount > moderationHistoryShown {
			b.WriteString(" (" + strconv.Itoa(historyCount) + "), the last " + strconv.Itoa(moderationHistoryShown))
		}
		history := mod.History(author, lastPage(historyCount, moderationHistoryShown), moderationHistoryShown)
		b.WriteString(":\n\n")
		if len(history) == 0 {
			b.WriteString(" * none\n")
		}
		for _, s := range history {
			b.WriteString(" * " + oneLine(s.Kind) + " " + oneLine(s.Reason) + " " + s.Start.Format(time.RFC3339))
			if s.Note != "" {
				b.WriteString(": " + oneLine(truncateText(s.Note, moderationTextMax)))
			}
			b.WriteString("\n")
		}
		b.WriteString("\n")
	}
	if total > page*moderationPageSize {
		b.WriteString("[Next page](" + gRealmPath + ":_moderation?page=" + strconv.Itoa(page+1) + ")\n\n")
	}
	if page > 1 {
		b.WriteString("[Previous page](" + gRealmPath + ":_moderation?page=" + strconv.Itoa(page-1) + ")\n\n")
	}

	b.WriteString("## Recent blocks\n\n")
	if len(gRecentBlocks) == 0 {
		b.WriteString("None.\n")
	}
	for i := len(gRecentBlocks) - 1; i >= 0; i-- {
		bl := gRecentBlocks[i]
		verb := " blocked "
		if bl.Unblock {
			verb = " unblocked "
		}
		b.WriteString(" * " + bl.By.String() + verb + bl.Who.String() + " at " + bl.At.UTC().Format(time.RFC3339) + "\n")
	}
	return b.String()
}

// truncateText cuts s to at most limit bytes, without splitting a character,
// and appends "…" when it cut.
func truncateText(s string, limit int) string {
	if len(s) <= limit {
		return s
	}
	n := limit
	for n > 0 && !utf8.RuneStart(s[n]) {
		n--
	}
	return s[:n] + "…"
}

// renderReportedPost returns the escaped summary of the post whose id parts are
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
	if post.isHidden() {
		return hiddenPostNotice
	}
	return oneLine(post.GetSummary())
}

func renderAccountName(addr address) string {
	name := usernameOf(addr)
	if name == "" {
		return addr.String()
	}
	return "@" + oneLine(name) + " (" + addr.String() + ")"
}

// lastPage is the offset of the last n items of a list of total items.
func lastPage(total, n int) int {
	if total > n {
		return total - n
	}
	return 0
}
