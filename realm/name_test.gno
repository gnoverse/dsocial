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

	// She registers a name; anyone refreshes it.
	testing.SetRealm(testing.NewCodeRealm("gno.land/r/sys/users/init"))
	if err := users.RegisterUser(cross(cur), "refreshcarol", carol); err != nil {
		t.Fatal(err.Error())
	}
	testing.SetRealm(testing.NewUserRealm(testutils.TestAddress("refresh_anyone")))
	RefreshName(cross(cur), carol)

	uassert.Equal(t, "refreshcarol", strings.Join(ListUsersByPrefix("refreshcarol", 10), ","))
	uassert.Equal(t, "", strings.Join(ListUsersByPrefix(carol.String(), 10), ","))
	uassert.True(t, strings.Contains(GetJsonUserPostsInfo(carol), `"url": "`+gRealmPath+`:refreshcarol"`), GetJsonUserPostsInfo(carol))
	// The old links, by address, still show her thread.
	uassert.True(t, strings.Contains(Render(carol.String()+"/"+threadID.String()), "Hello from carol"))

	// Again: nothing changes.
	RefreshName(cross(cur), carol)
	uassert.Equal(t, "refreshcarol", strings.Join(ListUsersByPrefix("refreshcarol", 10), ","))

	// She changes her name in r/sys/users: a refresh follows.
	testing.SetRealm(testing.NewCodeRealm("gno.land/r/sys/users/init"))
	if err := users.ResolveAddress(carol).UpdateName(0, cur, "refreshcarol2"); err != nil {
		t.Fatal(err.Error())
	}
	testing.SetRealm(testing.NewUserRealm(testutils.TestAddress("refresh_anyone")))
	RefreshName(cross(cur), carol)
	uassert.Equal(t, "refreshcarol2", strings.Join(ListUsersByPrefix("refreshcarol", 10), ","))
}

func TestRefreshNameOfAnUnknownAccountDoesNothing(cur realm, t *testing.T) {
	nobody := testutils.TestAddress("refresh_nobody")
	testing.SetRealm(testing.NewUserRealm(testutils.TestAddress("refresh_anyone")))
	RefreshName(cross(cur), nobody)
	uassert.Equal(t, "", GetJsonUserPostsInfo(nobody))
	uassert.Equal(t, "", strings.Join(ListUsersByPrefix(nobody.String(), 10), ","))
}
