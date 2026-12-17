package social

import (
	"strings"
	"testing"

	"gno.land/p/nt/testutils/v0"
	"gno.land/p/nt/uassert/v0"
	"gno.land/r/sys/users"
)

func TestRefreshName(cur realm, t *testing.T) {
	carol := testutils.TestAddress("refresh_carol")

	// Carol posts before registering a name: the realm lists her under her address.
	testing.SetRealm(testing.NewUserRealm(carol))
	AcceptTerms(cross(cur), termsHash())
	threadID := PostMessage(cross(cur), "Hello from carol")
	uassert.Equal(t, carol.String(), strings.Join(ListUsersByPrefix(carol.String(), 10), ","))

	// She registers a name, then refreshes it.
	testing.SetRealm(testing.NewCodeRealm("gno.land/r/sys/users/init"))
	if err := users.RegisterUser(cross(cur), "refreshcarol", carol); err != nil {
		t.Fatal(err.Error())
	}
	testing.SetRealm(testing.NewUserRealm(carol))
	RefreshName(cross(cur))

	uassert.Equal(t, "refreshcarol", strings.Join(ListUsersByPrefix("refreshcarol", 10), ","))
	uassert.Equal(t, "", strings.Join(ListUsersByPrefix(carol.String(), 10), ","))
	uassert.True(t, strings.Contains(GetJsonUserPostsInfo(carol), `"url": "`+gRealmPath+`:refreshcarol"`), GetJsonUserPostsInfo(carol))
	// The old links, by address, still show her thread.
	uassert.True(t, strings.Contains(Render(carol.String()+"/"+threadID.String()), "Hello from carol"))

	// Again: nothing changes.
	RefreshName(cross(cur))
	uassert.Equal(t, "refreshcarol", strings.Join(ListUsersByPrefix("refreshcarol", 10), ","))

	// She changes her name in r/sys/users: a refresh follows.
	testing.SetRealm(testing.NewCodeRealm("gno.land/r/sys/users/init"))
	if err := users.ResolveAddress(carol).UpdateName(0, cur, "refreshcarol2"); err != nil {
		t.Fatal(err.Error())
	}
	testing.SetRealm(testing.NewUserRealm(carol))
	RefreshName(cross(cur))
	uassert.Equal(t, "refreshcarol2", strings.Join(ListUsersByPrefix("refreshcarol", 10), ","))
}

func TestRefreshNameOnlyRefreshesTheSigner(cur realm, t *testing.T) {
	dave := testutils.TestAddress("refresh_dave")
	erin := testutils.TestAddress("refresh_erin")

	// Dave and Erin post before registering a name.
	for _, addr := range []address{dave, erin} {
		testing.SetRealm(testing.NewUserRealm(addr))
		AcceptTerms(cross(cur), termsHash())
		PostMessage(cross(cur), "Hello")
	}
	testing.SetRealm(testing.NewCodeRealm("gno.land/r/sys/users/init"))
	if err := users.RegisterUser(cross(cur), "refreshdave", dave); err != nil {
		t.Fatal(err.Error())
	}
	if err := users.RegisterUser(cross(cur), "refresherin", erin); err != nil {
		t.Fatal(err.Error())
	}

	// Erin's refresh leaves Dave listed under his address.
	testing.SetRealm(testing.NewUserRealm(erin))
	RefreshName(cross(cur))
	uassert.Equal(t, "refresherin", strings.Join(ListUsersByPrefix("refresherin", 10), ","))
	uassert.Equal(t, dave.String(), strings.Join(ListUsersByPrefix(dave.String(), 10), ","))
	uassert.Equal(t, "", strings.Join(ListUsersByPrefix("refreshdave", 10), ","))
}

func TestRefreshNameOfAnUnknownAccountFails(cur realm, t *testing.T) {
	nobody := testutils.TestAddress("refresh_nobody")
	testing.SetRealm(testing.NewUserRealm(nobody))
	uassert.AbortsWithMessage(t, cur, "no posts or follows for the caller", func() {
		RefreshName(cross(cur))
	})
	uassert.Equal(t, "", GetJsonUserPostsInfo(nobody))
	uassert.Equal(t, "", strings.Join(ListUsersByPrefix(nobody.String(), 10), ","))
}
