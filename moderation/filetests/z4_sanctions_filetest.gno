// PKGPATH: gno.land/r/test/modsanctions
//
// Bans, hidden content and accounts, and the history of every act.
package modsanctions

import (
	"strings"
	"testing"
	"time"

	"gno.land/p/nt/testutils/v0"
	"gno.land/p/nym-berty000/moderation/v0"
)

var (
	admin    = testutils.TestAddress("admin")
	mod      = testutils.TestAddress("mod")
	stranger = testutils.TestAddress("stranger")
	bob      = testutils.TestAddress("bob")

	m = moderation.New([]address{admin}, []address{mod}, "", nil)
)

func Ban(cur realm, a address, s int64, r string) error { return m.Ban(0, cur, a, s, r, "") }
func Unban(cur realm, a address) error                  { return m.Unban(0, cur, a, "") }

func UnhideAccount(cur realm, a address) error { return m.UnhideAccount(0, cur, a, "") }
func HideAccount(cur realm, a address) error {
	return m.HideAccount(0, cur, a, "other", "")
}
func HideContent(cur realm, id string, a address) error {
	return m.HideContent(0, cur, id, a, "spam", "")
}
func UnhideContent(cur realm, id string) error { return m.UnhideContent(0, cur, id, "") }

func main(cur realm) {
	testing.SetRealm(testing.NewUserRealm(stranger))
	println("stranger bans:", Ban(cross(cur), bob, 60, "spam"))

	testing.SetRealm(testing.NewUserRealm(mod))
	now := time.Now()
	println("ban 1h:", Ban(cross(cur), bob, 3600, "spam"))
	b, ok := m.ActiveBan(bob)
	println("banned:", m.IsBanned(bob), ok, b.Until.Sub(now) == time.Hour, b.By == mod)
	println("ban 60s:", Ban(cross(cur), bob, 60, "harassment"))
	b, _ = m.ActiveBan(bob)
	println("until:", b.Until.Sub(now) == time.Minute, b.Reason)
	println("unban:", Unban(cross(cur), bob))
	println("banned:", m.IsBanned(bob))
	println("unban again:", Unban(cross(cur), bob))
	println("ban again:", Ban(cross(cur), bob, 60, "spam"), m.IsBanned(bob))
	println("zero:", Ban(cross(cur), bob, 0, "spam"))
	println("rude:", Ban(cross(cur), bob, 60, "rude"))

	println("permanent:", Ban(cross(cur), bob, moderation.Permanent, "illegal"))
	println("hidden:", m.IsAccountHidden(bob), m.IsBanned(bob))
	println("unban:", Unban(cross(cur), bob))
	println("hidden after unban:", m.IsAccountHidden(bob), m.IsBanned(bob))
	println("unhide account:", UnhideAccount(cross(cur), bob))
	println("hidden:", m.IsAccountHidden(bob))
	println("unhide account again:", UnhideAccount(cross(cur), bob))

	id := "g1abc/1/1"
	println("hide content:", HideContent(cross(cur), id, bob), m.IsHidden(id))
	h := m.History(bob, 0, 100)
	println("last:", h[len(h)-1].Kind, h[len(h)-1].Target)
	println("unhide content:", UnhideContent(cross(cur), id), m.IsHidden(id))
	println("hide account:", HideAccount(cross(cur), bob), m.IsAccountHidden(bob))
	var kinds []string
	for _, s := range m.History(bob, 0, 100) {
		kinds = append(kinds, s.Kind)
	}
	println(strings.Join(kinds, ","))
}

// Output:
// stranger bans: unauthorized
// ban 1h: undefined
// banned: true true true true
// ban 60s: undefined
// until: true harassment
// unban: undefined
// banned: false
// unban again: moderation: not banned
// ban again: undefined true
// zero: moderation: ban duration must be 1 to MaxBanSeconds seconds, or Permanent
// rude: moderation: invalid reason
// permanent: undefined
// hidden: true true
// unban: undefined
// hidden after unban: true false
// unhide account: undefined
// hidden: false
// unhide account again: moderation: not hidden
// hide content: undefined true
// last: hide content:g1abc/1/1
// unhide content: undefined false
// hide account: undefined true
// ban,ban,unban,ban,ban,hide_account,unban,unhide_account,hide,unhide,hide_account
