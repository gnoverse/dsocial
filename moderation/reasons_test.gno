package moderation

import (
	"strconv"
	"strings"
	"testing"

	"gno.land/p/nt/testutils/v0"
	"gno.land/p/nt/uassert/v0"
)

func TestDefaultReasons(cur realm, t *testing.T) {
	m := New([]address{tAdmin}, nil, "", nil)
	uassert.Equal(t, strings.Join(DefaultReasons(), ","), strings.Join(m.Reasons(), ","))
	for _, r := range []string{
		ReasonIllegal, ReasonViolence, ReasonHarassment, ReasonHate, ReasonSexual,
		ReasonPrivacy, ReasonSpam, ReasonCopyright, ReasonOther,
	} {
		uassert.True(t, m.ValidReason(r), r)
	}
	for _, r := range []string{"Other", "", "spam ", "SPAM", "nudity"} {
		uassert.False(t, m.ValidReason(r), r)
	}
	// Copies.
	m.Reasons()[0] = "x"
	DefaultReasons()[0] = "x"
	uassert.Equal(t, ReasonIllegal, m.Reasons()[0])
	uassert.Equal(t, ReasonIllegal, DefaultReasons()[0])
}

func TestCustomReasons(cur realm, t *testing.T) {
	m := New([]address{tAdmin}, []address{tMod}, "", []string{"fraud", "scam", "other"})
	uassert.Equal(t, "fraud,scam,other", strings.Join(m.Reasons(), ","))
	uassert.False(t, m.ValidReason(ReasonSpam))

	reporter := testutils.TestAddress("reasons_reporter")
	var err error
	testing.SetRealm(testing.NewUserRealm(reporter))
	func(cur realm) { err = m.ReportContent(0, cur, "c1", tStranger, ReasonSpam, "") }(cross(cur))
	uassert.ErrorContains(t, err, "invalid reason")
	func(cur realm) { err = m.ReportContent(0, cur, "c1", tStranger, "fraud", "") }(cross(cur))
	uassert.NoError(t, err)
	// "other" keeps its rule.
	func(cur realm) { err = m.ReportContent(0, cur, "c2", tStranger, ReasonOther, "") }(cross(cur))
	uassert.ErrorContains(t, err, "comment is required")

	testing.SetRealm(testing.NewUserRealm(tMod))
	func(cur realm) { err = m.Ban(0, cur, tStranger, 60, ReasonSpam, "") }(cross(cur))
	uassert.ErrorContains(t, err, "invalid reason")
	func(cur realm) { err = m.HideContent(0, cur, "c1", tStranger, "scam", "") }(cross(cur))
	uassert.NoError(t, err)
	func(cur realm) { err = m.Dismiss(0, cur, "content:c1", "fraud", "") }(cross(cur))
	uassert.ErrorContains(t, err, "not pending") // the hide handled it
}

func TestNewRefusesBadReasons(cur realm, t *testing.T) {
	tooMany := []string{}
	for i := 0; i <= MaxReasons; i++ {
		tooMany = append(tooMany, "r"+strconv.Itoa(i))
	}
	for _, reasons := range [][]string{
		{"Fraud"},
		{"fraud", "fraud"},
		{""},
		{"with space"},
		{strings.Repeat("a", MaxReasonLen+1)},
		tooMany,
	} {
		uassert.PanicsContains(t, cur, "moderation:", func() { New([]address{tAdmin}, nil, "", reasons) }, strings.Join(reasons, ","))
	}
	// The longest reason and a full list are fine.
	New([]address{tAdmin}, nil, "", []string{strings.Repeat("a", MaxReasonLen), "a-b_c9"})
	uassert.Equal(t, MaxReasons, len(New([]address{tAdmin}, nil, "", tooMany[:MaxReasons]).Reasons()))
}

func TestSetReasons(cur realm, t *testing.T) {
	m := New([]address{tAdmin}, []address{tMod}, "", nil)
	var err error

	for _, who := range []address{tStranger, tMod} {
		testing.SetRealm(testing.NewUserRealm(who))
		func(cur realm) { err = m.SetReasons(0, cur, []string{"fraud"}) }(cross(cur))
		uassert.ErrorContains(t, err, "unauthorized")
	}

	testing.SetRealm(testing.NewUserRealm(tAdmin))
	func(cur realm) { err = m.SetReasons(0, cur, []string{"fraud", "Fraud"}) }(cross(cur))
	uassert.Error(t, err)
	func(cur realm) { err = m.SetReasons(0, cur, nil) }(cross(cur))
	uassert.Error(t, err)
	uassert.Equal(t, strings.Join(DefaultReasons(), ","), strings.Join(m.Reasons(), ","))

	in := []string{"fraud", "other"}
	func(cur realm) { err = m.SetReasons(0, cur, in) }(cross(cur))
	uassert.NoError(t, err)
	in[0] = "x"
	uassert.Equal(t, "fraud,other", strings.Join(m.Reasons(), ","))
	uassert.True(t, m.ValidReason("fraud"))
	uassert.False(t, m.ValidReason(ReasonSpam))
}
