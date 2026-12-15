// PKGPATH: gno.land/r/test/modterms
//
// CLA-like terms: an account accepts the current hash; new terms reset every
// acceptance; empty terms turn enforcement off.
package modterms

import (
	"testing"

	"gno.land/p/nt/testutils/v0"
	"gno.land/p/nym-berty000/moderation/v0"
)

var (
	admin = testutils.TestAddress("admin")
	alice = testutils.TestAddress("alice")
	bob   = testutils.TestAddress("bob")

	m = moderation.New([]address{admin}, nil, "v1", nil)
)

func AcceptTerms(cur realm, hash string) error { return m.AcceptTerms(0, cur, hash) }

func SetTerms(cur realm, text string) error { return m.SetTerms(0, cur, text) }

func ReplayAcceptTerms(cur realm, hash string) error {
	prev := cur.Previous()
	return m.AcceptTerms(0, prev, hash)
}

func hash() string {
	_, h := m.Terms()
	return h
}

func main(cur realm) {
	h1 := hash()
	println("enabled:", m.TermsEnabled())

	// Accepting the current hash.
	testing.SetRealm(testing.NewUserRealm(alice))
	println("alice accepts v1:", AcceptTerms(cross(cur), h1))
	println("alice accepted:", m.HasAccepted(alice))

	// Another hash is refused.
	testing.SetRealm(testing.NewUserRealm(bob))
	println("bob accepts a wrong hash:", AcceptTerms(cross(cur), "deadbeef"))
	println("bob accepted:", m.HasAccepted(bob))

	// A realm value that is not the live frame cannot accept for anyone.
	println("replayed realm accepts:", ReplayAcceptTerms(cross(cur), h1))
	println("bob accepted:", m.HasAccepted(bob))

	// New terms reset every acceptance.
	testing.SetRealm(testing.NewUserRealm(admin))
	println("admin sets v2:", SetTerms(cross(cur), "v2"))
	h2 := hash()
	println("hash changed:", h1 != h2)
	println("alice accepted:", m.HasAccepted(alice))

	// The old hash no longer counts; the new one does.
	testing.SetRealm(testing.NewUserRealm(alice))
	println("alice accepts v1 again:", AcceptTerms(cross(cur), h1))
	println("alice accepts v2:", AcceptTerms(cross(cur), h2))
	println("alice accepted:", m.HasAccepted(alice))

	// Same text again still resets: acceptance is per publication.
	testing.SetRealm(testing.NewUserRealm(admin))
	println("admin sets v1:", SetTerms(cross(cur), "v1"))
	println("hash back to v1:", hash() == h1)
	println("alice accepted:", m.HasAccepted(alice))

	// Empty terms turn enforcement off: everyone counts as accepted.
	println("admin clears terms:", SetTerms(cross(cur), ""))
	println("enabled:", m.TermsEnabled())
	println("hash:", hash())
	println("bob accepted:", m.HasAccepted(bob))
	testing.SetRealm(testing.NewUserRealm(bob))
	println("bob accepts nothing:", AcceptTerms(cross(cur), ""))
}

// Output:
// enabled: true
// alice accepts v1: undefined
// alice accepted: true
// bob accepts a wrong hash: moderation: hash does not match the current terms
// bob accepted: false
// replayed realm accepts: moderation: realm is not the current frame
// bob accepted: false
// admin sets v2: undefined
// hash changed: true
// alice accepted: false
// alice accepts v1 again: moderation: hash does not match the current terms
// alice accepts v2: undefined
// alice accepted: true
// admin sets v1: undefined
// hash back to v1: true
// alice accepted: false
// admin clears terms: undefined
// enabled: false
// hash:
// bob accepted: true
// bob accepts nothing: moderation: terms are disabled

// Events:
// [
//   {
//     "type": "TermsAccepted",
//     "attrs": [
//       {
//         "key": "realm",
//         "value": "gno.land/r/test/modterms"
//       },
//       {
//         "key": "addr",
//         "value": "g1v9kxjcm9ta047h6lta047h6lta047h6lzd40gh"
//       },
//       {
//         "key": "hash",
//         "value": "3bfc269594ef649228e9a74bab00f042efc91d5acc6fbee31a382e80d42388fe"
//       }
//     ],
//     "pkg_path": "gno.land/p/nym-berty000/moderation/v0"
//   },
//   {
//     "type": "TermsChanged",
//     "attrs": [
//       {
//         "key": "realm",
//         "value": "gno.land/r/test/modterms"
//       },
//       {
//         "key": "hash",
//         "value": "fb04dcb6970e4c3d1873de51fd5a50d7bb46b3383113602665c350ec40b5f990"
//       }
//     ],
//     "pkg_path": "gno.land/p/nym-berty000/moderation/v0"
//   },
//   {
//     "type": "TermsAccepted",
//     "attrs": [
//       {
//         "key": "realm",
//         "value": "gno.land/r/test/modterms"
//       },
//       {
//         "key": "addr",
//         "value": "g1v9kxjcm9ta047h6lta047h6lta047h6lzd40gh"
//       },
//       {
//         "key": "hash",
//         "value": "fb04dcb6970e4c3d1873de51fd5a50d7bb46b3383113602665c350ec40b5f990"
//       }
//     ],
//     "pkg_path": "gno.land/p/nym-berty000/moderation/v0"
//   },
//   {
//     "type": "TermsChanged",
//     "attrs": [
//       {
//         "key": "realm",
//         "value": "gno.land/r/test/modterms"
//       },
//       {
//         "key": "hash",
//         "value": "3bfc269594ef649228e9a74bab00f042efc91d5acc6fbee31a382e80d42388fe"
//       }
//     ],
//     "pkg_path": "gno.land/p/nym-berty000/moderation/v0"
//   },
//   {
//     "type": "TermsChanged",
//     "attrs": [
//       {
//         "key": "realm",
//         "value": "gno.land/r/test/modterms"
//       },
//       {
//         "key": "hash",
//         "value": ""
//       }
//     ],
//     "pkg_path": "gno.land/p/nym-berty000/moderation/v0"
//   }
// ]
