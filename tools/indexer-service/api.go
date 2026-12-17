package main

import (
	"context"
	"errors"
	"time"

	"connectrpc.com/connect"
	"go.uber.org/zap"

	api_gen "github.com/gnoverse/dsocial/tools/indexer-service/api/gen/go"
)

func (s *indexerService) GetHomePosts(ctx context.Context, req *connect.Request[api_gen.GetHomePostsRequest]) (*connect.Response[api_gen.GetHomePostsResponse], error) {
	ix := s.index.Load()
	if ix == nil {
		return nil, connect.NewError(connect.CodeUnavailable, errors.New("the indexer is starting, try again later"))
	}

	nPosts, homePosts := ix.homePosts(req.Msg.UserPostAddr, req.Msg.StartIndex, req.Msg.EndIndex, req.Msg.ExcludeDsocialPosts)
	data := make([]*api_gen.UserAndPostID, len(homePosts))
	for i, p := range homePosts {
		data[i] = &api_gen.UserAndPostID{UserPostAddr: p.UserPostAddr, PostID: p.PostID}
	}

	return connect.NewResponse(&api_gen.GetHomePostsResponse{
		NPosts:    uint64(nPosts),
		HomePosts: data,
	}), nil
}

// StreamPostReply streams the new replies (each subscriber gets all of them).
func (s *indexerService) StreamPostReply(ctx context.Context, req *connect.Request[api_gen.StreamPostReplyRequest], stream *connect.ServerStream[api_gen.StreamPostReplyResponse]) error {
	s.logger.Debug("StreamPostReply called")

	replies, unsubscribe := s.replies.subscribe()
	defer unsubscribe()

	for {
		select {
		case <-ctx.Done():
			s.logger.Debug("StreamPostReply context done", zap.Error(ctx.Err()))
			return nil
		case <-s.ctx.Done():
			return connect.NewError(connect.CodeUnavailable, errors.New("the indexer is stopping"))
		case reply, ok := <-replies:
			if !ok {
				return connect.NewError(connect.CodeResourceExhausted, errors.New("too slow to read the replies"))
			}
			if err := stream.Send(&api_gen.StreamPostReplyResponse{
				UserReplyAddr: reply.UserReplyAddr,
				UserPostAddr:  reply.UserPostAddr,
				ThreadID:      reply.ThreadID,
				PostID:        reply.PostID,
				Message:       reply.Message,
				NewPostID:     reply.NewPostID,
				RecipientAddr: reply.RecipientAddr,
			}); err != nil {
				s.logger.Error("StreamPostReply returned error", zap.Error(err))
				return err
			}
		}
	}
}

// StreamReport streams the reports: those after the request's position if it gives one, then the
// new ones.
func (s *indexerService) StreamReport(ctx context.Context, req *connect.Request[api_gen.StreamReportRequest], stream *connect.ServerStream[api_gen.StreamReportResponse]) error {
	var since *txPosition
	if req.Msg.SinceHeight != nil {
		since = &txPosition{height: int(*req.Msg.SinceHeight), index: int(req.Msg.SinceIndex)}
	}
	err := s.streamReports(ctx, since, func(r *report) error {
		return stream.Send(&api_gen.StreamReportResponse{
			ReporterAddr: r.ReporterAddr,
			Kind:         r.Kind,
			UserPostAddr: r.UserPostAddr,
			ThreadID:     r.ThreadID,
			PostID:       r.PostID,
			Reason:       r.Reason,
			Comment:      r.Comment,
			BlockHeight:  int64(r.Pos.height),
			TxIndex:      int64(r.Pos.index),
		})
	})
	if err != nil && connect.CodeOf(err) == connect.CodeUnknown {
		s.logger.Error("StreamReport returned error", zap.Error(err))
	}
	return err
}

// streamReports sends the reports after since (when not nil), then the new ones, each once. It
// returns nil when ctx is done.
func (s *indexerService) streamReports(ctx context.Context, since *txPosition, send func(*report) error) error {
	// Subscribe before reading the past reports, so that none is missed in between. Those received
	// twice are skipped thanks to their position.
	reports, unsubscribe := s.reports.subscribe()
	defer unsubscribe()

	var last *txPosition
	if since != nil {
		ix := s.index.Load()
		if ix == nil {
			return connect.NewError(connect.CodeUnavailable, errors.New("the indexer is starting, try again later"))
		}
		last = since
		for _, r := range ix.reportsAfter(*since) {
			if err := send(r); err != nil {
				return err
			}
			last = &r.Pos
		}
	}

	for {
		select {
		case <-ctx.Done():
			return nil
		case <-s.ctx.Done():
			return connect.NewError(connect.CodeUnavailable, errors.New("the indexer is stopping"))
		case r, ok := <-reports:
			if !ok {
				return connect.NewError(connect.CodeResourceExhausted, errors.New("too slow to read the reports: reconnect from the last one received"))
			}
			if last != nil && !r.Pos.after(*last) {
				continue // Already sent by the replay.
			}
			if err := send(r); err != nil {
				return err
			}
		}
	}
}

// Hello is for debug purposes
func (s *indexerService) Hello(ctx context.Context, req *connect.Request[api_gen.HelloRequest]) (*connect.Response[api_gen.HelloResponse], error) {
	s.logger.Debug("Hello called")
	defer s.logger.Debug("Hello returned ok")
	return connect.NewResponse(&api_gen.HelloResponse{
		Greeting: "Hello " + req.Msg.Name,
	}), nil
}

// HelloStream is for debug purposes
func (s *indexerService) HelloStream(ctx context.Context, req *connect.Request[api_gen.HelloStreamRequest], stream *connect.ServerStream[api_gen.HelloStreamResponse]) error {
	s.logger.Debug("HelloStream called")
	for i := 0; i < 4; i++ {
		if err := stream.Send(&api_gen.HelloStreamResponse{
			Greeting: "Hello " + req.Msg.Name,
		}); err != nil {
			s.logger.Error("HelloStream returned error", zap.Error(err))
			return err
		}
		time.Sleep(2 * time.Second)
	}

	s.logger.Debug("HelloStream returned ok")
	return nil
}
