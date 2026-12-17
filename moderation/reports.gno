package moderation

import (
	"chain"
	"errors"
	"strconv"
	"strings"
	"time"
)

// MaxCommentLen is the longest report comment, in bytes.
const MaxCommentLen = 500

// The kinds of TargetReports.
const (
	TargetContent = "content"
	TargetAccount = "account"
)

var (
	errAlreadyReported = errors.New("moderation: already reported")
	errReportSelf      = errors.New("moderation: cannot report yourself")
	errReportOwn       = errors.New("moderation: cannot report your own content")
	errCommentRequired = errors.New("moderation: a comment is required with reason other")
	errCommentTooLong  = errors.New("moderation: comment is longer than 500 bytes")
	errUnknownTarget   = errors.New("moderation: unknown report target")
	errNotPending      = errors.New("moderation: report target is not pending")
)

// Report is one account's report of a target.
type Report struct {
	Reporter address
	Reason   string
	Comment  string
	At       time.Time
}

// TargetReports describes one reported target. Target is its key:
// "content:<id>" or "account:<addr>". Kind is TargetContent or TargetAccount.
// For content, ContentID is the opaque id and Account its author; for an
// account, Account is the reported account. ReportCount is the number of its
// reports, which Reports reads page by page. Pending is true until a
// moderator handles the target; LastAt is the time of its newest report.
type TargetReports struct {
	Target      string
	Kind        string
	ContentID   string
	Account     address
	ReportCount int
	Pending     bool
	LastAt      time.Time
}

// reportedTarget is the stored state of a reported target: its description,
// and its reports, oldest first.
type reportedTarget struct {
	TargetReports
	reports []Report
}

// ReportContent reports the content id, written by author. Any account may
// report, once per content until a dismissal; one's own content cannot be
// reported. reason must satisfy m.ValidReason; the comment is optional, required
// with "other", and at most MaxCommentLen bytes. A report on a handled target
// makes it pending again.
//
// rlm is the calling realm's live cur; the reporter is rlm.Previous().
func (m *Moderation) ReportContent(_ int, rlm realm, id string, author address, reason string, comment string) error {
	if !rlm.IsCurrent() {
		return errNotCurrent
	}
	if id == "" {
		return errEmptyID
	}
	if !author.IsValid() {
		return errInvalidAddress
	}
	reporter := rlm.Previous().Address()
	if author == reporter {
		return errReportOwn
	}
	if err := m.checkReport(reason, comment); err != nil {
		return err
	}
	return m.report(0, rlm, TargetContent+":"+id, TargetReports{
		Kind: TargetContent, ContentID: id, Account: author,
	}, reporter, reason, comment)
}

// ReportAccount reports the account addr, with the rules of ReportContent.
// One cannot report oneself.
//
// rlm is the calling realm's live cur; the reporter is rlm.Previous().
func (m *Moderation) ReportAccount(_ int, rlm realm, addr address, reason string, comment string) error {
	if !rlm.IsCurrent() {
		return errNotCurrent
	}
	if !addr.IsValid() {
		return errInvalidAddress
	}
	reporter := rlm.Previous().Address()
	if addr == reporter {
		return errReportSelf
	}
	if err := m.checkReport(reason, comment); err != nil {
		return err
	}
	return m.report(0, rlm, TargetAccount+":"+addr.String(), TargetReports{
		Kind: TargetAccount, Account: addr,
	}, reporter, reason, comment)
}

func (m *Moderation) checkReport(reason, comment string) error {
	if !m.ValidReason(reason) {
		return errBadReason
	}
	if len(comment) > MaxCommentLen {
		return errCommentTooLong
	}
	if reason == ReasonOther && strings.TrimSpace(comment) == "" {
		return errCommentRequired
	}
	return nil
}

func (m *Moderation) report(_ int, rlm realm, key string, fresh TargetReports, reporter address, reason, comment string) error {
	if m.HasReported(reporter, key) {
		return errAlreadyReported
	}
	now := time.Now()
	tr, ok := m.reports.Get(key).(*reportedTarget)
	if !ok {
		fresh.Target = key
		tr = &reportedTarget{TargetReports: fresh}
		m.reports.Set(key, tr)
	}
	if tr.Pending {
		m.pending.Remove(pendingKey(tr))
	}
	tr.reports = append(tr.reports, Report{Reporter: reporter, Reason: reason, Comment: comment, At: now})
	tr.ReportCount = len(tr.reports)
	tr.LastAt = now
	tr.Pending = true
	m.pending.Set(pendingKey(tr), key)
	subTree(m.reportedBy, reporter.String()).Set(key, true)
	chain.Emit("Reported", "realm", rlm.PkgPath(), "reporter", reporter.String(),
		"target", key, "reason", reason)
	return nil
}

