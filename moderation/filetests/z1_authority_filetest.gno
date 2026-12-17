// PKGPATH: gno.land/r/test/modauthz
//
// The authorities through a realm that embeds a Moderation, as a dApp
// would: each act is wrapped in a crossing function, so the principal is
// whoever crossed in (cur.Previous()). The admin is handed over in two
// steps (propose, then accept by the new admin), so it can never be given
// to a principal that cannot act.
package modauthz

import (
	"testing"

	"gno.land/p/nt/testutils/v0"
	"gno.land/p/nym-berty000/moderation/v0"
)

var (
	admin    = testutils.TestAddress("admin")
	admin2   = testutils.TestAddress("admin2")
	mod      = testutils.TestAddress("mod")
	mod2     = testutils.TestAddress("mod2")
	stranger = testutils.TestAddress("stranger")

	m = moderation.New([]address{admin}, []address{mod}, "v1", nil)
)

const (
	daoPath  = "gno.land/r/test/dao"
	modsPath = "gno.land/r/test/mods"
)

func SetModerators(cur realm, addrs []address) error { return m.SetModerators(0, cur, addrs) }

func SetModeratorsContract(cur realm, path string) error {
	return m.SetModeratorsContract(0, cur, path)
}

func SetTerms(cur realm, text string) error { return m.SetTerms(0, cur, text) }

func ProposeAdmins(cur realm, addrs []address) error { return m.ProposeAdmins(0, cur, addrs) }

func ProposeAdminContract(cur realm, path string) error {
	return m.ProposeAdminContract(0, cur, path)
}

func CancelAdminProposal(cur realm) error { return m.CancelAdminProposal(0, cur) }

func AcceptAdmin(cur realm) error { return m.AcceptAdmin(0, cur) }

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
	println("admin sets an invalid moderator:", SetModerators(cross(cur), []address{address("bogus")}))

	// A moderator is not an admin; a stranger is refused before any
	// validation of its input.
	testing.SetRealm(testing.NewUserRealm(mod))
	println("moderator sets moderators:", SetModerators(cross(cur), []address{mod}))
	testing.SetRealm(testing.NewUserRealm(stranger))
	println("stranger sets an invalid moderator:", SetModerators(cross(cur), []address{address("bogus")}))
	println("stranger sets terms:", SetTerms(cross(cur), "evil"))
	println("terms:", terms())

	// A realm value that is not the live frame is refused, even the admin's.
	testing.SetRealm(testing.NewUserRealm(admin))
	println("replayed realm sets terms:", ReplaySetTerms(cross(cur), "evil"))
	println("terms:", terms())

	// Nothing to accept or cancel yet.
	println("pending:", m.PendingAdmin())
	println("admin cancels nothing:", CancelAdminProposal(cross(cur)))
	testing.SetRealm(testing.NewUserRealm(admin2))
	println("accept with nothing pending:", AcceptAdmin(cross(cur)))

	// Only the admin proposes; a proposal needs valid members.
	testing.SetRealm(testing.NewUserRealm(stranger))
	println("stranger proposes itself:", ProposeAdmins(cross(cur), []address{stranger}))
	println("stranger proposes nobody:", ProposeAdmins(cross(cur), nil))
	testing.SetRealm(testing.NewUserRealm(admin))
	println("admin proposes nobody:", ProposeAdmins(cross(cur), nil))
	println("admin proposes an invalid address:", ProposeAdmins(cross(cur), []address{address("bogus")}))
	println("pending:", m.PendingAdmin())

	// A proposal leaves the admin in place until it is accepted.
	println("admin proposes admin2:", ProposeAdmins(cross(cur), []address{admin2}))
	println("pending:", m.PendingAdmin())
	println("admin still sets terms:", SetTerms(cross(cur), "v2"))
	println("admin unchanged:", m.AdminAuthority())

	// Only a proposed member accepts; only the admin cancels.
	testing.SetRealm(testing.NewUserRealm(stranger))
	println("stranger accepts:", AcceptAdmin(cross(cur)))
	println("stranger cancels:", CancelAdminProposal(cross(cur)))
	testing.SetRealm(testing.NewUserRealm(admin))
	println("admin accepts its own proposal:", AcceptAdmin(cross(cur)))
	println("admin cancels:", CancelAdminProposal(cross(cur)))
	println("pending:", m.PendingAdmin())
	testing.SetRealm(testing.NewUserRealm(admin2))
	println("admin2 accepts a cancelled proposal:", AcceptAdmin(cross(cur)))

	// Proposed again, then accepted: admin2 is the admin, admin is not.
	testing.SetRealm(testing.NewUserRealm(admin))
	println("admin proposes admin2:", ProposeAdmins(cross(cur), []address{admin2}))
	testing.SetRealm(testing.NewUserRealm(admin2))
	println("admin2 accepts:", AcceptAdmin(cross(cur)))
	println("admin:", m.AdminAuthority())
	println("pending:", m.PendingAdmin())
	println("admin2 sets terms:", SetTerms(cross(cur), "v3"))
	testing.SetRealm(testing.NewUserRealm(admin))
	println("old admin sets terms:", SetTerms(cross(cur), "evil"))
	println("terms:", terms())

	// A contract proposal must name another /r/ realm.
	testing.SetRealm(testing.NewUserRealm(admin2))
	println("propose a /p/ path:", ProposeAdminContract(cross(cur), "gno.land/p/test/dao"))
	println("propose this realm:", ProposeAdminContract(cross(cur), "gno.land/r/test/modauthz"))
	println("propose a malformed path:", ProposeAdminContract(cross(cur), "not a path"))
	println("pending:", m.PendingAdmin())

	// A contract proposal is accepted only by a call from that realm.
	println("admin2 proposes the dao:", ProposeAdminContract(cross(cur), daoPath))
	println("pending:", m.PendingAdmin())
	println("admin2 accepts for the dao:", AcceptAdmin(cross(cur)))
	testing.SetRealm(testing.NewCodeRealm("gno.land/r/test/other"))
	println("another realm accepts:", AcceptAdmin(cross(cur)))
	testing.SetRealm(testing.NewCodeRealm(daoPath))
	println("the dao accepts:", AcceptAdmin(cross(cur)))
	println("admin:", m.AdminAuthority())

	// The contract is the admin now; admin2 is not.
	testing.SetRealm(testing.NewUserRealm(admin2))
	println("admin2 sets terms:", SetTerms(cross(cur), "evil"))
	testing.SetRealm(testing.NewCodeRealm(daoPath))
	println("the dao sets terms:", SetTerms(cross(cur), "v4"))
	println("terms:", terms())

	// The contract admin manages the moderators, and can hand them to a
	// contract of their own (another /r/ realm, never this one).
	println("the dao sets moderators:", SetModerators(cross(cur), []address{mod}))
	println("moderators:", m.ModeratorAuthority())
	println("moderators to this realm:", SetModeratorsContract(cross(cur), "gno.land/r/test/modauthz"))
	println("moderators to a /p/ path:", SetModeratorsContract(cross(cur), "gno.land/p/test/mods"))
	println("the dao hands moderators to a contract:", SetModeratorsContract(cross(cur), modsPath))
	println("moderators:", m.ModeratorAuthority())
}

