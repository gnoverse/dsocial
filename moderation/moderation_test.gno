package moderation

import (
	"errors"
	"testing"

	"gno.land/p/nt/testutils/v0"
	"gno.land/p/nt/uassert/v0"
)

var (
	tAdmin    = testutils.TestAddress("admin")
	tMod      = testutils.TestAddress("mod")
	tBoth     = testutils.TestAddress("both")
	tStranger = testutils.TestAddress("stranger")
)

// authorizeModerator runs the action exactly once: through the moderators
// authority, or, only when that one refuses without running it, through the
// admin authority. An error returned by the action is the action's own and
// must not be mistaken for a refusal.
func TestAuthorizeModerator(cur realm, t *testing.T) {
	m := New([]address{tAdmin, tBoth}, []address{tMod, tBoth}, "")
	errAction := errors.New("action failed")

	var (
		err   error
		calls int
	)
	ok := func() error { calls++; return nil }
	fail := func() error { calls++; return errAction }

	// A moderator is authorized by the moderators authority.
	calls = 0
	testing.SetRealm(testing.NewUserRealm(tMod))
	func(cur realm) { err = m.authorizeModerator(0, cur, "t", ok) }(cross(cur))
	uassert.NoError(t, err)
	uassert.Equal(t, 1, calls)

	// An admin who is not a moderator is authorized by the admin authority.
	calls = 0
	testing.SetRealm(testing.NewUserRealm(tAdmin))
	func(cur realm) { err = m.authorizeModerator(0, cur, "t", ok) }(cross(cur))
	uassert.NoError(t, err)
	uassert.Equal(t, 1, calls)

	// A stranger is refused and the action never runs.
	calls = 0
	testing.SetRealm(testing.NewUserRealm(tStranger))
	func(cur realm) { err = m.authorizeModerator(0, cur, "t", ok) }(cross(cur))
	uassert.ErrorContains(t, err, "unauthorized")
	uassert.Equal(t, 0, calls)

	// A moderator's failing action: its error propagates, not "unauthorized".
	calls = 0
	testing.SetRealm(testing.NewUserRealm(tMod))
	func(cur realm) { err = m.authorizeModerator(0, cur, "t", fail) }(cross(cur))
	uassert.ErrorIs(t, err, errAction)
	uassert.Equal(t, 1, calls)

	// Both moderator and admin, failing action: not retried through the admin.
	calls = 0
	testing.SetRealm(testing.NewUserRealm(tBoth))
	func(cur realm) { err = m.authorizeModerator(0, cur, "t", fail) }(cross(cur))
	uassert.ErrorIs(t, err, errAction)
	uassert.Equal(t, 1, calls)

	// An admin's failing action: its error propagates.
	calls = 0
	testing.SetRealm(testing.NewUserRealm(tAdmin))
	func(cur realm) { err = m.authorizeModerator(0, cur, "t", fail) }(cross(cur))
	uassert.ErrorIs(t, err, errAction)
	uassert.Equal(t, 1, calls)

	// A realm value that is not the live frame is refused, even a moderator's.
	calls = 0
	testing.SetRealm(testing.NewUserRealm(tMod))
	func(cur realm) { err = m.authorizeModerator(0, cur.Previous(), "t", ok) }(cross(cur))
	uassert.Error(t, err)
	uassert.Equal(t, 0, calls)
}

func TestNewRejectsInvalidAddress(cur realm, t *testing.T) {
	uassert.PanicsContains(t, cur, "invalid", func() {
		New([]address{address("not-an-address")}, nil, "")
	})
	uassert.PanicsContains(t, cur, "invalid", func() {
		New(nil, []address{address("")}, "")
	})
}

func TestAuthorityStrings(t *testing.T) {
	m := New([]address{tAdmin}, []address{tMod}, "")
	uassert.Equal(t, "member_authority["+tAdmin.String()+"]", m.AdminAuthority())
	uassert.Equal(t, "member_authority["+tMod.String()+"]", m.ModeratorAuthority())
}
