package moderation

import (
	"chain"
	"errors"
	"time"
)

var (
	errEmptyID     = errors.New("moderation: empty content id")
	errNotHidden   = errors.New("moderation: not hidden")
	errAlreadyHide = errors.New("moderation: already hidden")
)

// HideContent hides the content id, written by author; moderators and admin
// only. The act is recorded in author's history. Content ids are opaque. note
// is at most MaxNoteLen bytes, in this act and every other moderator act.
func (m *Moderation) HideContent(_ int, rlm realm, id string, author address, reason string, note string) error {
	return m.authorizeModerator(0, rlm, "hide_content", func() error {
		if id == "" {
			return errEmptyID
		}
		if !author.IsValid() {
			return errInvalidAddress
		}
		if !m.ValidReason(reason) {
			return errBadReason
		}
		if err := checkNote(note); err != nil {
			return err
		}
		if m.hidden.Has(id) {
			return errAlreadyHide
		}
		m.hidden.Set(id, author.String())
		m.markHandled(TargetContent + ":" + id)
		s := Sanction{Kind: KindHide, Reason: reason, Note: note, Target: TargetContent + ":" + id,
			Start: time.Now(), By: rlm.Previous().Address()}
		m.record(author, s)
		chain.Emit("ContentHidden", "realm", rlm.PkgPath(), "id", id, "author", author.String(),
			"reason", reason, "note", note, "by", s.By.String())
		return nil
	})
}

// UnhideContent makes the hidden content id visible again; it fails when it
// is not hidden. The act is recorded in the author's history.
func (m *Moderation) UnhideContent(_ int, rlm realm, id string, note string) error {
	return m.authorizeModerator(0, rlm, "unhide_content", func() error {
		if err := checkNote(note); err != nil {
			return err
		}
		author, ok := m.hidden.Get(id).(string)
		if !ok {
			return errNotHidden
		}
		m.hidden.Remove(id)
		s := Sanction{Kind: KindUnhide, Note: note, Target: TargetContent + ":" + id,
			Start: time.Now(), By: rlm.Previous().Address()}
		m.record(address(author), s)
		chain.Emit("ContentUnhidden", "realm", rlm.PkgPath(), "id", id, "author", author,
			"note", note, "by", s.By.String())
		return nil
	})
}

// HideAccount hides the account addr; moderators and admin only. A permanent
// ban does it too.
func (m *Moderation) HideAccount(_ int, rlm realm, addr address, reason string, note string) error {
	return m.authorizeModerator(0, rlm, "hide_account", func() error {
		if !addr.IsValid() {
			return errInvalidAddress
		}
		if !m.ValidReason(reason) {
			return errBadReason
		}
		if err := checkNote(note); err != nil {
			return err
		}
		if m.hiddenAccs.Has(addr.String()) {
			return errAlreadyHide
		}
		m.hideAccount(0, rlm, addr, reason, note)
		return nil
	})
}

// hideAccount hides addr, handles its reports, records a hide_account
// sanction and emits AccountHidden. Its callers (HideAccount and a permanent
// Ban) have checked rlm, authorized the principal and validated the input.
func (m *Moderation) hideAccount(_ int, rlm realm, addr address, reason string, note string) {
	m.hiddenAccs.Set(addr.String(), true)
	m.markHandled(TargetAccount + ":" + addr.String())
	s := Sanction{Kind: KindHideAccount, Reason: reason, Note: note, Target: TargetAccount + ":" + addr.String(),
		Start: time.Now(), By: rlm.Previous().Address()}
	m.record(addr, s)
	chain.Emit("AccountHidden", "realm", rlm.PkgPath(), "addr", addr.String(),
		"reason", reason, "note", note, "by", s.By.String())
}

// UnhideAccount shows the hidden account addr again; it fails when it is not
// hidden.
func (m *Moderation) UnhideAccount(_ int, rlm realm, addr address, note string) error {
	return m.authorizeModerator(0, rlm, "unhide_account", func() error {
		if err := checkNote(note); err != nil {
			return err
		}
		if _, removed := m.hiddenAccs.Remove(addr.String()); !removed {
			return errNotHidden
		}
		s := Sanction{Kind: KindUnhideAccount, Note: note, Target: TargetAccount + ":" + addr.String(),
			Start: time.Now(), By: rlm.Previous().Address()}
		m.record(addr, s)
		chain.Emit("AccountUnhidden", "realm", rlm.PkgPath(), "addr", addr.String(),
			"note", note, "by", s.By.String())
		return nil
	})
}

// IsHidden reports whether the content id is hidden.
func (m *Moderation) IsHidden(id string) bool {
	return m.hidden.Has(id)
}

// IsAccountHidden reports whether the account addr is hidden.
func (m *Moderation) IsAccountHidden(addr address) bool {
	return m.hiddenAccs.Has(addr.String())
}
