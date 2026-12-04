package moderation

import (
	"chain"
	"errors"
	"strconv"
	"strings"
	"unicode"
	"unicode/utf8"
)

// MaxForbiddenTerms is the most forbidden terms SetForbiddenTerms takes.
const MaxForbiddenTerms = 200

var (
	errForbiddenTerm    = errors.New("moderation: forbidden term")
	errTooManyForbidden = errors.New("moderation: too many forbidden terms (200 at most)")
)

// SetForbiddenTerms replaces the forbidden terms by the given ones, at most
// MaxForbiddenTerms, each normalized like a muted word (see NormalizeWord);
// admin only. An empty list is allowed and disables the check. Nothing
// changes when a term or the list is refused.
func (m *Moderation) SetForbiddenTerms(_ int, rlm realm, terms []string) error {
	if !rlm.IsCurrent() {
		return errNotCurrent
	}
	err := m.admin.DoByPrevious(0, rlm, "set_forbidden_terms", func() error {
		if len(terms) > MaxForbiddenTerms {
			return errTooManyForbidden
		}
		next := make([]string, 0, len(terms))
		seen := map[string]bool{}
		for _, t := range terms {
			w, err := NormalizeWord(t)
			if err != nil {
				return err
			}
			if !seen[w] {
				seen[w] = true
				next = append(next, w)
			}
		}
		m.forbidden = next
		return nil
	})
	if err != nil {
		return err
	}
	chain.Emit("ForbiddenTermsChanged", "realm", rlm.PkgPath(),
		"count", strconv.Itoa(len(m.forbidden)))
	return nil
}

// ForbiddenTerms returns a copy of the forbidden terms, normalized, in the
// order they were set.
func (m *Moderation) ForbiddenTerms() []string {
	out := make([]string, len(m.forbidden))
	copy(out, m.forbidden)
	return out
}

// CheckText is nil when no term is forbidden or body contains none; else it
// is an error naming the first listed term found in body as a whole word,
// ignoring case. The embedding realm calls it on text before storing it.
func (m *Moderation) CheckText(body string) error {
	if len(m.forbidden) == 0 {
		return nil
	}
	lower := strings.ToLower(body)
	for _, term := range m.forbidden {
		if containsWord(lower, term) {
			return errors.New(errForbiddenTerm.Error() + ": " + term)
		}
	}
	return nil
}

// containsWord reports whether term occurs in s, bounded on both sides by
// the string ends or a character that is neither a letter nor a digit.
func containsWord(s, term string) bool {
	for from := 0; from <= len(s)-len(term); {
		i := strings.Index(s[from:], term)
		if i < 0 {
			return false
		}
		start := from + i
		end := start + len(term)
		if wordEdge(s[:start], true) && wordEdge(s[end:], false) {
			return true
		}
		from = start + 1
	}
	return false
}

// wordEdge reports whether the rune next to the cut (the last rune of before,
// or the first of after) is not part of a word. It decodes one rune only.
func wordEdge(s string, before bool) bool {
	if s == "" {
		return true
	}
	var r rune
	if before {
		r, _ = utf8.DecodeLastRuneInString(s)
	} else {
		r, _ = utf8.DecodeRuneInString(s)
	}
	return !unicode.IsLetter(r) && !unicode.IsDigit(r)
}