// Events:
// [
//   {
//     "type": "ModeratorsChanged",
//     "attrs": [
//       {
//         "key": "realm",
//         "value": "gno.land/r/test/modauthz"
//       },
//       {
//         "key": "authority",
//         "value": "member_authority[g1d4hkgh6lta047h6lta047h6lta047h6l6g5nfc,g1d4hkgvjlta047h6lta047h6lta047h6lfur2pg]"
//       }
//     ],
//     "pkg_path": "gno.land/p/nym-berty000/moderation/v0"
//   },
//   {
//     "type": "AdminProposed",
//     "attrs": [
//       {
//         "key": "realm",
//         "value": "gno.land/r/test/modauthz"
//       },
//       {
//         "key": "authority",
//         "value": "member_authority[g1v9jx66twxf047h6lta047h6lta047h6l24jla5]"
//       }
//     ],
//     "pkg_path": "gno.land/p/nym-berty000/moderation/v0"
//   },
//   {
//     "type": "TermsChanged",
//     "attrs": [
//       {
//         "key": "realm",
//         "value": "gno.land/r/test/modauthz"
//       },
//       {
//         "key": "hash",
//         "value": "fb04dcb6970e4c3d1873de51fd5a50d7bb46b3383113602665c350ec40b5f990"
//       }
//     ],
//     "pkg_path": "gno.land/p/nym-berty000/moderation/v0"
//   },
//   {
//     "type": "AdminProposalCancelled",
//     "attrs": [
//       {
//         "key": "realm",
//         "value": "gno.land/r/test/modauthz"
//       }
//     ],
//     "pkg_path": "gno.land/p/nym-berty000/moderation/v0"
//   },
//   {
//     "type": "AdminProposed",
//     "attrs": [
//       {
//         "key": "realm",
//         "value": "gno.land/r/test/modauthz"
//       },
//       {
//         "key": "authority",
//         "value": "member_authority[g1v9jx66twxf047h6lta047h6lta047h6l24jla5]"
//       }
//     ],
//     "pkg_path": "gno.land/p/nym-berty000/moderation/v0"
//   },
//   {
//     "type": "AdminChanged",
//     "attrs": [
//       {
//         "key": "realm",
//         "value": "gno.land/r/test/modauthz"
//       },
//       {
//         "key": "authority",
//         "value": "member_authority[g1v9jx66twxf047h6lta047h6lta047h6l24jla5]"
//       }
//     ],
//     "pkg_path": "gno.land/p/nym-berty000/moderation/v0"
//   },
//   {
//     "type": "TermsChanged",
//     "attrs": [
//       {
//         "key": "realm",
//         "value": "gno.land/r/test/modauthz"
//       },
//       {
//         "key": "hash",
//         "value": "e0d2747b9ab7abb6eb65e0373fa1b428a28bd6d8a2380106dcc080f58005ee14"
//       }
//     ],
//     "pkg_path": "gno.land/p/nym-berty000/moderation/v0"
//   },
//   {
//     "type": "AdminProposed",
//     "attrs": [
//       {
//         "key": "realm",
//         "value": "gno.land/r/test/modauthz"
//       },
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
//         "key": "realm",
//         "value": "gno.land/r/test/modauthz"
//       },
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
//         "key": "realm",
//         "value": "gno.land/r/test/modauthz"
//       },
//       {
//         "key": "hash",
//         "value": "8e38a1ea5c681c8e9a08f1af465f1f07d33d931de8f71af45ecbe957751c9a86"
//       }
//     ],
//     "pkg_path": "gno.land/p/nym-berty000/moderation/v0"
//   },
//   {
//     "type": "ModeratorsChanged",
//     "attrs": [
//       {
//         "key": "realm",
//         "value": "gno.land/r/test/modauthz"
//       },
//       {
//         "key": "authority",
//         "value": "member_authority[g1d4hkgh6lta047h6lta047h6lta047h6l6g5nfc]"
//       }
//     ],
//     "pkg_path": "gno.land/p/nym-berty000/moderation/v0"
//   },
//   {
//     "type": "ModeratorsChanged",
//     "attrs": [
//       {
//         "key": "realm",
//         "value": "gno.land/r/test/modauthz"
//       },
//       {
//         "key": "authority",
//         "value": "contract_authority[contract=gno.land/r/test/mods,proposer=contract-identity]"
//       }
//     ],
//     "pkg_path": "gno.land/p/nym-berty000/moderation/v0"
//   }
// ]

