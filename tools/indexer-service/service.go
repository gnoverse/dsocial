package main

import (
	"context"
	"io"
	"net"
	"net/http"
	"sync"
	"sync/atomic"
	"time"

	"github.com/Khan/genqlient/graphql"
	"go.uber.org/zap"
)

type IndexerService interface {
	io.Closer
}

type indexerService struct {
	logger     *zap.Logger
	remoteAddr string
	listen     string
	realm      string
	// The editorial account whose posts every home feed shows ("" for none).
	editorial string

	listener net.Listener
	server   *http.Server

	graphQLClient graphql.Client
	// nil until the past transactions are indexed.
	index   atomic.Pointer[index]
	replies *hub[*postReply]
	reports *hub[*report]
	// The last transaction which was indexed, kept across reconnections (only used by run).
	lastSeen txPosition

	ctx       context.Context
	closeFunc func()

	lock sync.Mutex
}

var _ IndexerService = (*indexerService)(nil)

func NewIndexerService(opts ...ServiceOption) (IndexerService, error) {
	cfg := &Config{}
	if err := cfg.applyOptions(append(opts, WithFallbackDefaults)...); err != nil {
		return nil, err
	}

	ctx, cancel := context.WithCancel(context.Background())

	s := &indexerService{
		logger:        cfg.Logger,
		remoteAddr:    cfg.RemoteAddr,
		listen:        cfg.Listen,
		realm:         cfg.Realm,
		editorial:     cfg.Editorial,
		graphQLClient: graphql.NewClient(cfg.RemoteAddr, &http.Client{Timeout: time.Minute}),
		replies:       newHub[*postReply](cfg.Logger, "StreamPostReply"),
		reports:       newHub[*report](cfg.Logger, "StreamReport"),
		ctx:           ctx,
		closeFunc:     cancel,
	}

	if _, err := websocketURL(s.remoteAddr); err != nil {
		cancel()
		return nil, err
	}

	if err := s.createGrpcServer(); err != nil {
		cancel()
		return nil, err
	}

	// Index in the background, and keep at it if the tx-indexer is unreachable or goes away.
	go s.run()

	return s, nil
}

func (s *indexerService) Close() error {
	if s.closeFunc != nil {
		s.closeFunc()
	}
	return nil
}
