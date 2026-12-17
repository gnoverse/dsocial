package moderation

import (
	"chain"
	"errors"
	"strings"

	"gno.land/p/nt/bptree/v0"
)

const (
	// MaxMutedWords is the most muted words one account may keep.
	MaxMutedWords = 100
	// MaxWordLen is the longest muted word, in bytes, once trimmed.
	MaxWordLen = 50
)

var (
	errBlockSelf    = errors.New("moderation: cannot block yourself")
	errNotBlocked   = errors.New("moderation: not blocked")
	errEmptyWord    = errors.New("moderation: word is empty")
	errWordTooLong  = errors.New("moderation: word is longer than 50 bytes")
	errTooManyWords = errors.New("moderation: too many muted words (100 at most)")
	errNotMuted     = errors.New("moderation: word is not muted")
)

// NormalizeWord returns w trimmed and lowercased, the form in which a muted
// word is stored. It fails when the result is empty or longer than
// MaxWordLen bytes. Inner spaces are kept: a word may be a phrase. Matching
// words against content is left to the embedding realm.
func NormalizeWord(w string) (string, error) {
	w = strings.ToLower(strings.TrimSpace(w))
	if w == "" {
		return "", errEmptyWord
	}
	if len(w) > MaxWordLen {
		return "", errWordTooLong
	}
	return w, nil
}

// Block makes the calling account block who. Blocks are personal: they
// never touch bans or anyone else's state. Blocking an account already
// blocked succeeds. Blocking oneself or an invalid address fails.
//
// rlm is the calling realm's live cur; the account is rlm.Previous().
func (m *Moderation) Block(_ int, rlm realm, who address) error {
	if !rlm.IsCurrent() {
		return errNotCurrent
	}
	if !who.IsValid() {
		return errInvalidAddress
	}
	by := rlm.Previous().Address()
	if who == by {
		return errBlockSelf
	}
	set := subTree(m.blocks, by.String())
	set.Set(who.String(), true)
	chain.Emit("Blocked", "realm", rlm.PkgPath(), "by", by.String(), "who", who.String())
	return nil
}

// Unblock lifts the calling account's block on who; it fails when there is
// none. Only the caller's own block is lifted.
func (m *Moderation) Unblock(_ int, rlm realm, who address) error {
	if !rlm.IsCurrent() {
		return errNotCurrent
	}
	by := rlm.Previous().Address()
	if !removeFrom(m.blocks, by.String(), who.String()) {
		return errNotBlocked
	}
	chain.Emit("Unblocked", "realm", rlm.PkgPath(), "by", by.String(), "who", who.String())
	return nil
}

// IsBlocked reports whether by blocks who.
func (m *Moderation) IsBlocked(by, who address) bool {
	return hasIn(m.blocks, by.String(), who.String())
}

// Blocks returns up to count of the accounts blocked by by, sorted,
// starting at offset.
func (m *Moderation) Blocks(by address, offset, count int) []address {
	out := []address{}
	for _, k := range pageKeys(m.blocks, by.String(), offset, count) {
		out = append(out, address(k))
	}
	return out
}

// BlockCount returns the number of accounts blocked by by.
func (m *Moderation) BlockCount(by address) int {
	return setSize(m.blocks, by.String())
}

// Mute adds a word to the calling account's muted words, after
// NormalizeWord. Muting a word already muted succeeds without a second
// entry. An account keeps at most MaxMutedWords words.
//
// rlm is the calling realm's live cur; the account is rlm.Previous().
func (m *Moderation) Mute(_ int, rlm realm, word string) error {
	if !rlm.IsCurrent() {
		return errNotCurrent
	}
	w, err := NormalizeWord(word)
	if err != nil {
		return err
	}
	addr := rlm.Previous().Address()
	set := subTree(m.muted, addr.String())
	if !set.Has(w) && set.Size() >= MaxMutedWords {
		return errTooManyWords
	}
	set.Set(w, true)
	chain.Emit("Muted", "realm", rlm.PkgPath(), "addr", addr.String(), "word", w)
	return nil
}

// Unmute removes a word (normalized like Mute) from the calling account's
// muted words; it fails when the word is not muted.
func (m *Moderation) Unmute(_ int, rlm realm, word string) error {
	if !rlm.IsCurrent() {
		return errNotCurrent
	}
	w, err := NormalizeWord(word)
	if err != nil {
		return err
	}
	addr := rlm.Previous().Address()
	if !removeFrom(m.muted, addr.String(), w) {
		return errNotMuted
	}
	chain.Emit("Unmuted", "realm", rlm.PkgPath(), "addr", addr.String(), "word", w)
	return nil
}

// MutedWords returns addr's muted words, sorted.
func (m *Moderation) MutedWords(addr address) []string {
	var out []string
	if set := lookupTree(m.muted, addr.String()); set != nil {
		set.Iterate("", "", func(k string, _ any) bool {
			out = append(out, k)
			return false
		})
	}
	return out
}

// subTree returns the set stored under key in outer, creating it.
func subTree(outer *bptree.BPTree, key string) *bptree.BPTree {
	if set := lookupTree(outer, key); set != nil {
		return set
	}
	set := bptree.NewBPTree32()
	outer.Set(key, set)
	return set
}

func lookupTree(outer *bptree.BPTree, key string) *bptree.BPTree {
	set, _ := outer.Get(key).(*bptree.BPTree)
	return set
}

func hasIn(outer *bptree.BPTree, key, item string) bool {
	set := lookupTree(outer, key)
	return set != nil && set.Has(item)
}

// pageKeys returns up to count keys of the set under key, sorted, starting at
// offset: none for a negative offset or a count below 1.
func pageKeys(outer *bptree.BPTree, key string, offset, count int) []string {
	out := []string{}
	set := lookupTree(outer, key)
	if set == nil || offset < 0 || count <= 0 {
		return out
	}
	set.IterateByOffset(offset, count, func(k string, _ any) bool {
		out = append(out, k)
		return false
	})
	return out
}

// setSize returns the size of the set under key.
func setSize(outer *bptree.BPTree, key string) int {
	if set := lookupTree(outer, key); set != nil {
		return set.Size()
	}
	return 0
}

// window bounds the page [offset, offset+count) of a list of n items: start
// equals end when the page is empty (a negative offset, a count below 1, or
// an offset past the end).
func window(n, offset, count int) (start, end int) {
	if offset < 0 || count <= 0 || offset >= n {
		return 0, 0
	}
	if count > n-offset {
		return offset, n
	}
	return offset, offset + count
}

// removeFrom deletes item from the set under key, reporting whether it was
// there. An emptied set is dropped.
func removeFrom(outer *bptree.BPTree, key, item string) bool {
	set := lookupTree(outer, key)
	if set == nil {
		return false
	}
	if _, removed := set.Remove(item); !removed {
		return false
	}
	if set.Size() == 0 {
		outer.Remove(key)
	}
	return true
}
