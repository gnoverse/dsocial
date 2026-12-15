// PKGPATH: gno.land/r/test/modusers
//
// Per-user blocks and muted words: personal, bounded, never touching anyone
// else's state.
package modusers

import (
	"strconv"
	"strings"
	"testing"

	"gno.land/p/nt/testutils/v0"
	"gno.land/p/nym-berty000/moderation/v0"
)

var (
	admin = testutils.TestAddress("admin")
	alice = testutils.TestAddress("alice")
	bob   = testutils.TestAddress("bob")

	m = moderation.New([]address{admin}, nil, "", nil)
)

func Block(cur realm, who address) error   { return m.Block(0, cur, who) }
func Unblock(cur realm, who address) error { return m.Unblock(0, cur, who) }
func Mute(cur realm, w string) error       { return m.Mute(0, cur, w) }
func Unmute(cur realm, w string) error     { return m.Unmute(0, cur, w) }

func main(cur realm) {
	testing.SetRealm(testing.NewUserRealm(alice))
	println("alice blocks bob:", Block(cross(cur), bob))
	println("alice blocks bob again:", Block(cross(cur), bob))
	println("alice blocked bob:", m.IsBlocked(alice, bob))
	println("bob blocked alice:", m.IsBlocked(bob, alice))
	println("alice blocks herself:", Block(cross(cur), alice))
	println("alice blocks invalid:", Block(cross(cur), address("nope")))
	println("alice blocks:", len(m.Blocks(alice, 0, 100)), "bob blocks:", len(m.Blocks(bob, 0, 100)))

	// Bob lifting his own (absent) block does not touch alice's.
	testing.SetRealm(testing.NewUserRealm(bob))
	println("bob unblocks alice:", Unblock(cross(cur), alice))
	println("alice blocked bob:", m.IsBlocked(alice, bob))
	testing.SetRealm(testing.NewUserRealm(alice))
	println("alice unblocks bob:", Unblock(cross(cur), bob))
	println("alice blocked bob:", m.IsBlocked(alice, bob))

	// Muted words: trimmed, lowercased, deduplicated.
	println("mute Spam:", Mute(cross(cur), "Spam"))
	println("mute spam:", Mute(cross(cur), " spam "))
	println("words:", strings.Join(m.MutedWords(alice), ","))
	println("mute empty:", Mute(cross(cur), "  "))
	println("unmute absent:", Unmute(cross(cur), "ham"))
	println("unmute SPAM:", Unmute(cross(cur), "SPAM"))
	println("words:", len(m.MutedWords(alice)))

	// At most 100 words.
	for i := 0; i < 100; i++ {
		if err := Mute(cross(cur), "w"+strconv.Itoa(i)); err != nil {
			println("unexpected:", err)
		}
	}
	println("count:", len(m.MutedWords(alice)))
	println("101st:", Mute(cross(cur), "extra"))
	println("existing at the cap:", Mute(cross(cur), "W7"))
	println("bob words:", len(m.MutedWords(bob)))
}

// Output:
// alice blocks bob: undefined
// alice blocks bob again: undefined
// alice blocked bob: true
// bob blocked alice: false
// alice blocks herself: moderation: cannot block yourself
// alice blocks invalid: moderation: invalid address
// alice blocks: 1 bob blocks: 0
// bob unblocks alice: moderation: not blocked
// alice blocked bob: true
// alice unblocks bob: undefined
// alice blocked bob: false
// mute Spam: undefined
// mute spam: undefined
// words: spam
// mute empty: moderation: word is empty
// unmute absent: moderation: word is not muted
// unmute SPAM: undefined
// words: 0
// count: 100
// 101st: moderation: too many muted words (100 at most)
// existing at the cap: undefined
// bob words: 0
