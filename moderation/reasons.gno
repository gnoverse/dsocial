package moderation

// The reasons a report, a sanction or a dismissal may give. The list is
// closed: ValidReason accepts exactly these strings, lowercase, untrimmed.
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

// ValidReason reports whether r is one of the Reason constants.
func ValidReason(r string) bool {
	switch r {
	case ReasonIllegal, ReasonViolence, ReasonHarassment, ReasonHate, ReasonSexual,
		ReasonPrivacy, ReasonSpam, ReasonCopyright, ReasonOther:
		return true
	}
	return false
}
