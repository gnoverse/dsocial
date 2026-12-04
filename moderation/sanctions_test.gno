package moderation

import (
	"testing"
	"time"

	"gno.land/p/nt/uassert/v0"
)

func TestBanExpiry(cur realm, t *testing.T) {
	m := New([]address{tAdmin}, []address{tMod}, "")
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
	m := New([]address{tAdmin}, []address{tMod}, "")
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
	uassert.Equal(t, 0, len(m.History(tStranger)))
}

func TestHistoryIsACopy(cur realm, t *testing.T) {
	m := New([]address{tAdmin}, []address{tMod}, "")
	var err error
	testing.SetRealm(testing.NewUserRealm(tMod))
	func(cur realm) { err = m.Ban(0, cur, tStranger, 60, ReasonSpam, "") }(cross(cur))
	uassert.NoError(t, err)
	h := m.History(tStranger)
	h[0].Kind = "x"
	uassert.Equal(t, KindBan, m.History(tStranger)[0].Kind)
}

// After SetModeratorsContract, the old moderator is refused a real act and
// the contract realm is authorized.
func TestBanThroughModeratorsContract(cur realm, t *testing.T) {
	m := New([]address{tAdmin}, []address{tMod}, "")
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
