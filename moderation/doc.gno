// Package moderation is a generic, realm-agnostic moderation toolkit for
// user-generated content on gno.land. A realm embeds one Moderation value to
// get reports, a moderator queue, bans, hidden content and accounts, personal
// blocks and muted words, optional terms to accept, and forbidden terms. It
// knows nothing of the embedding realm: content ids are opaque strings.
//
// # Authorities
//
// Two authorities govern a Moderation, each a list of members or, by realm
// path, a contract realm:
//   - the admin manages the moderators (SetModerators,
//     SetModeratorsContract), the terms (SetTerms), the forbidden terms
//     (SetForbiddenTerms), the reasons (SetReasons) and its own succession;
//     it may also do every moderator act;
//   - the moderators do the moderator acts.
//
// The admin is handed over in two steps: ProposeAdmins or
// ProposeAdminContract, then AcceptAdmin by the proposed authority itself
// (CancelAdminProposal drops the proposal). The current admin stays in place
// until then, so it can never go to a principal unable to act. A contract
// proposed with ProposeAdminContract must be able to call, through the
// embedding realm, every admin act it will need, not only AcceptAdmin:
// accepting alone would leave an admin that can do nothing but accept.
//
// Moderators can sanction one another and the admin's members: a ban or a
// hide does not remove authority. Only the admin changes the moderators, and
// only the admin hands over its own authority.
//
// # Acts
//
// Every act is a method taking (_ int, rlm realm, ...) and returning an error
// (the first argument is the crossing marker). The principal is always
// rlm.Previous().Address(), the caller of the embedding realm's function.
//
// User acts, open to any account: ReportContent, ReportAccount, Block,
// Unblock, Mute, Unmute, and AcceptTerms when terms are enabled.
//
// Moderator acts (moderators and admin): Ban, Unban, HideContent,
// UnhideContent, HideAccount, UnhideAccount, Dismiss. Hiding or banning a
// reported target handles its reports; Dismiss handles them without
// sanction and records a dismiss in the account's history. A permanent ban
// also hides the account, recorded and emitted as a HideAccount would be.
//
// Inputs are bounded: a timed ban lasts at most MaxBanSeconds, a moderator
// note is at most MaxNoteLen bytes, a report comment MaxCommentLen bytes, the
// terms text MaxTermsLen bytes; there are at most MaxForbiddenTerms forbidden
// terms and MaxMutedWords muted words per account, each at most MaxWordLen
// bytes. Moderator and admin acts check them once the caller is authorized.
//
// Admin acts: the authority changes above, SetTerms, SetForbiddenTerms,
// SetReasons.
//
// # Reasons
//
// Every report, sanction and dismissal gives a reason from the Moderation's
// list: DefaultReasons unless New or SetReasons gives another (at most
// MaxReasons, each 1 to MaxReasonLen bytes of a-z, 0-9, '_' and '-').
// ReasonOther keeps its rule in any list that has it: a report giving it
// needs a comment.
//
// # Reads
//
// Reads return copies and take no realm: IsBanned, ActiveBan, History,
// HistoryCount, IsHidden, IsAccountHidden, IsBlocked, Blocks, BlockCount,
// MutedWords, Pending, PendingCount, Reports, ReportedBy, ReportedCount,
// HasReported, ForbiddenTerms, CheckText, Reasons, ValidReason, the terms
// reads, and the authority descriptions. NormalizeWord and DefaultReasons are
// plain functions. The package never filters: the embedding realm decides how
// to apply bans, hidden state, blocks and muted words when it renders.
//
// The lists that grow with use are read page by page, with an offset and a
// count, beside a count of their items: History, Blocks, Pending, Reports
// and ReportedBy. A page past the end, a negative offset or a count below 1
// is empty. The bounded lists (MutedWords, ForbiddenTerms, Reasons) are read
// whole.
//
// # Events
//
// Every act emits a chain event, each with a "realm" attribute set to the
// embedding realm's path, so an indexer can tell realms apart: Reported,
// ReportsDismissed, Banned, Unbanned, ContentHidden, ContentUnhidden,
// AccountHidden, AccountUnhidden, Blocked, Unblocked, Muted, Unmuted,
// TermsChanged, TermsAccepted, AdminProposed, AdminProposalCancelled,
// AdminChanged, ModeratorsChanged, ForbiddenTermsChanged, ReasonsChanged.
//
// # Usage
//
// Keep the value in an unexported variable and wrap each act in a crossing
// function that passes its own cur:
//
//	// No terms; the default reasons.
//	var mod = moderation.New([]address{admin}, []address{moderator}, "", nil)
//
//	// posts is the realm's own data: the author comes from it, never from
//	// the caller.
//	func Report(cur realm, postID string, reason, comment string) {
//		post := posts.Get(postID) // panics when unknown
//		if err := mod.ReportContent(0, cur, postID, post.Author, reason, comment); err != nil {
//			panic(err)
//		}
//	}
//
//	func Ban(cur realm, who address, seconds int64, reason string) {
//		if err := mod.Ban(0, cur, who, seconds, reason, ""); err != nil {
//			panic(err)
//		}
//	}
//
//	func Post(cur realm, body string) {
//		if err := mod.CheckText(body); err != nil {
//			panic(err)
//		}
//		// ...
//	}
//
// # Security
//
//   - The embedding realm must never take the author of a content from the
//     caller for ReportContent or HideContent: a caller could pass someone
//     else's address to dodge the own-content check or to get a sanction
//     recorded against a victim. Look the author up in the realm's own data.
//   - Never export the *Moderation, nor a function returning it, a closure
//     over it, or an executor: whoever holds it holds every authority the
//     embedding realm has. Export only wrappers like the ones above.
//   - Authorities are paths, never values: SetModeratorsContract and
//     ProposeAdminContract take a realm path and build the contract authority
//     themselves; a realm cannot make itself its own authority.
//   - Each act refuses a call whose rlm is not the current frame
//     (rlm.IsCurrent()), so a replayed or stored realm value authorizes
//     nothing, and the principal is read from rlm only.
//   - No exported function has the signature func(realm) error, so none can
//     be mistaken for a crossing entry point.
package moderation
