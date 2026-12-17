package moderation

import (
	"chain"
	"errors"
	"strings"
)

// The default reasons, those of DefaultReasons. ReasonOther keeps its rule in
// any list that has it: a report giving it needs a comment.
const (
	ReasonIllegal    = "illegal"
	ReasonViolence   = "violence"
	ReasonHarassment = "harassment"
	ReasonHate       = "hate"
	ReasonSexual     = "sexual"
	ReasonPrivacy    = "privacy"
	ReasonSpam       = "spam"
	ReasonCopyright  = "copyright"
	ReasonOther      = "other"
)

const (
	// MaxReasons is the most reasons a Moderation may have.
	MaxReasons = 50
	// MaxReasonLen is the longest reason, in bytes.
	MaxReasonLen = 32
)

var (
	errTooManyReasons  = errors.New("moderation: more than 50 reasons")
	errBadReasonName   = errors.New("moderation: a reason is 1 to 32 bytes of a-z, 0-9, _ and -")
	errDuplicateReason = errors.New("moderation: duplicate reason")
)

// DefaultReasons returns the reasons New uses when given none: the Reason
// constants, ReasonOther last.
func DefaultReasons() []string {
	return []string{ReasonIllegal, ReasonViolence, ReasonHarassment, ReasonHate, ReasonSexual,
		ReasonPrivacy, ReasonSpam, ReasonCopyright, ReasonOther}
}

// Reasons returns a copy of the reasons a report, a sanction or a dismissal
// may give, in the order they were set.
func (m *Moderation) Reasons() []string {
	out := make([]string, len(m.reasons))
	copy(out, m.reasons)
	return out
}

// ValidReason reports whether r is one of m's reasons, exactly: lowercase and
// untrimmed.
func (m *Moderation) ValidReason(r string) bool {
	for _, x := range m.reasons {
		if x == r {
			return true
		}
	}
	return false
}

// SetReasons replaces the reasons by the given ones, in that order; admin
// only. There must be 1 to MaxReasons of them, distinct, each 1 to
// MaxReasonLen bytes of a-z, 0-9, '_' and '-'. Reports and sanctions already
// recorded keep the reason they gave. Nothing changes when the list is
// refused.
//
// rlm is the calling realm's live cur; the principal is rlm.Previous().
func (m *Moderation) SetReasons(_ int, rlm realm, reasons []string) error {
	if !rlm.IsCurrent() {
		return errNotCurrent
	}
	err := m.admin.DoByPrevious(0, rlm, "set_reasons", func() error {
		next, err := checkReasons(reasons)
		if err != nil {
			return err
		}
		m.reasons = next
		return nil
	})
	if err != nil {
		return err
	}
	chain.Emit("ReasonsChanged", "realm", rlm.PkgPath(), "reasons", strings.Join(m.reasons, ","))
	return nil
}

// checkReasons returns a copy of reasons if they make a valid list.
func checkReasons(reasons []string) ([]string, error) {
	if len(reasons) == 0 {
		return nil, errBadReasonName
	}
	if len(reasons) > MaxReasons {
		return nil, errTooManyReasons
	}
	seen := map[string]bool{}
	out := make([]string, 0, len(reasons))
	for _, r := range reasons {
		if !validReasonName(r) {
			return nil, errBadReasonName
		}
		if seen[r] {
			return nil, errDuplicateReason
		}
		seen[r] = true
		out = append(out, r)
	}
	return out, nil
}

func validReasonName(r string) bool {
	if len(r) == 0 || len(r) > MaxReasonLen {
		return false
	}
	for i := 0; i < len(r); i++ {
		c := r[i]
		if !(c >= 'a' && c <= 'z' || c >= '0' && c <= '9' || c == '_' || c == '-') {
			return false
		}
	}
	return true
}
