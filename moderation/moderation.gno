package moderation

import (
	"chain"
	"errors"
	"strings"
	"time"

	"gno.land/p/moul/authz/v0"
	"gno.land/p/nt/bptree/v0"
)

// Permanent is the ban duration of a ban that never ends.
const Permanent int64 = -1

var (
	errNotCurrent     = errors.New("moderation: realm is not the current frame")
	errNoAdmin        = errors.New("moderation: at least one admin is required")
	errInvalidAddress = errors.New("moderation: invalid address")
	errNotRealmPath   = errors.New("moderation: not a realm path")
	errOwnRealmPath   = errors.New("moderation: the authority cannot be the embedding realm itself")
	errNoProposal     = errors.New("moderation: no pending admin proposal")
	errTermsDisabled  = errors.New("moderation: terms are disabled")
	errWrongTermsHash = errors.New("moderation: hash does not match the current terms")
	errTermsTooLong   = errors.New("moderation: terms are longer than 20000 bytes")
)

// Moderation holds a realm's moderation state and the two authorities that
// govern it. A realm creates one with New, keeps it in an unexported
// variable, and calls its methods from its own crossing functions, passing
// its live cur.
//
// Two authorities:
//   - the admin manages the moderators, sets the terms, and hands its own
//     authority over; it may also do every moderator act;
//   - the moderators do the moderation acts.
//
// Each starts as a list of member addresses and can be given to a contract
// (another realm, by path) that calls the embedding realm itself. The admin
// is handed over in two steps, proposal then acceptance by the new admin, so
// it can never be given to a principal unable to act. The moderators are set
// in one step: the admin can always set them again.
//
// Every event carries a "realm" attribute, the path of the embedding realm.
type Moderation struct {
	admin        *authz.Authorizer
	moderators   *authz.Authorizer
	pendingAdmin *authz.Authorizer // proposed admin authority; nil when none

	termsText string
	termsHash string
	termsGen  int            // bumped by every SetTerms; see setTerms
	accepted  *bptree.BPTree // address string -> termsGen at acceptance (int)

	blocks *bptree.BPTree // blocker address string -> *bptree.BPTree (blocked address string -> true)
	muted  *bptree.BPTree // account address string -> *bptree.BPTree (muted word -> true)

	bans       *bptree.BPTree // address string -> Sanction (the ban in force or lapsed)
	history    *bptree.BPTree // address string -> []Sanction, oldest first
	hidden     *bptree.BPTree // content id -> address string of its author
	hiddenAccs *bptree.BPTree // address string -> true

	reports    *bptree.BPTree // target key -> *reportedTarget
	pending    *bptree.BPTree // pendingKey (newest first) -> target key, pending targets only
	reportedBy *bptree.BPTree // reporter address string -> *bptree.BPTree (target key -> true)

	forbidden []string // normalized forbidden terms
	reasons   []string // the reasons reports, sanctions and dismissals may give
}

// ModerationState is used to return from GetModerationState.
type ModerationState struct {
	Accepted     bool
	TermsEnabled bool
	Banned       bool
	BanPermanent bool
	// RFC3339 UTC, "" if not banned or permanent.
	BanUntil  string
	BanReason string
	Blocks    []address
	Muted     []string
	// `content:<userPostsAddr>/<threadID>/<postID>` or `account:<bech32>`.
	Reported      []string
	AccountHidden bool
}

// New returns a Moderation whose admin and moderators are the given member
// addresses, with the given terms text (empty: terms disabled) and reasons
// (none: DefaultReasons; else as SetReasons accepts them). It panics without
// an admin, on an invalid address, on a terms text longer than MaxTermsLen
// bytes, or on reasons SetReasons would refuse.
func New(admins []address, moderators []address, termsText string, reasons []string) *Moderation {
	if len(admins) == 0 {
		panic(errNoAdmin.Error())
	}
	if !validAddresses(admins) || !validAddresses(moderators) {
		panic(errInvalidAddress.Error())
	}
	if len(termsText) > MaxTermsLen {
		panic(errTermsTooLong.Error())
	}
	if len(reasons) == 0 {
		reasons = DefaultReasons()
	}
	reasons, err := checkReasons(reasons)
	if err != nil {
		panic(err.Error())
	}
	m := &Moderation{
		admin:      authz.NewWithMembers(admins...),
		moderators: authz.NewWithMembers(moderators...),
		accepted:   bptree.NewBPTree32(),
		blocks:     bptree.NewBPTree32(),
		muted:      bptree.NewBPTree32(),
		bans:       bptree.NewBPTree32(),
		history:    bptree.NewBPTree32(),
		hidden:     bptree.NewBPTree32(),
		hiddenAccs: bptree.NewBPTree32(),
		reports:    bptree.NewBPTree32(),
		pending:    bptree.NewBPTree32(),
		reportedBy: bptree.NewBPTree32(),
		reasons:    reasons,
	}
	m.setTerms(termsText)
	return m
}

