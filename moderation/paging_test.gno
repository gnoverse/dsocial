package moderation

import (
	"strconv"
	"strings"
	"testing"

	"gno.land/p/nt/testutils/v0"
	"gno.land/p/nt/uassert/v0"
)

func TestWindow(t *testing.T) {
	tests := []struct{ n, offset, count, start, end int }{
		{5, 0, 2, 0, 2},
		{5, 3, 10, 3, 5},
		{5, 5, 1, 0, 0},
		{5, -1, 2, 0, 0},
		{5, 0, 0, 0, 0},
		{0, 0, 1, 0, 0},
		{5, 1, int(^uint(0) >> 1), 1, 5}, // no overflow
	}
	for _, tc := range tests {
		start, end := window(tc.n, tc.offset, tc.count)
		uassert.Equal(t, tc.start, start)
		uassert.Equal(t, tc.end, end)
	}
}

func TestBlocksPages(cur realm, t *testing.T) {
	m := New([]address{tAdmin}, nil, "", nil)
	by := testutils.TestAddress("pages_blocker")
	var blocked []string
	var err error
	testing.SetRealm(testing.NewUserRealm(by))
	for i := 0; i < 5; i++ {
		who := testutils.TestAddress("pages_blocked" + strconv.Itoa(i))
		blocked = append(blocked, who.String())
		func(cur realm) { err = m.Block(0, cur, who) }(cross(cur))
		uassert.NoError(t, err)
	}
	uassert.Equal(t, 5, m.BlockCount(by))
	uassert.Equal(t, 0, m.BlockCount(tStranger))
	uassert.Equal(t, 0, len(m.Blocks(tStranger, 0, 10)))

	var all []string
	for offset := 0; offset < 5; offset += 2 {
		for _, a := range m.Blocks(by, offset, 2) {
			all = append(all, a.String())
		}
	}
	uassert.Equal(t, 5, len(all))
	for _, b := range blocked {
		uassert.True(t, strings.Contains(strings.Join(all, ","), b), b)
	}
	// Sorted, no duplicate across pages.
	for i := 1; i < len(all); i++ {
		uassert.True(t, all[i-1] < all[i])
	}
	uassert.Equal(t, 0, len(m.Blocks(by, 5, 2)))
	uassert.Equal(t, 0, len(m.Blocks(by, -1, 2)))
	uassert.Equal(t, 0, len(m.Blocks(by, 0, 0)))
}

func TestReportsAndReportedByPages(cur realm, t *testing.T) {
	m := New([]address{tAdmin}, []address{tMod}, "", nil)
	var err error
	// Three accounts report c1; the first also reports c2 and c3.
	var reporters []address
	for i := 0; i < 3; i++ {
		r := testutils.TestAddress("pages_reporter" + strconv.Itoa(i))
		reporters = append(reporters, r)
		testing.SetRealm(testing.NewUserRealm(r))
		func(cur realm) { err = m.ReportContent(0, cur, "c1", tStranger, ReasonSpam, "by "+strconv.Itoa(i)) }(cross(cur))
		uassert.NoError(t, err)
	}
	testing.SetRealm(testing.NewUserRealm(reporters[0]))
	for _, id := range []string{"c2", "c3"} {
		func(cur realm) { err = m.ReportContent(0, cur, id, tStranger, ReasonSpam, "") }(cross(cur))
		uassert.NoError(t, err)
	}

	p := m.Pending(0, 10)
	uassert.Equal(t, 3, len(p))
	var c1 TargetReports
	for _, tr := range p {
		if tr.Target == "content:c1" {
			c1 = tr
		}
	}
	uassert.Equal(t, 3, c1.ReportCount)

	// Oldest first; the last n at ReportCount-n.
	uassert.Equal(t, "by 0", m.Reports("content:c1", 0, 1)[0].Comment)
	last := m.Reports("content:c1", c1.ReportCount-2, 2)
	uassert.Equal(t, 2, len(last))
	uassert.Equal(t, "by 1", last[0].Comment)
	uassert.Equal(t, "by 2", last[1].Comment)
	uassert.Equal(t, 0, len(m.Reports("content:nope", 0, 5)))
	uassert.Equal(t, 0, len(m.Reports("content:c1", 3, 5)))
	// A copy.
	m.Reports("content:c1", 0, 1)[0].Comment = "x"
	uassert.Equal(t, "by 0", m.Reports("content:c1", 0, 1)[0].Comment)

	uassert.Equal(t, 3, m.ReportedCount(reporters[0]))
	uassert.Equal(t, "content:c1,content:c2", strings.Join(m.ReportedBy(reporters[0], 0, 2), ","))
	uassert.Equal(t, "content:c3", strings.Join(m.ReportedBy(reporters[0], 2, 2), ","))
	uassert.Equal(t, 1, m.ReportedCount(reporters[1]))
	uassert.Equal(t, 0, m.ReportedCount(tStranger))
}

func TestHistoryPages(cur realm, t *testing.T) {
	m := New([]address{tAdmin}, []address{tMod}, "", nil)
	var err error
	testing.SetRealm(testing.NewUserRealm(tMod))
	for i := 0; i < 3; i++ {
		func(cur realm) { err = m.Ban(0, cur, tStranger, 60, ReasonSpam, "ban "+strconv.Itoa(i)) }(cross(cur))
		uassert.NoError(t, err)
		func(cur realm) { err = m.Unban(0, cur, tStranger, "") }(cross(cur))
		uassert.NoError(t, err)
	}
	n := m.HistoryCount(tStranger)
	uassert.Equal(t, 6, n)
	uassert.Equal(t, "ban 0", m.History(tStranger, 0, 1)[0].Note)
	last := m.History(tStranger, n-2, 2)
	uassert.Equal(t, "ban 2", last[0].Note)
	uassert.Equal(t, KindUnban, last[1].Kind)
	uassert.Equal(t, 0, len(m.History(tStranger, n, 1)))
	uassert.Equal(t, 0, m.HistoryCount(tAdmin))
	// A copy.
	m.History(tStranger, 0, 1)[0].Note = "x"
	uassert.Equal(t, "ban 0", m.History(tStranger, 0, 1)[0].Note)
}
