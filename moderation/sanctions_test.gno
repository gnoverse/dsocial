package moderation

import (
	"strings"
	"testing"
	"time"

	"gno.land/p/nt/testutils/v0"
	"gno.land/p/nt/uassert/v0"
)

func TestBanExpiry(cur realm, t *testing.T) {
	m := New([]address{tAdmin}, []address{tMod}, "", nil)
	var err error
	testing.SetRealm(testing.NewUserRealm(tMod))
	func(cur realm) { err = m.Ban(0, cur, tStranger, 60, ReasonSpam, "") }(cross(cur))
	uassert.NoError(t, err)
	ban, ok := m.ActiveBan(tStranger)
	uassert.True(t, ok)
	start := ban.Start

	testing.SkipHeights(11) // 55 s
	uassert.True(t, m.IsBanned(tStranger))
	testing.SkipHeights(1) // 60 s: Until is exclusive
	uassert.Equal(t, start.Add(60*time.Second).Unix(), time.Now().Unix())
	uassert.False(t, m.IsBanned(tStranger))
}

func TestBanValidation(cur realm, t *testing.T) {
	m := New([]address{tAdmin}, []address{tMod}, "", nil)
	var err error
	testing.SetRealm(testing.NewUserRealm(tMod))
	func(cur realm) { err = m.Ban(0, cur, tStranger, 0, ReasonSpam, "") }(cross(cur))
	uassert.ErrorContains(t, err, "duration")
	func(cur realm) { err = m.Ban(0, cur, tStranger, -2, ReasonSpam, "") }(cross(cur))
	uassert.ErrorContains(t, err, "duration")
	func(cur realm) { err = m.Ban(0, cur, tStranger, 5, "rude", "") }(cross(cur))
	uassert.ErrorContains(t, err, "reason")
	func(cur realm) { err = m.Unban(0, cur, tStranger, "") }(cross(cur))
	uassert.ErrorContains(t, err, "not banned")
	func(cur realm) { err = m.UnhideContent(0, cur, "x", "") }(cross(cur))
	uassert.ErrorContains(t, err, "not hidden")
	func(cur realm) { err = m.UnhideAccount(0, cur, tStranger, "") }(cross(cur))
	uassert.ErrorContains(t, err, "not hidden")
	uassert.Equal(t, 0, len(m.History(tStranger, 0, 100)))
}

func TestHistoryIsACopy(cur realm, t *testing.T) {
	m := New([]address{tAdmin}, []address{tMod}, "", nil)
	var err error
	testing.SetRealm(testing.NewUserRealm(tMod))
	func(cur realm) { err = m.Ban(0, cur, tStranger, 60, ReasonSpam, "") }(cross(cur))
	uassert.NoError(t, err)
	h := m.History(tStranger, 0, 100)
	h[0].Kind = "x"
	uassert.Equal(t, KindBan, m.History(tStranger, 0, 100)[0].Kind)
}

// History gives Start and Until in UTC, and Until only for a timed ban.
func TestHistoryTimes(cur realm, t *testing.T) {
	m := New([]address{tAdmin}, []address{tMod}, "", nil)
	var err error
	testing.SetRealm(testing.NewUserRealm(tMod))
	func(cur realm) { err = m.Ban(0, cur, tStranger, 60, ReasonSpam, "") }(cross(cur))
	uassert.NoError(t, err)
	ban, _ := m.ActiveBan(tStranger)
	func(cur realm) { err = m.Unban(0, cur, tStranger, "") }(cross(cur))
	uassert.NoError(t, err)
	func(cur realm) { err = m.Ban(0, cur, tStranger, Permanent, ReasonSpam, "") }(cross(cur))
	uassert.NoError(t, err)

	// The timed ban, the unban, the permanent ban and the hide it records.
	h := m.History(tStranger, 0, 100)
	uassert.Equal(t, 4, len(h))
	for _, s := range h {
		uassert.True(t, s.Start.Equal(ban.Start), s.Kind)
		uassert.True(t, s.Start.Location() == time.UTC, s.Kind)
	}
	uassert.True(t, h[0].Until.Equal(ban.Until))
	uassert.True(t, h[0].Until.Location() == time.UTC)
	for _, s := range h[1:] {
		uassert.True(t, s.Until.IsZero(), s.Kind)
	}
}

// After SetModeratorsContract, the old moderator is refused a real act and
// the contract realm is authorized.
func TestBanThroughModeratorsContract(cur realm, t *testing.T) {
	m := New([]address{tAdmin}, []address{tMod}, "", nil)
	const path = "gno.land/r/test/mods"
	var err error
	testing.SetRealm(testing.NewUserRealm(tAdmin))
	func(cur realm) { err = m.SetModeratorsContract(0, cur, path) }(cross(cur))
	uassert.NoError(t, err)

	testing.SetRealm(testing.NewUserRealm(tMod))
	func(cur realm) { err = m.Ban(0, cur, tStranger, 60, ReasonSpam, "") }(cross(cur))
	uassert.ErrorContains(t, err, "unauthorized")
	uassert.False(t, m.IsBanned(tStranger))

	testing.SetRealm(testing.NewCodeRealm(path))
	func(cur realm) { err = m.Ban(0, cur, tStranger, 60, ReasonSpam, "") }(cross(cur))
	uassert.NoError(t, err)
	uassert.True(t, m.IsBanned(tStranger))
}

