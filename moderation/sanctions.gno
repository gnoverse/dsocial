package moderation

import (
	"chain"
	"errors"
	"strconv"
	"time"
)

const (
	// MaxBanSeconds is the longest timed ban, in seconds: 100 years. A longer
	// one would overflow time.Duration; use Permanent instead.
	MaxBanSeconds int64 = 100 * 365 * 24 * 3600
	// MaxNoteLen is the longest moderator note, in bytes.
	MaxNoteLen = 500
)

// The kinds of Sanction.
const (
	KindBan           = "ban"
	KindUnban         = "unban"
	KindHide          = "hide"
	KindUnhide        = "unhide"
	KindHideAccount   = "hide_account"
	KindUnhideAccount = "unhide_account"
	KindDismiss       = "dismiss"
)

var (
	errBadDuration = errors.New("moderation: ban duration must be 1 to MaxBanSeconds seconds, or Permanent")
	errNoteTooLong = errors.New("moderation: note is longer than 500 bytes")
	errBadReason   = errors.New("moderation: invalid reason")
	errNotBanned   = errors.New("moderation: not banned")
)

// Sanction is one moderation act, as kept in an account's history. Target is
// the target key: "content:<id>" for content acts, "account:<addr>"
// otherwise (the keys of TargetReports.Target). Until
// is the end of a ban (exclusive), zero for any other act or a permanent ban.
type Sanction struct {
	Kind      string
	Reason    string
	Note      string
	Target    string
	Start     time.Time
	Until     time.Time
	Permanent bool
	By        address
}

// SanctionInfo is a Sanction as History returns it, with Start and Until as RFC3339
// UTC strings. Until is "" for any act but a timed ban.
type SanctionInfo struct {
	Kind      string
	Reason    string
	Note      string
	Target    string
	Start     string
	Until     string
	Permanent bool
	By        address
}

// info returns s as a SanctionInfo.
func (s Sanction) info() SanctionInfo {
	until := ""
	if !s.Permanent && !s.Until.IsZero() {
		until = rfc3339(s.Until)
	}
	return SanctionInfo{
		Kind:      s.Kind,
		Reason:    s.Reason,
		Note:      s.Note,
		Target:    s.Target,
		Start:     rfc3339(s.Start),
		Until:     until,
		Permanent: s.Permanent,
		By:        s.By,
	}
}

// Ban bans addr for seconds (1 to MaxBanSeconds), or for good with
// Permanent. A permanent ban also hides the account, if it is not hidden
// yet, as HideAccount does: the hide is recorded and emitted too. A new ban
// replaces the one in force. Moderators and admin only. reason must satisfy
// m.ValidReason; note is at most MaxNoteLen bytes.
//
// rlm is the calling realm's live cur; the principal is rlm.Previous().
func (m *Moderation) Ban(_ int, rlm realm, addr address, seconds int64, reason string, note string) error {
	return m.authorizeModerator(0, rlm, "ban", func() error {
		if !addr.IsValid() {
			return errInvalidAddress
		}
		if (seconds <= 0 && seconds != Permanent) || seconds > MaxBanSeconds {
			return errBadDuration
		}
		if !m.ValidReason(reason) {
			return errBadReason
		}
		if err := checkNote(note); err != nil {
			return err
		}
		now := time.Now()
		s := Sanction{
			Kind: KindBan, Reason: reason, Note: note, Target: TargetAccount + ":" + addr.String(),
			Start: now, By: rlm.Previous().Address(),
		}
		if seconds == Permanent {
			s.Permanent = true
		} else {
			s.Until = now.Add(time.Duration(seconds) * time.Second)
		}
		m.bans.Set(addr.String(), s)
		m.markHandled(TargetAccount + ":" + addr.String())
		m.record(addr, s)
		chain.Emit("Banned", "realm", rlm.PkgPath(), "addr", addr.String(),
			"seconds", strconv.FormatInt(seconds, 10), "reason", reason, "note", note, "by", s.By.String())
		if s.Permanent && !m.hiddenAccs.Has(addr.String()) {
			m.hideAccount(0, rlm, addr, reason, note)
		}
		return nil
	})
}

// Unban lifts the ban in force on addr; it fails when there is none. It does
// not unhide an account hidden by a permanent ban: see UnhideAccount.
func (m *Moderation) Unban(_ int, rlm realm, addr address, note string) error {
	return m.authorizeModerator(0, rlm, "unban", func() error {
		if err := checkNote(note); err != nil {
			return err
		}
		if !m.IsBanned(addr) {
			return errNotBanned
		}
		m.bans.Remove(addr.String())
		s := Sanction{Kind: KindUnban, Note: note, Target: TargetAccount + ":" + addr.String(),
			Start: time.Now(), By: rlm.Previous().Address()}
		m.record(addr, s)
		chain.Emit("Unbanned", "realm", rlm.PkgPath(), "addr", addr.String(),
			"note", note, "by", s.By.String())
		return nil
	})
}

// IsBanned reports whether addr is banned now: a permanent ban, or a ban
// whose Until is still in the future (Until is exclusive).
func (m *Moderation) IsBanned(addr address) bool {
	_, ok := m.ActiveBan(addr)
	return ok
}

// ActiveBan returns a copy of the ban in force on addr, if any.
func (m *Moderation) ActiveBan(addr address) (Sanction, bool) {
	s, ok := m.bans.Get(addr.String()).(Sanction)
	if !ok {
		return Sanction{}, false
	}
	if !s.Permanent && !time.Now().Before(s.Until) {
		return Sanction{}, false
	}
	return s, true
}

// History returns up to count of addr's sanctions, oldest first, starting at
// offset: the last n are at offset HistoryCount-n. Content hides are recorded
// on the content's author.
func (m *Moderation) History(addr address, offset, count int) []SanctionInfo {
	list, _ := m.history.Get(addr.String()).([]Sanction)
	start, end := window(len(list), offset, count)
	out := make([]SanctionInfo, end-start)
	for i, s := range list[start:end] {
		out[i] = s.info()
	}
	return out
}

// HistoryCount returns the number of addr's sanctions.
func (m *Moderation) HistoryCount(addr address) int {
	list, _ := m.history.Get(addr.String()).([]Sanction)
	return len(list)
}

// checkNote refuses a moderator note longer than MaxNoteLen bytes. Acts call
// it once the caller is authorized, before storing anything.
func checkNote(note string) error {
	if len(note) > MaxNoteLen {
		return errNoteTooLong
	}
	return nil
}

// record appends s to addr's history.
func (m *Moderation) record(addr address, s Sanction) {
	list, _ := m.history.Get(addr.String()).([]Sanction)
	m.history.Set(addr.String(), append(list, s))
}
