package main

import (
	"testing"

	"go.uber.org/zap"
)

// The tx-indexer's pkg_path filter lets other transactions through (seen on onyx-1 with
// gnolang/tx-indexer 0852288): only the realm's calls must be indexed.
func TestApplyTxIgnoresOtherRealms(t *testing.T) {
	s := &indexerService{logger: zap.NewNop(), realm: testRealm, replies: newReplyHub(zap.NewNop())}
	ix := newIndex(testRealm)

	callIn := func(pkgPath, fn string, args ...string) []CallInfoMessagesTransactionMessage {
		return []CallInfoMessagesTransactionMessage{{
			Value: &CallInfoMessagesTransactionMessageValueMsgCall{Pkg_path: pkgPath, Func: fn, Caller: alice, Args: args},
		}}
	}
	none := CallInfoResponseTransactionResponse{Data: "\n\n"}

	s.applyTx(ix, callIn(testRealm, "Follow", bob), CallInfoResponseTransactionResponse{Data: postID("1")}, false)
	// Another realm's Unfollow, and a message the tx-indexer can't decode.
	s.applyTx(ix, callIn("gno.land/r/someone/social", "Unfollow", bob), none, false)
	s.applyTx(ix, []CallInfoMessagesTransactionMessage{{Value: &CallInfoMessagesTransactionMessageValueUnexpectedMessage{}}}, none, false)

	mustApply(t, ix, call{Func: "PostMessage", Caller: bob, Data: postID("2")})
	if got := homeIDs(t, ix, alice); !equalIDs(got, []uint64{2}) {
		t.Errorf("alice's home posts = %v, want [2]: another realm's Unfollow was applied", got)
	}
}