// A timed ban longer than MaxBanSeconds is refused: time.Duration would
// overflow and put Until in the past. MaxBanSeconds itself is accepted.
func TestBanDurationBounds(cur realm, t *testing.T) {
	m := New([]address{tAdmin}, []address{tMod}, "", nil)
	var err error
	testing.SetRealm(testing.NewUserRealm(tMod))
	func(cur realm) { err = m.Ban(0, cur, tStranger, 10_000_000_000, ReasonSpam, "") }(cross(cur))
	uassert.ErrorContains(t, err, "duration")
	uassert.False(t, m.IsBanned(tStranger))
	uassert.Equal(t, 0, len(m.History(tStranger, 0, 100)))

	func(cur realm) { err = m.Ban(0, cur, tStranger, MaxBanSeconds+1, ReasonSpam, "") }(cross(cur))
	uassert.ErrorContains(t, err, "duration")

	func(cur realm) { err = m.Ban(0, cur, tStranger, MaxBanSeconds, ReasonSpam, "") }(cross(cur))
	uassert.NoError(t, err)
	ban, ok := m.ActiveBan(tStranger)
	uassert.True(t, ok)
	uassert.Equal(t, MaxBanSeconds, ban.Until.Unix()-ban.Start.Unix())
}

// A permanent ban that hides an account records the hide in its history, as
// HideAccount does; it records none when the account is already hidden.
func TestPermanentBanRecordsHide(cur realm, t *testing.T) {
	m := New([]address{tAdmin}, []address{tMod}, "", nil)
	var err error
	testing.SetRealm(testing.NewUserRealm(tMod))
	func(cur realm) { err = m.Ban(0, cur, tStranger, Permanent, ReasonIllegal, "csam") }(cross(cur))
	uassert.NoError(t, err)
	uassert.True(t, m.IsAccountHidden(tStranger))
	h := m.History(tStranger, 0, 100)
	uassert.Equal(t, 2, len(h))
	uassert.Equal(t, KindBan, h[0].Kind)
	uassert.Equal(t, KindHideAccount, h[1].Kind)
	uassert.Equal(t, ReasonIllegal, h[1].Reason)
	uassert.Equal(t, "csam", h[1].Note)
	uassert.Equal(t, TargetAccount+":"+tStranger.String(), h[1].Target)
	uassert.Equal(t, tMod, h[1].By)

	// Already hidden: the new permanent ban records the ban only.
	func(cur realm) { err = m.Ban(0, cur, tStranger, Permanent, ReasonSpam, "") }(cross(cur))
	uassert.NoError(t, err)
	h = m.History(tStranger, 0, 100)
	uassert.Equal(t, 3, len(h))
	uassert.Equal(t, KindBan, h[2].Kind)

	// A timed ban hides nothing.
	other := testutils.TestAddress("timed")
	func(cur realm) { err = m.Ban(0, cur, other, 60, ReasonSpam, "") }(cross(cur))
	uassert.NoError(t, err)
	uassert.False(t, m.IsAccountHidden(other))
	uassert.Equal(t, 1, len(m.History(other, 0, 100)))
}

// Every moderator act refuses a note longer than MaxNoteLen, after
// authorizing the caller, and accepts one of exactly MaxNoteLen bytes.
func TestNoteBounds(cur realm, t *testing.T) {
	m := New([]address{tAdmin}, []address{tMod}, "", nil)
	ok := strings.Repeat("n", MaxNoteLen)
	long := ok + "n"
	reporter := testutils.TestAddress("reporter")
	acts := []struct {
		name string
		act  func(cur realm, note string) error
	}{
		{"ban", func(cur realm, note string) error { return m.Ban(0, cur, tStranger, 60, ReasonSpam, note) }},
		{"unban", func(cur realm, note string) error { return m.Unban(0, cur, tStranger, note) }},
		{"hide content", func(cur realm, note string) error {
			return m.HideContent(0, cur, "c1", tStranger, ReasonSpam, note)
		}},
		{"unhide content", func(cur realm, note string) error { return m.UnhideContent(0, cur, "c1", note) }},
		{"hide account", func(cur realm, note string) error {
			return m.HideAccount(0, cur, tStranger, ReasonSpam, note)
		}},
		{"unhide account", func(cur realm, note string) error { return m.UnhideAccount(0, cur, tStranger, note) }},
		{"dismiss", func(cur realm, note string) error {
			return m.Dismiss(0, cur, "content:c2", ReasonSpam, note)
		}},
	}
	var err error
	testing.SetRealm(testing.NewUserRealm(reporter))
	func(cur realm) { err = m.ReportContent(0, cur, "c2", tStranger, ReasonSpam, "") }(cross(cur))
	uassert.NoError(t, err)

	for _, a := range acts {
		testing.SetRealm(testing.NewUserRealm(tStranger))
		func(cur realm) { err = a.act(cur, long) }(cross(cur))
		uassert.ErrorContains(t, err, "unauthorized", a.name)

		testing.SetRealm(testing.NewUserRealm(tMod))
		func(cur realm) { err = a.act(cur, long) }(cross(cur))
		uassert.ErrorContains(t, err, "note", a.name)
		func(cur realm) { err = a.act(cur, ok) }(cross(cur))
		uassert.NoError(t, err, a.name)
	}
	for _, s := range m.History(tStranger, 0, 100) {
		uassert.Equal(t, ok, s.Note)
	}
	uassert.Equal(t, 7, len(m.History(tStranger, 0, 100)))
}

// Control characters in a moderator note are kept as given.
func TestNoteControlChars(cur realm, t *testing.T) {
	m := New([]address{tAdmin}, []address{tMod}, "", nil)
	const note = "n\x00\x01\v\x7f"
	var err error
	testing.SetRealm(testing.NewUserRealm(tMod))
	func(cur realm) { err = m.Ban(0, cur, tStranger, 60, ReasonSpam, note) }(cross(cur))
	uassert.NoError(t, err)
	h := m.History(tStranger, 0, 100)
	uassert.Equal(t, 1, len(h))
	uassert.Equal(t, note, h[0].Note)
}
