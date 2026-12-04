package moderation

import (
	"chain"
	"errors"
	"strconv"
	"time"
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
	errBadDuration = errors.New("moderation: ban duration must be positive seconds or Permanent")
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

// Ban bans addr for seconds (> 0), or for good with Permanent; a permanent
// ban also hides the account. A new ban replaces the one in force. Moderators
// and admin only. reason must satisfy ValidReason.
//
// rlm is the calling realm's live cur; the principal is rlm.Previous().
func (m *Moderation) Ban(_ int, rlm realm, addr address, seconds int64, reason string, note string) error {
	return m.authorizeModerator(0, rlm, "ban", func() error {
		if !addr.IsValid() {
			return errInvalidAddress
		}
		if seconds <= 0 && seconds != Permanent {
			return errBadDuration
		}
		if !ValidReason(reason) {
			return errBadReason
		}
		now := time.Now()
		s := Sanction{
			Kind: KindBan, Reason: reason, Note: note, Target: TargetAccount + ":" + addr.String(),
			Start: now, By: rlm.Previous().Address(),
		}
		if seconds == Permanent {
			s.Permanent = true
			m.hiddenAccs.Set(addr.String(), true)
		} else {
			s.Until = now.Add(time.Duration(seconds) * time.Second)
		}
		m.bans.Set(addr.String(), s)
		m.markHandled(TargetAccount + ":" + addr.String())
		m.record(addr, s)
		chain.Emit("Banned", "realm", rlm.PkgPath(), "addr", addr.String(),
			"seconds", strconv.FormatInt(seconds, 10), "reason", reason, "note", note, "by", s.By.String())
		return nil
	})
}

// Unban lifts the ban in force on addr; it fails when there is none. It does
// not unhide an account hidden by a permanent ban: see UnhideAccount.
func (m *Moderation) Unban(_ int, rlm realm, addr address, note string) error {
	return m.authorizeModerator(0, rlm, "unban", func() error {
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

// History returns a copy of addr's sanctions, oldest first. Content hides are
// recorded on the content's author.
func (m *Moderation) History(addr address) []Sanction {
	list, _ := m.history.Get(addr.String()).([]Sanction)
	out := make([]Sanction, len(list))
	copy(out, list)
	return out
}

// record appends s to addr's history.
func (m *Moderation) record(addr address, s Sanction) {
	list, _ := m.history.Get(addr.String()).([]Sanction)
	m.history.Set(addr.String(), append(list, s))
}
