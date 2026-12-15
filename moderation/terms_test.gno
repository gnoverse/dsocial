package moderation

import (
	"strings"
	"testing"

	"gno.land/p/nt/testutils/v0"
	"gno.land/p/nt/uassert/v0"
)

func TestTermsHash(t *testing.T) {
	text, hash := New([]address{testutils.TestAddress("admin")}, nil, "abc", nil).Terms()
	uassert.Equal(t, "abc", text)
	uassert.Equal(t, "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad", hash)
}

func TestTermsDisabled(t *testing.T) {
	m := New([]address{testutils.TestAddress("admin")}, nil, "", nil)
	text, hash := m.Terms()
	uassert.Equal(t, "", text)
	uassert.Equal(t, "", hash)
	uassert.False(t, m.TermsEnabled())
	uassert.True(t, m.HasAccepted(testutils.TestAddress("anyone")))
}

func TestTermsEnabled(t *testing.T) {
	m := New([]address{testutils.TestAddress("admin")}, nil, "v1", nil)
	uassert.True(t, m.TermsEnabled())
	uassert.False(t, m.HasAccepted(testutils.TestAddress("anyone")))
}

// SetTerms refuses a text longer than MaxTermsLen, after authorizing the
// caller; New panics on one.
func TestTermsBounds(cur realm, t *testing.T) {
	m := New([]address{tAdmin}, nil, "v1", nil)
	ok := strings.Repeat("t", MaxTermsLen)
	long := ok + "t"
	var err error
	testing.SetRealm(testing.NewUserRealm(tStranger))
	func(cur realm) { err = m.SetTerms(0, cur, long) }(cross(cur))
	uassert.ErrorContains(t, err, "unauthorized")

	testing.SetRealm(testing.NewUserRealm(tAdmin))
	func(cur realm) { err = m.SetTerms(0, cur, long) }(cross(cur))
	uassert.ErrorContains(t, err, "terms are longer")
	text, _ := m.Terms()
	uassert.True(t, text == "v1", "terms unchanged") // no diff of a long string
	func(cur realm) { err = m.SetTerms(0, cur, ok) }(cross(cur))
	uassert.NoError(t, err)
	text, _ = m.Terms()
	uassert.Equal(t, MaxTermsLen, len(text))

	uassert.PanicsContains(t, cur, "terms are longer", func() {
		New([]address{tAdmin}, nil, long, nil)
	})
}
