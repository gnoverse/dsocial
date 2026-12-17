package main

import (
	"context"
	"testing"
	"time"

	"connectrpc.com/connect"
	"go.uber.org/zap"
)

// reportStream runs streamReports in the background and collects what it sends.
type reportStream struct {
	sent   chan txPosition
	done   chan error
	cancel func()
}

func newReportTestService(ix *index) *indexerService {
	s := &indexerService{logger: zap.NewNop(), realm: testRealm, ctx: context.Background(),
		replies: newHub[*postReply](zap.NewNop(), "StreamPostReply"), reports: newHub[*report](zap.NewNop(), "StreamReport")}
	if ix != nil {
		s.index.Store(ix)
	}
	return s
}

func startReportStream(t *testing.T, s *indexerService, since *txPosition) *reportStream {
	t.Helper()
	ctx, cancel := context.WithCancel(context.Background())
	rs := &reportStream{sent: make(chan txPosition, 10), done: make(chan error, 1), cancel: cancel}
	go func() {
		rs.done <- s.streamReports(ctx, since, func(r *report) error {
			rs.sent <- r.Pos
			return nil
		})
	}()
	// Wait for the subscription.
	for i := 0; ; i++ {
		s.reports.mu.Lock()
		n := len(s.reports.subscribers)
		s.reports.mu.Unlock()
		if n > 0 {
			break
		}
		if i == 1000 {
			t.Fatal("streamReports did not subscribe")
		}
		time.Sleep(time.Millisecond)
	}
	return rs
}

func (rs *reportStream) next(t *testing.T) txPosition {
	t.Helper()
	select {
	case p := <-rs.sent:
		return p
	case <-time.After(time.Second):
		t.Fatal("no report sent")
		return txPosition{}
	}
}

func (rs *reportStream) nothingMore(t *testing.T) {
	t.Helper()
	select {
	case p := <-rs.sent:
		t.Errorf("unexpected report at %v", p)
	case <-time.After(50 * time.Millisecond):
	}
}

func indexWithReports(t *testing.T, positions ...txPosition) *index {
	ix := newIndex(testRealm)
	for _, pos := range positions {
		mustApply(t, ix, call{Func: "ReportAccount", Caller: alice, Args: []string{bob, "spam", ""}, Pos: pos})
	}
	return ix
}

func TestStreamReportsReplaysThenGoesLive(t *testing.T) {
	s := newReportTestService(indexWithReports(t, txPosition{5, 0}, txPosition{6, 0}))
	rs := startReportStream(t, s, &txPosition{5, 0})
	defer rs.cancel()

	if p := rs.next(t); p != (txPosition{6, 0}) {
		t.Errorf("replayed %v, want {6 0}", p)
	}
	s.reports.publish(&report{Pos: txPosition{7, 0}})
	if p := rs.next(t); p != (txPosition{7, 0}) {
		t.Errorf("live %v, want {7 0}", p)
	}
	rs.nothingMore(t)
}

// A report indexed after the subscription and before the replay is read comes both from the
// replay and from the hub: it is sent once.
func TestStreamReportsSendsAReportOnlyOnce(t *testing.T) {
	s := newReportTestService(indexWithReports(t, txPosition{5, 0}, txPosition{6, 0}))
	rs := startReportStream(t, s, &txPosition{5, 0})
	defer rs.cancel()

	if p := rs.next(t); p != (txPosition{6, 0}) {
		t.Errorf("replayed %v, want {6 0}", p)
	}
	s.reports.publish(&report{Pos: txPosition{6, 0}})
	s.reports.publish(&report{Pos: txPosition{7, 0}})
	if p := rs.next(t); p != (txPosition{7, 0}) {
		t.Errorf("live %v, want {7 0}", p)
	}
	rs.nothingMore(t)
}

func TestStreamReportsWithoutPositionIsLiveOnly(t *testing.T) {
	s := newReportTestService(indexWithReports(t, txPosition{5, 0}))
	rs := startReportStream(t, s, nil)
	defer rs.cancel()

	s.reports.publish(&report{Pos: txPosition{6, 0}})
	if p := rs.next(t); p != (txPosition{6, 0}) {
		t.Errorf("live %v, want {6 0}", p)
	}
	rs.nothingMore(t)
}

func TestStreamReportsWhileStarting(t *testing.T) {
	s := newReportTestService(nil)
	err := s.streamReports(context.Background(), &txPosition{5, 0}, func(*report) error { return nil })
	if connect.CodeOf(err) != connect.CodeUnavailable {
		t.Errorf("err = %v, want CodeUnavailable", err)
	}
}

func TestStreamReportsCutOff(t *testing.T) {
	s := newReportTestService(newIndex(testRealm))
	release := make(chan struct{})
	first := make(chan struct{})
	done := make(chan error, 1)
	calls := 0
	go func() {
		// The client is stuck on the first report: the hub fills up and cuts it off.
		done <- s.streamReports(context.Background(), nil, func(*report) error {
			calls++
			if calls == 1 {
				close(first)
				<-release
			}
			return nil
		})
	}()
	for i := 0; ; i++ {
		s.reports.mu.Lock()
		n := len(s.reports.subscribers)
		s.reports.mu.Unlock()
		if n > 0 {
			break
		}
		if i == 1000 {
			t.Fatal("streamReports did not subscribe")
		}
		time.Sleep(time.Millisecond)
	}
	s.reports.publish(&report{})
	<-first
	for i := 0; i < subscriberBuffer+1; i++ {
		s.reports.publish(&report{})
	}
	close(release)

	select {
	case err := <-done:
		if connect.CodeOf(err) != connect.CodeResourceExhausted {
			t.Errorf("err = %v, want CodeResourceExhausted", err)
		}
	case <-time.After(time.Second):
		t.Fatal("streamReports did not end after being cut off")
	}
}
