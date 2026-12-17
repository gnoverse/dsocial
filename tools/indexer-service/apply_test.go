package main

import (
	"testing"

	"go.uber.org/zap"
)

// The tx-indexer's pkg_path filter lets other transactions through (seen on onyx-1 with
// gnolang/tx-indexer 0852288): only the realm's calls must be indexed.
func TestApplyTxIgnoresOtherRealms(t *testing.T) {
	s := &indexerService{logger: zap.NewNop(), realm: testRealm, replies: newHub[*postReply](zap.NewNop(), "StreamPostReply"), reports: newHub[*report](zap.NewNop(), "StreamReport")}
	ix := newIndex(testRealm)

	callIn := func(pkgPath, fn string, args ...string) []CallInfoMessagesTransactionMessage {
		return []CallInfoMessagesTransactionMessage{{
			Value: &CallInfoMessagesTransactionMessageValueMsgCall{Pkg_path: pkgPath, Func: fn, Caller: alice, Args: args},
		}}
	}
	none := CallInfoResponseTransactionResponse{Data: "\n\n"}

	s.applyTx(ix, txPosition{}, callIn(testRealm, "Follow", bob), CallInfoResponseTransactionResponse{Data: postID("1")}, false)
	// Another realm's Unfollow, and a message the tx-indexer can't decode.
	s.applyTx(ix, txPosition{}, callIn("gno.land/r/someone/social", "Unfollow", bob), none, false)
	s.applyTx(ix, txPosition{}, []CallInfoMessagesTransactionMessage{{Value: &CallInfoMessagesTransactionMessageValueUnexpectedMessage{}}}, none, false)

	mustApply(t, ix, call{Func: "PostMessage", Caller: bob, Data: postID("2")})
	if got := homeIDs(t, ix, alice); !equalIDs(got, []uint64{2}) {
		t.Errorf("alice's home posts = %v, want [2]: another realm's Unfollow was applied", got)
	}
}

// applyTx does not publish: sync publishes once the index holding the effects is visible, so that a
// client which reads the index on receiving an effect finds it there.
func TestApplyTxReturnsOnlyNewEffectsWithoutPublishing(t *testing.T) {
	s := &indexerService{logger: zap.NewNop(), realm: testRealm, replies: newHub[*postReply](zap.NewNop(), "StreamPostReply"), reports: newHub[*report](zap.NewNop(), "StreamReport")}
	ix := newIndex(testRealm)
	reports, unsubscribe := s.reports.subscribe()
	defer unsubscribe()

	report := func(reason string) []CallInfoMessagesTransactionMessage {
		return []CallInfoMessagesTransactionMessage{{
			Value: &CallInfoMessagesTransactionMessageValueMsgCall{Pkg_path: testRealm, Func: "ReportAccount", Caller: alice, Args: []string{bob, reason, ""}},
		}}
	}
	none := CallInfoResponseTransactionResponse{Data: "\n\n"}
	if got := s.applyTx(ix, txPosition{1, 0}, report("spam"), none, false); len(got) != 0 {
		t.Errorf("effects of an old transaction = %+v, want none", got)
	}
	got := s.applyTx(ix, txPosition{2, 0}, report("hate"), none, true)
	if len(got) != 1 || got[0].report == nil || got[0].report.Reason != "hate" {
		t.Errorf("effects of a new transaction = %+v, want the hate report", got)
	}
	select {
	case r := <-reports:
		t.Errorf("applyTx published %+v", r)
	default:
	}

	s.publish(got)
	select {
	case r := <-reports:
		if r.Reason != "hate" {
			t.Errorf("published %+v, want the hate report", r)
		}
	default:
		t.Error("publish did not publish the report")
	}
}
