// PKGPATH: gno.land/r/test/modpermanent
//
// A permanent ban that hides an account records the hide and emits
// AccountHidden, like HideAccount; on an account already hidden it does not.
package modpermanent

import (
	"strings"
	"testing"

	"gno.land/p/nt/testutils/v0"
	"gno.land/p/nym-berty000/moderation/v0"
)

var (
	admin = testutils.TestAddress("admin")
	mod   = testutils.TestAddress("mod")
	bob   = testutils.TestAddress("bob")

	m = moderation.New([]address{admin}, []address{mod}, "", nil)
)

func Ban(cur realm, a address, s int64, r, note string) error { return m.Ban(0, cur, a, s, r, note) }

func kinds() string {
	var out []string
	for _, s := range m.History(bob, 0, 100) {
		out = append(out, s.Kind)
	}
	return strings.Join(out, ",")
}

func main(cur realm) {
	testing.SetRealm(testing.NewUserRealm(mod))
	println("permanent:", Ban(cross(cur), bob, moderation.Permanent, "illegal", "n1"), m.IsAccountHidden(bob))
	println(kinds())
	println("permanent again:", Ban(cross(cur), bob, moderation.Permanent, "spam", ""))
	println(kinds())
}

// Output:
// permanent: undefined true
// ban,hide_account
// permanent again: undefined
// ban,hide_account,ban

// Events:
// [
//   {
//     "type": "Banned",
//     "attrs": [
//       {
//         "key": "realm",
//         "value": "gno.land/r/test/modpermanent"
//       },
//       {
//         "key": "addr",
//         "value": "g1vfhkyh6lta047h6lta047h6lta047h6l03vdhu"
//       },
//       {
//         "key": "seconds",
//         "value": "-1"
//       },
//       {
//         "key": "reason",
//         "value": "illegal"
//       },
//       {
//         "key": "note",
//         "value": "n1"
//       },
//       {
//         "key": "by",
//         "value": "g1d4hkgh6lta047h6lta047h6lta047h6l6g5nfc"
//       }
//     ],
//     "pkg_path": "gno.land/p/nym-berty000/moderation/v0"
//   },
//   {
//     "type": "AccountHidden",
//     "attrs": [
//       {
//         "key": "realm",
//         "value": "gno.land/r/test/modpermanent"
//       },
//       {
//         "key": "addr",
//         "value": "g1vfhkyh6lta047h6lta047h6lta047h6l03vdhu"
//       },
//       {
//         "key": "reason",
//         "value": "illegal"
//       },
//       {
//         "key": "note",
//         "value": "n1"
//       },
//       {
//         "key": "by",
//         "value": "g1d4hkgh6lta047h6lta047h6lta047h6l6g5nfc"
//       }
//     ],
//     "pkg_path": "gno.land/p/nym-berty000/moderation/v0"
//   },
//   {
//     "type": "Banned",
//     "attrs": [
//       {
//         "key": "realm",
//         "value": "gno.land/r/test/modpermanent"
//       },
//       {
//         "key": "addr",
//         "value": "g1vfhkyh6lta047h6lta047h6lta047h6l03vdhu"
//       },
//       {
//         "key": "seconds",
//         "value": "-1"
//       },
//       {
//         "key": "reason",
//         "value": "spam"
//       },
//       {
//         "key": "note",
//         "value": ""
//       },
//       {
//         "key": "by",
//         "value": "g1d4hkgh6lta047h6lta047h6lta047h6l6g5nfc"
//       }
//     ],
//     "pkg_path": "gno.land/p/nym-berty000/moderation/v0"
//   }
// ]