// AdminAuthority describes the admin authority.
func (m *Moderation) AdminAuthority() string {
	return m.admin.String()
}

// ModeratorAuthority describes the moderators authority.
func (m *Moderation) ModeratorAuthority() string {
	return m.moderators.String()
}

// PendingAdmin describes the proposed admin authority, or is empty when no
// proposal is pending.
func (m *Moderation) PendingAdmin() string {
	if m.pendingAdmin == nil {
		return ""
	}
	return m.pendingAdmin.String()
}

// ProposeAdmins proposes the given members as the new admin; admin only.
// The current admin stays in place until one of them calls AcceptAdmin. A
// new proposal replaces a pending one. The list may not be empty.
//
// rlm is the calling realm's live cur; the principal is rlm.Previous().
func (m *Moderation) ProposeAdmins(_ int, rlm realm, addrs []address) error {
	if !rlm.IsCurrent() {
		return errNotCurrent
	}
	return m.propose(0, rlm, "propose_admins", func() (*authz.Authorizer, error) {
		if len(addrs) == 0 {
			return nil, errNoAdmin
		}
		if !validAddresses(addrs) {
			return nil, errInvalidAddress
		}
		return authz.NewWithMembers(addrs...), nil
	})
}

// ProposeAdminContract proposes the realm at path as the new admin; admin
// only. Once that realm calls AcceptAdmin, only calls from it are admin acts.
// The path must be another /r/ realm than the embedding one. It takes a path,
// never an authority value, so the installed authority is always the
// canonical contract authority.
func (m *Moderation) ProposeAdminContract(_ int, rlm realm, path string) error {
	if !rlm.IsCurrent() {
		return errNotCurrent
	}
	return m.propose(0, rlm, "propose_admin_contract", func() (*authz.Authorizer, error) {
		if err := checkContractPath(0, rlm, path); err != nil {
			return nil, err
		}
		return contractAuthorizer(path), nil
	})
}

// CancelAdminProposal drops the pending admin proposal; admin only.
func (m *Moderation) CancelAdminProposal(_ int, rlm realm) error {
	if !rlm.IsCurrent() {
		return errNotCurrent
	}
	err := m.admin.DoByPrevious(0, rlm, "cancel_admin_proposal", func() error {
		if m.pendingAdmin == nil {
			return errNoProposal
		}
		m.pendingAdmin = nil
		return nil
	})
	if err != nil {
		return err
	}
	chain.Emit("AdminProposalCancelled", "realm", rlm.PkgPath())
	return nil
}

// AcceptAdmin installs the pending admin proposal. The caller must be the
// proposed authority itself: one of the proposed members, or a call from the
// proposed contract realm. The proposal authorizes its own acceptance, with
// the same rule it will apply as the admin.
func (m *Moderation) AcceptAdmin(_ int, rlm realm) error {
	if !rlm.IsCurrent() {
		return errNotCurrent
	}
	next := m.pendingAdmin
	if next == nil {
		return errNoProposal
	}
	err := next.DoByPrevious(0, rlm, "accept_admin", func() error {
		m.admin = next
		m.pendingAdmin = nil
		return nil
	})
	if err != nil {
		return err
	}
	chain.Emit("AdminChanged", "realm", rlm.PkgPath(), "authority", m.admin.String())
	return nil
}

// SetModerators replaces the moderators authority by the given members
// (possibly none); admin only.
func (m *Moderation) SetModerators(_ int, rlm realm, addrs []address) error {
	if !rlm.IsCurrent() {
		return errNotCurrent
	}
	return m.setModerators(0, rlm, "set_moderators", func() (*authz.Authorizer, error) {
		if !validAddresses(addrs) {
			return nil, errInvalidAddress
		}
		return authz.NewWithMembers(addrs...), nil
	})
}

// SetModeratorsContract gives the moderators authority to the realm at path;
// admin only. The path must be another /r/ realm than the embedding one.
func (m *Moderation) SetModeratorsContract(_ int, rlm realm, path string) error {
	if !rlm.IsCurrent() {
		return errNotCurrent
	}
	return m.setModerators(0, rlm, "set_moderators_contract", func() (*authz.Authorizer, error) {
		if err := checkContractPath(0, rlm, path); err != nil {
			return nil, err
		}
		return contractAuthorizer(path), nil
	})
}

