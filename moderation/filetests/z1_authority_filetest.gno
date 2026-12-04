// PKGPATH: gno.land/r/test/modauthz
//
// The admin authority through a realm that embeds a Moderation, as a dApp
// would: each act is wrapped in a crossing function, so the principal is
// whoever crossed in (cur.Previous()).
package modauthz

import (
	"testing"

	"gno.land/p/nt/testutils/v0"
	"gno.land/p/nym-berty000/moderation/v0"
)

var (
	admin    = testutils.TestAddress("admin")
	mod      = testutils.TestAddress("mod")
	mod2     = testutils.TestAddress("mod2")
	stranger = testutils.TestAddress("stranger")

	m = moderation.New([]address{admin}, []address{mod}, "v1")
)

const daoPath = "gno.land/r/test/dao"

func SetAdmins(cur realm, addrs []address) error { return m.SetAdmins(0, cur, addrs) }

func SetModerators(cur realm, addrs []address) error { return m.SetModerators(0, cur, addrs) }

func SetModeratorsContract(cur realm, path string) error {
	return m.SetModeratorsContract(0, cur, path)
}

func SetTerms(cur realm, text string) error { return m.SetTerms(0, cur, text) }

func TransferAdmin(cur realm, path string) error { return m.TransferAdminToContract(0, cur, path) }

// ReplaySetTerms hands the library a realm value that is not the live frame.
func ReplaySetTerms(cur realm, text string) error {
	prev := cur.Previous()
	return m.SetTerms(0, prev, text)
}

func terms() string {
	text, _ := m.Terms()
	return text
}

func main(cur realm) {
	// The admin manages the moderators.
	testing.SetRealm(testing.NewUserRealm(admin))
	println("admin sets moderators:", SetModerators(cross(cur), []address{mod, mod2}))
	println("moderators:", m.ModeratorAuthority())

	// A moderator is not an admin.
	testing.SetRealm(testing.NewUserRealm(mod))
	println("moderator sets moderators:", SetModerators(cross(cur), []address{mod}))

	// A stranger cannot change the terms.
	testing.SetRealm(testing.NewUserRealm(stranger))
	println("stranger sets terms:", SetTerms(cross(cur), "evil"))
	println("terms:", terms())

	// A realm value that is not the live frame is refused, even the admin's.
	testing.SetRealm(testing.NewUserRealm(admin))
	println("replayed realm sets terms:", ReplaySetTerms(cross(cur), "evil"))
	println("terms:", terms())

	// The admin cannot leave the instance without an admin.
	println("admin sets no admins:", SetAdmins(cross(cur), nil))
	println("admin sets invalid admin:", SetAdmins(cross(cur), []address{address("bogus")}))
	println("admin unchanged:", m.AdminAuthority() == "member_authority["+admin.String()+"]")

	// The moderators can be handed to a contract.
	println("admin hands moderators to a contract:", SetModeratorsContract(cross(cur), daoPath))
	println("moderators:", m.ModeratorAuthority())

	// The admin hands its own authority to a contract.
	println("admin transfers to contract:", TransferAdmin(cross(cur), daoPath))
	println("admin authority:", m.AdminAuthority())

	// The old admin is refused from now on.
	println("old admin sets terms:", SetTerms(cross(cur), "v2"))

	// A moderator contract is not the admin contract.
	testing.SetRealm(testing.NewCodeRealm("gno.land/r/test/other"))
	println("other contract sets terms:", SetTerms(cross(cur), "v2"))

	// The contract itself is the admin now.
	testing.SetRealm(testing.NewCodeRealm(daoPath))
	println("contract sets terms:", SetTerms(cross(cur), "v2"))
	println("terms:", terms())

	// A malformed path aborts: the authority is never replaced by a dead one.
	TransferAdmin(cross(cur), "not a path")
	println("UNREACHABLE")
}

// Output:
// admin sets moderators: undefined
// moderators: member_authority[g1d4hkgh6lta047h6lta047h6lta047h6l6g5nfc,g1d4hkgvjlta047h6lta047h6lta047h6lfur2pg]
// moderator sets moderators: unauthorized
// stranger sets terms: unauthorized
// terms: v1
// replayed realm sets terms: moderation: realm is not the current frame
// terms: v1
// admin sets no admins: moderation: at least one admin is required
// admin sets invalid admin: moderation: invalid address
// admin unchanged: true
// admin hands moderators to a contract: undefined
// moderators: contract_authority[contract=gno.land/r/test/dao,proposer=contract-identity]
// admin transfers to contract: undefined
// admin authority: contract_authority[contract=gno.land/r/test/dao,proposer=contract-identity]
// old admin sets terms: unauthorized
// other contract sets terms: unauthorized
// contract sets terms: undefined
// terms: v2

// Error:
// contract path must be a package path, e.g. gno.land/r/gov/dao

// Events:
// [
//   {
//     "type": "ModeratorsChanged",
//     "attrs": [
//       {
//         "key": "authority",
//         "value": "member_authority[g1d4hkgh6lta047h6lta047h6lta047h6l6g5nfc,g1d4hkgvjlta047h6lta047h6lta047h6lfur2pg]"
//       }
//     ],
//     "pkg_path": "gno.land/p/nym-berty000/moderation/v0"
//   },
//   {
//     "type": "ModeratorsChanged",
//     "attrs": [
//       {
//         "key": "authority",
//         "value": "contract_authority[contract=gno.land/r/test/dao,proposer=contract-identity]"
//       }
//     ],
//     "pkg_path": "gno.land/p/nym-berty000/moderation/v0"
//   },
//   {
//     "type": "AdminChanged",
//     "attrs": [
//       {
//         "key": "authority",
//         "value": "contract_authority[contract=gno.land/r/test/dao,proposer=contract-identity]"
//       }
//     ],
//     "pkg_path": "gno.land/p/nym-berty000/moderation/v0"
//   },
//   {
//     "type": "TermsChanged",
//     "attrs": [
//       {
//         "key": "hash",
//         "value": "fb04dcb6970e4c3d1873de51fd5a50d7bb46b3383113602665c350ec40b5f990"
//       }
//     ],
//     "pkg_path": "gno.land/p/nym-berty000/moderation/v0"
//   }
// ]
