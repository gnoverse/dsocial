package moderation

import (
	"strings"
	"testing"

	"gno.land/p/nt/uassert/v0"
)

func TestCheckText(cur realm, t *testing.T) {
	m := New([]address{tAdmin}, []address{tMod}, "")
	uassert.NoError(t, m.CheckText("anything slur"))

	var err error
	testing.SetRealm(testing.NewUserRealm(tAdmin))
	func(cur realm) { err = m.SetForbiddenTerms(0, cur, []string{" Slur "}) }(cross(cur))
	uassert.NoError(t, err)
	uassert.Equal(t, "slur", m.ForbiddenTerms()[0])

	tests := []struct {
		body string
		fail bool
	}{
		{"a slur here", true},
		{"SLUR!", true},
		{"slurp", false},
		{"preslur", false},
		{"", false},
	}
	for _, tc := range tests {
		if tc.fail {
			uassert.ErrorContains(t, m.CheckText(tc.body), "slur", tc.body)
		} else {
			uassert.NoError(t, m.CheckText(tc.body), tc.body)
		}
	}

	func(cur realm) { err = m.SetForbiddenTerms(0, cur, nil) }(cross(cur))
	uassert.NoError(t, err)
	uassert.NoError(t, m.CheckText("a slur here"))
}

func TestForbiddenTermsAreACopy(cur realm, t *testing.T) {
	m := New([]address{tAdmin}, nil, "")
	var err error
	testing.SetRealm(testing.NewUserRealm(tAdmin))
	func(cur realm) { err = m.SetForbiddenTerms(0, cur, []string{"a", "b"}) }(cross(cur))
	uassert.NoError(t, err)
	m.ForbiddenTerms()[0] = "x"
	uassert.Equal(t, "a", m.ForbiddenTerms()[0])
	func(cur realm) { err = m.SetForbiddenTerms(0, cur, []string{"ok", " "}) }(cross(cur))
	uassert.Error(t, err)
	uassert.Equal(t, 2, len(m.ForbiddenTerms()))
}

func TestCheckTextUnicodeAndLong(cur realm, t *testing.T) {
	m := New([]address{tAdmin}, nil, "")
	var err error
	testing.SetRealm(testing.NewUserRealm(tAdmin))
	func(cur realm) { err = m.SetForbiddenTerms(0, cur, []string{"slur"}) }(cross(cur))
	uassert.NoError(t, err)
	uassert.NoError(t, m.CheckText("éslur"))
	uassert.NoError(t, m.CheckText("sluré"))
	uassert.Error(t, m.CheckText("é slur."))

	func(cur realm) { err = m.SetForbiddenTerms(0, cur, []string{"été"}) }(cross(cur))
	uassert.NoError(t, err)
	uassert.Error(t, m.CheckText("un Été chaud"))
	uassert.NoError(t, m.CheckText("étés"))

	func(cur realm) { err = m.SetForbiddenTerms(0, cur, []string{"a"}) }(cross(cur))
	uassert.NoError(t, err)
	uassert.NoError(t, m.CheckText(strings.Repeat("aa", 1000)))
	uassert.Error(t, m.CheckText(strings.Repeat("aa ", 1000)+"a "))
}
