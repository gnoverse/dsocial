package moderation

import (
	"chain"
	"errors"

	"gno.land/p/moul/authz/v0"
	"gno.land/p/nt/avl/v0"
)

// Permanent is the ban duration of a ban that never ends.
const Permanent int64 = -1

var (
	errNotCurrent     = errors.New("moderation: realm is not the current frame")
	errNoAdmin        = errors.New("moderation: at least one admin is required")
	errInvalidAddress = errors.New("moderation: invalid address")
	errTermsDisabled  = errors.New("moderation: terms are disabled")
	errWrongTermsHash = errors.New("moderation: hash does not match the current terms")
)

// Moderation holds a realm's moderation state and the two authorities that
// govern it. A realm creates one with New, keeps it in an unexported
// variable, and calls its methods from its own crossing functions, passing
// its live cur.
//
// Two authorities:
//   - the admin manages the moderators, sets the terms, and transfers its
//     own authority; it may also do every moderator act;
//   - the moderators do the moderation acts.
//
// Each starts as a list of member addresses and can be handed to a contract
// (a realm path) that calls the embedding realm itself.
type Moderation struct {
	admin      *authz.Authorizer
	moderators *authz.Authorizer

	termsText string
	termsHash string
	termsGen  int       // bumped by every SetTerms; see setTerms
	accepted  *avl.Tree // address string -> termsGen at acceptance (int)
}

// New returns a Moderation whose admin and moderators are the given member
// addresses, with the given terms text (empty: terms disabled). It panics on
// an invalid address. With no admin, the admin authority can never act.
func New(admins []address, moderators []address, termsText string) *Moderation {
	assertValidAddresses(admins)
	assertValidAddresses(moderators)
	m := &Moderation{
		admin:      authz.NewWithMembers(admins...),
		moderators: authz.NewWithMembers(moderators...),
		accepted:   avl.NewTree(),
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

// SetAdmins replaces the admin authority by the given members; admin only.
// The list may not be empty: an instance without an admin cannot be
// recovered.
//
// rlm is the calling realm's live cur; the principal is rlm.Previous().
func (m *Moderation) SetAdmins(_ int, rlm realm, addrs []address) error {
	if !rlm.IsCurrent() {
		return errNotCurrent
	}
	if len(addrs) == 0 {
		return errNoAdmin
	}
	if !validAddresses(addrs) {
		return errInvalidAddress
	}
	return m.setAdmin(0, rlm, "set_admins", func() *authz.Authorizer {
		return authz.NewWithMembers(addrs...)
	})
}

// TransferAdminToContract hands the admin authority to the realm at path:
// from then on only calls from that realm (its address as rlm.Previous())
// are admin acts. Admin only. It takes a path, never an authority value, so
// the installed authority is always the canonical contract authority. A
// malformed path panics.
func (m *Moderation) TransferAdminToContract(_ int, rlm realm, path string) error {
	if !rlm.IsCurrent() {
		return errNotCurrent
	}
	return m.setAdmin(0, rlm, "transfer_admin", func() *authz.Authorizer {
		return contractAuthorizer(path)
	})
}

// SetModerators replaces the moderators authority by the given members
// (possibly none); admin only.
func (m *Moderation) SetModerators(_ int, rlm realm, addrs []address) error {
	if !rlm.IsCurrent() {
		return errNotCurrent
	}
	if !validAddresses(addrs) {
		return errInvalidAddress
	}
	return m.setModerators(0, rlm, "set_moderators", func() *authz.Authorizer {
		return authz.NewWithMembers(addrs...)
	})
}

// SetModeratorsContract hands the moderators authority to the realm at path;
// admin only. A malformed path panics.
func (m *Moderation) SetModeratorsContract(_ int, rlm realm, path string) error {
	if !rlm.IsCurrent() {
		return errNotCurrent
	}
	return m.setModerators(0, rlm, "set_moderators_contract", func() *authz.Authorizer {
		return contractAuthorizer(path)
	})
}

func (m *Moderation) setAdmin(_ int, rlm realm, title string, next func() *authz.Authorizer) error {
	err := m.admin.DoByPrevious(0, rlm, title, func() error {
		m.admin = next()
		return nil
	})
	if err != nil {
		return err
	}
	chain.Emit("AdminChanged", "authority", m.admin.String())
	return nil
}

func (m *Moderation) setModerators(_ int, rlm realm, title string, next func() *authz.Authorizer) error {
	err := m.admin.DoByPrevious(0, rlm, title, func() error {
		m.moderators = next()
		return nil
	})
	if err != nil {
		return err
	}
	chain.Emit("ModeratorsChanged", "authority", m.moderators.String())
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
// principal is that realm's address is authorized. It panics on a malformed
// path.
func contractAuthorizer(path string) *authz.Authorizer {
	return authz.NewWithAuthority(authz.NewContractAuthority(path,
		func(_ string, a authz.PrivilegedAction) error { return a() }))
}

func validAddresses(addrs []address) bool {
	for _, a := range addrs {
		if !a.IsValid() {
			return false
		}
	}
	return true
}

func assertValidAddresses(addrs []address) {
	if !validAddresses(addrs) {
		panic(errInvalidAddress.Error())
	}
}