// GetModerationState returns what the app needs to know about addr.
// The returned object is safe, having no pointers to existing data.
func (m *Moderation) GetModerationState(addr address) *ModerationState {
	ban, banned := m.ActiveBan(addr)
	banUntil, banReason := "", ""
	if banned {
		banReason = ban.Reason
		if !ban.Permanent {
			banUntil = rfc3339(ban.Until)
		}
	}

	return &ModerationState{
		Accepted:     m.HasAccepted(addr),
		TermsEnabled: m.TermsEnabled(),
		Banned:       banned,
		BanPermanent: banned && ban.Permanent,
		BanUntil:     banUntil,
		BanReason:    banReason,
		// Blocks already makes a fresh slice.
		Blocks: m.Blocks(addr, 0, m.BlockCount(addr)),
		// MutedWords already makes a fresh slice.
		Muted: m.MutedWords(addr),
		// ReportedBy uses pageKeys which already makes a fresh slice.
		Reported:      m.ReportedBy(addr, 0, m.ReportedCount(addr)),
		AccountHidden: m.IsAccountHidden(addr),
	}
}

func rfc3339(t time.Time) string {
	return t.UTC().Format(time.RFC3339)
}

// propose authorizes the admin, then builds and stores the proposal. Input is
// validated only once the caller is authorized.
func (m *Moderation) propose(_ int, rlm realm, title string, build func() (*authz.Authorizer, error)) error {
	err := m.admin.DoByPrevious(0, rlm, title, func() error {
		next, err := build()
		if err != nil {
			return err
		}
		m.pendingAdmin = next
		return nil
	})
	if err != nil {
		return err
	}
	chain.Emit("AdminProposed", "realm", rlm.PkgPath(), "authority", m.pendingAdmin.String())
	return nil
}

func (m *Moderation) setModerators(_ int, rlm realm, title string, build func() (*authz.Authorizer, error)) error {
	err := m.admin.DoByPrevious(0, rlm, title, func() error {
		next, err := build()
		if err != nil {
			return err
		}
		m.moderators = next
		return nil
	})
	if err != nil {
		return err
	}
	chain.Emit("ModeratorsChanged", "realm", rlm.PkgPath(), "authority", m.moderators.String())
	return nil
}

// authorizeModerator runs action once if the principal (rlm.Previous()) is
// authorized by the moderators authority or, failing that, by the admin
// authority. The admin is tried only when the moderators authority refused
// without running the action: an error returned by the action itself is
// returned as is, never retried.
func (m *Moderation) authorizeModerator(_ int, rlm realm, title string, action func() error) error {
	if !rlm.IsCurrent() {
		return errNotCurrent
	}
	ran := false
	run := func() error {
		ran = true
		return action()
	}
	err := m.moderators.DoByPrevious(0, rlm, title, run)
	if err == nil || ran {
		return err
	}
	return m.admin.DoByPrevious(0, rlm, title, run)
}

// contractAuthorizer makes the realm at path the authority: only a call whose
// principal is that realm's address is authorized (authz's contract-identity
// rule). path must have passed checkContractPath.
func contractAuthorizer(path string) *authz.Authorizer {
	return authz.NewWithAuthority(authz.NewContractAuthority(path,
		func(_ string, a authz.PrivilegedAction) error { return a() }))
}

// checkContractPath refuses a path that is not an /r/ realm path, and the
// embedding realm's own path: as its own authority, the realm would
// authorize whatever it calls itself.
func checkContractPath(_ int, rlm realm, path string) error {
	if !validRealmPath(path) {
		return errNotRealmPath
	}
	if path == rlm.PkgPath() {
		return errOwnRealmPath
	}
	return nil
}

// validRealmPath reports whether path is "<domain>/r/<name>[/...]", each
// segment made of [a-z0-9] with '_', '.', '-' allowed inside (the segment
// rule of authz.NewContractAuthority, so a valid path never makes it panic).
func validRealmPath(path string) bool {
	segs := strings.Split(path, "/")
	if len(segs) < 3 || segs[1] != "r" {
		return false
	}
	for _, seg := range segs {
		if !validPathSegment(seg) {
			return false
		}
	}
	return true
}

func validPathSegment(seg string) bool {
	if seg == "" {
		return false
	}
	for i := 0; i < len(seg); i++ {
		switch c := seg[i]; {
		case c >= 'a' && c <= 'z', c >= '0' && c <= '9':
		case c == '_' || c == '.' || c == '-':
			if i == 0 || i == len(seg)-1 {
				return false
			}
		default:
			return false
		}
	}
	return true
}

func validAddresses(addrs []address) bool {
	for _, a := range addrs {
		if !a.IsValid() {
			return false
		}
	}
	return true
}