// Dismiss handles the pending target without sanction: it is no longer
// pending, it leaves the ReportedBy of each of its reporters (who may report it
// again), and a dismiss sanction is recorded on the account concerned (the
// author for content). The reports stay in the target's TargetReports.
// target is a key as in TargetReports.Target. Moderators and admin only.
// reason must satisfy m.ValidReason.
func (m *Moderation) Dismiss(_ int, rlm realm, target string, reason string, note string) error {
	return m.authorizeModerator(0, rlm, "dismiss", func() error {
		if !m.ValidReason(reason) {
			return errBadReason
		}
		if err := checkNote(note); err != nil {
			return err
		}
		tr, ok := m.reports.Get(target).(*reportedTarget)
		if !ok {
			return errUnknownTarget
		}
		if !tr.Pending {
			return errNotPending
		}
		m.markHandled(target)
		for _, r := range tr.reports {
			removeFrom(m.reportedBy, r.Reporter.String(), target)
		}
		s := Sanction{Kind: KindDismiss, Reason: reason, Note: note, Target: target,
			Start: time.Now(), By: rlm.Previous().Address()}
		m.record(tr.Account, s)
		chain.Emit("ReportsDismissed", "realm", rlm.PkgPath(), "target", target,
			"reason", reason, "note", note, "by", s.By.String())
		return nil
	})
}

// Pending returns up to count pending targets starting at offset, the most
// recently reported first. Their reports are read with Reports.
func (m *Moderation) Pending(offset, count int) []TargetReports {
	out := []TargetReports{}
	if offset < 0 || count <= 0 {
		return out
	}
	m.pending.IterateByOffset(offset, count, func(_ string, v any) bool {
		if tr, ok := m.reports.Get(v.(string)).(*reportedTarget); ok {
			out = append(out, tr.TargetReports)
		}
		return false
	})
	return out
}

// Reports returns a copy of up to count reports of the target key starting
// at offset, oldest first; none for an unknown target. The target's
// ReportCount is their number: the last n are at offset ReportCount-n.
func (m *Moderation) Reports(key string, offset, count int) []Report {
	tr, ok := m.reports.Get(key).(*reportedTarget)
	if !ok {
		return []Report{}
	}
	start, end := window(len(tr.reports), offset, count)
	out := make([]Report, end-start)
	copy(out, tr.reports[start:end])
	return out
}

// PendingCount returns the number of pending targets.
func (m *Moderation) PendingCount() int {
	return m.pending.Size()
}

// ReportedBy returns up to count keys of the targets addr has reported,
// sorted, starting at offset. A dismissal takes a target out of its
// reporters' lists.
func (m *Moderation) ReportedBy(addr address, offset, count int) []string {
	return pageKeys(m.reportedBy, addr.String(), offset, count)
}

// ReportedCount returns the number of targets addr has reported, as
// ReportedBy lists them.
func (m *Moderation) ReportedCount(addr address) int {
	return setSize(m.reportedBy, addr.String())
}

// HasReported reports whether addr has reported the target key.
func (m *Moderation) HasReported(addr address, target string) bool {
	return hasIn(m.reportedBy, addr.String(), target)
}

// markHandled makes the target key no longer pending, if it is.
func (m *Moderation) markHandled(key string) {
	tr, ok := m.reports.Get(key).(*reportedTarget)
	if !ok || !tr.Pending {
		return
	}
	m.pending.Remove(pendingKey(tr))
	tr.Pending = false
}

// pendingKey sorts newest first: the inverted, zero-padded timestamp, then
// the target key.
func pendingKey(tr *reportedTarget) string {
	inv := strconv.FormatInt(1<<62-tr.LastAt.UnixNano()/1000, 10)
	return strings.Repeat("0", 20-len(inv)) + inv + "|" + tr.Target
}
