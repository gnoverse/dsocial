package main

import (
	"context"
	"errors"
	"io"
	"net"
	"net/http"
	"sync"
	"time"

	"connectrpc.com/connect"
	expo "github.com/oliveroneill/exponent-server-sdk-golang/sdk"
	"go.uber.org/zap"

	indexerapi "github.com/gnoverse/dsocial/tools/notification-service/api/gen/indexer"
	"github.com/gnoverse/dsocial/tools/notification-service/api/gen/indexer/indexerapiconnect"
)

const (
	minRetryDelay = time.Second
	maxRetryDelay = 30 * time.Second
)

type NotificationService interface {
	io.Closer
}

type notificationService struct {
	listen      string
	dbPath      string
	indexerAddr string

	logger        *zap.Logger
	listener      net.Listener
	server        *http.Server
	db            DB
	indexerClient indexerapiconnect.IndexerServiceClient
	pushClient    *expo.PushClient

	ctx       context.Context
	closeFunc func()

	lock sync.Mutex
	// Serializes the read-modify-write of the push tokens.
	tokensLock sync.Mutex
}

var _ NotificationService = (*notificationService)(nil)

func NewNotificationService(opts ...ServiceOption) (NotificationService, error) {
	cfg := &Config{}
	if err := cfg.applyOptions(append(opts, WithFallbackDefaults)...); err != nil {
		return nil, err
	}

	db, err := NewDB(cfg.DBPath)
	if err != nil {
		cfg.Logger.Error("failed to open the database", zap.Error(err))
		return nil, err
	}

	indexerClient := indexerapiconnect.NewIndexerServiceClient(
		http.DefaultClient,
		cfg.IndexerAddr,
	)

	// Create a new Expo SDK client
	pushClient := expo.NewPushClient(nil)

	ctx, cancel := context.WithCancel(context.Background())

	s := &notificationService{
		logger:        cfg.Logger,
		listen:        cfg.Listen,
		indexerAddr:   cfg.IndexerAddr,
		indexerClient: indexerClient,
		pushClient:    pushClient,
		db:            db,
		ctx:           ctx,
		closeFunc: func() {
			cancel()
			db.Close()
		},
	}

	if err := s.createGrpcServer(); err != nil {
		s.closeFunc()
		return nil, err
	}

	go s.monitorPostReply()

	return s, nil
}

// monitorPostReply notifies the new replies until the service is closed. The indexer may be down
// or restart: then connect again.
func (s *notificationService) monitorPostReply() {
	delay := minRetryDelay
	for {
		started := time.Now()
		err := s.streamPostReply()
		if s.ctx.Err() != nil {
			return
		}
		if time.Since(started) > maxRetryDelay {
			// It worked for a while: retry quickly.
			delay = minRetryDelay
		}
		s.logger.Error("the indexer's StreamPostReply stopped, connecting again", zap.Error(err), zap.Duration("in", delay))
		select {
		case <-time.After(delay):
		case <-s.ctx.Done():
			return
		}
		delay = min(delay*2, maxRetryDelay)
	}
}

func (s *notificationService) streamPostReply() error {
	stream, err := s.indexerClient.StreamPostReply(s.ctx, connect.NewRequest(&indexerapi.StreamPostReplyRequest{}))
	if err != nil {
		return err
	}
	defer stream.Close()

	for stream.Receive() {
		msg := stream.Msg()
		recipient := recipientOf(msg)
		if recipient == "" {
			continue
		}

		pushTokens, err := s.getPushTokens(recipient)
		if err != nil {
			s.logger.Error("failed to get push tokens", zap.Error(err))
			continue
		}

		for _, token := range pushTokens {
			go func(token string) {
				s.logger.Debug("sending push notification", zap.String("token", token))
				if err := s.sendPushNotification(recipient, token, msg); err != nil {
					s.logger.Error("failed to send push notification", zap.String("token", token), zap.Error(err))
				}
			}(token)
		}
	}

	if err := stream.Err(); err != nil {
		return err
	}
	return errors.New("the stream ended")
}

// recipientOf returns who to notify of the reply, or "" for nobody (one doesn't get notified of
// one's own replies). An indexer from before RecipientAddr only gives the thread's owner.
func recipientOf(msg *indexerapi.StreamPostReplyResponse) string {
	recipient := msg.RecipientAddr
	if recipient == "" {
		recipient = msg.UserPostAddr
	}
	if recipient == msg.UserReplyAddr {
		return ""
	}
	return recipient
}

func (s *notificationService) sendPushNotification(address, token string, message *indexerapi.StreamPostReplyResponse) error {
	// To check the token is valid
	pushToken, err := expo.NewExponentPushToken(token)
	if err != nil {
		s.logger.Error("pushToken is not valid", zap.String("token", token), zap.Error(err))
		return err
	}

	// Publish message
	response, err := s.pushClient.Publish(
		&expo.PushMessage{
			To:   []expo.ExponentPushToken{pushToken},
			Body: message.Message,
			Data: map[string]string{
				"UserReplyAddr": message.UserReplyAddr,
				"UserPostAddr":  message.UserPostAddr,
				"ThreadID":      message.ThreadID,
				"PostID":        message.PostID,
				"NewPostID":     message.NewPostID,
			},
			Sound:    "default",
			Title:    "New reply",
			Priority: expo.DefaultPriority,
		},
	)
	if err != nil {
		return err
	}

	if err := response.ValidateResponse(); err != nil {
		var notRegistered *expo.DeviceNotRegisteredError
		if errors.As(err, &notRegistered) {
			// The app was uninstalled, or the token changed: stop sending to it.
			s.logger.Info("removing a push token which is no longer registered", zap.String("address", address), zap.String("token", token))
			return s.removeToken(address, token)
		}
		return err
	}

	return nil
}

func (s *notificationService) Close() error {
	if s.closeFunc != nil {
		s.closeFunc()
	}
	return nil
}