// Output:
// admin sets moderators: undefined
// moderators: member_authority[g1d4hkgh6lta047h6lta047h6lta047h6l6g5nfc,g1d4hkgvjlta047h6lta047h6lta047h6lfur2pg]
// admin sets an invalid moderator: moderation: invalid address
// moderator sets moderators: unauthorized
// stranger sets an invalid moderator: unauthorized
// stranger sets terms: unauthorized
// terms: v1
// replayed realm sets terms: moderation: realm is not the current frame
// terms: v1
// pending:
// admin cancels nothing: moderation: no pending admin proposal
// accept with nothing pending: moderation: no pending admin proposal
// stranger proposes itself: unauthorized
// stranger proposes nobody: unauthorized
// admin proposes nobody: moderation: at least one admin is required
// admin proposes an invalid address: moderation: invalid address
// pending:
// admin proposes admin2: undefined
// pending: member_authority[g1v9jx66twxf047h6lta047h6lta047h6l24jla5]
// admin still sets terms: undefined
// admin unchanged: member_authority[g1v9jx66twta047h6lta047h6lta047h6l8xuxz4]
// stranger accepts: unauthorized
// stranger cancels: unauthorized
// admin accepts its own proposal: unauthorized
// admin cancels: undefined
// pending:
// admin2 accepts a cancelled proposal: moderation: no pending admin proposal
// admin proposes admin2: undefined
// admin2 accepts: undefined
// admin: member_authority[g1v9jx66twxf047h6lta047h6lta047h6l24jla5]
// pending:
// admin2 sets terms: undefined
// old admin sets terms: unauthorized
// terms: v3
// propose a /p/ path: moderation: not a realm path
// propose this realm: moderation: the authority cannot be the embedding realm itself
// propose a malformed path: moderation: not a realm path
// pending:
// admin2 proposes the dao: undefined
// pending: contract_authority[contract=gno.land/r/test/dao,proposer=contract-identity]
// admin2 accepts for the dao: unauthorized
// another realm accepts: unauthorized
// the dao accepts: undefined
// admin: contract_authority[contract=gno.land/r/test/dao,proposer=contract-identity]
// admin2 sets terms: unauthorized
// the dao sets terms: undefined
// terms: v4
// the dao sets moderators: undefined
// moderators: member_authority[g1d4hkgh6lta047h6lta047h6lta047h6l6g5nfc]
// moderators to this realm: moderation: the authority cannot be the embedding realm itself
// moderators to a /p/ path: moderation: not a realm path
// the dao hands moderators to a contract: undefined
// moderators: contract_authority[contract=gno.land/r/test/mods,proposer=contract-identity]
