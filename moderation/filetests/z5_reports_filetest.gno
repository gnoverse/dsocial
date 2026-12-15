// PKGPATH: gno.land/r/test/modreports
//
// Reports, dismissals and forbidden terms.
package modreports

import (
	"strings"
	"testing"

	"gno.land/p/nt/testutils/v0"
	"gno.land/p/nym-berty000/moderation/v0"
)

var (
	admin = testutils.TestAddress("admin")
	mod   = testutils.TestAddress("mod")
	alice = testutils.TestAddress("alice")
	bob   = testutils.TestAddress("bob")
	carol = testutils.TestAddress("carol")

	m = moderation.New([]address{admin}, []address{mod}, "", nil)
)

func ReportContent(cur realm, id string, author address, reason, comment string) error {
	return m.ReportContent(0, cur, id, author, reason, comment)
}
func ReportAccount(cur realm, a address, reason, comment string) error {
	return m.ReportAccount(0, cur, a, reason, comment)
}
func Dismiss(cur realm, target string) error { return m.Dismiss(0, cur, target, "spam", "fine") }
func HideContent(cur realm, id string, a address) error {
	return m.HideContent(0, cur, id, a, "spam", "")
}
func Ban(cur realm, a address) error       { return m.Ban(0, cur, a, 60, "spam", "") }
func SetTerms(cur realm, t []string) error { return m.SetForbiddenTerms(0, cur, t) }

func main(cur realm) {
	id := "g1abc/1/1"
	key := "content:" + id

	testing.SetRealm(testing.NewUserRealm(alice))
	println("report:", ReportContent(cross(cur), id, bob, "spam", ""))
	p := m.Pending(0, 10)
	println("pending:", m.PendingCount(), len(p), p[0].Target, p[0].Kind, p[0].ContentID, p[0].Account == bob, p[0].Pending, p[0].ReportCount)
	println("reported by:", strings.Join(m.ReportedBy(alice, 0, 100), ","), m.HasReported(alice, key), m.HasReported(bob, key))
	println("again:", ReportContent(cross(cur), id, bob, "hate", ""))
	println("own content:", ReportContent(cross(cur), "g1abc/1/2", alice, "spam", ""))
	println("self:", ReportAccount(cross(cur), alice, "spam", ""))
	println("bad reason:", ReportAccount(cross(cur), bob, "rude", ""))
	println("empty id:", ReportContent(cross(cur), "", bob, "spam", ""))

	testing.SetRealm(testing.NewUserRealm(bob))
	println("other empty:", ReportAccount(cross(cur), alice, "other", ""))
	println("other long:", ReportAccount(cross(cur), alice, "other", strings.Repeat("x", 501)))
	println("other ok:", ReportAccount(cross(cur), alice, "other", strings.Repeat("x", 500)))
	println("pending:", m.PendingCount(), m.Pending(0, 10)[0].Target == "account:"+alice.String())
	println("offset:", len(m.Pending(1, 10)), len(m.Pending(2, 10)), len(m.Pending(0, 1)), len(m.Pending(-1, 5)))
	r := m.Reports("account:"+alice.String(), 0, 10)
	r[0].Reason = "x"
	println("copy:", m.Reports("account:"+alice.String(), 0, 10)[0].Reason)

	testing.SetRealm(testing.NewUserRealm(alice))
	println("dismiss unauthorized:", Dismiss(cross(cur), key))
	testing.SetRealm(testing.NewUserRealm(mod))
	println("dismiss unknown:", Dismiss(cross(cur), "content:nope"))
	println("dismiss:", Dismiss(cross(cur), key), Dismiss(cross(cur), "account:"+alice.String()))
	println("pending:", m.PendingCount(), len(m.Pending(0, 10)))
	println("reported by after dismiss:", len(m.ReportedBy(alice, 0, 100)), m.HasReported(alice, key), len(m.ReportedBy(bob, 0, 100)))
	h := m.History(bob, 0, 100)
	println("history:", h[len(h)-1].Kind, h[len(h)-1].Target, h[len(h)-1].Reason, h[len(h)-1].By == mod)
	println("dismiss again:", Dismiss(cross(cur), key))

	testing.SetRealm(testing.NewUserRealm(carol))
	println("carol:", ReportContent(cross(cur), id, bob, "spam", ""))
	p = m.Pending(0, 10)
	println("pending again:", m.PendingCount(), p[0].Target, p[0].ReportCount)

	testing.SetRealm(testing.NewUserRealm(mod))
	println("hide:", HideContent(cross(cur), id, bob), m.PendingCount())
	testing.SetRealm(testing.NewUserRealm(carol))
	println("account report:", ReportAccount(cross(cur), bob, "spam", ""), m.PendingCount())
	testing.SetRealm(testing.NewUserRealm(mod))
	println("ban handles account:", Ban(cross(cur), bob), m.PendingCount())

	testing.SetRealm(testing.NewUserRealm(alice))
	println("terms unauthorized:", SetTerms(cross(cur), []string{"slur"}))
	testing.SetRealm(testing.NewUserRealm(mod))
	println("terms moderator:", SetTerms(cross(cur), []string{"slur"}))
	testing.SetRealm(testing.NewUserRealm(admin))
	println("terms:", SetTerms(cross(cur), []string{"Slur"}), m.CheckText("what a slur"), m.CheckText("slurp"))
}

// Output:
// report: undefined
// pending: 1 1 content:g1abc/1/1 content g1abc/1/1 true true 1
// reported by: content:g1abc/1/1 true false
// again: moderation: already reported
// own content: moderation: cannot report your own content
// self: moderation: cannot report yourself
// bad reason: moderation: invalid reason
// empty id: moderation: empty content id
// other empty: moderation: a comment is required with reason other
// other long: moderation: comment is longer than 500 bytes
// other ok: undefined
// pending: 2 true
// offset: 1 0 1 0
// copy: other
// dismiss unauthorized: unauthorized
// dismiss unknown: moderation: unknown report target
// dismiss: undefined undefined
// pending: 0 0
// reported by after dismiss: 0 false 0
// history: dismiss content:g1abc/1/1 spam true
// dismiss again: moderation: report target is not pending
// carol: undefined
// pending again: 1 content:g1abc/1/1 2
// hide: undefined 0
// account report: undefined 1
// ban handles account: undefined 0
// terms unauthorized: unauthorized
// terms moderator: unauthorized
// terms: undefined moderation: forbidden term: slur undefined
