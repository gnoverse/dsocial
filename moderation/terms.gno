package moderation

import (
	"chain"
	"crypto/sha256"
	"encoding/hex"
)

// MaxTermsLen is the longest terms text, in bytes.
const MaxTermsLen = 20000

// Terms returns the current terms text and its hash: the lowercase hex
// SHA-256 of the text. Both are empty when the terms are disabled.
func (m *Moderation) Terms() (text string, hash string) {
	return m.termsText, m.termsHash
}

// TermsEnabled reports whether accepting the terms is required, that is
// whether the terms text is not empty.
func (m *Moderation) TermsEnabled() bool {
	return m.termsText != ""
}

// HasAccepted reports whether addr accepted the current terms. It is true for
// everyone while the terms are disabled.
func (m *Moderation) HasAccepted(addr address) bool {
	if !m.TermsEnabled() {
		return true
	}
	gen, ok := m.accepted.Get(addr.String()).(int)
	return ok && gen == m.termsGen
}

// AcceptTerms records that the calling account accepts the current terms.
// hash must be the current terms hash, so that an account accepts the text
// it read and not one published since.
//
// rlm is the calling realm's live cur; the account is rlm.Previous().
func (m *Moderation) AcceptTerms(_ int, rlm realm, hash string) error {
	if !rlm.IsCurrent() {
		return errNotCurrent
	}
	if !m.TermsEnabled() {
		return errTermsDisabled
	}
	if hash != m.termsHash {
		return errWrongTermsHash
	}
	caller := rlm.Previous().Address()
	m.accepted.Set(caller.String(), m.termsGen)
	chain.Emit("TermsAccepted", "realm", rlm.PkgPath(), "addr", caller.String(), "hash", hash)
	return nil
}

// SetTerms publishes new terms, at most MaxTermsLen bytes; admin only. Every
// earlier acceptance stops counting, even when the text is unchanged. An
// empty text turns enforcement off.
func (m *Moderation) SetTerms(_ int, rlm realm, text string) error {
	if !rlm.IsCurrent() {
		return errNotCurrent
	}
	err := m.admin.DoByPrevious(0, rlm, "set_terms", func() error {
		if len(text) > MaxTermsLen {
			return errTermsTooLong
		}
		m.setTerms(text)
		return nil
	})
	if err != nil {
		return err
	}
	chain.Emit("TermsChanged", "realm", rlm.PkgPath(), "hash", m.termsHash)
	return nil
}

// setTerms replaces the terms and starts a new acceptance generation: an
// acceptance counts only for the generation it was made in. This resets every
// acceptance in constant time, without deleting the old entries.
func (m *Moderation) setTerms(text string) {
	m.termsText = text
	m.termsHash = termsHash(text)
	m.termsGen++
}

func termsHash(text string) string {
	if text == "" {
		return ""
	}
	sum := sha256.Sum256([]byte(text))
	return hex.EncodeToString(sum[:])
}
